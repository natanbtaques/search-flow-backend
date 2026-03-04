import { db } from "../database/sqlite.js";
import { jobs } from "../database/schema.js";
import { eq, desc, and, gte, sql } from "drizzle-orm";
import type {
  EnrichedJob,
  JobInsert,
  JobStatus,
  CompanyEnrichment,
} from "./types.js";
import { generateJobId } from "./jobNormalizer.js";

/**
 * Repositório para operações CRUD de vagas
 */
export class JobRepository {
  /**
   * Verifica se uma vaga já existe pelo link
   */
  async exists(link: string): Promise<boolean> {
    const id = generateJobId(link);
    const result = db
      .select({ id: jobs.id })
      .from(jobs)
      .where(eq(jobs.id, id))
      .get();
    return Boolean(result);
  }

  /**
   * Busca vagas por IDs de links
   */
  async findExistingLinks(links: string[]): Promise<Set<string>> {
    const ids = links.map(generateJobId);
    const results = db
      .select({ id: jobs.id })
      .from(jobs)
      .where(
        sql`${jobs.id} IN (${sql.join(
          ids.map((id) => sql`${id}`),
          sql`, `,
        )})`,
      )
      .all();

    const existingIds = new Set(results.map((r) => r.id));
    return new Set(
      links.filter((link) => existingIds.has(generateJobId(link))),
    );
  }

  /**
   * Insere uma nova vaga
   */
  async insert(job: JobInsert): Promise<EnrichedJob> {
    const now = new Date();
    const enrichedJob: EnrichedJob = {
      ...job,
      id: generateJobId(job.link),
      createdAt: now,
      updatedAt: now,
    };

    db.insert(jobs)
      .values({
        id: enrichedJob.id,
        title: enrichedJob.title,
        company: enrichedJob.company,
        description: enrichedJob.description || null,
        link: enrichedJob.link,
        location: enrichedJob.location || null,
        source: enrichedJob.source,
        stack: JSON.stringify(enrichedJob.stack),
        seniority: enrichedJob.seniority,
        workModel: enrichedJob.workModel,
        englishRequired: enrichedJob.englishRequired ? 1 : 0,
        glassdoorRating: enrichedJob.companyData?.glassdoorRating || null,
        companyType: enrichedJob.companyData?.companyType || null,
        isInternational: enrichedJob.companyData?.isInternational ? 1 : 0,
        isSaaS: enrichedJob.companyData?.isSaaS ? 1 : 0,
        techFitScore: enrichedJob.techFitScore,
        strategicFitScore: enrichedJob.strategicFitScore,
        priorityScore: enrichedJob.priorityScore,
        status: enrichedJob.status,
        notes: enrichedJob.notes || null,
        publishedAt: enrichedJob.publishedAt?.toISOString() || null,
        createdAt: enrichedJob.createdAt.toISOString(),
        updatedAt: enrichedJob.updatedAt.toISOString(),
      })
      .run();

    return enrichedJob;
  }

  /**
   * Insere múltiplas vagas em batch
   */
  async insertMany(jobsToInsert: JobInsert[]): Promise<number> {
    let inserted = 0;

    for (const job of jobsToInsert) {
      try {
        const exists = await this.exists(job.link);
        if (!exists) {
          await this.insert(job);
          inserted++;
        }
      } catch (error) {
        console.error(`Erro ao inserir vaga: ${job.title}`, error);
      }
    }

    return inserted;
  }

  /**
   * Busca vaga por ID
   */
  async findById(id: string): Promise<EnrichedJob | null> {
    const row = db.select().from(jobs).where(eq(jobs.id, id)).get();
    return row ? this.mapRowToJob(row) : null;
  }

  /**
   * Lista todas as vagas ordenadas por prioridade
   */
  async findAll(limit = 100): Promise<EnrichedJob[]> {
    const rows = db
      .select()
      .from(jobs)
      .orderBy(desc(jobs.priorityScore))
      .limit(limit)
      .all();

    return rows.map(this.mapRowToJob);
  }

  /**
   * Lista vagas por status
   */
  async findByStatus(status: JobStatus, limit = 50): Promise<EnrichedJob[]> {
    const rows = db
      .select()
      .from(jobs)
      .where(eq(jobs.status, status))
      .orderBy(desc(jobs.priorityScore))
      .limit(limit)
      .all();

    return rows.map(this.mapRowToJob);
  }

  /**
   * Lista vagas recentes (últimos N dias)
   */
  async findRecent(days: number, limit = 100): Promise<EnrichedJob[]> {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const rows = db
      .select()
      .from(jobs)
      .where(gte(jobs.createdAt, since.toISOString()))
      .orderBy(desc(jobs.priorityScore))
      .limit(limit)
      .all();

    return rows.map(this.mapRowToJob);
  }

  /**
   * Atualiza status de uma vaga
   */
  async updateStatus(id: string, status: JobStatus): Promise<void> {
    db.update(jobs)
      .set({ status, updatedAt: new Date().toISOString() })
      .where(eq(jobs.id, id))
      .run();
  }

  /**
   * Atualiza notas de uma vaga
   */
  async updateNotes(id: string, notes: string): Promise<void> {
    db.update(jobs)
      .set({ notes, updatedAt: new Date().toISOString() })
      .where(eq(jobs.id, id))
      .run();
  }

  /**
   * Remove vagas antigas
   */
  async deleteOlderThan(days: number): Promise<number> {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const result = db
      .delete(jobs)
      .where(
        and(
          sql`${jobs.createdAt} < ${since.toISOString()}`,
          eq(jobs.status, "archived"),
        ),
      )
      .run();

    return result.changes;
  }

  /**
   * Conta total de vagas
   */
  async count(): Promise<number> {
    const result = db
      .select({ count: sql<number>`count(*)` })
      .from(jobs)
      .get();

    return result?.count || 0;
  }

  /**
   * Mapeia row do banco para objeto EnrichedJob
   */
  private mapRowToJob(row: typeof jobs.$inferSelect): EnrichedJob {
    return {
      id: row.id,
      source: row.source as EnrichedJob["source"],
      title: row.title,
      company: row.company,
      description: row.description || undefined,
      link: row.link,
      location: row.location || undefined,
      publishedAt: row.publishedAt ? new Date(row.publishedAt) : undefined,
      stack: JSON.parse(row.stack || "[]"),
      seniority: (row.seniority as EnrichedJob["seniority"]) || "unknown",
      workModel: (row.workModel as EnrichedJob["workModel"]) || "unknown",
      englishRequired: Boolean(row.englishRequired),
      techFitScore: row.techFitScore,
      strategicFitScore: row.strategicFitScore,
      priorityScore: row.priorityScore,
      status: row.status as JobStatus,
      companyData: {
        glassdoorRating: row.glassdoorRating || undefined,
        companyType: row.companyType as CompanyEnrichment["companyType"],
        isInternational: Boolean(row.isInternational),
        isSaaS: Boolean(row.isSaaS),
      },
      notes: row.notes || undefined,
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    };
  }
}

// Export singleton instance
export const jobRepository = new JobRepository();
