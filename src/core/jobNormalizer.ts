import crypto from "crypto";
import type { RawJob, JobSource } from "./types.js";

/**
 * Gera ID único baseado no link da vaga
 */
export function generateJobId(link: string): string {
  return crypto.createHash("md5").update(link).digest("hex").substring(0, 16);
}

/**
 * Limpa e normaliza texto removendo HTML e espaços extras
 */
export function cleanText(text: string | undefined): string {
  if (!text) return "";

  return (
    text
      // Remove tags HTML
      .replace(/<[^>]*>/g, " ")
      // Decode HTML entities
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      // Remove múltiplos espaços
      .replace(/\s+/g, " ")
      // Remove espaços no início e fim
      .trim()
  );
}

/**
 * Extrai domínio de um link
 */
export function extractDomain(link: string): string {
  try {
    const url = new URL(link);
    return url.hostname.replace("www.", "");
  } catch {
    return "unknown";
  }
}

/**
 * Normaliza nome da empresa
 */
export function normalizeCompanyName(company: string): string {
  return (
    cleanText(company)
      // Remove sufixos comuns
      .replace(/\s*(Ltd\.?|Inc\.?|LLC|S\.?A\.?|Ltda\.?)$/i, "")
      // Capitaliza primeira letra de cada palavra
      .split(" ")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(" ")
      .trim()
  );
}

/**
 * Normaliza título da vaga
 */
export function normalizeTitle(title: string): string {
  return (
    cleanText(title)
      // Remove localização entre parênteses no final
      .replace(/\s*\([^)]*\)\s*$/, "")
      // Remove "- Company Name" no final
      .replace(/\s*-\s*[^-]+$/, "")
      .trim()
  );
}

/**
 * Interface de dados brutos de email
 */
export interface EmailRawData {
  subject: string;
  from: string;
  body: string;
  receivedAt: Date;
}

/**
 * Interface de dados brutos de RSS
 */
export interface RssRawData {
  title: string;
  link: string;
  content?: string;
  contentSnippet?: string;
  pubDate?: string;
  creator?: string;
}

/**
 * Normaliza vaga de email do LinkedIn
 */
export function normalizeFromEmail(data: EmailRawData): RawJob | null {
  // Extrai informações do email de alerta do LinkedIn
  const subjectMatch = data.subject.match(
    /(?:New job|Vaga).*?:\s*(.+?)\s+(?:at|na|em)\s+(.+)/i,
  );

  if (!subjectMatch) {
    // Tenta outro padrão
    const altMatch = data.subject.match(/(.+?)\s+(?:at|na|em|-)\s+(.+)/i);
    if (!altMatch) return null;
  }

  const [, title, company] = subjectMatch || [null, null, null];

  // Extrai link do corpo do email
  const linkMatch = data.body.match(
    /https:\/\/www\.linkedin\.com\/jobs\/view\/\d+/,
  );

  if (!title || !company) return null;

  return {
    source: "email",
    title: normalizeTitle(title),
    company: normalizeCompanyName(company),
    description: cleanText(data.body),
    link: linkMatch?.[0] || "",
    publishedAt: data.receivedAt,
    rawData: data,
  };
}

/**
 * Normaliza vaga de feed RSS
 */
export function normalizeFromRss(data: RssRawData): RawJob {
  // Tenta extrair empresa do título (formato: "Título - Empresa")
  const titleParts = data.title.split(" - ");
  const title = titleParts[0] || data.title;
  const company = titleParts[1] || data.creator || "Não informado";

  return {
    source: "rss",
    title: normalizeTitle(title),
    company: normalizeCompanyName(company),
    description: cleanText(data.content || data.contentSnippet),
    link: data.link,
    publishedAt: data.pubDate ? new Date(data.pubDate) : undefined,
    rawData: data,
  };
}

/**
 * Normaliza vaga de API genérica
 */
export function normalizeFromApi(
  data: Record<string, unknown>,
  source: string,
): RawJob {
  return {
    source: "api",
    title: normalizeTitle(String(data.title || data.name || "Sem título")),
    company: normalizeCompanyName(
      String(data.company || data.company_name || "Não informado"),
    ),
    description: cleanText(String(data.description || data.body || "")),
    link: String(data.link || data.url || data.apply_url || ""),
    location: String(data.location || data.city || ""),
    publishedAt: data.date
      ? new Date(String(data.date))
      : data.created_at
        ? new Date(String(data.created_at))
        : undefined,
    rawData: data,
  };
}

/**
 * Valida se uma vaga tem dados mínimos necessários
 */
export function isValidJob(job: RawJob): boolean {
  return Boolean(
    job.title &&
    job.title.length > 3 &&
    job.company &&
    job.company.length > 1 &&
    job.link &&
    job.link.startsWith("http"),
  );
}

/**
 * Filtra vagas duplicadas por link
 */
export function deduplicateJobs(jobs: RawJob[]): RawJob[] {
  const seen = new Set<string>();
  return jobs.filter((job) => {
    const id = generateJobId(job.link);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}
