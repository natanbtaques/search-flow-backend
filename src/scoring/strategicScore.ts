import {
  strategicProfile,
  type StrategicProfile,
} from "../config/profile.config.js";
import type { WorkModel, CompanyEnrichment } from "../core/types.js";

/**
 * Inputs para cálculo de strategic score
 */
export interface StrategicScoreInput {
  workModel: WorkModel;
  isInternational: boolean;
  isSaaS: boolean;
  glassdoorRating?: number;
  englishRequired: boolean;
  companyData?: CompanyEnrichment;
}

/**
 * Resultado detalhado do strategic score
 */
export interface StrategicScoreResult {
  score: number;
  factors: {
    remote: number;
    international: number;
    saas: number;
    glassdoor: number;
  };
  details: string;
}

/**
 * Pontuação por fator estratégico
 */
const SCORE_WEIGHTS = {
  remoteWork: 25, // Trabalho remoto
  hybridWork: 10, // Híbrido vale menos
  international: 20, // Empresa internacional
  saas: 15, // Produto SaaS
  glassdoorHigh: 15, // Rating alto (>4.0)
  glassdoorMid: 8, // Rating médio (3.5-4.0)
  englishBonus: 10, // Inglês pode indicar empresa global
};

/**
 * Calcula score estratégico baseado em critérios de carreira
 */
export function calculateStrategicScore(
  input: StrategicScoreInput,
  profile: StrategicProfile = strategicProfile,
): StrategicScoreResult {
  const factors = {
    remote: 0,
    international: 0,
    saas: 0,
    glassdoor: 0,
  };

  // 1. Modelo de trabalho
  if (profile.prefersRemote) {
    if (input.workModel === "remote") {
      factors.remote = SCORE_WEIGHTS.remoteWork;
    } else if (input.workModel === "hybrid") {
      factors.remote = SCORE_WEIGHTS.hybridWork;
    }
  }

  // 2. Empresa internacional
  // Combina input direto e dados da empresa
  const isInternational =
    input.isInternational || input.companyData?.isInternational || false;

  if (profile.prefersInternational && isInternational) {
    factors.international = SCORE_WEIGHTS.international;
  }

  // Inglês requerido pode indicar ambiente internacional
  if (profile.prefersInternational && input.englishRequired) {
    factors.international += SCORE_WEIGHTS.englishBonus;
  }

  // 3. Produto SaaS
  const isSaaS = input.isSaaS || input.companyData?.isSaaS || false;

  if (profile.prefersSaaS && isSaaS) {
    factors.saas = SCORE_WEIGHTS.saas;
  }

  // 4. Glassdoor rating
  const rating = input.glassdoorRating || input.companyData?.glassdoorRating;

  if (rating) {
    if (rating >= profile.minGlassdoorRating) {
      factors.glassdoor = SCORE_WEIGHTS.glassdoorHigh;
    } else if (rating >= 3.5) {
      factors.glassdoor = SCORE_WEIGHTS.glassdoorMid;
    }
  }

  // Score total (0-100)
  const rawScore =
    factors.remote + factors.international + factors.saas + factors.glassdoor;
  const score = Math.min(100, rawScore);

  // Detalhes legíveis
  const details = generateStrategicDetails(input, factors, score);

  return {
    score,
    factors,
    details,
  };
}

/**
 * Versão simplificada que retorna apenas o score
 */
export function getStrategicFitScore(input: StrategicScoreInput): number {
  return calculateStrategicScore(input).score;
}

/**
 * Gera descrição legível dos fatores
 */
function generateStrategicDetails(
  input: StrategicScoreInput,
  factors: StrategicScoreResult["factors"],
  score: number,
): string {
  const parts: string[] = [];

  // Modelo de trabalho
  const workModelLabels: Record<WorkModel, string> = {
    remote: "🏠 Remoto",
    hybrid: "🔄 Híbrido",
    onsite: "🏢 Presencial",
    unknown: "❓ Não informado",
  };
  parts.push(
    `Modelo: ${workModelLabels[input.workModel]} (+${factors.remote})`,
  );

  // Internacional
  const intlStatus = factors.international > 0 ? "✅" : "❌";
  parts.push(`Internacional: ${intlStatus} (+${factors.international})`);

  // SaaS
  const saasStatus = factors.saas > 0 ? "✅" : "❌";
  parts.push(`SaaS/Produto: ${saasStatus} (+${factors.saas})`);

  // Glassdoor
  const rating = input.glassdoorRating || input.companyData?.glassdoorRating;
  if (rating) {
    const stars = "⭐".repeat(Math.round(rating));
    parts.push(
      `Glassdoor: ${stars} ${rating.toFixed(1)} (+${factors.glassdoor})`,
    );
  } else {
    parts.push(`Glassdoor: Sem dados`);
  }

  // Classificação
  let classification: string;
  if (score >= 70) classification = "🎯 Alinhado com objetivos";
  else if (score >= 50) classification = "👍 Parcialmente alinhado";
  else if (score >= 30) classification = "🤔 Pouco alinhado";
  else classification = "😐 Não alinhado";

  parts.push(`\n${classification} (${score}/100)`);

  return parts.join("\n");
}

// Permite rodar diretamente para teste
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("🧪 Testando Strategic Score...\n");

  const testCases = [
    {
      name: "Empresa ideal",
      input: {
        workModel: "remote" as WorkModel,
        isInternational: true,
        isSaaS: true,
        glassdoorRating: 4.5,
        englishRequired: true,
      },
    },
    {
      name: "Startup BR remota",
      input: {
        workModel: "remote" as WorkModel,
        isInternational: false,
        isSaaS: true,
        glassdoorRating: 4.0,
        englishRequired: false,
      },
    },
    {
      name: "Consultoria híbrida",
      input: {
        workModel: "hybrid" as WorkModel,
        isInternational: true,
        isSaaS: false,
        glassdoorRating: 3.8,
        englishRequired: true,
      },
    },
    {
      name: "Empresa presencial",
      input: {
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
    console.log("-".repeat(40));

    const result = calculateStrategicScore(testCase.input);
    console.log(result.details);
  }
}
