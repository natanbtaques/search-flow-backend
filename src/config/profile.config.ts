/**
 * Perfil técnico pessoal para cálculo de scores
 * Ajuste conforme suas preferências e experiência
 */

export interface TechProfile {
  /** Tecnologias principais que você domina e prefere */
  preferred: string[];
  /** Tecnologias que você conhece e agregam valor */
  bonus: string[];
  /** Tecnologias que você não quer trabalhar */
  avoid: string[];
}

export interface StrategicProfile {
  /** Prefere trabalho remoto */
  prefersRemote: boolean;
  /** Prefere empresas internacionais */
  prefersInternational: boolean;
  /** Prefere produtos SaaS */
  prefersSaaS: boolean;
  /** Rating mínimo no Glassdoor */
  minGlassdoorRating: number;
}

export interface WeightConfig {
  /** Peso do tech score no cálculo final */
  techWeight: number;
  /** Peso do strategic score no cálculo final */
  strategicWeight: number;
}

export const techProfile: TechProfile = {
  preferred: [
    "React",
    "Next.js",
    "Node.js",
    "Nest.js",
    "TypeScript",
    "JavaScript",
  ],
  bonus: [
    "React Native",
    "Docker",
    "AWS",
    "PostgreSQL",
    "MongoDB",
    "GraphQL",
    "Tailwind",
    "Prisma",
    "Redis",
    "Kubernetes",
  ],
  avoid: [
    "Java",
    "Spring Boot",
    "PHP",
    "Laravel",
    "C#",
    ".NET",
    "Angular",
    "Vue.js", // Remova se você gosta de Vue
  ],
};

export const strategicProfile: StrategicProfile = {
  prefersRemote: true,
  prefersInternational: true,
  prefersSaaS: true,
  minGlassdoorRating: 4.0,
};

export const weightConfig: WeightConfig = {
  techWeight: 0.6,
  strategicWeight: 0.4,
};

// Keywords para detecção de características
export const detectionKeywords = {
  remote: [
    "remoto",
    "remote",
    "home office",
    "trabalho remoto",
    "anywhere",
    "distributed",
    "100% remoto",
    "fully remote",
  ],
  hybrid: [
    "híbrido",
    "hybrid",
    "presencial parcial",
    "alguns dias",
    "flexível",
  ],
  onsite: [
    "presencial",
    "on-site",
    "onsite",
    "escritório",
    "office",
    "in-person",
  ],
  international: [
    "internacional",
    "international",
    "global",
    "worldwide",
    "us company",
    "european",
    "usd",
    "dollar",
    "dólar",
  ],
  saas: [
    "saas",
    "software as a service",
    "produto",
    "product",
    "plataforma",
    "platform",
    "b2b",
    "b2c",
  ],
  englishRequired: [
    "inglês fluente",
    "inglês avançado",
    "fluent english",
    "advanced english",
    "english required",
    "bilingual",
    "bilíngue",
  ],
  seniorityJunior: [
    "junior",
    "júnior",
    "jr",
    "entry level",
    "trainee",
    "estágio",
    "intern",
  ],
  seniorityMid: ["pleno", "mid", "mid-level", "intermediário", "intermediate"],
  senioritySenior: [
    "senior",
    "sênior",
    "sr",
    "lead",
    "principal",
    "staff",
    "especialista",
  ],
};
