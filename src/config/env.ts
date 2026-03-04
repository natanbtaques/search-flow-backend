import "dotenv/config";

function getEnvVar(key: string, defaultValue?: string): string {
  const value = process.env[key] ?? defaultValue;
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function getEnvVarOptional(
  key: string,
  defaultValue?: string,
): string | undefined {
  return process.env[key] ?? defaultValue;
}

function getEnvVarNumber(key: string, defaultValue: number): number {
  const value = process.env[key];
  if (!value) return defaultValue;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

function getEnvVarArray(key: string, defaultValue: string[] = []): string[] {
  const value = process.env[key];
  if (!value) return defaultValue;
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export const env = {
  gmail: {
    user: getEnvVarOptional("GMAIL_USER"),
    appPassword: getEnvVarOptional("GMAIL_APP_PASSWORD"),
    host: getEnvVarOptional("GMAIL_HOST", "imap.gmail.com"),
    port: getEnvVarNumber("GMAIL_PORT", 993),
    // Optional mailbox/folder name (e.g. "INBOX" or "JobLens/LinkedIn")
    mailbox: getEnvVarOptional("GMAIL_MAILBOX", "INBOX"),
    isConfigured: Boolean(
      process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD,
    ),
  },

  openai: {
    apiKey: getEnvVarOptional("OPENAI_API_KEY"),
    model: getEnvVarOptional("OPENAI_MODEL", "gpt-4o-mini"),
    isConfigured: Boolean(process.env.OPENAI_API_KEY),
  },

  // RSS Feeds
  rssFeeds: getEnvVarArray("RSS_FEEDS", [
    "https://br.indeed.com/rss?q=react+node&l=remoto",
  ]),

  // Database
  databasePath: getEnvVarOptional("DATABASE_PATH", "./data/jobs.db"),

  // Pipeline Settings
  pipeline: {
    daysToFetch: getEnvVarNumber("DAYS_TO_FETCH", 7),
    maxJobsPerRun: getEnvVarNumber("MAX_JOBS_PER_RUN", 50),
  },
};

export type Env = typeof env;
