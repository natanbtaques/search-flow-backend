import Parser from "rss-parser";
import { env } from "../config/index.js";
import type { RawJob, CollectionResult } from "../core/types.js";
import {
  normalizeFromRss,
  isValidJob,
  cleanText,
} from "../core/jobNormalizer.js";

// Tipo customizado para itens do feed
type CustomItem = {
  title?: string;
  link?: string;
  content?: string;
  contentSnippet?: string;
  pubDate?: string;
  creator?: string;
  "dc:creator"?: string;
  company?: string;
};

const parser = new Parser<Record<string, unknown>, CustomItem>({
  timeout: 10000,
  headers: {
    "User-Agent": "Mozilla/5.0 (compatible; jobLens/1.0)",
    Accept: "application/rss+xml, application/xml, text/xml",
  },
  customFields: {
    item: ["company", "dc:creator"],
  },
});

/**
 * Configuração de feeds RSS conhecidos
 */
export const defaultRssFeeds = {
  // Indeed Brasil - suporta RSS por query
  indeed: (query: string, location = "remoto") =>
    `https://br.indeed.com/rss?q=${encodeURIComponent(query)}&l=${encodeURIComponent(location)}`,

  // RemoteOK - API pública que também tem RSS
  remoteOK: "https://remoteok.com/remote-dev-jobs.rss",

  // Stack Overflow Jobs (pode estar descontinuado)
  stackoverflow: (query: string) =>
    `https://stackoverflow.com/jobs/feed?q=${encodeURIComponent(query)}`,
};

/**
 * Gera feeds do Indeed para diferentes queries
 */
export function generateIndeedFeeds(): string[] {
  const queries = [
    "react developer",
    "react native",
    "node.js",
    "frontend developer",
    "full stack javascript",
    "desenvolvedor react",
    "desenvolvedor frontend",
  ];

  return queries.map((q) => defaultRssFeeds.indeed(q, "remoto"));
}

/**
 * Coleta vagas de um único feed RSS
 */
async function collectFromSingleFeed(
  feedUrl: string,
): Promise<{ jobs: RawJob[]; error?: string }> {
  const jobs: RawJob[] = [];

  try {
    console.log(`  📡 Coletando: ${feedUrl.substring(0, 60)}...`);

    const feed = await parser.parseURL(feedUrl);

    for (const item of feed.items) {
      if (!item.title || !item.link) continue;

      const rawJob = normalizeFromRss({
        title: item.title,
        link: item.link,
        content: item.content,
        contentSnippet: item.contentSnippet,
        pubDate: item.pubDate,
        creator: item.creator || item["dc:creator"] || item.company,
      });

      if (isValidJob(rawJob)) {
        jobs.push(rawJob);
      }
    }

    return { jobs };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    return { jobs: [], error: `Feed ${feedUrl}: ${errorMsg}` };
  }
}

/**
 * Coleta vagas de múltiplos feeds RSS
 */
export async function collectFromRss(): Promise<CollectionResult> {
  const startTime = Date.now();
  const allJobs: RawJob[] = [];
  const errors: string[] = [];

  // Usa feeds configurados ou padrão
  const feeds =
    env.rssFeeds.length > 0 ? env.rssFeeds : generateIndeedFeeds().slice(0, 3);

  console.log(`📰 Coletando de ${feeds.length} feeds RSS...`);

  // Processa feeds em paralelo (com limite)
  const batchSize = 3;
  for (let i = 0; i < feeds.length; i += batchSize) {
    const batch = feeds.slice(i, i + batchSize);

    const results = await Promise.all(
      batch.map((feedUrl) => collectFromSingleFeed(feedUrl)),
    );

    for (const result of results) {
      allJobs.push(...result.jobs);
      if (result.error) {
        errors.push(result.error);
      }
    }
  }

  // Remove duplicatas pelo link
  const uniqueJobs = deduplicateByLink(allJobs);

  console.log(`✅ Coletadas ${uniqueJobs.length} vagas únicas de RSS`);

  return {
    source: "rss",
    jobs: uniqueJobs.slice(0, env.pipeline.maxJobsPerRun),
    errors,
    duration: Date.now() - startTime,
  };
}

/**
 * Remove vagas duplicadas por link
 */
function deduplicateByLink(jobs: RawJob[]): RawJob[] {
  const seen = new Set<string>();
  return jobs.filter((job) => {
    if (seen.has(job.link)) return false;
    seen.add(job.link);
    return true;
  });
}

/**
 * Testa um único feed RSS
 */
export async function testRssFeed(feedUrl: string): Promise<void> {
  console.log(`🧪 Testando feed: ${feedUrl}`);

  try {
    const feed = await parser.parseURL(feedUrl);
    console.log(`✅ Feed válido: ${feed.title || "Sem título"}`);
    console.log(`📊 Total de itens: ${feed.items.length}`);

    if (feed.items.length > 0) {
      console.log("\n📋 Primeiros itens:");
      feed.items.slice(0, 3).forEach((item, i) => {
        console.log(`  ${i + 1}. ${item.title}`);
        console.log(`     Link: ${item.link}`);
      });
    }
  } catch (error) {
    console.error("❌ Erro ao acessar feed:", error);
  }
}

// Permite rodar diretamente para teste
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("🧪 Testando coletor RSS...\n");

  // Testa feed do Indeed
  const testFeed = defaultRssFeeds.indeed("react", "remoto");
  await testRssFeed(testFeed);

  console.log("\n" + "=".repeat(50) + "\n");

  // Coleta de todos os feeds
  const result = await collectFromRss();
  console.log("\n📊 Resultado final:");
  console.log(`  - Vagas coletadas: ${result.jobs.length}`);
  console.log(`  - Erros: ${result.errors.length}`);
  console.log(`  - Duração: ${result.duration}ms`);

  if (result.jobs.length > 0) {
    console.log("\n📋 Primeiras vagas processadas:");
    result.jobs.slice(0, 5).forEach((job, i) => {
      console.log(`  ${i + 1}. ${job.title} @ ${job.company}`);
    });
  }

  if (result.errors.length > 0) {
    console.log("\n⚠️ Erros encontrados:");
    result.errors.forEach((err) => console.log(`  - ${err}`));
  }
}
