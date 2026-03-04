# JobLens

Projeto para coletar, normalizar e enriquecer vagas de emprego.

Como usar (rápido):

1. Instalar dependências:

```bash
npm install
```

2. Rodar pipeline (ex.: coletar e processar):

```bash
npm run pipeline
```

3. Arquivos sensíveis
- Variáveis de ambiente devem ficar em arquivos `.env` (já ignorados).
- Arquivos CSV gerados em `data/exports/` também são ignorados por padrão.

Se quiser, posso criar o repositório Git local com commit inicial agora.
# jobLens

Sistema pessoal de busca de emprego inteligente (`jobLens`) com coleta automatizada, enriquecimento via IA e scoring de compatibilidade.

## 🎯 Objetivo

Pipeline automatizado que:

- Coleta vagas via alertas de email (LinkedIn) e RSS (Indeed)
- Normaliza e deduplica dados
- Enriquece informações usando IA (OpenAI)
- Calcula score de compatibilidade com seu perfil
- Exporta para CSV/planilha

## 🚀 Quick Start

```bash
# Instalar dependências
npm install

# Copiar e configurar variáveis de ambiente
cp .env.example .env
# Editar .env com suas credenciais

# Executar pipeline
npm run pipeline
```

## ⚙️ Configuração

### Gmail App Password

1. Ative 2FA na sua conta Google
2. Acesse https://myaccount.google.com/apppasswords
3. Gere uma senha de app para "Mail"
4. Use essa senha no `GMAIL_APP_PASSWORD`

### OpenAI API Key

1. Acesse https://platform.openai.com/api-keys
2. Crie uma nova chave
3. Adicione no `OPENAI_API_KEY`

## 📊 Scoring

### Tech Fit Score (0-100)

Baseado em match com suas tecnologias preferidas:

- **Preferred**: React, Next.js, Node.js, Nest.js, TypeScript
- **Bonus**: React Native, Docker, AWS, PostgreSQL
- **Avoid**: Java, Spring Boot, PHP

### Strategic Fit Score (0-100)

- +20 pontos: Trabalho remoto
- +15 pontos: Empresa internacional
- +10 pontos: Produto SaaS
- +10 pontos: Glassdoor > 4.0

### Priority Score

```
priority = techFit * 0.6 + strategicFit * 0.4
```

## 🔄 Pipeline

```
Coleta → Normalização → Deduplicação → Enriquecimento IA → Score → Banco → Export CSV
```

## 📁 Estrutura

```
src/
├── config/          # Configurações e perfil
├── core/            # Types e normalização
├── collectors/      # Email IMAP + RSS
├── enrichment/      # IA e extração de dados
├── scoring/         # Sistema de pontuação
├── database/        # SQLite + Drizzle ORM
├── exporters/       # CSV e Google Sheets
├── jobs/            # Pipeline e cron
└── index.ts         # Entrypoint
```

## 📝 Comandos

| Comando              | Descrição                      |
| -------------------- | ------------------------------ |
| `npm run pipeline`   | Executa pipeline completo      |
| `npm run dev`        | Modo desenvolvimento com watch |
| `npm run test:email` | Testa coleta de emails         |
| `npm run test:rss`   | Testa coleta RSS               |
| `npm run db:push`    | Aplica schema no banco         |

## 🛡️ Conformidade

Este sistema **NÃO** faz automação dentro do LinkedIn.
Coleta dados apenas de:

- Sua própria caixa de email (alertas)
- Feeds RSS públicos
- APIs públicas de job boards

## 📈 Roadmap

- [x] MVP: CLI + SQLite + CSV
- [ ] Dashboard Next.js
- [ ] Filtros avançados
- [ ] Google Sheets API
- [ ] Mais fontes de dados
