import { createObjectCsvWriter } from "csv-writer";
import { existsSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import type { EnrichedJob } from "../core/types.js";

/**
 * Configuração das colunas do CSV
 */
const CSV_HEADERS = [
  { id: "priorityScore", title: "Priority" },
  { id: "title", title: "Título" },
  { id: "company", title: "Empresa" },
  { id: "techFitScore", title: "Tech Score" },
  { id: "strategicFitScore", title: "Strategic Score" },
  { id: "stack", title: "Stack" },
  { id: "seniority", title: "Senioridade" },
  { id: "workModel", title: "Modelo" },
  { id: "englishRequired", title: "Inglês" },
  { id: "glassdoorRating", title: "Glassdoor" },
  { id: "status", title: "Status" },
  { id: "source", title: "Fonte" },
  { id: "link", title: "Link" },
  { id: "location", title: "Localização" },
  { id: "createdAt", title: "Adicionado em" },
];

/**
 * Exporta vagas para arquivo CSV
 */
export async function exportToCsv(
  jobs: EnrichedJob[],
  outputPath?: string,
): Promise<{ path: string; count: number }> {
  // Define caminho padrão se não fornecido
  const timestamp = new Date().toISOString().split("T")[0];
  const filePath = outputPath || `./data/exports/jobs_${timestamp}.csv`;

  // Garante que diretório existe
  const dir = dirname(filePath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  // Transforma dados para formato CSV
  const records = jobs.map((job) => ({
    priorityScore: job.priorityScore.toFixed(1),
    title: job.title,
    company: job.company,
    techFitScore: job.techFitScore,
    strategicFitScore: job.strategicFitScore,
    stack: job.stack.join(", "),
    seniority: translateSeniority(job.seniority),
    workModel: translateWorkModel(job.workModel),
    englishRequired: job.englishRequired ? "Sim" : "Não",
    glassdoorRating: job.companyData?.glassdoorRating?.toFixed(1) || "-",
    status: translateStatus(job.status),
    source: translateSource(job.source),
    link: job.link,
    location: job.location || "-",
    createdAt: job.createdAt.toLocaleDateString("pt-BR"),
  }));

  // Cria writer e escreve arquivo
  const csvWriter = createObjectCsvWriter({
    path: filePath,
    header: CSV_HEADERS,
    encoding: "utf-8",
  });

  await csvWriter.writeRecords(records);

  console.log(`📄 CSV exportado: ${filePath} (${records.length} vagas)`);

  return {
    path: filePath,
    count: records.length,
  };
}

/**
 * Exporta vagas para string CSV (útil para clipboard)
 */
export function exportToCsvString(jobs: EnrichedJob[]): string {
  // Header
  const header = CSV_HEADERS.map((h) => h.title).join(",");

  // Rows
  const rows = jobs.map((job) => {
    return [
      job.priorityScore.toFixed(1),
      escapeCSV(job.title),
      escapeCSV(job.company),
      job.techFitScore,
      job.strategicFitScore,
      escapeCSV(job.stack.join("; ")),
      translateSeniority(job.seniority),
      translateWorkModel(job.workModel),
      job.englishRequired ? "Sim" : "Não",
      job.companyData?.glassdoorRating?.toFixed(1) || "",
      translateStatus(job.status),
      translateSource(job.source),
      job.link,
      escapeCSV(job.location || ""),
      job.createdAt.toLocaleDateString("pt-BR"),
    ].join(",");
  });

  return [header, ...rows].join("\n");
}

// Helpers de tradução

function translateSeniority(seniority: string): string {
  const map: Record<string, string> = {
    junior: "Júnior",
    mid: "Pleno",
    senior: "Sênior",
    unknown: "-",
  };
  return map[seniority] || seniority;
}

function translateWorkModel(workModel: string): string {
  const map: Record<string, string> = {
    remote: "Remoto",
    hybrid: "Híbrido",
    onsite: "Presencial",
    unknown: "-",
  };
  return map[workModel] || workModel;
}

function translateStatus(status: string): string {
  const map: Record<string, string> = {
    new: "Nova",
    interested: "Interessado",
    applied: "Aplicado",
    interviewing: "Entrevista",
    rejected: "Rejeitado",
    offer: "Proposta",
    archived: "Arquivado",
  };
  return map[status] || status;
}

function translateSource(source: string): string {
  const map: Record<string, string> = {
    email: "Email",
    rss: "RSS",
    api: "API",
  };
  return map[source] || source;
}

function escapeCSV(value: string): string {
  if (!value) return "";
  // Escapa aspas e envolve em aspas se contém vírgula ou quebra de linha
  if (value.includes(",") || value.includes("\n") || value.includes('"')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

// Permite rodar diretamente para teste
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("🧪 Testando CSV Exporter...\n");

  // Dados de teste
  const testJobs: EnrichedJob[] = [
    {
      id: "test1",
      source: "rss",
      title: "Senior React Developer",
      company: "TechCorp",
      description: "Test description",
      link: "https://example.com/job/1",
      stack: ["React", "TypeScript", "Node.js"],
      seniority: "senior",
      workModel: "remote",
      englishRequired: true,
      techFitScore: 85,
      strategicFitScore: 70,
      priorityScore: 79,
      status: "new",
      companyData: {
        glassdoorRating: 4.5,
        isSaaS: true,
        isInternational: true,
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: "test2",
      source: "email",
      title: "Frontend Developer",
      company: "Startup XYZ",
      link: "https://example.com/job/2",
      stack: ["React", "JavaScript"],
      seniority: "mid",
      workModel: "hybrid",
      englishRequired: false,
      techFitScore: 60,
      strategicFitScore: 45,
      priorityScore: 54,
      status: "interested",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];

  // Testa exportação para arquivo
  const result = await exportToCsv(testJobs, "./data/exports/test_export.csv");
  console.log(`\n✅ Exportado para: ${result.path}`);

  // Testa exportação para string
  console.log("\n📋 CSV String (primeiras linhas):");
  console.log(exportToCsvString(testJobs).split("\n").slice(0, 3).join("\n"));
}
