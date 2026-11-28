// Tests/schemaVerify.mjs — 28 Nov 2026 v1
// Gate 23. The live-database check (Docs/Current/migrations/SCHEMA_VERIFY.sql)
// must match schema.md and the migrations. A column documented or migrated
// but missing from that file is a column nobody will ever check is live —
// which is how migration 016 went unrun for months.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GATE_REPO || process.cwd();
const failures = [];
let checks = 0;
function check(label, ok, detail = '') { checks += 1; if (!ok) failures.push(`${label}${detail ? ` — ${detail}` : ''}`); }

process.env.GATE_REPO = REPO;
const gen = await import(pathToFileURL(path.join(REPO, 'scripts/schema_verify.mjs')).href);
const file = path.join(REPO, gen.OUT);
const committed = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
check('SCHEMA_VERIFY.sql exists', committed.length > 0);
check('SCHEMA_VERIFY.sql is up to date with schema.md and the migrations', committed === gen.buildSql(REPO),
  'run: node scripts/schema_verify.mjs');
const docs = gen.documented(REPO);
for (const t of ['user_settings', 'foods', 'meals', 'upkeep_jobs', 'upkeep_done']) {
  check(`${t} is checked`, committed.includes(`('${t}', null)`));
}
check('onboarded_at is checked (the column 016 never added)', committed.includes("('user_settings', 'onboarded_at')"));
check('every documented column is in the check', [...docs].every(([t, cols]) => [...cols].every((c) => committed.includes(`('${t}', '${c}')`))));
check('the check only reads', !/\b(insert|update|delete|alter|drop|create|truncate|grant)\b/i.test(committed.replace(/--[^\n]*/g, '')));

if (failures.length) {
  console.log(`FAIL — ${failures.length} of ${checks} checks`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`PASS — ${checks} checks`);
