import { techProfile, type TechProfile } from "../config/profile.config.js";

/**
 * Resultado detalhado do cálculo de tech score
 */
export interface TechScoreResult {
  score: number;
  matchedPreferred: string[];
  matchedBonus: string[];
  matchedAvoid: string[];
  details: string;
}

/**
 * Calcula score de compatibilidade técnica
 *
 * Fórmula:
 * - Base: 0 pontos
 * - Cada tech preferida encontrada: +15 pontos (até 60 pontos)
 * - Cada tech bônus encontrada: +5 pontos (até 30 pontos)
 * - Cada tech evitada encontrada: -10 pontos
 * - Mínimo: 0, Máximo: 100
 */
export function calculateTechScore(
  stack: string[],
  profile: TechProfile = techProfile,
): TechScoreResult {
  // Normaliza para comparação case-insensitive
  const normalizedStack = stack.map((s) => s.toLowerCase());

  // Encontra matches
  const matchedPreferred = profile.preferred.filter((tech) =>
    normalizedStack.some(
      (s) => s.includes(tech.toLowerCase()) || tech.toLowerCase().includes(s),
    ),
  );

  const matchedBonus = profile.bonus.filter((tech) =>
    normalizedStack.some(
      (s) => s.includes(tech.toLowerCase()) || tech.toLowerCase().includes(s),
    ),
  );

  const matchedAvoid = profile.avoid.filter((tech) =>
    normalizedStack.some(
      (s) => s.includes(tech.toLowerCase()) || tech.toLowerCase().includes(s),
    ),
  );

  // Calcula pontuação
  const preferredPoints = Math.min(matchedPreferred.length * 15, 60);
  const bonusPoints = Math.min(matchedBonus.length * 5, 30);
  const avoidPenalty = matchedAvoid.length * 10;

  // Score final (0-100)
  const rawScore = preferredPoints + bonusPoints - avoidPenalty;
  const score = Math.max(0, Math.min(100, rawScore));

  // Gera detalhes legíveis
  const details = generateScoreDetails(
    matchedPreferred,
    matchedBonus,
    matchedAvoid,
    score,
  );

  return {
    score,
    matchedPreferred,
    matchedBonus,
    matchedAvoid,
    details,
  };
}

/**
 * Versão simplificada que retorna apenas o score numérico
 */
export function getTechFitScore(stack: string[]): number {
  return calculateTechScore(stack).score;
}

/**
 * Verifica se uma vaga tem stack compatível (score mínimo)
 */
export function isStackCompatible(
  stack: string[],
  minScore: number = 30,
): boolean {
  return getTechFitScore(stack) >= minScore;
}

/**
 * Gera descrição legível do score
 */
function generateScoreDetails(
  preferred: string[],
  bonus: string[],
  avoid: string[],
  score: number,
): string {
  const parts: string[] = [];

  if (preferred.length > 0) {
    parts.push(`✅ Preferidas: ${preferred.join(", ")}`);
  }

  if (bonus.length > 0) {
    parts.push(`➕ Bônus: ${bonus.join(", ")}`);
  }

  if (avoid.length > 0) {
    parts.push(`⚠️ Evitar: ${avoid.join(", ")}`);
  }

  // Classificação
  let classification: string;
  if (score >= 80) classification = "🔥 Excelente match";
  else if (score >= 60) classification = "👍 Bom match";
  else if (score >= 40) classification = "🤔 Match moderado";
  else if (score >= 20) classification = "😐 Match baixo";
  else classification = "❌ Sem match";

  parts.push(`\n${classification} (${score}/100)`);

  return parts.join("\n");
}

// Permite rodar diretamente para teste
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("🧪 Testando Tech Score...\n");

  const testCases = [
    {
      name: "Vaga ideal",
      stack: ["React", "Next.js", "Node.js", "TypeScript", "AWS", "Docker"],
    },
    {
      name: "Vaga boa",
      stack: ["React", "JavaScript", "MongoDB"],
    },
    {
      name: "Vaga Java (evitar)",
      stack: ["Java", "Spring Boot", "Oracle"],
    },
    {
      name: "Vaga mista",
      stack: ["React", "Java", "PostgreSQL", "Docker"],
    },
    {
      name: "Vaga sem match",
      stack: ["PHP", "Laravel", "MySQL"],
    },
  ];

  for (const testCase of testCases) {
    console.log(`\n📋 ${testCase.name}`);
    console.log(`   Stack: ${testCase.stack.join(", ")}`);
    console.log("-".repeat(40));

    const result = calculateTechScore(testCase.stack);
    console.log(result.details);
  }
}
