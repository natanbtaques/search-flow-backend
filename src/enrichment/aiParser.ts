import OpenAI from "openai";
import { env } from "../config/index.js";
import type {
  RawJob,
  AIEnrichment,
  Seniority,
  WorkModel,
} from "../core/types.js";

// Cliente OpenAI
const openai = new OpenAI({
  apiKey: env.openai.apiKey,
});

/**
 * Schema JSON esperado da resposta da IA
 */
interface AIExtractionResponse {
  technologies: string[];
  seniority: "junior" | "mid" | "senior" | "unknown";
  work_model: "remote" | "hybrid" | "onsite" | "unknown";
  english_required: boolean;
  summary: string;
  confidence: number;
}

/**
 * Prompt do sistema para extração de dados
 */
const SYSTEM_PROMPT = `You are a job posting analyzer. Extract structured information from job descriptions.

Always respond with valid JSON in this exact format:
{
  "technologies": ["list", "of", "technologies"],
  "seniority": "junior" | "mid" | "senior" | "unknown",
  "work_model": "remote" | "hybrid" | "onsite" | "unknown",
  "english_required": true | false,
  "summary": "Brief 1-2 sentence summary of the role",
  "confidence": 0.0 to 1.0
}

Guidelines:
- technologies: List specific technologies, frameworks, and tools mentioned (React, Node.js, AWS, etc.)
- seniority: Determine from years of experience or explicit mentions
  - junior: 0-2 years, entry-level, trainee
  - mid: 2-5 years, pleno, intermediate
  - senior: 5+ years, lead, principal, staff
- work_model: Look for remote/hybrid/onsite mentions
- english_required: True if fluent/advanced English is explicitly required
- confidence: Your confidence in the extraction accuracy

Be precise and only extract information explicitly stated or strongly implied.`;

/**
 * Enriquece uma vaga usando IA
 */
export async function enrichWithAI(job: RawJob): Promise<AIEnrichment> {
  // Se não houver descrição, retorna valores padrão
  if (!job.description || job.description.length < 50) {
    return createDefaultEnrichment();
  }

  try {
    const userPrompt = `Analyze this job posting:

Title: ${job.title}
Company: ${job.company}
${job.location ? `Location: ${job.location}` : ""}

Description:
${job.description.substring(0, 3000)}`;

    const response = await openai.chat.completions.create({
      model: env.openai.model || "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.1, // Baixa temperatura para consistência
      max_tokens: 500,
    });

    const content = response.choices[0]?.message?.content;

    if (!content) {
      console.warn(`⚠️ IA não retornou conteúdo para: ${job.title}`);
      return createDefaultEnrichment();
    }

    const parsed = JSON.parse(content) as AIExtractionResponse;

    return {
      stack: parsed.technologies || [],
      seniority: validateSeniority(parsed.seniority),
      workModel: validateWorkModel(parsed.work_model),
      englishRequired: Boolean(parsed.english_required),
      summary: parsed.summary || undefined,
      confidence: parsed.confidence || 0.5,
    };
  } catch (error) {
    console.error(`❌ Erro na IA para "${job.title}":`, error);
    return createDefaultEnrichment();
  }
}

/**
 * Enriquece múltiplas vagas em batch
 * Usa rate limiting para não exceder limites da API
 */
export async function enrichBatchWithAI(
  jobs: RawJob[],
  options: {
    delayMs?: number;
    onProgress?: (current: number, total: number) => void;
  } = {},
): Promise<Map<string, AIEnrichment>> {
  const { delayMs = 200, onProgress } = options;
  const results = new Map<string, AIEnrichment>();

  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];

    if (onProgress) {
      onProgress(i + 1, jobs.length);
    }

    const enrichment = await enrichWithAI(job);
    results.set(job.link, enrichment);

    // Rate limiting entre chamadas
    if (i < jobs.length - 1 && delayMs > 0) {
      await sleep(delayMs);
    }
  }

  return results;
}

/**
 * Testa conexão com a API OpenAI
 */
export async function testOpenAIConnection(): Promise<boolean> {
  try {
    console.log("🧠 Testando conexão com OpenAI...");

    const response = await openai.chat.completions.create({
      model: env.openai.model || "gpt-4o-mini",
      messages: [{ role: "user", content: "Say 'OK' if you can hear me." }],
      max_tokens: 10,
    });

    const content = response.choices[0]?.message?.content;
    console.log(`✅ OpenAI respondeu: ${content}`);
    return true;
  } catch (error) {
    console.error("❌ Erro ao conectar com OpenAI:", error);
    return false;
  }
}

// Helpers

function createDefaultEnrichment(): AIEnrichment {
  return {
    stack: [],
    seniority: "unknown",
    workModel: "unknown",
    englishRequired: false,
    confidence: 0,
  };
}

function validateSeniority(value: string | undefined): Seniority {
  const valid: Seniority[] = ["junior", "mid", "senior", "unknown"];
  return valid.includes(value as Seniority) ? (value as Seniority) : "unknown";
}

function validateWorkModel(value: string | undefined): WorkModel {
  const valid: WorkModel[] = ["remote", "hybrid", "onsite", "unknown"];
  return valid.includes(value as WorkModel) ? (value as WorkModel) : "unknown";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Permite rodar diretamente para teste
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("🧪 Testando AI Parser...\n");

  const connected = await testOpenAIConnection();

  if (connected) {
    console.log("\n" + "=".repeat(50) + "\n");

    // Testa com uma vaga de exemplo
    const testJob: RawJob = {
      source: "rss",
      title: "Senior React Developer",
      company: "TechCorp",
      description: `
        We are looking for a Senior React Developer to join our team.
        
        Requirements:
        - 5+ years of experience with React and TypeScript
        - Experience with Next.js and Node.js
        - Familiarity with AWS services (S3, Lambda, EC2)
        - Fluent English required for daily communication with US team
        - Docker and Kubernetes knowledge is a plus
        
        This is a fully remote position. We offer competitive salary in USD.
      `,
      link: "https://example.com/job/123",
    };

    console.log("📝 Analisando vaga de teste...\n");
    const result = await enrichWithAI(testJob);

    console.log("📊 Resultado:");
    console.log(`  Stack: ${result.stack.join(", ")}`);
    console.log(`  Seniority: ${result.seniority}`);
    console.log(`  Work Model: ${result.workModel}`);
    console.log(`  English Required: ${result.englishRequired}`);
    console.log(`  Confidence: ${result.confidence}`);
    if (result.summary) {
      console.log(`  Summary: ${result.summary}`);
    }
  }
}
