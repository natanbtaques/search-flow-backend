/**
 * Tipos principais do sistema Job Intelligence
 */

/** Fontes de coleta de vagas */
export type JobSource = "email" | "rss" | "api";

/** Modelo de trabalho */
export type WorkModel = "remote" | "hybrid" | "onsite" | "unknown";

/** Nível de senioridade */
export type Seniority = "junior" | "mid" | "senior" | "unknown";

/** Status da candidatura */
export type JobStatus =
  | "new"
  | "interested"
  | "applied"
  | "interviewing"
  | "rejected"
  | "offer"
  | "archived";

/**
 * Vaga bruta coletada de qualquer fonte
 */
export interface RawJob {
  /** Fonte de onde foi coletada */
  source: JobSource;
  /** Título da vaga */
  title: string;
  /** Nome da empresa */
  company: string;
  /** Descrição completa (pode ser HTML) */
  description?: string;
  /** Link original da vaga */
  link: string;
  /** Localização mencionada */
  location?: string;
  /** Data de publicação */
  publishedAt?: Date;
  /** Dados brutos originais (para debug) */
  rawData?: unknown;
}

/**
 * Dados extraídos pela IA
 */
export interface AIEnrichment {
  /** Stack tecnológica identificada */
  stack: string[];
  /** Senioridade detectada */
  seniority: Seniority;
  /** Modelo de trabalho */
  workModel: WorkModel;
  /** Requer inglês? */
  englishRequired: boolean;
  /** Resumo gerado pela IA */
  summary?: string;
  /** Confiança da extração (0-1) */
  confidence?: number;
}

/**
 * Dados de enriquecimento da empresa
 */
export interface CompanyEnrichment {
  /** Rating no Glassdoor */
  glassdoorRating?: number;
  /** Tipo de empresa */
  companyType?: "startup" | "scaleup" | "enterprise" | "consulting" | "agency";
  /** É internacional? */
  isInternational?: boolean;
  /** É produto SaaS? */
  isSaaS?: boolean;
  /** Número aproximado de funcionários */
  employeeCount?: string;
}

/**
 * Scores calculados
 */
export interface JobScores {
  /** Score de compatibilidade técnica (0-100) */
  techFitScore: number;
  /** Score estratégico (0-100) */
  strategicFitScore: number;
  /** Score de prioridade final (0-100) */
  priorityScore: number;
}

/**
 * Vaga completamente enriquecida e pontuada
 */
export interface EnrichedJob extends RawJob, AIEnrichment, JobScores {
  /** ID único (hash do link) */
  id: string;
  /** Dados da empresa */
  companyData?: CompanyEnrichment;
  /** Status da candidatura */
  status: JobStatus;
  /** Data de criação no sistema */
  createdAt: Date;
  /** Data de última atualização */
  updatedAt: Date;
  /** Notas pessoais */
  notes?: string;
}

/**
 * Job para inserção no banco (sem datas auto-geradas)
 */
export type JobInsert = Omit<EnrichedJob, "createdAt" | "updatedAt">;

/**
 * Resultado do pipeline de coleta
 */
export interface CollectionResult {
  source: JobSource;
  jobs: RawJob[];
  errors: string[];
  duration: number;
}

/**
 * Resultado do pipeline completo
 */
export interface PipelineResult {
  collected: number;
  duplicates: number;
  enriched: number;
  saved: number;
  exported: number;
  errors: string[];
  duration: number;
}
