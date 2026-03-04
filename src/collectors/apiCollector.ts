import type { RawJob, CollectionResult } from "../core/types.js";
import { normalizeFromApi, isValidJob } from "../core/jobNormalizer.js";
import { env } from "../config/index.js";

/**
 * Interface para resposta da API do RemoteOK
 */
interface RemoteOKJob {
  id: string;
  slug: string;
  company: string;
  position: string;
  description: string;
  location: string;
  tags: string[];
  url: string;
  date: string;
  company_logo?: string;
  salary_min?: number;
  salary_max?: number;
}

/**
 * Coleta vagas da API do RemoteOK
 * Esta é uma API pública gratuita
 */
export async function collectFromRemoteOK(): Promise<CollectionResult> {
  const startTime = Date.now();
  const jobs: RawJob[] = [];
  const errors: string[] = [];

  try {
    console.log("🌐 Coletando da API RemoteOK...");

    const response = await fetch("https://remoteok.com/api", {
      headers: {
        "User-Agent": "jobLens/1.0 (Personal Job Search Tool)",
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = (await response.json()) as RemoteOKJob[];

    // Primeiro item é metadata da API, pular
    const jobItems = data.slice(1);

    for (const item of jobItems) {
      if (!item.position || !item.url) continue;

      // Filtra por tags relevantes (React, Node, JavaScript, etc)
      const relevantTags = [
        "react",
        "node",
        "javascript",
        "typescript",
        "frontend",
        "full stack",
        "nextjs",
      ];

      const hasRelevantTag = item.tags?.some((tag) =>
        relevantTags.some((rt) => tag.toLowerCase().includes(rt)),
      );

      if (!hasRelevantTag) continue;

      const rawJob = normalizeFromApi(
        {
          title: item.position,
          company: item.company,
          description: item.description,
          link: item.url,
          location: item.location || "Remote",
          date: item.date,
          tags: item.tags,
        },
        "remoteok",
      );

      if (isValidJob(rawJob)) {
        jobs.push(rawJob);
      }
    }

    console.log(`✅ Coletadas ${jobs.length} vagas da RemoteOK`);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    errors.push(`RemoteOK API: ${errorMsg}`);
    console.error("❌ Erro ao coletar da RemoteOK:", error);
  }

  return {
    source: "api",
    jobs: jobs.slice(0, env.pipeline.maxJobsPerRun),
    errors,
    duration: Date.now() - startTime,
  };
}

/**
 * Stub para futuras integrações de API
 * Adicione novas APIs aqui conforme necessário
 */
export async function collectFromApi(): Promise<CollectionResult> {
  const startTime = Date.now();
  const allJobs: RawJob[] = [];
  const errors: string[] = [];

  // Por enquanto, apenas RemoteOK
  // Adicione mais APIs aqui no futuro
  const results = await Promise.all([
    collectFromRemoteOK(),
    // collectFromArbeitnow(),
    // collectFromGitHubJobs(), // Descontinuado
  ]);

  for (const result of results) {
    allJobs.push(...result.jobs);
    errors.push(...result.errors);
  }

  return {
    source: "api",
    jobs: allJobs,
    errors,
    duration: Date.now() - startTime,
  };
}

/**
 * Testa uma API específica
 */
export async function testApiConnection(): Promise<boolean> {
  try {
    console.log("🧪 Testando conexão com RemoteOK API...");

    const response = await fetch("https://remoteok.com/api", {
      headers: {
        "User-Agent": "jobLens/1.0",
      },
    });

    if (response.ok) {
      const data = (await response.json()) as RemoteOKJob[];
      console.log(`✅ API acessível! ${data.length - 1} vagas disponíveis`);
      return true;
    }

    console.error(`❌ API retornou ${response.status}`);
    return false;
  } catch (error) {
    console.error("❌ Erro ao conectar com API:", error);
    return false;
  }
}

// Permite rodar diretamente para teste
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("🧪 Testando coletor de API...\n");

  const connected = await testApiConnection();

  if (connected) {
    console.log("\n" + "=".repeat(50) + "\n");

    const result = await collectFromApi();
    console.log("\n📊 Resultado:");
    console.log(`  - Vagas coletadas: ${result.jobs.length}`);
    console.log(`  - Erros: ${result.errors.length}`);
    console.log(`  - Duração: ${result.duration}ms`);

    if (result.jobs.length > 0) {
      console.log("\n📋 Primeiras vagas:");
      result.jobs.slice(0, 5).forEach((job, i) => {
        console.log(`  ${i + 1}. ${job.title} @ ${job.company}`);
      });
    }
  }
}
