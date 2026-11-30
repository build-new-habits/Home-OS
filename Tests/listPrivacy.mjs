// Tests/listPrivacy.mjs — 30 Nov 2026 v1
// Gate 26. A list that is not for everyone must never reach the household
// before the database can keep it from the people it is not for
// (migration 037). Here the lists table exists but has no visibility
// column: the shared list goes up, the private one and its things do not,
// and a list already shared cannot be "hidden" in a way that only looks
// hidden.

import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GATE_REPO || process.cwd();
const failures = [];
let checks = 0;
function check(label, ok, detail = '') { checks += 1; if (!ok) failures.push(`${label}${detail ? ` — ${detail}` : ''}`); }

const mem = new Map();
global.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });

const sent = { plan_lists: [], plan_list_items: [] };
const noColumn = { code: 'PGRST204', message: "Could not find the 'visibility' column of 'plan_lists'" };
function builder(table) {
  const b = {}; let op = 'select'; let payload = null;
  for (const m of ['select', 'insert', 'update', 'delete', 'upsert', 'eq', 'in', 'gte', 'order', 'limit']) {
    b[m] = (x) => { if (['upsert', 'insert', 'update', 'delete'].includes(m)) { op = m; payload = x; } return b; };
  }
  b.single = () => b;
  b.then = (res, rej) => {
    let out = { data: [], error: null };
    const rows = Array.isArray(payload) ? payload : payload ? [payload] : [];
    if (op === 'upsert' && table === 'plan_lists' && rows.some((r) => 'visibility' in r || 'hidden_from' in r)) out = { data: null, error: noColumn };
    else if (op === 'upsert') { sent[table].push(...rows); }
    return Promise.resolve(out).then(res, rej);
  };
  return b;
}
globalThis.__HOME_OS_SUPABASE_STUB__ = { from: builder, auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }) } };

const L = await import(pathToFileURL(path.join(REPO, 'js/data/planLists.js')).href);

const shared = await L.createList({ title: 'Dinners' });
const presents = await L.createList({ title: 'Presents', kind: 'things', visibility: 'hidden', hidden_from: ['p2'] });
await L.addItems(presents.data.id, 'Lego set');
await L.addItems(shared.data.id, 'Curry');
check('the list for everyone went up', sent.plan_lists.some((r) => r.id === shared.data.id));
check('the presents list did not', !sent.plan_lists.some((r) => r.id === presents.data.id));
check('nor anything on it', !sent.plan_list_items.some((r) => r.list_id === presents.data.id));
check('it waits on the phone', L.readListsNow().lists.some((l) => l.id === presents.data.id && l.visibility === 'hidden'));
check('who made it is never sent', sent.plan_lists.every((r) => !('user_id' in r)));
const hide = await L.updateList(shared.data.id, { visibility: 'private' });
check('a list the household already has is not "hidden" for show', !hide.ok && /037/.test(hide.error.message));

if (failures.length) {
  console.log(`FAIL — ${failures.length} of ${checks} checks`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`PASS — ${checks} checks`);
process.exit(0);
