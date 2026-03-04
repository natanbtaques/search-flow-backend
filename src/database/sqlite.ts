import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { sql } from "drizzle-orm";
import * as schema from "./schema.js";
import { existsSync, mkdirSync } from "fs";
import { dirname } from "path";

// Caminho do banco
const DB_PATH = process.env.DATABASE_PATH || "./data/jobs.db";

// Garante que o diretório existe
const dbDir = dirname(DB_PATH);
if (!existsSync(dbDir)) {
  mkdirSync(dbDir, { recursive: true });
}

// Cria conexão com SQLite
const sqlite = new Database(DB_PATH);
sqlite.pragma("journal_mode = WAL"); // Melhor performance

// Instância do Drizzle ORM
export const db = drizzle(sqlite, { schema });

/**
 * Inicializa o banco de dados criando as tabelas se não existirem
 */
export function initializeDatabase(): void {
  console.log("🗄️  Inicializando banco de dados...");

  // Cria tabela de vagas
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      company TEXT NOT NULL,
      description TEXT,
      link TEXT NOT NULL UNIQUE,
      location TEXT,
      source TEXT NOT NULL,
      stack TEXT,
      seniority TEXT,
      work_model TEXT,
      english_required INTEGER,
      glassdoor_rating REAL,
      company_type TEXT,
      is_international INTEGER,
      is_saas INTEGER,
      tech_fit_score INTEGER NOT NULL DEFAULT 0,
      strategic_fit_score INTEGER NOT NULL DEFAULT 0,
      priority_score REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'new',
      notes TEXT,
      published_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Cria tabela de cache de empresas
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS company_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      normalized_name TEXT NOT NULL,
      glassdoor_rating REAL,
      company_type TEXT,
      is_international INTEGER,
      is_saas INTEGER,
      employee_count TEXT,
      updated_at TEXT NOT NULL
    );
  `);

  // Cria índices para queries frequentes
  sqlite.exec(`
    CREATE INDEX IF NOT EXISTS idx_jobs_priority ON jobs(priority_score DESC);
    CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
    CREATE INDEX IF NOT EXISTS idx_jobs_created ON jobs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_jobs_company ON jobs(company);
    CREATE INDEX IF NOT EXISTS idx_company_cache_name ON company_cache(normalized_name);
  `);

  console.log("✅ Banco de dados inicializado!");
}

/**
 * Fecha a conexão com o banco
 */
export function closeDatabase(): void {
  sqlite.close();
}

/**
 * Retorna estatísticas do banco
 */
export function getDatabaseStats(): {
  totalJobs: number;
  byStatus: Record<string, number>;
  bySource: Record<string, number>;
} {
  const totalJobs = sqlite
    .prepare("SELECT COUNT(*) as count FROM jobs")
    .get() as { count: number };

  const byStatusRows = sqlite
    .prepare("SELECT status, COUNT(*) as count FROM jobs GROUP BY status")
    .all() as { status: string; count: number }[];

  const bySourceRows = sqlite
    .prepare("SELECT source, COUNT(*) as count FROM jobs GROUP BY source")
    .all() as { source: string; count: number }[];

  const byStatus: Record<string, number> = {};
  for (const row of byStatusRows) {
    byStatus[row.status] = row.count;
  }

  const bySource: Record<string, number> = {};
  for (const row of bySourceRows) {
    bySource[row.source] = row.count;
  }

  return {
    totalJobs: totalJobs.count,
    byStatus,
    bySource,
  };
}

// Auto-inicializa quando módulo é importado
initializeDatabase();
