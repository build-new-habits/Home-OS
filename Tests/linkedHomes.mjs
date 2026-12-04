// Tests/linkedHomes.mjs — 4 Dec 2026 v1
// Gate 31. Linked homes (migration 046), through the real pages in jsdom:
// Settings lists the links from each side → the link sheet makes an invite
// and shares it → the accept page reads the invite and accepts → the linked
// home page sends a meal and changes only its own sharing → Kitchen shows a
// sent meal; Save for later copies it once and answers it. Plus the pure
// helpers, and "nothing linked" before 046.

import { JSDOM } from 'jsdom';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GATE_REPO || process.cwd();
const failures = [];
let checks = 0;
function check(label, ok, detail = '') { checks += 1; if (!ok) failures.push(`${label}${detail ? ` — ${detail}` : ''}`); }

const dom = new JSDOM('<!doctype html><html><body><main id="app-main"></main></body></html>', {
  url: 'https://example.github.io/Home-OS/#/settings', pretendToBeVisual: true
});
const { window } = dom;
global.window = window;
global.document = window.document;
Object.defineProperty(global, 'navigator', { value: window.navigator, configurable: true, writable: true });
for (const k of ['HTMLElement', 'Node', 'CustomEvent', 'Event', 'KeyboardEvent', 'URLSearchParams', 'AbortController']) global[k] = window[k];
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.indexedDB = undefined;
window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
const mem = new Map();
global.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
global.sessionStorage = global.localStorage;
global.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
let shared = null;
Object.defineProperty(window.navigator, 'share', { value: async (data) => { shared = data; }, configurable: true });

const ME = 'h-mum';
let missing = false;
const links = [
  { id: 'l1', created_at: '2026-12-01', home_id: ME, linked_id: 'h-sam', home_name: 'Wrights', linked_name: 'Sam', where_words: 'Bristol', share_recipes: true, send_meals: true, back_recipes: false },
  { id: 'l2', created_at: '2026-12-02', home_id: 'h-gran', linked_id: ME, home_name: 'Gran', linked_name: 'Wrights', where_words: null, share_recipes: true, send_meals: false, back_recipes: false }
];
const invites = [];
const sent = [{ id: 's1', created_at: '2026-12-03', status: 'new', meal_id: 'gm1', meal_name: 'Gran’s stew', from_name: 'Gran', note: 'Lovely in the cold', to_household: ME, copied_meal_id: null }];
const inserted = [];
const updated = [];
const rpcs = [];

function builder(table) {
  const b = {}; const eqs = {};
  let op = 'select'; let row = null;
  for (const m of ['select', 'neq', 'gt', 'gte', 'lt', 'lte', 'order', 'limit', 'range', 'in', 'is', 'not', 'or', 'match', 'filter', 'ilike', 'upsert']) b[m] = () => b;
  b.insert = (r) => { op = 'insert'; row = r; return b; };
  b.update = (r) => { op = 'update'; row = r; return b; };
  b.delete = () => { op = 'delete'; return b; };
  b.eq = (k, v) => { eqs[k] = v; return b; };
  b.single = () => b; b.maybeSingle = () => b;
  b.then = (res, rej) => {
    const gone = { data: null, error: { code: '42P01', message: `relation "${table}" does not exist` } };
    if (missing && ['household_links', 'household_link_invites', 'sent_meals'].includes(table)) return Promise.resolve(gone).then(res, rej);
    let data = [];
    if (op === 'insert') {
      inserted.push({ table, row });
      data = table === 'household_link_invites' ? { ...row, id: 'i1', expires_at: '2099-01-01' } : row;
      if (table === 'household_link_invites') invites.push(data);
    } else if (op === 'update') {
      updated.push({ table, row, eqs });
    } else if (table === 'households') data = [{ id: ME, name: 'Wrights' }];
    else if (table === 'household_members') data = [{ id: 'mm', user_id: 'u1', display_name: 'Graeme', role: 'owner' }];
    else if (table === 'household_links') data = links;
    else if (table === 'household_link_invites') data = invites;
    else if (table === 'sent_meals') data = eqs.link_id ? [] : sent;
    else if (table === 'meals') data = eqs.household_id ? [{ id: 'gm1', name: 'Gran’s stew', prep_minutes: 10, cook_minutes: 90 }] : [{ id: 'm1', name: 'Fish pie' }];
    else if (table === 'household_entitlements') data = [{ plan: 'hearth', hearth_until: null }];
    return Promise.resolve({ data, error: null }).then(res, rej);
  };
  return b;
}
const rpc = async (name, args) => {
  rpcs.push({ name, args });
  if (missing) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
  if (name === 'peek_link_invite') return { data: { reason: 'ok', from_name: 'Mum', linked_name: 'Sam', share_recipes: true, send_meals: true }, error: null };
  if (name === 'redeem_link_invite') return { data: 'ok', error: null };
  if (name === 'set_link_sharing') return { data: 'ok', error: null };
  if (name === 'copy_linked_meal') return { data: 'copy-1', error: null };
  if (name === 'hearth_via_link') return { data: false, error: null };
  return { data: null, error: null };
};
globalThis.__HOME_OS_SUPABASE_STUB__ = { from: builder, rpc, auth: { getSession: async () => ({ data: { session: null }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };

const imp = (p) => import(pathToFileURL(path.join(REPO, p)).href);
const L = await imp('js/data/linkedHomes.js');
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

// ---- Pure ---------------------------------------------------------------------
const a = L.linkSide(links[0], ME);
const b = L.linkSide(links[1], ME);
check('I linked Sam: my side is home, I share recipes and send meals', a.side === 'home' && a.name === 'Sam' && a.iShareRecipes && a.iSendMeals && !a.theyShareRecipes && a.otherId === 'h-sam');
check('Gran linked me: their recipes come to me, mine stay put', b.side === 'linked' && b.name === 'Gran' && b.theyShareRecipes && !b.iShareRecipes && !b.iSendMeals && b.otherId === 'h-gran');
check('summary reads plainly', L.linkSummary(a) === 'Bristol · You can send meals' && L.linkSummary(b) === 'Their family recipes', `${L.linkSummary(a)} / ${L.linkSummary(b)}`);
check('only homes I linked count towards 3', L.homesILinked([a, b]).length === 1 && L.MAX_LINKS === 3);
check('the link address', L.linkHref('abcd2345') === '#/link?code=ABCD2345' && L.codeFromHash('#/link?code=abcd2345') === 'ABCD2345');
check('every reason has words', ['not-found', 'expired', 'used', 'same-home', 'already-linked', 'full', 'missing'].every((r) => L.describeLinkReason(r).length > 10));
check('before 046 is told apart', L.isMissingLinks({ code: '42P01' }) && L.isMissingLinks({ code: 'PGRST202' }) && !L.isMissingLinks({ code: '23505' }));
check('new sent meals first', L.sortSent([{ status: 'saved', created_at: '2' }, { status: 'new', created_at: '1' }])[0].status === 'new');
check('how a sent meal stands', L.sentWords({ status: 'planned' }) === 'On their plan' && L.sentWords({ status: 'new' }) === 'Not opened yet');
const S = await imp('js/components/linkedHomesSection.js');
const msg = S.inviteText({ fromName: 'Wrights', linkedName: 'Sam', url: 'https://x/#/link?code=A' });
check('the invite message names who and carries the link', /^Wrights has linked your home/.test(msg) && /7 days/.test(msg) && msg.endsWith('https://x/#/link?code=A'));
const A = await imp('js/views/linkAccept.js');
check('the invite says what you get', A.offerLines({ share_recipes: true, send_meals: false }).join('|') === 'Their family recipes, kept up to date|Hearth, while their home has it');
const C = await imp('js/components/sentMealsCard.js');
check('sent label', C.sentLabel({ from_name: 'Gran', status: 'saved' }) === 'From Gran, saved for later');

// ---- Settings › Linked homes ----------------------------------------------------
{
  const H = await imp('js/data/hearth.js');
  H.setHearthForTests(true);
  const main = document.getElementById('app-main');
  const sec = S.buildLinkedHomesSection({ household: { id: ME, name: 'Wrights' }, signal: new AbortController().signal });
  main.replaceChildren(sec);
  await tick();
  const rows = [...sec.querySelectorAll('.linked-row')];
  check('both links listed, each a link to its page', rows.length === 2 && rows[0].getAttribute('href') === '#/linked-home?id=l1', String(rows.length));
  check('Gran shows as having linked me', /Linked you/.test(rows[1].textContent));
  const add = [...sec.querySelectorAll('button')].find((x) => /Link someone/.test(x.textContent));
  check('+ Link someone’s home is offered', add && !add.hidden);
  add.click();
  await tick();
  const name = document.getElementById('link-name');
  check('the link sheet asks whose home', Boolean(name));
  name.value = 'Ella';
  document.getElementById('link-where').value = 'Leeds';
  document.getElementById('link-meals').checked = false;
  const go = [...document.querySelectorAll('.sheet button')].find((x) => /Make the link/.test(x.textContent));
  go.click();
  await tick(60);
  const inv = inserted.find((i) => i.table === 'household_link_invites');
  check('the invite is saved with the choices', inv && inv.row.linked_name === 'Ella' && inv.row.where_words === 'Leeds' && inv.row.send_meals === false && inv.row.share_recipes === true && inv.row.code.length === 8);
  check('the invite is shared as a message', shared && /#\/link\?code=/.test(shared.text), shared && shared.text);
  check('the waiting link is listed with Send again', /Waiting for them to accept/.test(sec.textContent) && [...sec.querySelectorAll('button')].some((x) => x.textContent === 'Send again'));
  // Full: 3 homes I linked.
  invites.push({ id: 'i2', code: 'B', linked_name: 'Jo', expires_at: '2099-01-01' });
  const sec2 = S.buildLinkedHomesSection({ household: { id: ME, name: 'Wrights' }, signal: new AbortController().signal });
  main.replaceChildren(sec2);
  await tick();
  const add2 = [...sec2.querySelectorAll('button')].find((x) => /Link someone/.test(x.textContent));
  check('at 3, no more links are offered, and it says why', add2.hidden && /the most there can be/.test(sec2.textContent));
  invites.length = 0;
}

// ---- Accept a link ------------------------------------------------------------------
{
  window.location.hash = '#/link?code=abcd2345';
  const main = document.getElementById('app-main');
  main.replaceChildren();
  const stop = A.render(main);
  await tick();
  check('the accept page says who', /Mum wants to link your home/.test(main.textContent));
  check('sharing back is off unless chosen', document.getElementById('share-back').checked === false);
  document.getElementById('share-back').checked = true;
  [...main.querySelectorAll('button')].find((x) => /Link our homes/.test(x.textContent)).click();
  await tick();
  const red = rpcs.find((r) => r.name === 'redeem_link_invite');
  check('accepting sends the code and the choice', red && red.args.invite_code === 'ABCD2345' && red.args.share_back === true);
  stop();
}

// ---- A linked home --------------------------------------------------------------------
{
  window.location.hash = '#/linked-home?id=l1';
  const V = await imp('js/views/linkedHome.js');
  const main = document.getElementById('app-main');
  main.replaceChildren();
  const stop = V.render(main);
  await tick(60);
  check('the page names their home', main.querySelector('h1').textContent === 'Sam’s home');
  const pick = document.getElementById('send-meal');
  check('my recipes are offered to send', pick && [...pick.options].some((o) => o.value === 'm1'));
  pick.value = 'm1';
  document.getElementById('send-note').value = 'Easy one for a Tuesday';
  [...main.querySelectorAll('button')].find((x) => x.textContent === 'Send').click();
  await tick();
  const s = inserted.find((i) => i.table === 'sent_meals');
  check('the meal is sent to their home with the note', s && s.row.to_household === 'h-sam' && s.row.meal_id === 'm1' && s.row.note === 'Easy one for a Tuesday' && s.row.link_id === 'l1' && s.row.from_name === 'Wrights');
  const box = document.getElementById('share-recipes');
  box.checked = false;
  box.dispatchEvent(new window.Event('change'));
  await tick();
  const set = rpcs.find((r) => r.name === 'set_link_sharing');
  check('sharing changes through the function, my side only', set && set.args.link === 'l1' && set.args.recipes === false && set.args.meals === null);
  check('their recipes are not shown when they do not share', !main.querySelector('.linked-fold'));
  stop();

  window.location.hash = '#/linked-home?id=l2';
  main.replaceChildren();
  const stop2 = V.render(main);
  await tick(60);
  check('a home that linked me: no Send a meal', !document.getElementById('send-meal'));
  const fold = main.querySelector('.linked-fold');
  check('their recipes, folded away', fold && !fold.open);
  fold.open = true;
  fold.dispatchEvent(new window.Event('toggle'));
  await tick();
  const copy = [...fold.querySelectorAll('button')].find((x) => x.textContent === 'Copy to mine');
  check('their recipes list with Copy to mine', Boolean(copy) && /Gran’s stew/.test(fold.textContent));
  copy.click();
  await tick();
  check('copying goes through copy_linked_meal', rpcs.some((r) => r.name === 'copy_linked_meal' && r.args.source === 'gm1') && copy.textContent === 'Copied');
  stop2();
}

// ---- Kitchen: Sent from home ---------------------------------------------------------------
{
  const card = C.sentMealsCard();
  document.getElementById('app-main').replaceChildren(card);
  await tick();
  check('the sent meal shows with its note', !card.hidden && /Gran’s stew/.test(card.textContent) && /Lovely in the cold/.test(card.textContent) && /From Gran/.test(card.textContent));
  const before = rpcs.filter((r) => r.name === 'copy_linked_meal').length;
  [...card.querySelectorAll('button')].find((x) => x.textContent === 'Save for later').click();
  await tick();
  check('Save for later copies the recipe once', rpcs.filter((r) => r.name === 'copy_linked_meal').length === before + 1);
  const ans = updated.find((u) => u.table === 'sent_meals');
  check('and answers it, keeping the copy', ans && ans.row.status === 'saved' && ans.row.copied_meal_id === 'copy-1' && ans.eqs.id === 's1');
  const again = await L.keepSent(sent[0]);
  check('keeping it again reuses the copy', again.ok && again.data === 'copy-1' && rpcs.filter((r) => r.name === 'copy_linked_meal').length === before + 1);
}

// ---- Before 046 ----------------------------------------------------------------------
{
  missing = true;
  const res = await L.listLinks();
  check('before 046: nothing linked, and it says so', res.ok && res.data.length === 0 && res.missing);
  const made = await L.createLinkInvite({ linkedName: 'Sam' });
  check('before 046: making a link says the update is needed', !made.ok && /database update/.test(made.error.message));
  const peek = await L.peekLinkInvite('ABCD2345');
  check('before 046: the accept page explains', !peek.ok && peek.reason === 'missing');
  const toMe = await L.sentToMe();
  check('before 046: nothing sent', toMe.ok && toMe.data.length === 0);
  missing = false;
}

if (failures.length) {
  console.log(`FAIL — ${failures.length} of ${checks} checks`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`PASS — ${checks} checks`);
process.exit(0);
