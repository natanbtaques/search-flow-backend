import type { CompanyEnrichment } from "../core/types.js";
import { db } from "../database/sqlite.js";
import { companyCache } from "../database/schema.js";
import { eq } from "drizzle-orm";
import { normalizeCompanyName } from "../core/jobNormalizer.js";

/**
 * Cache local de dados de empresas
 * No MVP, esses dados são inseridos manualmente
 * Futuramente, pode integrar com APIs de dados de empresas
 */
const COMPANY_DATA: Record<string, Partial<CompanyEnrichment>> = {
  // Empresas conhecidas (adicione mais conforme necessário)
  google: {
    glassdoorRating: 4.4,
    companyType: "enterprise",
    isInternational: true,
    isSaaS: true,
  },
  microsoft: {
    glassdoorRating: 4.3,
    companyType: "enterprise",
    isInternational: true,
    isSaaS: true,
  },
  amazon: {
    glassdoorRating: 3.9,
    companyType: "enterprise",
    isInternational: true,
    isSaaS: true,
  },
  meta: {
    glassdoorRating: 4.1,
    companyType: "enterprise",
    isInternational: true,
    isSaaS: true,
  },
  facebook: {
    glassdoorRating: 4.1,
    companyType: "enterprise",
    isInternational: true,
    isSaaS: true,
  },
  netflix: {
    glassdoorRating: 4.0,
    companyType: "enterprise",
    isInternational: true,
    isSaaS: true,
  },
  spotify: {
    glassdoorRating: 4.3,
    companyType: "scaleup",
    isInternational: true,
    isSaaS: true,
  },
  nubank: {
    glassdoorRating: 4.5,
    companyType: "scaleup",
    isInternational: true,
    isSaaS: true,
  },
  ifood: {
    glassdoorRating: 4.2,
    companyType: "scaleup",
    isInternational: false,
    isSaaS: false,
  },
  mercadolivre: {
    glassdoorRating: 4.1,
    companyType: "enterprise",
    isInternational: true,
    isSaaS: false,
  },
  "mercado livre": {
    glassdoorRating: 4.1,
    companyType: "enterprise",
    isInternational: true,
    isSaaS: false,
  },
  stone: {
    glassdoorRating: 4.0,
    companyType: "scaleup",
    isInternational: false,
    isSaaS: true,
  },
  vtex: {
    glassdoorRating: 4.2,
    companyType: "scaleup",
    isInternational: true,
    isSaaS: true,
  },
  // Consultorias (geralmente scores mais baixos)
  accenture: {
    glassdoorRating: 3.9,
    companyType: "consulting",
    isInternational: true,
    isSaaS: false,
  },
  deloitte: {
    glassdoorRating: 3.8,
    companyType: "consulting",
    isInternational: true,
    isSaaS: false,
  },
  thoughtworks: {
    glassdoorRating: 4.3,
    companyType: "consulting",
    isInternational: true,
    isSaaS: false,
  },
  globant: {
    glassdoorRating: 4.0,
    companyType: "consulting",
    isInternational: true,
    isSaaS: false,
  },
};

/**
 * Busca dados de empresa no cache local
 */
export function getCompanyDataFromCache(
  companyName: string,
): CompanyEnrichment | null {
  const normalized = normalizeCompanyName(companyName).toLowerCase();

  // Busca por nome exato ou parcial
  const data = COMPANY_DATA[normalized];
  if (data) {
    return {
      glassdoorRating: data.glassdoorRating,
      companyType: data.companyType,
      isInternational: data.isInternational ?? false,
      isSaaS: data.isSaaS ?? false,
    };
  }

  // Tenta busca parcial
  for (const [key, value] of Object.entries(COMPANY_DATA)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return {
        glassdoorRating: value.glassdoorRating,
        companyType: value.companyType,
        isInternational: value.isInternational ?? false,
        isSaaS: value.isSaaS ?? false,
      };
    }
  }

  return null;
}

/**
 * Busca dados de empresa no banco de dados
 */
export async function getCompanyDataFromDb(
  companyName: string,
): Promise<CompanyEnrichment | null> {
  const normalized = normalizeCompanyName(companyName).toLowerCase();

  const row = db
    .select()
    .from(companyCache)
    .where(eq(companyCache.normalizedName, normalized))
    .get();

  if (!row) return null;

  return {
    glassdoorRating: row.glassdoorRating ?? undefined,
    companyType: row.companyType as CompanyEnrichment["companyType"],
    isInternational: Boolean(row.isInternational),
    isSaaS: Boolean(row.isSaaS),
    employeeCount: row.employeeCount ?? undefined,
  };
}

/**
 * Salva dados de empresa no banco de dados
 */
export async function saveCompanyData(
  companyName: string,
  data: CompanyEnrichment,
): Promise<void> {
  const normalized = normalizeCompanyName(companyName).toLowerCase();

  try {
    db.insert(companyCache)
      .values({
        name: companyName,
        normalizedName: normalized,
        glassdoorRating: data.glassdoorRating ?? null,
        companyType: data.companyType ?? null,
        isInternational: data.isInternational ? 1 : 0,
        isSaaS: data.isSaaS ? 1 : 0,
        employeeCount: data.employeeCount ?? null,
        updatedAt: new Date().toISOString(),
      })
      .onConflictDoUpdate({
        target: companyCache.name,
        set: {
          glassdoorRating: data.glassdoorRating ?? null,
          companyType: data.companyType ?? null,
          isInternational: data.isInternational ? 1 : 0,
          isSaaS: data.isSaaS ? 1 : 0,
          employeeCount: data.employeeCount ?? null,
          updatedAt: new Date().toISOString(),
        },
      })
      .run();
  } catch (error) {
    console.error(`Erro ao salvar dados da empresa ${companyName}:`, error);
  }
}

/**
 * Enriquece dados de empresa
 * Usa cache local primeiro, depois banco de dados
 */
export async function enrichCompanyData(
  companyName: string,
): Promise<CompanyEnrichment> {
  // Tenta cache em memória (mais rápido)
  const cacheData = getCompanyDataFromCache(companyName);
  if (cacheData) return cacheData;

  // Tenta banco de dados
  const dbData = await getCompanyDataFromDb(companyName);
  if (dbData) return dbData;

  // Retorna dados vazios se não encontrar
  return {
    isInternational: false,
    isSaaS: false,
  };
}

/**
 * Adiciona empresa ao cache local manualmente
 */
export function addCompanyToLocalCache(
  companyName: string,
  data: Partial<CompanyEnrichment>,
): void {
  const normalized = normalizeCompanyName(companyName).toLowerCase();
  COMPANY_DATA[normalized] = data;
}

// Permite rodar diretamente para teste
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("🧪 Testando Company Enrichment...\n");

  const testCompanies = [
    "Google",
    "Nubank",
    "Accenture",
    "Random Startup Inc",
    "ThoughtWorks",
  ];

  for (const company of testCompanies) {
    const data = await enrichCompanyData(company);
    console.log(`\n📊 ${company}:`);
    console.log(`  Glassdoor: ${data.glassdoorRating ?? "N/A"}`);
    console.log(`  Tipo: ${data.companyType ?? "N/A"}`);
    console.log(`  Internacional: ${data.isInternational}`);
    console.log(`  SaaS: ${data.isSaaS}`);
  }
}
