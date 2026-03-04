import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { env } from "../config/index.js";
import { load } from "cheerio";
import type { CheerioAPI, Cheerio } from "cheerio";
import type { RawJob, CollectionResult } from "../core/types.js";
import {
  normalizeFromEmail,
  isValidJob,
  cleanText,
} from "../core/jobNormalizer.js";

/** Estrutura de uma vaga extraída do HTML */
interface ExtractedJob {
  jobId: string;
  title: string;
  company: string;
  location: string;
  link: string;
}

/** Tipo simplificado para elemento Cheerio */
type CheerioElement = Cheerio<any>;

/** Tipo para resultado do simpleParser */
type ParsedEmail = Awaited<ReturnType<typeof simpleParser>>;

/**
 * Extrai título, empresa e localização de um texto no formato do LinkedIn
 * Padrão: "Título da Vaga       Empresa · Localização"
 * Os múltiplos espaços separam o título da empresa
 */
function parseLinkedInJobText(
  text: string,
): { title: string; company: string; location: string } | null {
  if (!text || text.length < 5) return null;

  // Limpar o texto
  text = text
    .replace(/\s+/g, (match) => (match.length >= 3 ? "       " : " "))
    .trim();

  // Procura pelo padrão "Empresa · Localização" no final
  const locationMatch = text.match(/([^·]+)\s*·\s*([^·]+)$/);

  if (!locationMatch) return null;

  const beforeDot = text.substring(0, locationMatch.index).trim();
  const companyPart = locationMatch[1].trim();
  const locationPart = locationMatch[2].trim();

  // Tenta separar título e empresa pelo padrão de múltiplos espaços
  // "Título da Vaga       Empresa" onde Empresa faz parte da companyPart
  const multiSpacePattern = /^(.+?)\s{3,}(.+)$/;

  // Se beforeDot não está vazio, ele pode conter "Título       Empresa"
  if (beforeDot) {
    const multiMatch = beforeDot.match(multiSpacePattern);
    if (multiMatch) {
      // "Título       Empresa" antes do "· Localização"
      // Mas precisamos verificar se a parte 2 é igual à companyPart
      return {
        title: multiMatch[1].trim(),
        company: multiMatch[2].trim(), // Esta é a empresa real
        location: locationPart,
      };
    }
    // Se não tem múltiplos espaços, beforeDot pode ser apenas o título
    // e companyPart é a empresa completa
    return {
      title: beforeDot,
      company: companyPart,
      location: locationPart,
    };
  }

  // Fallback: tenta no texto inteiro antes do "·"
  const fullBeforeDot = text.substring(0, text.lastIndexOf("·")).trim();
  const fullMultiMatch = fullBeforeDot.match(multiSpacePattern);
  if (fullMultiMatch) {
    return {
      title: fullMultiMatch[1].trim(),
      company: fullMultiMatch[2].trim(),
      location: locationPart,
    };
  }

  return null;
}

/**
 * Configuração do cliente IMAP para Gmail
 */
function createImapClient(): ImapFlow {
  return new ImapFlow({
    host: env.gmail.host!,
    port: env.gmail.port,
    secure: true,
    auth: {
      user: env.gmail.user,
      pass: env.gmail.appPassword,
    },
    logger: false, // Desativa logs verbosos
  });
}

/**
 * Extrai vagas de emails de alerta do LinkedIn
 */
export async function collectFromEmail(): Promise<CollectionResult> {
  const startTime = Date.now();
  const jobs: RawJob[] = [];
  const errors: string[] = [];

  const client = createImapClient();

  try {
    console.log("📧 Conectando ao Gmail...");
    await client.connect();

    // Abre a mailbox/folder configurada (por padrão INBOX)
    const mailboxName = env.gmail.mailbox || "INBOX";
    const mailbox = await client.mailboxOpen(mailboxName);

    // Debug: listar últimos subjects/froms quando variável EMAIL_DEBUG=1
    if (process.env.EMAIL_DEBUG === "1") {
      console.log(
        `🔎 EMAIL_DEBUG ativo — listando últimos 10 emails (assunto / remetente)`,
      );
      try {
        const startSeq = Math.max(1, mailbox.exists - 9);
        for await (const msg of client.fetch(
          { seq: `${startSeq}:*` },
          { envelope: true },
        )) {
          const from = (msg.envelope?.from || [])
            .map((f: any) => f.address || `${f.name || ""}`)
            .join(", ");
          const subject = msg.envelope?.subject || "(sem assunto)";
          console.log(`  UID=${msg.uid} | From=${from} | Subject=${subject}`);
        }
      } catch (err) {
        console.warn("⚠️ Não foi possível listar mensagens para debug:", err);
      }
    }

    // Calcula data limite (últimos N dias)
    const since = new Date();
    since.setDate(since.getDate() - env.pipeline.daysToFetch);

    // Busca emails do LinkedIn Jobs
    console.log(
      `📬 Buscando alertas do LinkedIn desde ${since.toLocaleDateString()}...`,
    );

    const searchCriteria = {
      from: "jobs-noreply@linkedin.com",
      since: since,
    };

    // Coleta UIDs dos emails
    const messages: number[] = [];
    for await (const msg of client.fetch(searchCriteria, { uid: true })) {
      messages.push(msg.uid);
    }

    console.log(`📩 Encontrados ${messages.length} emails de alerta`);

    // Limita processamento
    const toProcess = messages.slice(0, env.pipeline.maxJobsPerRun);

    // Processa cada email usando fetch em batch
    if (toProcess.length > 0) {
      const uidRange = toProcess.join(",");
      for await (const message of client.fetch(
        { uid: uidRange },
        { source: true, envelope: true },
      )) {
        try {
          const uid = (message as any).uid;
          if (!message.source) {
            console.log(`[warn] UID=${uid} sem source, pulando...`);
            continue;
          }

          const parsed = await simpleParser(message.source);

          // Extrai MÚLTIPLAS vagas do email
          const extractedJobs = extractJobsFromLinkedInEmail(parsed);

          console.log(
            `📧 Email "${(parsed.subject || "").substring(0, 40)}..." -> ${extractedJobs.length} vagas`,
          );

          for (const jobData of extractedJobs) {
            if (isValidJob(jobData)) {
              jobs.push(jobData);
            }
          }
        } catch (err) {
          errors.push(`Erro ao processar email: ${err}`);
        }
      }
    }

    console.log(
      `✅ Extraídas ${jobs.length} vagas de ${toProcess.length} emails`,
    );
  } catch (error) {
    errors.push(`Erro de conexão IMAP: ${error}`);
    console.error("❌ Erro ao coletar emails:", error);
  } finally {
    await client.logout();
  }

  return {
    source: "email",
    jobs,
    errors,
    duration: Date.now() - startTime,
  };
}

/**
 * Verifica se o texto parece ser um assunto de email e não um título de vaga
 * Assuntos comuns que não são vagas:
 * - "Vagas semelhantes à de..."
 * - "Novas vagas semelhantes..."
 * - "Sua atualização da..."
 * - "Ver todas as vagas"
 */
function isEmailSubjectNotJob(text: string): boolean {
  const subjectPatterns = [
    /^vagas? semelhantes? [àa]|\bvagas? semelhantes? [àa]\b/i,
    /^novas? vagas? semelhantes?/i,
    /^sua atualização|sua atualização/i,
    /^candidate-se [àa]|candidate-se [àa]/i,
    /^ver todas? as? vagas?/i,
    /^encontre mais vagas/i,
    /^vagas? para manter/i,
    /^as? melhores? vagas? para/i,
    /^pesquisar vagas?$/i,
    /^ver mais vagas?$/i,
    /^linkedin$/i,
    /^messaging icon|mynetwork icon|notifications icon/i,
  ];

  for (const pattern of subjectPatterns) {
    if (pattern.test(text)) {
      return true;
    }
  }

  return false;
}

/**
 * Extrai informações de vaga de um email do LinkedIn
 * NOVA VERSÃO: Retorna múltiplas vagas de um único email
 */
export function extractJobsFromLinkedInEmail(parsed: ParsedEmail): RawJob[] {
  const subject = parsed.subject || "";
  const htmlBody = (parsed.html || "") as string;
  const textBody = parsed.text || "";
  const publishedAt = parsed.date || new Date();

  if (!htmlBody) {
    console.log("[extract] Email sem HTML, tentando fallback para texto");
    return extractJobsFromText(textBody, subject, publishedAt);
  }

  const jobs: RawJob[] = [];
  const seenJobIds = new Set<string>();
  const $ = load(htmlBody);

  // Estratégia principal: Encontrar todos os links de vagas do LinkedIn
  // Padrão: /jobs/view/{jobId} ou /comm/jobs/view/{jobId}
  const jobLinkPattern = /(?:comm\/)?jobs\/view\/(\d+)/i;

  $("a").each((_, el) => {
    const $el = $(el);
    const href = $el.attr("href") || "";

    const match = href.match(jobLinkPattern);
    if (!match) return;

    const jobId = match[1];

    // Evitar duplicatas
    if (seenJobIds.has(jobId)) return;
    seenJobIds.add(jobId);

    // Tentar extrair informações do contexto do link
    let title = "";
    let company = "";
    let location = "";

    // Estratégia 1: Usar o texto do link principal + contexto próximo
    const linkText = $el.text().trim();

    // Buscar contexto em diferentes níveis do DOM
    const contexts = [
      $el.parent().text().trim(),
      $el.closest("td").text().trim(),
      $el.closest("tr").text().trim(),
    ].filter((t) => t && t.length > 10);

    for (const ctx of contexts) {
      const parsed = parseLinkedInJobText(ctx);
      if (parsed && parsed.title && parsed.company) {
        title = parsed.title;
        company = parsed.company;
        location = parsed.location;
        break;
      }
    }

    // Fallback: se não encontrou com parseLinkedInJobText, tentar extrair do linkText
    if (!title && linkText && linkText.length > 3) {
      title = cleanJobTitle(linkText);
      // Tentar encontrar empresa/localização separadamente
      const { company: c, location: l } = findCompanyAndLocation($, $el, title);
      company = c;
      location = l;
    }

    // Validações
    if (!title || title.length < 3 || /^https?:\/\//i.test(title)) {
      return;
    }

    // Filtrar títulos que parecem assuntos de email (não são vagas reais)
    if (isEmailSubjectNotJob(title)) {
      return;
    }

    if (!company) {
      return;
    }

    // Normalizar link
    const link = `https://www.linkedin.com/jobs/view/${jobId}`;

    const rawJob: RawJob = {
      source: "email",
      title: cleanText(title),
      company: cleanText(company),
      description: `${title} at ${company}${location ? ` - ${location}` : ""}`,
      link,
      location: location ? cleanText(location) : undefined,
      publishedAt,
    };

    if (isValidJob(rawJob)) {
      jobs.push(rawJob);
    }
  });

  // Se não encontrou vagas pelos links, tentar extrair do padrão de texto
  if (jobs.length === 0) {
    return extractJobsFromTextPattern($, htmlBody, subject, publishedAt);
  }

  return jobs;
}

/**
 * Encontra o título da vaga perto de um elemento
 */
function findJobTitleNearElement($: CheerioAPI, $el: CheerioElement): string {
  // Tentar elemento pai
  const parentText = $el.parent().text().trim();
  if (parentText && parentText.length > 3 && parentText.length < 200) {
    // Pegar apenas a primeira linha significativa
    const lines = parentText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length > 0 && lines[0].length > 3) {
      return lines[0];
    }
  }

  // Tentar irmão anterior
  const prevText = $el.prev().text().trim();
  if (prevText && prevText.length > 3 && prevText.length < 200) {
    return prevText;
  }

  // Tentar encontrar em uma estrutura de tabela próxima
  const $tr = $el.closest("tr");
  if ($tr.length) {
    const trText = $tr.text().trim();
    const lines = trText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length > 0 && lines[0].length > 3) {
      return lines[0];
    }
  }

  return "";
}

/**
 * Encontra a empresa e localização perto de um elemento de link
 */
function findCompanyAndLocation(
  $: CheerioAPI,
  $el: CheerioElement,
  titleText: string,
): { company: string; location: string } {
  let company = "";
  let location = "";

  // Padrão comum no LinkedIn: "Empresa · Localização"
  const companyLocationPattern = /([^·]+)\s*·\s*([^·\n]+)/;

  // Estratégia 1: Procurar no elemento pai/container do link
  const searchContexts = [
    $el.parent(),
    $el.closest("td"),
    $el.closest("tr"),
    $el.closest("table").closest("td"),
  ];

  for (const $ctx of searchContexts) {
    if (!$ctx || !$ctx.length) continue;

    const contextText = $ctx.text();

    // Procurar pelo padrão "Empresa · Localização"
    const match = contextText.match(companyLocationPattern);
    if (match) {
      const part1 = match[1].trim();
      const part2 = match[2].trim();

      // Verificar se não é o título
      if (part1.toLowerCase() !== titleText.toLowerCase().substring(0, 50)) {
        company = part1;
        location = part2;
        break;
      }
    }
  }

  // Estratégia 2: Procurar pelo próximo elemento com "·"
  if (!company) {
    const $nextElements = $el.nextAll();
    $nextElements.each((_, nextEl) => {
      const text = $(nextEl).text().trim();
      const match = text.match(companyLocationPattern);
      if (match) {
        company = match[1].trim();
        location = match[2].trim();
        return false; // break
      }
    });
  }

  // Estratégia 3: Procurar na linha seguinte da tabela
  if (!company) {
    const $currentTr = $el.closest("tr");
    if ($currentTr.length) {
      const $nextTr = $currentTr.next("tr");
      if ($nextTr.length) {
        const nextText = $nextTr.text().trim();
        const match = nextText.match(companyLocationPattern);
        if (match) {
          company = match[1].trim();
          location = match[2].trim();
        }
      }
    }
  }

  // Estratégia 4: Encontrar todos os "·" no contexto e pegar o mais próximo
  if (!company) {
    const $container = $el.closest("table");
    if ($container.length) {
      const containerHtml = $container.html() || "";
      const matches = containerHtml.match(
        /([^<>·\n]{3,50})\s*·\s*([^<>·\n]{3,80})/g,
      );
      if (matches && matches.length > 0) {
        // Pegar o primeiro match que não seja o título
        for (const m of matches) {
          const parts = m.match(/([^·]+)\s*·\s*(.+)/);
          if (parts) {
            const candidate = parts[1].trim();
            if (
              candidate.toLowerCase() !==
              titleText.toLowerCase().substring(0, candidate.length)
            ) {
              company = candidate;
              location = parts[2].trim();
              break;
            }
          }
        }
      }
    }
  }

  // Limpar empresa e localização
  company = cleanCompanyName(company);
  location = cleanLocation(location);

  return { company, location };
}

/**
 * Limpa o título da vaga
 */
function cleanJobTitle(title: string): string {
  if (!title) return "";

  // Remover URLs
  title = title.replace(/https?:\/\/[^\s]*/gi, "").trim();

  // Remover prefixos comuns
  title = title
    .replace(/^(ver vaga|visualizar|view job|apply)[\s:.-]*/i, "")
    .trim();

  // Remover sufixos comuns
  title = title
    .replace(/[\s:.-]*(ver mais|see more|apply|candidatar).*$/i, "")
    .trim();

  // Remover padrões de conexões
  title = title.replace(/\d+\s*(conexões?|connections?).*$/i, "").trim();

  // Limitar tamanho
  if (title.length > 200) {
    title = title.substring(0, 200);
  }

  return title;
}

/**
 * Limpa o nome da empresa
 */
function cleanCompanyName(company: string): string {
  if (!company) return "";

  // Remover URLs
  company = company.replace(/https?:\/\/[^\s]*/gi, "").trim();

  // Remover prefixos comuns
  company = company.replace(/^(at|na|em|@)\s*/i, "").trim();

  // Remover padrões de conexões
  company = company.replace(/\d+\s*(conexões?|connections?).*$/i, "").trim();

  // Limitar tamanho
  if (company.length > 100) {
    company = company.substring(0, 100);
  }

  return company;
}

/**
 * Limpa a localização
 */
function cleanLocation(location: string): string {
  if (!location) return "";

  // Remover URLs e padrões indesejados
  location = location.replace(/https?:\/\/[^\s]*/gi, "").trim();
  location = location.replace(/\d+\s*(conexões?|connections?).*$/i, "").trim();
  location = location.replace(/<[^>]+>/g, "").trim();

  // Limitar tamanho
  if (location.length > 100) {
    location = location.substring(0, 100);
  }

  return location;
}

/**
 * Extrai vagas usando padrões de texto quando a extração por links falha
 */
function extractJobsFromTextPattern(
  $: CheerioAPI,
  html: string,
  subject: string,
  publishedAt: Date,
): RawJob[] {
  const jobs: RawJob[] = [];
  const seenTitles = new Set<string>();

  // Padrão: Título seguido de "Empresa · Localização"
  // Ex: "Frontend Developer\nCompany Name · São Paulo, Brasil"
  const textContent = $.text();
  const lines = textContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  for (let i = 0; i < lines.length - 1; i++) {
    const line = lines[i];
    const nextLine = lines[i + 1];

    // Verificar se a próxima linha tem o padrão "Empresa · Localização"
    const companyMatch = nextLine.match(/^([^·]+)\s*·\s*(.+)$/);
    if (!companyMatch) continue;

    const possibleTitle = line;
    const company = companyMatch[1].trim();
    const location = companyMatch[2].trim();

    // Validações
    if (possibleTitle.length < 5 || possibleTitle.length > 150) continue;
    if (company.length < 2 || company.length > 100) continue;
    if (/^(ver|view|candidatar|apply|mais|more)/i.test(possibleTitle)) continue;
    if (/linkedin\.com|https?:\/\//i.test(possibleTitle)) continue;

    // Evitar duplicatas
    const titleKey = possibleTitle.toLowerCase();
    if (seenTitles.has(titleKey)) continue;
    seenTitles.add(titleKey);

    // Tentar encontrar um link correspondente
    let link = "";
    $("a").each((_, el) => {
      const href = $(el).attr("href") || "";
      const text = $(el).text().trim();
      if (
        /jobs\/view\/\d+/i.test(href) &&
        text
          .toLowerCase()
          .includes(possibleTitle.toLowerCase().substring(0, 20))
      ) {
        const match = href.match(/jobs\/view\/(\d+)/i);
        if (match) {
          link = `https://www.linkedin.com/jobs/view/${match[1]}`;
          return false;
        }
      }
    });

    // Se não encontrou link específico, usar um genérico de busca
    if (!link) {
      link = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(possibleTitle)}`;
    }

    const rawJob: RawJob = {
      source: "email",
      title: cleanText(possibleTitle),
      company: cleanText(company),
      description: `${possibleTitle} at ${company} - ${location}`,
      link,
      location: cleanText(location),
      publishedAt,
    };

    if (isValidJob(rawJob)) {
      jobs.push(rawJob);
    }
  }

  return jobs;
}

/**
 * Extrai vagas do texto quando não há HTML
 */
function extractJobsFromText(
  text: string,
  subject: string,
  publishedAt: Date,
): RawJob[] {
  const jobs: RawJob[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const seenTitles = new Set<string>();

  for (let i = 0; i < lines.length - 1; i++) {
    const line = lines[i];
    const nextLine = lines[i + 1];

    const companyMatch = nextLine.match(/^([^·]+)\s*·\s*(.+)$/);
    if (!companyMatch) continue;

    const possibleTitle = line;
    const company = companyMatch[1].trim();
    const location = companyMatch[2].trim();

    if (possibleTitle.length < 5 || possibleTitle.length > 150) continue;
    if (company.length < 2 || company.length > 100) continue;

    const titleKey = possibleTitle.toLowerCase();
    if (seenTitles.has(titleKey)) continue;
    seenTitles.add(titleKey);

    const rawJob: RawJob = {
      source: "email",
      title: cleanText(possibleTitle),
      company: cleanText(company),
      description: `${possibleTitle} at ${company} - ${location}`,
      link: `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(possibleTitle)}`,
      location: cleanText(location),
      publishedAt,
    };

    if (isValidJob(rawJob)) {
      jobs.push(rawJob);
    }
  }

  return jobs;
}

/**
 * DEPRECATED: Mantida para compatibilidade, mas use extractJobsFromLinkedInEmail
 * Extrai uma única vaga (comportamento original)
 */
export function extractJobFromLinkedInEmail(
  parsed: Awaited<ReturnType<typeof simpleParser>>,
): RawJob | null {
  const jobs = extractJobsFromLinkedInEmail(parsed as ParsedEmail);
  return jobs.length > 0 ? jobs[0] : null;
}

/**
 * Testa a conexão com o Gmail
 */
export async function testEmailConnection(): Promise<boolean> {
  const client = createImapClient();

  try {
    await client.connect();
    console.log("✅ Conexão com Gmail bem-sucedida!");

    const mailbox = await client.mailboxOpen("INBOX");
    console.log(`📬 Total de emails: ${mailbox.exists}`);

    await client.logout();
    return true;
  } catch (error) {
    console.error("❌ Erro ao conectar com Gmail:", error);
    return false;
  }
}

// Permite rodar diretamente para teste
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("🧪 Testando coletor de email...\n");

  testEmailConnection().then(async (connected) => {
    if (connected) {
      const result = await collectFromEmail();
      console.log("\n📊 Resultado:");
      console.log(`  - Vagas coletadas: ${result.jobs.length}`);
      console.log(`  - Erros: ${result.errors.length}`);
      console.log(`  - Duração: ${result.duration}ms`);

      if (result.jobs.length > 0) {
        console.log("\n📋 Primeiras vagas:");
        result.jobs.slice(0, 3).forEach((job, i) => {
          console.log(`  ${i + 1}. ${job.title} @ ${job.company}`);
        });
      }
    }
  });
}
