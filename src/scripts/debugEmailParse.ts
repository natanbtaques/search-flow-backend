import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { env } from "../config/index.js";
import { cleanText } from "../core/jobNormalizer.js";
import { extractJobFromLinkedInEmail } from "../collectors/emailCollector.js";

function createImapClient(): ImapFlow {
  return new ImapFlow({
    host: env.gmail.host!,
    port: env.gmail.port,
    secure: true,
    auth: {
      user: env.gmail.user,
      pass: env.gmail.appPassword,
    },
    logger: false,
  });
}

// using `extractJobFromLinkedInEmail` from the collector (imported above)

async function main() {
  const client = createImapClient();
  try {
    console.log("Conectando ao Gmail...");
    await client.connect();
    const mailbox = env.gmail.mailbox || "INBOX";
    await client.mailboxOpen(mailbox);

    const since = new Date();
    since.setDate(since.getDate() - env.pipeline.daysToFetch);

    console.log(
      `Buscando emails de LinkedIn desde ${since.toLocaleDateString()} na mailbox ${mailbox}...`,
    );

    const searchCriteria = { from: "jobs-noreply@linkedin.com", since };

    const uids: number[] = [];
    for await (const msg of client.fetch(searchCriteria, { uid: true })) {
      if (msg.uid) uids.push(msg.uid);
    }

    console.log(`Encontrados ${uids.length} mensagens. Inspecionando...`);

    if (uids.length > 0) {
      const range = uids.join(",");
      for await (const message of client.fetch(
        { uid: `${range}` },
        { source: true, envelope: true },
      )) {
        try {
          const uid = (message as any).uid;
          if (!message.source) {
            console.log(`UID=${uid} sem source`);
            continue;
          }
          const parsed = await simpleParser(message.source);

          console.log("----------------------------------------");
          console.log(`UID=${uid}`);
          console.log(
            `From: ${parsed.from?.text || parsed.headers.get("from")}`,
          );
          console.log(`Subject: ${parsed.subject}`);
          console.log(`Date: ${parsed.date}`);

          const job = extractJobFromLinkedInEmail(parsed);
          console.log("Parsed job:", job);
          console.log("--- Body (text, first 800 chars) ---");
          console.log((parsed.text || parsed.html || "").substring(0, 800));
          console.log(
            "--- Contains 'linkedin' ?",
            (parsed.text || parsed.html || "")
              .toLowerCase()
              .includes("linkedin"),
          );
        } catch (err) {
          console.error("Erro ao processar mensagem fetch:", err);
        }
      }
    }
  } catch (err) {
    console.error("Erro geral:", err);
  } finally {
    await client.logout();
  }
}

main();
