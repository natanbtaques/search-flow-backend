import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

/**
 * Schema principal da tabela de vagas
 */
export const jobs = sqliteTable("jobs", {
  // Identificação
  id: text("id").primaryKey(), // MD5 hash do link

  // Dados básicos da vaga
  title: text("title").notNull(),
  company: text("company").notNull(),
  description: text("description"),
  link: text("link").notNull().unique(),
  location: text("location"),
  source: text("source").notNull(), // 'email' | 'rss' | 'api'

  // Dados enriquecidos pela IA
  stack: text("stack"), // JSON array de tecnologias
  seniority: text("seniority"), // 'junior' | 'mid' | 'senior' | 'unknown'
  workModel: text("work_model"), // 'remote' | 'hybrid' | 'onsite' | 'unknown'
  englishRequired: integer("english_required", { mode: "boolean" }),

  // Dados da empresa
  glassdoorRating: real("glassdoor_rating"),
  companyType: text("company_type"), // 'startup' | 'scaleup' | 'enterprise' | etc
  isInternational: integer("is_international", { mode: "boolean" }),
  isSaaS: integer("is_saas", { mode: "boolean" }),

  // Scores calculados
  techFitScore: integer("tech_fit_score").notNull().default(0),
  strategicFitScore: integer("strategic_fit_score").notNull().default(0),
  priorityScore: real("priority_score").notNull().default(0),

  // Gerenciamento
  status: text("status").notNull().default("new"), // 'new' | 'interested' | 'applied' | etc
  notes: text("notes"),

  // Timestamps
  publishedAt: text("published_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

/**
 * Cache de dados de empresas para evitar lookups repetidos
 */
export const companyCache = sqliteTable("company_cache", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  normalizedName: text("normalized_name").notNull(),
  glassdoorRating: real("glassdoor_rating"),
  companyType: text("company_type"),
  isInternational: integer("is_international", { mode: "boolean" }),
  isSaaS: integer("is_saas", { mode: "boolean" }),
  employeeCount: text("employee_count"),
  updatedAt: text("updated_at").notNull(),
});

// Types inferidos do schema
export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;
export type CompanyCache = typeof companyCache.$inferSelect;
export type NewCompanyCache = typeof companyCache.$inferInsert;
