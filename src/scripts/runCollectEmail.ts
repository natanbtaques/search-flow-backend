import { collectFromEmail } from "../collectors/emailCollector.js";

async function main() {
  console.log("🔎 Executando coleta de emails (collectFromEmail)...");
  try {
    const result = await collectFromEmail();
    console.log(
      `📊 Coleta finalizada: ${result.jobs.length} vagas extraídas, ${result.errors.length} erros, duração ${result.duration}ms`,
    );

    if (result.jobs.length > 0) {
      console.log("\nPrimeiras vagas extraídas:");
      result.jobs.slice(0, 10).forEach((j, i) => {
        console.log(`  ${i + 1}. ${j.title} @ ${j.company} — ${j.link}`);
      });
    }
    process.exit(0);
  } catch (err) {
    console.error("❌ Erro ao executar collectFromEmail:", err);
    process.exit(1);
  }
}

main();
