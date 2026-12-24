#!/usr/bin/env node
/**
 * Sikau Nepal (सिकाऔँ नेपाल) — Demo Store Seeder
 * Resets `.demo-data/store.json` from fictional fixtures.
 */
import { getDemoRepository } from '../src/lib/data/index.js';

async function main() {
  const repo = getDemoRepository();
  const result = await repo.resetDemoData({ allowOutsideEnv: true });
  console.log('[sikau:seed-demo] Fictional demo store reset cleanly.');
  console.log(`[sikau:seed-demo] Store path: ${result.storePath}`);
  console.log(`[sikau:seed-demo] Seeded at : ${result.seededAt}`);
  console.log('[sikau:seed-demo] Demo accounts password: DemoPass#2026');
}

main().catch((err) => {
  console.error('[sikau:seed-demo] Failed:', err.message);
  process.exit(1);
});
