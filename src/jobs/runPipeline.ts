import { env } from "../config/index.js";
import type {
  RawJob,
  EnrichedJob,
  JobInsert,
  PipelineResult,
} from "../core/types.js";
import {
  deduplicateJobs,
  isValidJob,
  generateJobId,
} from "../core/jobNormalizer.js";
import { jobRepository } from "../core/jobRepository.js";

// Collectors
import { collectFromEmail } from "../collectors/emailCollector.js";
import { collectFromRss } from "../collectors/rssCollector.js";
import { collectFromApi } from "../collectors/apiCollector.js";

// Enrichment
import { enrichWithAI } from "../enrichment/aiParser.js";
import {
  extractWithoutAI,
  detectInternational,
  detectSaaS,
} from "../enrichment/stackExtractor.js";
import { enrichCompanyData } from "../enrichment/companyEnrichment.js";

// Scoring
import { calculatePriorityScore } from "../scoring/priorityScore.js";

// Exporters
import { exportToCsv } from "../exporters/csvExporter.js";

/**
 * Opções do pipeline
 */
export interface PipelineOptions {
  /** Coletar de emails */
  collectEmail?: boolean;
  /** Coletar de RSS */
  collectRss?: boolean;
  /** Coletar de APIs */
  collectApi?: boolean;
  /** Usar IA para enriquecimento (consome tokens!) */
  useAI?: boolean;
  /** Exportar para CSV no final */
  exportCsv?: boolean;
  /** Callback de progresso */
  onProgress?: (step: string, detail?: string) => void;
}

const defaultOptions: PipelineOptions = {
  collectEmail: true, // Ativado por padrão (verifique env)
  collectRss: true,
  collectApi: true,
  useAI: true,
  exportCsv: true,
};

/**
 * Executa o pipeline completo de coleta e processamento de vagas
 */
export async function runPipeline(
  options: PipelineOptions = {},
): Promise<PipelineResult> {
  const opts = { ...defaultOptions, ...options };
  const startTime = Date.now();
  const errors: string[] = [];

  const progress = (step: string, detail?: string) => {
    const msg = detail ? `${step}: ${detail}` : step;
    console.log(`\n${"─".repeat(50)}\n${msg}`);
    opts.onProgress?.(step, detail);
  };

  progress("🚀 Iniciando pipeline Job Intelligence");

  // ═══════════════════════════════════════════════════════
  // STEP 1: COLETA
  // ═══════════════════════════════════════════════════════
  progress("📥 STEP 1: Coletando vagas");

  const allRawJobs: RawJob[] = [];

  // Email collector
  if (opts.collectEmail) {
    try {
      progress("📧 Coletando emails", "LinkedIn alerts");
      const emailResult = await collectFromEmail();
      allRawJobs.push(...emailResult.jobs);
      errors.push(...emailResult.errors);
      console.log(`   ✓ ${emailResult.jobs.length} vagas de email`);
    } catch (error) {
      errors.push(`Email collector: ${error}`);
      console.error("   ✗ Erro no email collector");
    }
  }

  // RSS collector
  if (opts.collectRss) {
    try {
      progress("📰 Coletando RSS", "Indeed e outros");
      const rssResult = await collectFromRss();
      allRawJobs.push(...rssResult.jobs);
      errors.push(...rssResult.errors);
      console.log(`   ✓ ${rssResult.jobs.length} vagas de RSS`);
    } catch (error) {
      errors.push(`RSS collector: ${error}`);
      console.error("   ✗ Erro no RSS collector");
    }
  }

  // API collector
  if (opts.collectApi) {
    try {
      progress("🌐 Coletando APIs", "RemoteOK");
      const apiResult = await collectFromApi();
      allRawJobs.push(...apiResult.jobs);
      errors.push(...apiResult.errors);
      console.log(`   ✓ ${apiResult.jobs.length} vagas de API`);
    } catch (error) {
      errors.push(`API collector: ${error}`);
      console.error("   ✗ Erro no API collector");
    }
  }

  const totalCollected = allRawJobs.length;
  console.log(`\n📊 Total coletado: ${totalCollected} vagas`);

  if (totalCollected === 0) {
    progress("⚠️ Nenhuma vaga coletada. Encerrando pipeline.");
    return {
      collected: 0,
      duplicates: 0,
      enriched: 0,
      saved: 0,
      exported: 0,
      errors,
      duration: Date.now() - startTime,
    };
  }

  // ═══════════════════════════════════════════════════════
  // STEP 2: DEDUPLICAÇÃO
  // ═══════════════════════════════════════════════════════
  progress("🔄 STEP 2: Removendo duplicatas");

  // Deduplica na memória
  const uniqueJobs = deduplicateJobs(allRawJobs.filter(isValidJob));
  const duplicatesInBatch = totalCollected - uniqueJobs.length;

  // Verifica duplicatas no banco
  const existingLinks = await jobRepository.findExistingLinks(
    uniqueJobs.map((j) => j.link),
  );
  const newJobs = uniqueJobs.filter((j) => !existingLinks.has(j.link));
  const duplicatesInDb = uniqueJobs.length - newJobs.length;

  const totalDuplicates = duplicatesInBatch + duplicatesInDb;
  console.log(`   - Duplicatas no batch: ${duplicatesInBatch}`);
  console.log(`   - Já existentes no banco: ${duplicatesInDb}`);
  console.log(`   ✓ ${newJobs.length} vagas novas para processar`);

  if (newJobs.length === 0) {
    progress(
      "✅ Todas as vagas já estavam no banco. Nada novo para processar.",
    );
    return {
      collected: totalCollected,
      duplicates: totalDuplicates,
      enriched: 0,
      saved: 0,
      exported: 0,
      errors,
      duration: Date.now() - startTime,
    };
  }

  // ═══════════════════════════════════════════════════════
  // STEP 3: ENRIQUECIMENTO
  // ═══════════════════════════════════════════════════════
  progress("🧠 STEP 3: Enriquecendo vagas", opts.useAI ? "com IA" : "sem IA");

  const enrichedJobs: JobInsert[] = [];

  for (let i = 0; i < newJobs.length; i++) {
    const job = newJobs[i];
    console.log(
      `   [${i + 1}/${newJobs.length}] ${job.title.substring(0, 40)}...`,
    );

    try {
      // Enriquece com IA ou regex
      const aiData = opts.useAI
        ? await enrichWithAI(job)
        : extractWithoutAI(job.title, job.description || "");

      // Enriquece dados da empresa
      const companyData = await enrichCompanyData(job.company);

      // Detecta características adicionais do texto
      const fullText = `${job.title} ${job.description || ""}`;
      const isInternational =
        detectInternational(fullText) || companyData.isInternational || false;
      const isSaaS = detectSaaS(fullText) || companyData.isSaaS || false;

      // Calcula scores
      const scoreResult = calculatePriorityScore({
        stack: aiData.stack,
        workModel: aiData.workModel,
        isInternational,
        isSaaS,
        glassdoorRating: companyData.glassdoorRating,
        englishRequired: aiData.englishRequired,
        companyData,
      });

      // Monta job enriquecido
      const enrichedJob: JobInsert = {
        id: generateJobId(job.link),
        source: job.source,
        title: job.title,
        company: job.company,
        description: job.description,
        link: job.link,
        location: job.location,
        publishedAt: job.publishedAt,
        stack: aiData.stack,
        seniority: aiData.seniority,
        workModel: aiData.workModel,
        englishRequired: aiData.englishRequired,
        techFitScore: scoreResult.scores.techFitScore,
        strategicFitScore: scoreResult.scores.strategicFitScore,
        priorityScore: scoreResult.scores.priorityScore,
        companyData,
        status: "new",
      };

      enrichedJobs.push(enrichedJob);

      // Rate limiting para IA
      if (opts.useAI && i < newJobs.length - 1) {
        await sleep(300);
      }
    } catch (error) {
      errors.push(`Enriquecimento "${job.title}": ${error}`);
      console.error(`   ✗ Erro ao enriquecer: ${job.title}`);
    }
  }

  console.log(`   ✓ ${enrichedJobs.length} vagas enriquecidas`);

  // ═══════════════════════════════════════════════════════
  // STEP 4: SALVAR NO BANCO
  // ═══════════════════════════════════════════════════════
  progress("💾 STEP 4: Salvando no banco de dados");

  const savedCount = await jobRepository.insertMany(enrichedJobs);
  console.log(`   ✓ ${savedCount} vagas salvas`);

  // ═══════════════════════════════════════════════════════
  // STEP 5: EXPORTAR
  // ═══════════════════════════════════════════════════════
  let exportedCount = 0;

  if (opts.exportCsv) {
    progress("📄 STEP 5: Exportando para CSV");

    // Busca todas as vagas ordenadas por prioridade
    const allJobs = await jobRepository.findAll(500);
    const result = await exportToCsv(allJobs);
    exportedCount = result.count;
    console.log(`   ✓ Exportado: ${result.path}`);
  }

  // ═══════════════════════════════════════════════════════
  // RESULTADO FINAL
  // ═══════════════════════════════════════════════════════
  const duration = Date.now() - startTime;

  progress("✅ Pipeline concluído!");

  console.log(`
╔══════════════════════════════════════════════════════════╗
║                    RESUMO DO PIPELINE                    ║
╠══════════════════════════════════════════════════════════╣
║  Vagas coletadas:     ${String(totalCollected).padStart(5)}                             ║
║  Duplicatas:          ${String(totalDuplicates).padStart(5)}                             ║
║  Enriquecidas:        ${String(enrichedJobs.length).padStart(5)}                             ║
║  Salvas no banco:     ${String(savedCount).padStart(5)}                             ║
║  Exportadas (CSV):    ${String(exportedCount).padStart(5)}                             ║
║  Erros:               ${String(errors.length).padStart(5)}                             ║
║  Duração:          ${String((duration / 1000).toFixed(1)).padStart(6)}s                            ║
╚══════════════════════════════════════════════════════════╝
`);

  if (errors.length > 0) {
    console.log("\n⚠️ Erros encontrados:");
    errors.slice(0, 5).forEach((e) => console.log(`   - ${e}`));
    if (errors.length > 5) {
      console.log(`   ... e mais ${errors.length - 5} erros`);
    }
  }

  return {
    collected: totalCollected,
    duplicates: totalDuplicates,
    enriched: enrichedJobs.length,
    saved: savedCount,
    exported: exportedCount,
    errors,
    duration,
  };
}

/**
 * Executa pipeline apenas com RSS e API (sem email)
 * Útil para testes rápidos
 */
export async function runQuickPipeline(): Promise<PipelineResult> {
  return runPipeline({
    collectEmail: false,
    collectRss: true,
    collectApi: true,
    useAI: false, // Sem IA = mais rápido e sem custo
    exportCsv: true,
  });
}

// Helper
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Permite rodar diretamente
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("🚀 Executando pipeline diretamente...\n");
  await runPipeline();
}
