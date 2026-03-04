#!/usr/bin/env node
/**
 * Job Intelligence System
 *
 * Sistema pessoal de busca de emprego com coleta automatizada,
 * enriquecimento via IA e scoring de compatibilidade.
 *
 * Uso:
 *   npm run pipeline       # Executa o pipeline completo
 *   npm run dev            # Desenvolvimento com hot reload
 *
 * @author Seu Nome
 * @license MIT
 */

import { runPipeline, runQuickPipeline } from "./jobs/runPipeline.js";
import { getDatabaseStats } from "./database/sqlite.js";

/**
 * Exibe banner do sistema
 */
function showBanner(): void {
  console.log(`
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║       🔍 JOB INTELLIGENCE SYSTEM                             ║
║                                                              ║
║       Coleta • Enriquecimento IA • Scoring • Export          ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
`);
}

/**
 * Exibe estatísticas do banco
 */
function showStats(): void {
  try {
    const stats = getDatabaseStats();
    console.log("📊 Estatísticas do banco:");
    console.log(`   Total de vagas: ${stats.totalJobs}`);

    if (Object.keys(stats.byStatus).length > 0) {
      console.log("   Por status:");
      Object.entries(stats.byStatus).forEach(([status, count]) => {
        console.log(`     - ${status}: ${count}`);
      });
    }

    if (Object.keys(stats.bySource).length > 0) {
      console.log("   Por fonte:");
      Object.entries(stats.bySource).forEach(([source, count]) => {
        console.log(`     - ${source}: ${count}`);
      });
    }
    console.log();
  } catch (error) {
    // Banco pode não existir ainda
  }
}

/**
 * Exibe ajuda de uso
 */
function showHelp(): void {
  console.log(`
Uso: npm run pipeline [opções]

Opções:
  --quick       Executa sem IA (mais rápido, sem custo)
  --no-email    Pula coleta de emails
  --no-rss      Pula coleta de RSS
  --no-api      Pula coleta de APIs
  --no-export   Não exporta CSV

Exemplos:
  npm run pipeline              # Pipeline completo com IA
  npm run pipeline -- --quick   # Pipeline rápido sem IA

Comandos auxiliares:
  npm run test:email   # Testa conexão com Gmail
  npm run test:rss     # Testa feeds RSS
  npm run db:push      # Aplica schema no banco
`);
}

/**
 * Parse argumentos da linha de comando
 */
function parseArgs(args: string[]): {
  quick: boolean;
  email: boolean;
  rss: boolean;
  api: boolean;
  export: boolean;
  help: boolean;
} {
  return {
    quick: args.includes("--quick"),
    email: !args.includes("--no-email"),
    rss: !args.includes("--no-rss"),
    api: !args.includes("--no-api"),
    export: !args.includes("--no-export"),
    help: args.includes("--help") || args.includes("-h"),
  };
}

/**
 * Função principal
 */
async function main(): Promise<void> {
  showBanner();

  const args = process.argv.slice(2);
  const options = parseArgs(args);

  if (options.help) {
    showHelp();
    return;
  }

  showStats();

  // Executa pipeline
  if (options.quick) {
    console.log("🚀 Executando pipeline rápido (sem IA)...\n");
    await runQuickPipeline();
  } else {
    await runPipeline({
      collectEmail: options.email,
      collectRss: options.rss,
      collectApi: options.api,
      useAI: true,
      exportCsv: options.export,
    });
  }
}

// Executa
main().catch((error) => {
  console.error("\n❌ Erro fatal:", error);
  process.exit(1);
});
