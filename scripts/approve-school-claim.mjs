#!/usr/bin/env node
/**
 * Sikau Nepal (सिकाऔँ नेपाल) — Trusted Operator School Claim Approval CLI
 *
 * Usage:
 *   npm.cmd run approve:school -- --claim <claimId> --email <adminEmail> --name "<Admin Name>" --password "<StrongPass>"
 *   Optional: --mode demo|supabase (auto-detects from env if omitted)
 */
import { getDemoRepository, getSupabaseRepository } from '../src/lib/data/index.js';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : 'true';
      args[key] = val;
      if (val !== 'true') i += 1;
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const claimId = args.claim || args.claimId;
  const adminEmail = args.email || args.adminEmail;
  const adminName = args.name || args.adminName || 'School Administrator';
  const adminPassword = args.password || args.adminPassword;
  const mode =
    args.mode ||
    (process.env.SIKAU_DEMO_MODE === 'true'
      ? 'demo'
      : process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
      ? 'supabase'
      : 'demo');

  if (!claimId || !adminEmail || !adminPassword) {
    console.error(
      'Usage: npm.cmd run approve:school -- --claim <claimId> --email <adminEmail> --name "<Admin Name>" --password "<Password>" [--mode demo|supabase]'
    );
    process.exit(1);
  }

  const repo = mode === 'supabase' ? getSupabaseRepository() : getDemoRepository();
  const result = await repo.approveSchoolClaimByOperator({
    claimId,
    adminEmail,
    adminName,
    adminPassword,
  });

  console.log(`[sikau:approve-school] Mode: ${mode}`);
  console.log(`[sikau:approve-school] Approved claim ${result.claimId} for ${result.schoolName}`);
  console.log(`[sikau:approve-school] School ID  : ${result.schoolId}`);
  console.log(`[sikau:approve-school] Admin Email: ${result.adminEmail}`);
}

main().catch((err) => {
  console.error('[sikau:approve-school] Error:', err.message);
  process.exit(1);
});
