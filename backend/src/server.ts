import { buildApp } from './app.js';
import { env } from './config/env.js';
import { checkDuePostings } from './services/posting-checker.service.js';

const app = await buildApp();
await app.listen({ port: env.PORT, host: env.HOST });

// Verificação automática opcional das páginas das vagas
const interval = Number(process.env.CHECK_INTERVAL_MINUTES ?? 0);
if (interval > 0) {
  const run = async () => {
    try {
      const results = await checkDuePostings(Number(process.env.CHECK_OLDER_THAN_HOURS ?? 12));
      const changed = results.filter((r) => r.outcome === 'changed' || r.outcome === 'closed');
      app.log.info({ checked: results.length, changed: changed.length }, 'verificação de vagas concluída');
    } catch (err) {
      app.log.error(err, 'falha na verificação automática');
    }
  };
  setInterval(run, interval * 60_000);
  setTimeout(run, 10_000);
}
