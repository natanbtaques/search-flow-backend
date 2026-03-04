import { testEmailConnection } from "../collectors/emailCollector.js";

async function main() {
  console.log("🔌 Iniciando teste de conexão com Gmail...");
  try {
    const ok = await testEmailConnection();
    if (ok) {
      console.log("✅ Teste concluído: Conexão bem-sucedida.");
      process.exit(0);
    } else {
      console.error("❌ Teste concluído: Falha na conexão.");
      process.exit(2);
    }
  } catch (err) {
    console.error("❌ Erro durante o teste:", err);
    process.exit(1);
  }
}

main();
