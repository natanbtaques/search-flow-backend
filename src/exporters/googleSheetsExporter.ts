/**
 * Google Sheets Exporter
 *
 * STUB - Este módulo é um placeholder para futura integração com Google Sheets API
 *
 * Para implementar:
 * 1. Criar projeto no Google Cloud Console
 * 2. Habilitar Google Sheets API
 * 3. Criar credenciais (Service Account ou OAuth2)
 * 4. Instalar: npm install googleapis
 * 5. Configurar variáveis de ambiente
 *
 * Por enquanto, use o CSV exporter e importe manualmente no Google Sheets.
 */

import type { EnrichedJob } from "../core/types.js";

/**
 * Placeholder para configuração do Google Sheets
 */
export interface GoogleSheetsConfig {
  spreadsheetId: string;
  sheetName?: string;
  credentialsPath?: string;
}

/**
 * Exporta vagas para Google Sheets
 * TODO: Implementar quando necessário
 */
export async function exportToGoogleSheets(
  _jobs: EnrichedJob[],
  _config: GoogleSheetsConfig,
): Promise<{ success: boolean; url?: string; error?: string }> {
  console.warn("⚠️ Google Sheets exporter ainda não implementado");
  console.log("💡 Use o CSV exporter e importe manualmente:");
  console.log("   1. npm run pipeline");
  console.log("   2. Abra o arquivo CSV em data/exports/");
  console.log("   3. File > Import no Google Sheets");

  return {
    success: false,
    error: "Google Sheets exporter não implementado. Use CSV por enquanto.",
  };
}

/**
 * Instruções para implementação futura
 */
export function getGoogleSheetsSetupInstructions(): string {
  return `
═══════════════════════════════════════════════════════════
📊 Como configurar Google Sheets API
═══════════════════════════════════════════════════════════

1. Acesse: https://console.cloud.google.com/

2. Crie um novo projeto ou selecione existente

3. Habilite a API:
   - APIs & Services > Enable APIs
   - Busque "Google Sheets API"
   - Clique em Enable

4. Crie credenciais:
   - APIs & Services > Credentials
   - Create Credentials > Service Account
   - Siga o wizard

5. Baixe o JSON da Service Account

6. Compartilhe sua planilha com o email da Service Account

7. Configure as variáveis de ambiente:
   GOOGLE_SHEETS_ID=seu-spreadsheet-id
   GOOGLE_CREDENTIALS_PATH=./credentials.json

8. Instale a biblioteca:
   npm install googleapis

═══════════════════════════════════════════════════════════
Por enquanto, use: npm run pipeline && importe o CSV manualmente
═══════════════════════════════════════════════════════════
`.trim();
}

// Permite rodar diretamente para ver instruções
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(getGoogleSheetsSetupInstructions());
}
