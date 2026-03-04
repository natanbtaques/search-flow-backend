import type { AIEnrichment, Seniority, WorkModel } from "../core/types.js";
import { detectionKeywords } from "../config/profile.config.js";

/**
 * Lista de tecnologias conhecidas para extração via regex
 * Usado como fallback quando IA não está disponível
 */
const KNOWN_TECHNOLOGIES = [
  // Frontend
  "React",
  "React.js",
  "ReactJS",
  "Next.js",
  "NextJS",
  "Vue.js",
  "Vue",
  "Angular",
  "Svelte",
  "SvelteKit",
  "Gatsby",
  "Remix",

  // Mobile
  "React Native",
  "Flutter",
  "Swift",
  "Kotlin",
  "iOS",
  "Android",

  // Backend
  "Node.js",
  "NodeJS",
  "Express",
  "Express.js",
  "NestJS",
  "Nest.js",
  "Fastify",
  "Koa",
  "Hapi",
  "Django",
  "Flask",
  "FastAPI",
  "Rails",
  "Ruby on Rails",
  "Spring Boot",
  "Spring",
  "Laravel",
  "Symfony",

  // Linguagens
  "JavaScript",
  "TypeScript",
  "Python",
  "Java",
  "Go",
  "Golang",
  "Rust",
  "Ruby",
  "PHP",
  "C#",
  "Scala",
  "Elixir",

  // Database
  "PostgreSQL",
  "Postgres",
  "MySQL",
  "MongoDB",
  "Redis",
  "Elasticsearch",
  "DynamoDB",
  "SQLite",
  "Oracle",
  "SQL Server",
  "Cassandra",
  "Firebase",
  "Supabase",

  // Cloud & DevOps
  "AWS",
  "Amazon Web Services",
  "GCP",
  "Google Cloud",
  "Azure",
  "Docker",
  "Kubernetes",
  "K8s",
  "Terraform",
  "Jenkins",
  "GitHub Actions",
  "CircleCI",
  "CI/CD",
  "Linux",

  // Outros
  "GraphQL",
  "REST",
  "RESTful",
  "Microservices",
  "Prisma",
  "Drizzle",
  "Tailwind",
  "TailwindCSS",
  "SASS",
  "SCSS",
  "Webpack",
  "Vite",
  "Jest",
  "Testing Library",
  "Cypress",
  "Playwright",
  "Storybook",
  "Figma",
  "Git",
  "Agile",
  "Scrum",
];

/**
 * Extrai tecnologias do texto usando regex
 * Fallback para quando IA não está disponível
 */
export function extractStackFromText(text: string): string[] {
  if (!text) return [];

  const found = new Set<string>();
  const textLower = text.toLowerCase();

  for (const tech of KNOWN_TECHNOLOGIES) {
    // Cria regex que busca a tecnologia como palavra completa
    const pattern = new RegExp(`\\b${escapeRegex(tech)}\\b`, "i");

    if (pattern.test(text)) {
      // Normaliza nome da tecnologia
      found.add(normalizeTechName(tech));
    }
  }

  return Array.from(found);
}

/**
 * Detecta senioridade do texto
 */
export function detectSeniority(text: string): Seniority {
  if (!text) return "unknown";

  const textLower = text.toLowerCase();

  // Verifica padrões de anos de experiência
  const yearsMatch = text.match(/(\d+)\+?\s*(?:years?|anos?)/i);
  if (yearsMatch) {
    const years = parseInt(yearsMatch[1], 10);
    if (years >= 5) return "senior";
    if (years >= 2) return "mid";
    return "junior";
  }

  // Verifica keywords de senioridade
  for (const keyword of detectionKeywords.senioritySenior) {
    if (textLower.includes(keyword.toLowerCase())) return "senior";
  }

  for (const keyword of detectionKeywords.seniorityMid) {
    if (textLower.includes(keyword.toLowerCase())) return "mid";
  }

  for (const keyword of detectionKeywords.seniorityJunior) {
    if (textLower.includes(keyword.toLowerCase())) return "junior";
  }

  return "unknown";
}

/**
 * Detecta modelo de trabalho do texto
 */
export function detectWorkModel(text: string): WorkModel {
  if (!text) return "unknown";

  const textLower = text.toLowerCase();

  // Verifica keywords (ordem importa: remote > hybrid > onsite)
  for (const keyword of detectionKeywords.remote) {
    if (textLower.includes(keyword.toLowerCase())) return "remote";
  }

  for (const keyword of detectionKeywords.hybrid) {
    if (textLower.includes(keyword.toLowerCase())) return "hybrid";
  }

  for (const keyword of detectionKeywords.onsite) {
    if (textLower.includes(keyword.toLowerCase())) return "onsite";
  }

  return "unknown";
}

/**
 * Detecta se inglês é requerido
 */
export function detectEnglishRequired(text: string): boolean {
  if (!text) return false;

  const textLower = text.toLowerCase();

  for (const keyword of detectionKeywords.englishRequired) {
    if (textLower.includes(keyword.toLowerCase())) return true;
  }

  return false;
}

/**
 * Detecta se empresa é internacional
 */
export function detectInternational(text: string): boolean {
  if (!text) return false;

  const textLower = text.toLowerCase();

  for (const keyword of detectionKeywords.international) {
    if (textLower.includes(keyword.toLowerCase())) return true;
  }

  return false;
}

/**
 * Detecta se é produto SaaS
 */
export function detectSaaS(text: string): boolean {
  if (!text) return false;

  const textLower = text.toLowerCase();

  for (const keyword of detectionKeywords.saas) {
    if (textLower.includes(keyword.toLowerCase())) return true;
  }

  return false;
}

/**
 * Extrai dados da vaga usando apenas regex (sem IA)
 * Útil como fallback ou para economizar tokens
 */
export function extractWithoutAI(
  title: string,
  description: string,
): AIEnrichment {
  const fullText = `${title} ${description}`;

  return {
    stack: extractStackFromText(fullText),
    seniority: detectSeniority(fullText),
    workModel: detectWorkModel(fullText),
    englishRequired: detectEnglishRequired(fullText),
    confidence: 0.6, // Menor confiança que IA
  };
}

// Helpers

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeTechName(tech: string): string {
  // Normaliza variações comuns
  const normalizations: Record<string, string> = {
    "react.js": "React",
    reactjs: "React",
    "next.js": "Next.js",
    nextjs: "Next.js",
    "node.js": "Node.js",
    nodejs: "Node.js",
    "vue.js": "Vue.js",
    "nest.js": "NestJS",
    nestjs: "NestJS",
    "express.js": "Express",
    postgres: "PostgreSQL",
    golang: "Go",
    k8s: "Kubernetes",
    tailwindcss: "Tailwind",
  };

  return normalizations[tech.toLowerCase()] || tech;
}

// Permite rodar diretamente para teste
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("🧪 Testando Stack Extractor...\n");

  const testDescription = `
    We are looking for a Senior React Developer to join our team.
    
    Requirements:
    - 5+ years of experience with React and TypeScript
    - Experience with Next.js and Node.js
    - Familiarity with AWS services (S3, Lambda, EC2)
    - Fluent English required for daily communication with US team
    - Docker and Kubernetes knowledge is a plus
    
    This is a fully remote position. We offer competitive salary in USD.
  `;

  console.log("📝 Texto de teste:\n", testDescription);
  console.log("\n" + "=".repeat(50) + "\n");

  const result = extractWithoutAI("Senior React Developer", testDescription);

  console.log("📊 Resultado (sem IA):");
  console.log(`  Stack: ${result.stack.join(", ")}`);
  console.log(`  Seniority: ${result.seniority}`);
  console.log(`  Work Model: ${result.workModel}`);
  console.log(`  English Required: ${result.englishRequired}`);
  console.log(`  Confidence: ${result.confidence}`);
}
