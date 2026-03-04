import { weightConfig, type WeightConfig } from "../config/profile.config.js";
import { calculateTechScore, type TechScoreResult } from "./techScore.js";
import {
  calculateStrategicScore,
  type StrategicScoreInput,
  type StrategicScoreResult,
} from "./strategicScore.js";
import type { JobScores, WorkModel, CompanyEnrichment } from "../core/types.js";

/**
 * Input completo para cálculo de prioridade
 */
export interface PriorityScoreInput {
  // Para tech score
  stack: string[];

  // Para strategic score
  workModel: WorkModel;
  isInternational: boolean;
  isSaaS: boolean;
  glassdoorRating?: number;
  englishRequired: boolean;
  companyData?: CompanyEnrichment;
}

/**
 * Resultado completo do cálculo de prioridade
 */
export interface PriorityScoreResult {
  scores: JobScores;
  techDetails: TechScoreResult;
  strategicDetails: StrategicScoreResult;
  summary: string;
}

/**
 * Calcula score de prioridade combinando tech e strategic
 *
 * Fórmula: priority = techFit * techWeight + strategicFit * strategicWeight
 *
 * Com pesos padrão (0.6 / 0.4):
 * - Tech tem maior peso pois é criterio eliminatório
 * - Strategic complementa com fatores de carreira
 */
export function calculatePriorityScore(
  input: PriorityScoreInput,
  weights: WeightConfig = weightConfig,
): PriorityScoreResult {
  // Calcula tech score
  const techDetails = calculateTechScore(input.stack);

  // Calcula strategic score
  const strategicInput: StrategicScoreInput = {
    workModel: input.workModel,
    isInternational: input.isInternational,
    isSaaS: input.isSaaS,
    glassdoorRating: input.glassdoorRating,
    englishRequired: input.englishRequired,
    companyData: input.companyData,
  };
  const strategicDetails = calculateStrategicScore(strategicInput);

  // Calcula prioridade ponderada
  const priorityScore =
    techDetails.score * weights.techWeight +
    strategicDetails.score * weights.strategicWeight;

  // Arredonda para 2 casas decimais
  const roundedPriority = Math.round(priorityScore * 100) / 100;

  const scores: JobScores = {
    techFitScore: techDetails.score,
    strategicFitScore: strategicDetails.score,
    priorityScore: roundedPriority,
  };

  // Gera resumo
  const summary = generatePrioritySummary(scores);

  return {
    scores,
    techDetails,
    strategicDetails,
    summary,
  };
}

/**
 * Versão simplificada que retorna apenas os scores
 */
export function getJobScores(input: PriorityScoreInput): JobScores {
  return calculatePriorityScore(input).scores;
}

/**
 * Classifica prioridade em categorias
 */
export function getPriorityTier(
  priorityScore: number,
): "high" | "medium" | "low" {
  if (priorityScore >= 70) return "high";
  if (priorityScore >= 40) return "medium";
  return "low";
}

/**
 * Ordena vagas por prioridade
 */
export function sortByPriority<T extends { priorityScore: number }>(
  jobs: T[],
): T[] {
  return [...jobs].sort((a, b) => b.priorityScore - a.priorityScore);
}

/**
 * Gera resumo legível da prioridade
 */
function generatePrioritySummary(scores: JobScores): string {
  const tier = getPriorityTier(scores.priorityScore);

  const tierLabels = {
    high: "🔥 Alta Prioridade - Aplicar com urgência!",
    medium: "👍 Média Prioridade - Vale considerar",
    low: "📋 Baixa Prioridade - Avaliar se vale",
  };

  return `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${tierLabels[tier]}

Tech Fit:      ${"█".repeat(Math.round(scores.techFitScore / 10))}${"░".repeat(10 - Math.round(scores.techFitScore / 10))} ${scores.techFitScore}/100
Strategic Fit: ${"█".repeat(Math.round(scores.strategicFitScore / 10))}${"░".repeat(10 - Math.round(scores.strategicFitScore / 10))} ${scores.strategicFitScore}/100
─────────────────────────────────
Priority:      ${scores.priorityScore.toFixed(1)}/100
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim();
}

// Permite rodar diretamente para teste
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("🧪 Testando Priority Score...\n");

  const testCases = [
    {
      name: "Vaga dos sonhos",
      input: {
        stack: ["React", "Next.js", "Node.js", "TypeScript", "AWS"],
        workModel: "remote" as WorkModel,
        isInternational: true,
        isSaaS: true,
        glassdoorRating: 4.5,
        englishRequired: true,
      },
    },
    {
      name: "Boa oportunidade",
      input: {
        stack: ["React", "JavaScript", "MongoDB"],
        workModel: "remote" as WorkModel,
        isInternational: false,
        isSaaS: true,
        glassdoorRating: 4.0,
        englishRequired: false,
      },
    },
    {
      name: "Mista (tech bom, estratégia ruim)",
      input: {
        stack: ["React", "Next.js", "TypeScript", "Docker"],
        workModel: "onsite" as WorkModel,
        isInternational: false,
        isSaaS: false,
        glassdoorRating: 3.2,
        englishRequired: false,
      },
    },
    {
      name: "Evitar",
      input: {
        stack: ["Java", "Spring Boot", "Oracle"],
        workModel: "onsite" as WorkModel,
        isInternational: false,
        isSaaS: false,
        glassdoorRating: undefined,
        englishRequired: false,
      },
    },
  ];

  for (const testCase of testCases) {
    console.log(`\n📋 ${testCase.name}`);
    console.log("=".repeat(50));

    const result = calculatePriorityScore(testCase.input);
    console.log(result.summary);

    console.log("\n📊 Tech Details:");
    console.log(result.techDetails.details);

    console.log("\n🎯 Strategic Details:");
    console.log(result.strategicDetails.details);
  }
}
