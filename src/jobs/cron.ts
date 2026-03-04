/**
 * Cron scheduler para execução automática do pipeline
 *
 * Uso:
 *   npm run cron       # Inicia o scheduler
 *   node --import tsx src/jobs/cron.ts
 *
 * O scheduler executa o pipeline automaticamente nos horários configurados.
 * Por padrão, roda 1x por dia às 9h.
 */

import { runPipeline } from "./runPipeline.js";

/**
 * Configuração do cron
 */
const CRON_CONFIG = {
  // Horário de execução (formato 24h)
  runAtHour: 9,
  runAtMinute: 0,

  // Intervalo mínimo entre execuções (em horas)
  minIntervalHours: 12,

  // Timezone (para logging)
  timezone: "America/Sao_Paulo",
};

let lastRun: Date | null = null;

/**
 * Verifica se deve executar o pipeline
 */
function shouldRun(): boolean {
  const now = new Date();

  // Verifica horário
  if (now.getHours() !== CRON_CONFIG.runAtHour) {
    return false;
  }

  // Verifica se já rodou recentemente
  if (lastRun) {
    const hoursSinceLastRun =
      (now.getTime() - lastRun.getTime()) / (1000 * 60 * 60);
    if (hoursSinceLastRun < CRON_CONFIG.minIntervalHours) {
      return false;
    }
  }

  return true;
}

/**
 * Loop principal do scheduler
 */
async function schedulerLoop(): Promise<void> {
  console.log("⏰ Cron scheduler iniciado");
  console.log(`   Configurado para rodar às ${CRON_CONFIG.runAtHour}:00`);
  console.log(`   Checando a cada minuto...\n`);

  // Checa a cada minuto
  const checkInterval = 60 * 1000; // 1 minuto

  const check = async () => {
    if (shouldRun()) {
      console.log(`\n${"═".repeat(50)}`);
      console.log(`⏰ [${new Date().toISOString()}] Executando pipeline...`);
      console.log("═".repeat(50));

      try {
        const result = await runPipeline({
          collectEmail: false, // Ajuste conforme necessário
          collectRss: true,
          collectApi: true,
          useAI: true,
          exportCsv: true,
        });

        lastRun = new Date();
        console.log(`\n✅ Pipeline concluído: ${result.saved} novas vagas`);
      } catch (error) {
        console.error("❌ Erro no pipeline:", error);
      }
    }
  };

  // Executa imediatamente na primeira vez
  await check();

  // Agenda próximas execuções
  setInterval(check, checkInterval);
}

/**
 * Executa o pipeline uma vez e encerra
 */
export async function runOnce(): Promise<void> {
  console.log("🚀 Executando pipeline único...\n");
  await runPipeline();
}

/**
 * Inicia o scheduler contínuo
 */
export async function startScheduler(): Promise<void> {
  await schedulerLoop();
}

// Permite rodar diretamente
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);

  if (args.includes("--once")) {
    // Executa uma vez
    await runOnce();
    process.exit(0);
  } else if (args.includes("--scheduler")) {
    // Inicia scheduler contínuo
    await startScheduler();
  } else {
    console.log(`
Usage:
  tsx src/jobs/cron.ts --once       # Executa pipeline uma vez
  tsx src/jobs/cron.ts --scheduler  # Inicia scheduler contínuo

Ou use os comandos npm:
  npm run pipeline                  # Executa uma vez
`);
  }
}
