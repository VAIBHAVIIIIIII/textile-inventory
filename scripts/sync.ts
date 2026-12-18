// Pull new marketplace orders from every channel whose API keys are set in .env.
// Run by hand (npm run sync) or from cron, e.g. every 30 minutes:
//   */30 * * * * cd /path/to/app && npm run sync >> sync.log 2>&1
import { syncAllChannels } from "../src/lib/channels/api";
import { prisma } from "../src/lib/db";

syncAllChannels()
  .then((results) => {
    if (!results.length) console.log("No API channels found.");
    for (const r of results) console.log(`${r.ok ? "OK  " : "SKIP"} ${r.channel}: ${r.message}`);
  })
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
