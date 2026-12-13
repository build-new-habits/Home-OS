// js/views/kitchenShop.js — 13 Dec 2026 v25
// v25: "I have some of these" shows Have it on each row; off by default.
// v24: "Recipes use …" only where the pack is much bigger than needed.
// v23: "Did you make these?" — last week assumed made; tap what wasn't (settleUp).
// v22: Check the cupboard folded into one row, with Have all (quick-use trace).
// v21 (quick-use trace): Shop brings in a plan made a moment ago, and reloads
//     when the plan changes the list while it is open.
// v20 (Hearth): use-by estimated from what a food is when you put it away;
// Probably due about now, from how often you buy things.
// v19 (Graeme's sketch, 4 Dec 2026; Hearth): smart choice. A vague thing
// (greens, potatoes) asks which kind: your usual ticked, the common kinds,
// your own; tick more than one. Remembered; ••• Smart choices asks again.
// v18 (sharing): Split the list under ••• (who's getting what, then send it
// to them); a line says who's getting it; the basket says who got it.
// v17 (quality review, wave 2, from the canvas): the shared head with a To
// buy / What we have switch; + Add something above the list; round ticks;
// only Done shopping on the page; the rest under •••. Free sees no
// Favourites advert.
// v16: who's doing the shop. "I'll go" in one tap, or Change to anyone in
// the household; with two trips, each has its own (data/claims.js words).
// v15: trips are the household's (data/shopTrips.js v3), read on each load.
// v14: the fresh question and fresh things placed on the top-up by themselves
// are Hearth's. Free sets trips and moves things by hand, and sees one quiet
// line when Hearth would have spoken.
// v13 (step 5 of the new planning): trips and sending part of the list.
// Graeme, 30 Nov 2026: "do you want to buy these nearer the time? They might
// not be at their best by the time you plan to use them (only if in a plan)"
// and "send shopping list or element of a shopping list (so not all of it)
// to someone else, like a partner". Fresh things for meals further off than
// they keep are asked about once; Yes makes a top-up trip and they go on it.
// With two trips, a radio group shows one at a time; Move things and Change
// trips sit beside it. Share the list becomes Send to someone, which asks
// what to send: everything or just some (data/shopTrips.js).
// v12 (Graeme, 29 Nov 2026: "In shopping we need to add Favourites and
// Usuals"): both at the top of the list, one tap to add each (Hearth, as
// favourites already were); "regulars" are called Usuals. Things you buy
// moved here from the Kitchen hub, where Future plans takes its place.
// v11 (Phase 46): Pantry left the bottom bar for Upkeep, so "What we have"
// is the first card here, one tap from the list it feeds.
// v10 (Phase 36b, Hearth): Groceries, Household and Toiletries as three
// lists; Favourites and regulars one tap away; the list built for you on
// the day and time you choose, the first time the list opens after it.
// v9 (Phase 35): Where it goes (Fridge › Meat, Fish, Dairy; Freezer; Fruit;
// Veg; Bakery; Cupboard › …; Drinks; Home › …) or Aisle order, chosen with
// one switch and remembered (lib/shopSections.js). Shared text follows it.
// v8: Add everything from the plan, and Clear the list (with a confirm and Undo).
// v7: a list in things you buy (lib/buyable.js): whole items, tins and
// bulbs, loose food rounded up, spoonfuls and staples under Check the
// cupboard. What you bought goes into the pantry, not the recipe fraction.
// Long-life food is not asked for a use-by.
// v6: grouped by kind, like the pantry; put away asks only for a use-by.
// v5: Bought everything — the whole list into the basket and pantry at once.
// v4: Share the list — the phone's share sheet, or copied.
// v3: a blank use-by says what the pantry will estimate instead.
// v2: put away from the basket: where it lives and its use-by, saved to
// the pantry as you type, so nothing has to be scanned in again.
// Kitchen rebuild K8. The shopping list for the kitchen app, as in the
// approved mockup: tick things into the basket, say "have it" for what is
// already in the cupboard, and finish with Done shopping.
//
// shopping.js hands over to this in kitchen-only mode and keeps its own
// screen for the full app.
//
// ---- What each control does to the data ----
// Every state is a real shopping_list_items.status, so a second phone in
// the same household sees it on its next refresh. Nothing here is
// device-only.
//
//   Tick        needed -> bought, and the item goes into the pantry
//               (restockFromPurchase, Phase 11) unless the write was queued
//               offline. Unticking puts it back to needed; the pantry is not
//               reduced, because you did buy it.
//   Have it     needed -> have. Shown under "Already in the cupboard".
//   Need it     have -> needed.
//   Done shopping   folds the basket away and says what went in. It does
//               not delete anything: bought lines are replaced the next
//               time the plan rebuilds the list, as they always were.
//
// ---- One-handed, in a shop ----
// Controls are never disabled mid-write (a dead control reads as a crash),
// every target is at least 44 px, and the tap counts before the network
// answers.
//
// ---- Two phones ----
// There is no realtime channel in this app. The list re-reads when the
// screen comes back into view and every 20 seconds while it is showing,
// which is fast enough for two people in two aisles.

import { pageHead } from '../components/pageHead.js';
import { lastWeekCard } from '../components/lastWeekCard.js';
import { el, field } from '../lib/dom.js';
import { openDetailSheet } from '../components/detailSheet.js';
import { setShopper, pullTrips, readTrips, liveTrips, setTrips, clearTrips, moveFoods, declineFresh, wasDeclined, firstNeeds, freshFlags, topUpDay, tripOf, foodWords, needWords } from '../data/shopTrips.js';
import { shortDay, longDay, addDays, myUserId } from '../data/planLists.js';
import { getHousehold, findSelf } from '../data/household.js';
import { shopperWords } from '../data/claims.js';
import { listItems, setStatus, clearAll, restoreItems, setFor, canSplit, addItem } from '../data/shopping.js';
import { buildWeekIntoList } from '../data/planShopping.js';
import { onListSync, listSyncPending, flushListSync } from '../data/listSync.js';
import { readableName } from '../lib/foodNames.js';
import { confirmDialog } from '../components/confirmDialog.js';
import { shelfFor, loadShelfChoices } from '../data/foodShelves.js';
import { shelfLabel, shelfRank } from '../data/shelves.js';
import { restockFromPurchase, describeRestock, RESTOCK } from '../data/restock.js';
import { buyable } from '../lib/buyable.js';
import { listStock, findByFood, addStock, updateStock, todayIso, defaultShelfLife } from '../data/pantry.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { arrange, readSort, saveSort, SORTS } from '../lib/shopSections.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { vagueKey, optionsFor, pickedNames, readChoices, writeChoice } from '../lib/smartChoice.js';
import { confirmChoice } from '../data/smartChoice.js';
import { useByFor, keepsWords } from '../lib/useBy.js';
import { recordBuy, readBuys, dueSoon, everyWords } from '../data/buyHistory.js';
import { showHearthCard } from '../components/hearthCard.js';
import { LISTS, listOf, readBuild, buildDue, runWeeklyBuild, listFavourites, addFavouriteToList } from '../data/favourites.js';

const REFRESH_MS = 20000;

/** Aisle groups in walking order. */
export function groupByAisle(items) {
  // 4 Oct 2026: by kind (Fruit, Veg, Meat, Dairy…), the same groups as the
  // pantry, in roughly the order a supermarket is walked.
  const groups = new Map();
  for (const item of items) {
    const category = shelfFor(item.foods || {});
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(item);
  }
  return [...groups.entries()]
    .sort((a, b) => shelfRank(a[0]) - shelfRank(b[0]))
    .map(([category, lines]) => ({
      category,
      lines: lines.sort((x, y) => String(x.foods && x.foods.name).localeCompare(String(y.foods && y.foods.name)))
    }));
}

function nameOf(line) {
  // v21: never a code ("bacon-streaky-raw") on the list.
  return readableName(line.foods && line.foods.name) || 'Something';
}

/** What to pick up for this line: see lib/buyable.js. */
export function buyOf(line) {
  return buyable(line, shelfFor((line && line.foods) || {}));
}

function amountOf(line) {
  const b = buyOf(line);
  return b.kind === 'check' ? '' : b.text;
}

/** The line as bought: the whole thing goes into the pantry, not the fraction. */
function asBought(line) {
  const b = buyOf(line);
  return { ...line, qty_needed: b.qty, unit: b.unit || line.unit };
}

/** Days a food keeps before the pantry starts asking; long-life is not asked for a date. */
const LONG_LIFE_DAYS = 90;

/**
 * The list as plain text, for sharing (3 Oct 2026): aisle headings in
 * walking order, one line each, amounts after the name. Only what is still
 * needed; the basket and the cupboard are not shopping.
 */
export function listAsText(items, { title = 'Shopping list', sort = readSort() } = {}) {
  const needed = (items || []).filter((i) => i.status === 'needed');
  if (needed.length === 0) return '';
  const lines = [title];
  const toCheck = needed.filter((i) => buyOf(i).kind === 'check');
  // Phase 35: in the order the list is showing — Where it goes or Aisle order.
  const lineText = (line) => {
    const amount = amountOf(line);
    return `- ${nameOf(line)}${amount ? ` (${amount})` : ''}`;
  };
  for (const group of arrange(needed.filter((i) => buyOf(i).kind !== 'check'), (i) => shelfFor(i.foods || {}), sort)) {
    lines.push('', group.label);
    if (group.subs.length) {
      for (const sub of group.subs) {
        lines.push(`  ${sub.label}`);
        for (const line of sub.lines) lines.push(lineText(line));
      }
    } else {
      for (const line of group.lines) lines.push(lineText(line));
    }
  }
  if (toCheck.length) {
    lines.push('', 'Check the cupboard first');
    for (const line of toCheck) lines.push(`- ${nameOf(line)}`);
  }
  return lines.join('\n');
}

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  let items = [];
  // Open by default: the basket is where things get put away.
  let basketOpen = false; // 1 Dec 2026: folds start folded
  let checkOpen = false;  // v22: Check the cupboard, folded
  let haveMode = false;   // v25: Have it buttons only when asked for
  let timer = null;
  // Pantry rows by food, so the put-away fields start from where a thing
  // already lives. Read once per load.
  let stockByFood = new Map();

  // 30 Nov 2026 (quality review, wave 2): the shared head, warm on Hearth.
  const summary = el('p', { class: 'shop-summary', text: 'Loading the list…' });
  const progress = el('div', { class: 'shop-progress', 'aria-hidden': 'true' });
  const progressFill = el('span', { class: 'shop-progress-fill' });
  progress.appendChild(progressFill);
  // v17: To buy and What we have
  // as one switch in the head; everything else that is not shopping itself
  // sits under ••• (send, add from the plan, arrange, clear).
  const switcher = el('nav', { class: 'shop-switch', 'aria-label': 'Shop' }, [
    el('a', { class: 'shop-switch-on', href: '#/shopping', 'aria-current': 'page', text: 'To buy' }),
    el('a', { href: '#/pantry', text: 'What we have' })
  ]);
  const head = pageHead({ title: 'Shop', more: { label: 'More: send the list, add from the plan, arrange', onClick: (b) => openMenu(b) },
    extra: el('div', { class: 'shop-head-extra' }, [summary, progress, switcher]) });
  head.h1.classList.add('shop-title');
  mountEl.appendChild(head.element);
  loadHearth().catch(() => null).then(() => head.setHearth(isHearth()));
  const header = el('div', { class: 'shop-header' });

  // ---- Phase 35: how the list is arranged --------------------------------
  // A two-option radio group, labelled, remembered on this phone. Changing
  // it re-arranges the list in place and says so.
  let sort = readSort();
  const sortGroup = el('fieldset', { class: 'shop-sort' });
  sortGroup.appendChild(el('legend', { class: 'shop-sort__legend', text: 'Arrange the list' }));
  const sortOptions = el('div', { class: 'shop-sort__options' });
  for (const option of SORTS) {
    const id = `shop-sort-${option.value}`;
    const input = el('input', { type: 'radio', name: 'shop-sort', id, value: option.value, class: 'shop-sort__input' });
    input.checked = option.value === sort;
    input.addEventListener('change', () => {
      if (!input.checked) return;
      sort = option.value;
      saveSort(sort);
      paint();
      status.textContent = `List arranged by ${option.label.toLowerCase()}.`;
    }, { signal });
    sortOptions.append(input, el('label', { for: id, class: 'shop-sort__label', text: option.label }));
  }
  sortGroup.appendChild(sortOptions);

  // ---- Phase 36b (Hearth): three lists ------------------------------------
  // Groceries, Household, Toiletries, by each thing's kind. Free keeps one
  // list; these tabs are not shown there. The basket below stays whole: a
  // trip is one trip.
  let whichList = 'groceries';
  const listGroup = el('fieldset', { class: 'shop-sort shop-lists' });
  listGroup.appendChild(el('legend', { class: 'shop-sort__legend', text: 'Which list' }));
  const listOptions = el('div', { class: 'shop-sort__options' });
  const listLabels = new Map();
  for (const option of LISTS) {
    const id = `shop-list-${option.value}`;
    const input = el('input', { type: 'radio', name: 'shop-list', id, value: option.value, class: 'shop-sort__input' });
    input.checked = option.value === whichList;
    input.addEventListener('change', () => {
      if (!input.checked) return;
      whichList = option.value;
      paint();
      status.textContent = `${option.label} list.`;
    }, { signal });
    const label = el('label', { for: id, class: 'shop-sort__label', text: option.label });
    listLabels.set(option.value, label);
    listOptions.append(input, label);
  }
  listGroup.appendChild(listOptions);
  listGroup.hidden = true;
  header.appendChild(listGroup);
  mountEl.appendChild(header);

  const pantryCard = el('a', { class: 'hub-link shop-pantry-link', href: '#/pantry' });
  const pantryText = el('span', { class: 'hub-text' });
  pantryText.append(el('span', { class: 'hub-title', text: 'What we have' }),
    el('span', { class: 'hub-blurb', text: 'The pantry: what’s in the cupboards, fridge and freezer.' }));
  pantryCard.append(pantryText, el('span', { class: 'hub-chevron', 'aria-hidden': 'true', text: '›' }));

  // v12: Favourites and Usuals, one tap each, above the list they feed.
  // v23 (12 Dec 2026): the past week is assumed made; ask once what wasn't.
  mountEl.appendChild(lastWeekCard());
  const quick = el('section', { class: 'shop-quick', 'aria-labelledby': 'shop-quick-h' });
  mountEl.appendChild(quick);
  let favourites = null; // null until read; [] when there are none

  // v13: trips. Asked about fresh things, or a choice of trip.
  const tripsWrap = el('section', { class: 'shop-trips', 'aria-label': 'Shopping trips' });
  mountEl.appendChild(tripsWrap);
  let needs = new Map();
  let needsFor = '';
  let whichTrip = 0;
  let forceTrips = false;
  let members = [];
  let self = null;

  const status = el('p', { class: 'visually-hidden', role: 'status', 'aria-live': 'polite' });
  mountEl.appendChild(status);

  // v19: smart choice (Hearth): a vague thing is asked about, one at a time.
  const smartWrap = el('section', { class: 'smart-check', 'aria-labelledby': 'smart-check-h' });
  smartWrap.hidden = true;
  mountEl.appendChild(smartWrap);
  const leftAlone = new Set();
  // v20: things you buy every so often, probably due again (Hearth).
  const dueWrap = el('section', { class: 'smart-check shop-due', 'aria-labelledby': 'shop-due-h' });
  dueWrap.hidden = true;
  mountEl.appendChild(dueWrap);
  const estimatedFor = new Set();

  const listWrap = el('div', { class: 'shop-groups' });
  mountEl.appendChild(listWrap);

  const basket = el('details', { class: 'shop-fold shop-basket' });
  const basketSummary = el('summary');
  basket.appendChild(basketSummary);
  const basketList = el('ul', { class: 'shop-fold-list' });
  basket.appendChild(basketList);
  basket.addEventListener('toggle', () => { basketOpen = basket.open; }, { signal });
  mountEl.appendChild(basket);

  const cupboard = el('details', { class: 'shop-fold' });
  const cupboardSummary = el('summary');
  cupboard.appendChild(cupboardSummary);
  const cupboardList = el('ul', { class: 'shop-fold-list' });
  cupboard.appendChild(cupboardList);
  mountEl.appendChild(cupboard);

  const actions = el('div', { class: 'shop-actions' });
  const doneBtn = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Done shopping' });
  const addLink = el('a', { class: 'btn btn-block', href: '#/shopping-add', text: 'Add something to the list' });
  // Phase 36b: favourites, regulars and the weekly list (Hearth).
  const favLink = el('a', { class: 'btn btn-block', href: '#/shop-favourites', text: 'Change favourites and usuals' });
  // v12: Things you buy lives with the list now.
  const foodsLink = el('a', { class: 'btn btn-block', href: '#/foods', text: 'Things you buy' });
  favLink.addEventListener('click', (event) => {
    if (isHearth()) return;
    event.preventDefault();
    showHearthCard('favourites');
  }, { signal });
  // 3 Oct 2026: send the list anywhere — a partner, WhatsApp, Notes, or
  // pasted into a supermarket's own list. The phone's share sheet where
  // there is one; copied to the clipboard where there is not.
  // v13: Send to someone — all of it, or just some.
  const shareBtn = el('button', { type: 'button', class: 'btn btn-block', text: 'Send to someone', 'aria-haspopup': 'dialog' });
  async function sendText(text) {
    try {
      if ('share' in navigator) {
        await navigator.share({ title: 'Shopping list', text });
        return true;
      }
      await navigator.clipboard.writeText(text);
      const words = 'Copied. Paste it into a message.';
      showToast(words);
      announce(words);
      return true;
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      if (error && error.name === 'AbortError') return false;
      showToast('The list could not be sent from here. Try again.');
      return false;
    }
  }
  shareBtn.addEventListener('click', () => {
    const needed = items.filter((i) => i.status === 'needed');
    if (!needed.length) { showToast('Nothing left to buy, so nothing to send.'); return; }
    const trips = liveTrips(readTrips(), todayIso());
    openDetailSheet({
      title: 'Send to someone',
      subtitle: 'All of it, or just the things you want them to get.',
      returnFocusTo: shareBtn,
      build(body, api) {
        const chosen = new Set();
        const allBox = el('input', { type: 'checkbox', id: 'shop-send-all' });
        body.appendChild(el('label', { for: 'shop-send-all', class: 'list-choose-all' }, [allBox, document.createTextNode('Everything on the list')]));
        const set = el('fieldset', { class: 'days-fill-set' }, [el('legend', { text: 'Or choose' })]);
        const boxes = [];
        for (const line of needed.slice().sort((a, b) => nameOf(a).localeCompare(nameOf(b)))) {
          const id = `shop-send-${line.id}`;
          const box = el('input', { type: 'checkbox', id });
          const amount = amountOf(line);
          const trip = trips.length > 1 ? ` (${trips[tripOf(line, readTrips(), trips, needs, { auto: isHearth() })].label.toLowerCase()})` : '';
          box.addEventListener('change', () => {
            if (box.checked) chosen.add(line.id); else chosen.delete(line.id);
            allBox.checked = chosen.size === needed.length;
            allBox.indeterminate = chosen.size > 0 && chosen.size < needed.length;
            go.textContent = chosen.size ? `Send ${chosen.size}` : 'Send';
          });
          boxes.push([box, line]);
          set.appendChild(el('label', { for: id, class: 'list-day-option days-fill-option' }, [box,
            el('span', { text: `${nameOf(line)}${amount ? `, ${amount}` : ''}${trip}` })]));
        }
        allBox.addEventListener('change', () => {
          chosen.clear();
          for (const [box, line] of boxes) { box.checked = allBox.checked; if (allBox.checked) chosen.add(line.id); }
          go.textContent = chosen.size ? `Send ${chosen.size}` : 'Send';
        });
        body.appendChild(set);
        const go = el('button', { type: 'button', class: 'btn btn-primary', text: 'Send' });
        go.addEventListener('click', async () => {
          const pick = needed.filter((i) => chosen.has(i.id));
          if (!pick.length) { announce('Tick what to send first.'); return; }
          const text = listAsText(pick, { title: pick.length === needed.length ? 'Shopping list' : 'Could you get these?' });
          if (await sendText(text)) api.close();
        });
        body.appendChild(go);
      }
    });
  }, { signal });
  // 3 Oct 2026: a delivery arrived, or one big shop. Every line still on
  // the list goes in the basket and the pantry at once, rather than forty
  // ticks. Each can still be unticked.
  const allBtn = el('button', { type: 'button', class: 'btn btn-block', text: 'Bought everything' });
  allBtn.addEventListener('click', async () => {
    const needed = items.filter((i) => i.status === 'needed');
    if (!needed.length) return;
    for (const line of needed) line.status = 'bought';
    paint();
    let failed = 0;
    for (const line of needed) {
      const result = await setStatus(line.id, 'bought');
      if (destroyed) return;
      if (!result.ok) { line.status = 'needed'; failed += 1; continue; }
      if (!result.queued) await restockFromPurchase(asBought(line), line.foods || {});
      if (destroyed) return;
    }
    paint();
    const words = failed
      ? `${needed.length - failed} in the basket and the pantry. ${failed} did not save; they are still on the list.`
      : `All ${needed.length} in the basket and the pantry.`;
    status.textContent = words;
    showToast(words);
  }, { signal });
  // ---- From the plan, and clearing (4 Oct 2026) ----
  // "I need a clear all for the shopping list. Then add all ingredients
  // from the plan." Add from the plan rebuilds the plan's part of the list
  // for your food week (and the next one on its last day); things you
  // added by hand and things in the basket stay.
  const fromPlanBtn = el('button', { type: 'button', class: 'btn btn-block shop-from-plan', text: 'Add everything from the plan' });
  fromPlanBtn.addEventListener('click', async () => {
    fromPlanBtn.disabled = true;
    fromPlanBtn.textContent = 'Working out what the plan needs…';
    const result = await buildWeekIntoList('this');
    fromPlanBtn.disabled = false;
    fromPlanBtn.textContent = 'Add everything from the plan';
    if (destroyed) return;
    if (!result.ok) { showToast('The plan could not be read. Check your connection and try again.'); return; }
    const n = (result.data.items || []).filter((i) => i.shortfall > 0).length;
    const words = n
      ? `${n} thing${n === 1 ? '' : 's'} from your plan on the list. What the pantry already has is left off.`
      : 'Nothing to add: the pantry covers everything planned, or nothing is planned yet.';
    status.textContent = words;
    showToast(words);
    await load();
  }, { signal });

  const clearBtn = el('button', { type: 'button', class: 'btn btn-block btn-quiet shop-clear', text: 'Clear the list' });
  clearBtn.addEventListener('click', async () => {
    if (!items.length) { showToast('The list is already clear.'); return; }
    const sure = await confirmDialog({
      title: 'Clear the shopping list?',
      message: `All ${items.length} go: what is still to buy, the basket, and anything you added yourself. Nothing in the pantry changes. You can undo straight afterwards.`,
      confirmLabel: 'Clear the list',
      cancelLabel: 'Keep it'
    });
    if (!sure || destroyed) return;
    const result = await clearAll();
    if (destroyed) return;
    if (!result.ok) { showToast('Not everything could be cleared. Check your connection and try again.'); await load(); return; }
    const removed = result.data;
    items = [];
    paint();
    const words = `The list is clear (${removed.length} removed).`;
    status.textContent = words;
    showToast(words, {
      undo: async () => {
        const back = await restoreItems(removed);
        if (destroyed) return;
        showToast(back.ok ? 'The list is back.' : 'It could not be put back. Use Add everything from the plan.');
        await load();
      }
    });
    fromPlanBtn.focus();
  }, { signal });

  actions.append(doneBtn);
  mountEl.appendChild(actions);
  addLink.className = 'shop-add-row';
  addLink.textContent = '+ Add something';
  listWrap.before(addLink);

  // ---- v18: split the list ----------------------------------------------------
  // Graeme, 30 Nov 2026: shopping together. Choose someone, tick what they're
  // getting (the bakery, the chemist on their way home), then send them it.
  function memberName(id) { const m = members.find((x) => x.id === id); return m ? m.display_name : 'Someone'; }

  function openSplit(opener) {
    const others = members.filter((m) => !self || m.id !== self.id);
    let who = others[0] ? others[0].id : null;
    openDetailSheet({
      title: 'Split the list',
      subtitle: 'Who’s getting some of it?',
      returnFocusTo: opener,
      build(body, api) {
        if (!canSplit()) { body.appendChild(el('p', { text: 'Splitting the list needs the latest database update (041). Everything else works as before.' })); return; }
        const chips = el('div', { class: 'upkeep-often-chips', role: 'group', 'aria-label': 'Who' });
        const list = el('fieldset', { class: 'days-fill-set' }, [el('legend', { text: 'What they’re getting' })]);
        const boxes = new Map();
        const needed = () => items.filter((i) => i.status === 'needed');
        function paintList() {
          list.querySelectorAll('label').forEach((n) => n.remove());
          boxes.clear();
          for (const line of needed()) {
            const id = `shop-split-${line.id}`;
            const box = el('input', { type: 'checkbox', id });
            box.checked = line.for_member_id === who;
            boxes.set(line.id, box);
            list.appendChild(el('label', { for: id, class: 'list-day-option days-fill-option' }, [box, el('span', { text: nameOf(line) })]));
          }
        }
        for (const m of others) {
          const b = el('button', { type: 'button', class: 'chip-toggle', 'aria-pressed': String(m.id === who), text: m.display_name });
          b.addEventListener('click', () => { who = m.id; for (const c of chips.children) c.setAttribute('aria-pressed', String(c === b)); paintList(); });
          chips.appendChild(b);
        }
        const save = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Save and send it to them' });
        save.addEventListener('click', async () => {
          const mine = [...boxes].filter(([, box]) => box.checked).map(([id]) => id);
          const off = needed().filter((l) => l.for_member_id === who && !mine.includes(l.id)).map((l) => l.id);
          const a = await setFor(mine, who);
          const b2 = await setFor(off, null);
          if (!a.ok || !b2.ok) { showToast((a.error || b2.error).message); return; }
          for (const l of items) { if (mine.includes(l.id)) l.for_member_id = who; else if (off.includes(l.id)) l.for_member_id = null; }
          api.close();
          paint();
          const theirs = items.filter((l) => l.status === 'needed' && l.for_member_id === who);
          if (theirs.length) await sendText(`For ${memberName(who)}: ${theirs.map((l) => nameOf(l)).join(', ')}.`);
          const words = `${memberName(who)} is getting ${theirs.length} thing${theirs.length === 1 ? '' : 's'}.`;
          showToast(words); announce(words);
        });
        body.append(chips, list, save);
        paintList();
      }
    });
  }

  // ---- ••• : the rest, in one sheet (v17) ----------------------------------
  function openMenu(opener) {
    openDetailSheet({
      title: 'Shop',
      returnFocusTo: opener,
      build(body, api) {
        const sortRow = el('div', { class: 'shop-menu-sort', role: 'group', 'aria-label': 'Arrange the list' });
        for (const option of SORTS) {
          const b = el('button', { type: 'button', class: 'btn', 'aria-pressed': String(option.value === sort), text: option.label });
          b.addEventListener('click', () => {
            const input = sortGroup.querySelector(`#shop-sort-${option.value}`);
            if (input) { input.checked = true; input.dispatchEvent(new Event('change')); }
            api.close();
          });
          sortRow.appendChild(b);
        }
        // Each row closes this sheet, then does what the old button did, so
        // a second sheet (Send to someone) never opens on top of this one.
        const ul = el('ul', { class: 'plan-home-actions' });
        // v18: split the list, when there is someone to split it with.
        if (members.length > 1) {
          const split = el('button', { type: 'button', class: 'plan-home-action', text: 'Split the list' });
          split.addEventListener('click', () => { api.close(); setTimeout(() => openSplit(opener), 0); });
          ul.appendChild(el('li', {}, [split]));
        }
        for (const original of [fromPlanBtn, shareBtn, allBtn, foodsLink, favLink, clearBtn]) {
          if (original.hidden) continue;
          const b = el('button', { type: 'button', class: 'plan-home-action', text: original.textContent });
          b.addEventListener('click', () => { api.close(); setTimeout(() => original.click(), 0); });
          ul.appendChild(el('li', {}, [b]));
        }
        if (isHearth()) {
          const smart = el('button', { type: 'button', class: 'plan-home-action', text: 'Smart choices' });
          smart.addEventListener('click', () => { api.close(); setTimeout(() => openChoices(opener), 0); });
          ul.appendChild(el('li', {}, [smart]));
        }
        const plan = el('a', { class: 'plan-home-action', href: '#/plan-this-week', text: 'Change the plan' });
        ul.appendChild(el('li', {}, [plan]));
        body.append(el('p', { class: 'shop-sort__legend', text: 'Arrange the list' }), sortRow, ul);
      }
    });
  }

  const buildLink = el('p', { class: 'shop-build' });
  buildLink.appendChild(document.createTextNode('The list follows your plan. '));
  buildLink.appendChild(el('a', { href: '#/plan-this-week', text: 'Change the plan' }));

  // ------------------------------------------------------------- paint
  /** v12: Favourites and Usuals, each with Add. Hearth; Free sees one line. */
  function paintQuick() {
    quick.replaceChildren(el('h2', { id: 'shop-quick-h', text: 'Favourites and usuals' }));
    // v17: Free sees nothing here, not an advert; the ••• menu says what Hearth adds.
    quick.hidden = !isHearth();
    if (!isHearth()) {
      const b = el('button', { type: 'button', class: 'btn btn-block', text: 'About favourites and usuals' });
      b.addEventListener('click', () => showHearthCard('favourites'), { signal });
      quick.append(el('p', { class: 'field-hint', text: 'Keep the things you buy often one tap away. Part of Hearth.' }), b);
      return;
    }
    if (favourites === null) { quick.appendChild(el('p', { class: 'field-hint', text: 'Loading…' })); return; }
    if (!favourites.length) {
      quick.append(el('p', { class: 'field-hint', text: 'None yet. Star things in Things you buy, or add them here.' }),
        el('a', { class: 'btn btn-block', href: '#/shop-favourites', text: 'Add favourites and usuals' }));
      return;
    }
    const groups = [
      ['shop-usuals', 'Usuals', favourites.filter((f) => f.every)],
      ['shop-favs', 'Favourites', favourites.filter((f) => !f.every)]
    ];
    for (const [id, title, list] of groups) {
      if (!list.length) continue;
      const fold = el('details', { class: 'shop-fold shop-quick-fold' });
      fold.open = false; // 1 Dec 2026: folds start folded
      fold.appendChild(el('summary', { text: `${title} · ${list.length}` }));
      const ul = el('ul', { class: 'shop-fold-list' });
      for (const fav of list) {
        const nm = readableName(fav.foods && fav.foods.name) || 'Something';
        const onList = items.some((i) => i.food_id === fav.food_id && i.status === 'needed');
        const li = el('li', { class: 'shop-quick-row' });
        li.appendChild(el('span', { class: 'shop-quick-name', text: nm }));
        const b = el('button', { type: 'button', class: 'btn btn-small', text: onList ? 'On the list' : 'Add',
          'aria-label': onList ? `${nm} is on the list` : `Add ${nm} to the list` });
        b.disabled = onList;
        b.addEventListener('click', async () => {
          b.disabled = true;
          const out = await addFavouriteToList(fav, items);
          if (destroyed) return;
          if (!out.ok) { b.disabled = false; showToast(`${nm} didn’t go on. Try again.`); return; }
          showToast(`${nm} is on the list.`);
          await load();
        }, { signal });
        li.appendChild(b);
        ul.appendChild(li);
      }
      fold.appendChild(ul);
      quick.appendChild(fold);
    }
    quick.appendChild(el('a', { class: 'btn btn-quiet', href: '#/shop-favourites', text: 'Change favourites and usuals' }));
  }

  function paint() {
    paintQuick();
    const needed = items.filter((i) => i.status === 'needed');
    const bought = items.filter((i) => i.status === 'bought');
    const have = items.filter((i) => i.status === 'have');
    const total = needed.length + bought.length;
    const toCheck = needed.filter((i) => buyOf(i).kind === 'check');
    const allToBuy = needed.filter((i) => buyOf(i).kind !== 'check');
    // Phase 36b: on Hearth, the list showing is one of three.
    const listKind = (i) => listOf(shelfFor(i.foods || {}));
    const threeLists = isHearth();
    listGroup.hidden = !threeLists;
    if (threeLists) {
      for (const option of LISTS) {
        const n = allToBuy.filter((i) => listKind(i) === option.value).length;
        listLabels.get(option.value).textContent = `${option.label} (${n})`;
      }
    }
    // v13: with two trips, one trip at a time.
    const tripState = readTrips();
    const trips = liveTrips(tripState, todayIso());
    if (whichTrip >= trips.length) whichTrip = 0;
    paintTrips(needed, trips, tripState);
    const onTrip = trips.length > 1 ? allToBuy.filter((i) => tripOf(i, tripState, trips, needs, { auto: isHearth() }) === whichTrip) : allToBuy;
    const toBuy = threeLists ? onTrip.filter((i) => listKind(i) === whichList) : onTrip;

    summary.textContent = total === 0
      ? 'Nothing to buy.'
      : `${toBuy.length} to buy${toCheck.length ? `, ${toCheck.length} to check` : ''}, ${bought.length} in the basket`;
    progressFill.style.width = total ? `${Math.round((bought.length / total) * 100)}%` : '0%';
    allBtn.hidden = needed.length < 2;

    paintSmart(needed);
    paintDue();
    listWrap.replaceChildren();
    if (needed.length === 0) {
      const empty = el('div', { class: 'shop-empty' });
      empty.appendChild(el('p', { class: 'shop-empty-title', text: total === 0 ? 'The list is clear.' : 'Everything is in the basket.' }));
      empty.appendChild(el('p', { class: 'field-hint', text: total === 0
        ? 'Plan some meals and what they need appears here on its own.'
        : 'Tap Done shopping when you are finished.' }));
      listWrap.appendChild(empty);
    }
    if (threeLists && needed.length && !toBuy.length) {
      const label = (LISTS.find((o) => o.value === whichList) || LISTS[0]).label;
      listWrap.appendChild(el('p', { class: 'shop-empty-title', text: `Nothing on the ${label} list.` }));
    }
    // v25 (13 Dec trace: 41 controls, a "Have it" on every row): one switch
    // for "I have some of these". Off, a row is a tick for the basket; on,
    // each row shows Have it. The list reads as a list.
    if (toBuy.length) {
      const haveSwitch = el('button', { type: 'button', class: 'btn btn-small shop-have-mode', 'aria-pressed': String(haveMode),
        text: 'I have some of these' });
      haveSwitch.addEventListener('click', () => {
        haveMode = !haveMode;
        paint();
        announce(haveMode ? 'Tap Have it on anything you already have.' : 'Tick things as they go in the basket.');
        const again = listWrap.querySelector('.shop-have-mode');
        if (again) again.focus();
      }, { signal });
      listWrap.appendChild(haveSwitch);
    }
    for (const group of arrange(toBuy, (i) => shelfFor(i.foods || {}), sort)) {
      const section = el('section', { class: 'shop-group', 'aria-labelledby': `aisle-${group.key}` });
      section.appendChild(el('h2', { id: `aisle-${group.key}`, class: 'shop-aisle', text: group.label }));
      if (group.subs.length) {
        // Fridge › Meat, Fish, Dairy and eggs; Cupboard › Tins and jars…
        for (const sub of group.subs) {
          section.appendChild(el('h3', { class: 'shop-subaisle', text: sub.label }));
          const ul = el('ul', { class: 'shop-lines' });
          for (const line of sub.lines) ul.appendChild(neededRow(line));
          section.appendChild(ul);
        }
      } else {
        const ul = el('ul', { class: 'shop-lines' });
        for (const line of group.lines) ul.appendChild(neededRow(line));
        section.appendChild(ul);
      }
      listWrap.appendChild(section);
    }
    // Spoonfuls and staples: a question about the cupboard, not a quantity.
    // v22 (quick-use trace): folded, so the list is what to buy. "52 rows,
    // each with Have it — in the shop I want to tick, not read." Starts
    // folded (fold-outs start collapsed) and stays as you left it.
    if (toCheck.length) {
      const sorted = toCheck.sort((x, y) => nameOf(x).localeCompare(nameOf(y)));
      const fold = el('details', { class: 'shop-group shop-check-group' });
      fold.open = checkOpen;
      fold.addEventListener('toggle', () => { checkOpen = fold.open; });
      const few = sorted.slice(0, 3).map(nameOf).join(', ');
      fold.appendChild(el('summary', { class: 'shop-aisle', text: `Check the cupboard (${sorted.length}): ${few}${sorted.length > 3 ? '…' : ''}` }));
      fold.appendChild(el('p', { class: 'field-hint shop-check-hint', text: 'Small amounts of things most kitchens keep. Have it if there is some; tick it if you buy one.' }));
      const all = el('button', { type: 'button', class: 'btn btn-small', text: `Have all ${sorted.length}` });
      all.addEventListener('click', async () => {
        all.disabled = true;
        let failed = 0;
        for (const line of sorted) { const r = await setStatus(line.id, 'have', self ? self.id : null); if (!r.ok) failed += 1; }
        if (destroyed) return;
        const msg = failed ? 'Some of those did not save. Try again.' : `${sorted.length} things marked as in the cupboard.`;
        showToast(msg); announce(msg);
        await load();
      });
      fold.appendChild(all);
      const ul = el('ul', { class: 'shop-lines' });
      for (const line of sorted) ul.appendChild(neededRow(line));
      fold.appendChild(ul);
      listWrap.appendChild(fold);
    }

    basket.hidden = bought.length === 0;
    basketSummary.textContent = `In the basket: put it away (${bought.length})`;
    basket.open = basketOpen;
    basketList.replaceChildren(...bought.map(basketRow));

    cupboard.hidden = have.length === 0;
    cupboardSummary.textContent = `Already in the cupboard (${have.length})`;
    cupboardList.replaceChildren(...have.map(haveRow));

    doneBtn.hidden = bought.length === 0;
  }

  // ---- v20: probably due about now -------------------------------------------
  function paintDue() {
    if (dueWrap.contains(document.activeElement)) return;
    const onList = new Set(items.filter((i) => i.status === 'needed').map((i) => i.food_id));
    const due = isHearth() ? dueSoon(readBuys(), todayIso(), onList).slice(0, 5) : [];
    dueWrap.hidden = !due.length;
    dueWrap.replaceChildren();
    if (!due.length) return;
    dueWrap.appendChild(el('h2', { id: 'shop-due-h', class: 'smart-check-h', text: 'Probably due about now' }));
    const ul = el('ul', { class: 'shop-due-list' });
    for (const d of due) {
      const add = el('button', { type: 'button', class: 'btn btn-small', text: 'Add' });
      add.setAttribute('aria-label', `Add ${d.name} to the list`);
      add.addEventListener('click', async () => {
        add.disabled = true;
        const res = await addItem({ food_id: d.food_id, qty_needed: null, unit: 'item', source: 'usual' });
        if (destroyed) return;
        if (!res.ok) { add.disabled = false; showToast('That did not save. Try again.'); return; }
        const msg = `${d.name} added.`;
        showToast(msg); announce(msg);
        await load();
      });
      ul.appendChild(el('li', { class: 'shop-due-line' }, [
        el('span', { class: 'plan-home-name' }, [
          el('span', { class: 'plan-home-meal', text: d.name }),
          el('span', { class: 'plan-home-note', text: `You buy it ${everyWords(d.every)}` })
        ]), add
      ]));
    }
    dueWrap.appendChild(ul);
  }

  // ---- v19: smart choice ---------------------------------------------------
  function paintSmart(needed) {
    if (smartWrap.contains(document.activeElement)) return;
    const line = isHearth() ? needed.find((i) => !leftAlone.has(i.id) && vagueKey(nameOf(i))) : null;
    smartWrap.hidden = !line;
    smartWrap.replaceChildren();
    if (!line) return;
    const key = vagueKey(nameOf(line));
    const known = [...stockByFood.values()].map((r) => (r.foods && r.foods.name) || '')
      .concat(items.filter((i) => i.status !== 'needed').map(nameOf));
    const options = optionsFor(key, known);
    const remembered = readChoices()[key] || [];
    const amount = formatQty(line);
    const qty = amount ? `, ${amount}` : '';
    smartWrap.appendChild(el('h2', { id: 'smart-check-h', class: 'smart-check-h', text: 'Check this one' }));
    smartWrap.appendChild(el('p', { class: 'smart-check-q', text: `${nameOf(line)}${qty}. Which kind? Tick all you want.` }));
    const set = el('fieldset', { class: 'smart-check-set' }, [el('legend', { class: 'visually-hidden', text: `Which ${nameOf(line).toLowerCase()}?` })]);
    const chips = el('div', { class: 'smart-check-chips' });
    const boxes = options.map((o, i) => {
      const id = `smart-${i}`;
      const box = el('input', { type: 'checkbox', id, value: o.name });
      box.checked = remembered.length ? remembered.includes(o.name) : (o.usual && options.filter((x) => x.usual)[0] === o);
      chips.appendChild(el('label', { for: id, class: 'smart-check-chip' }, [box, el('span', { text: o.usual ? `${o.name} · usual` : o.name })]));
      return box;
    });
    set.appendChild(chips);
    smartWrap.appendChild(set);
    const own = el('input', { type: 'text', id: 'smart-own', maxlength: '120', autocomplete: 'off' });
    smartWrap.appendChild(field('Or add your own', own));
    const err = el('p', { class: 'field-error', role: 'alert' });
    const yes = el('button', { type: 'button', class: 'btn btn-primary', text: 'That’s it' });
    const leave = el('button', { type: 'button', class: 'btn', text: 'Leave it as it is' });
    smartWrap.append(err, el('div', { class: 'list-add-buttons' }, [yes, leave]));
    leave.addEventListener('click', () => {
      leftAlone.add(line.id);
      announce(`${nameOf(line)} left as it is.`);
      paint();
    });
    yes.addEventListener('click', async () => {
      err.textContent = '';
      const names = pickedNames(boxes.filter((b) => b.checked).map((b) => b.value), own.value);
      if (!names.length) { err.textContent = 'Tick a kind or add your own.'; return; }
      yes.disabled = true;
      const res = await confirmChoice(line, key, names);
      if (destroyed) return;
      yes.disabled = false;
      if (!res.ok) { err.textContent = (res.error && res.error.message) || 'That did not save. Try again.'; return; }
      const msg = `${nameOf(line)}: ${names.join(', ')}. Remembered for next time.`;
      showToast(msg); announce(msg);
      own.blur();
      await load();
    });
  }

  function formatQty(line) {
    const q = Number(line.qty_needed);
    if (!Number.isFinite(q) || q <= 0) return '';
    if (line.unit === 'g') return q >= 1000 ? `${Math.round(q / 100) / 10} kg` : `${Math.round(q)} g`;
    if (line.unit === 'ml') return q >= 1000 ? `${Math.round(q / 100) / 10} litres` : `${Math.round(q)} ml`;
    return `${Math.round(q * 10) / 10}`;
  }

  /** v19: the kinds remembered for vague words, each can be asked again. */
  function openChoices(opener) {
    openDetailSheet({
      title: 'Smart choices',
      subtitle: 'What you chose for a vague word. Ask again and the next list asks you.',
      returnFocusTo: opener,
      build(body) {
        const ul = el('ul', { class: 'plan-home-actions' });
        const paintList = () => {
          ul.replaceChildren();
          const all = readChoices();
          const keys = Object.keys(all);
          if (!keys.length) { ul.appendChild(el('li', { class: 'plate-empty' }, [el('p', { text: 'None yet. Shop asks when something on the list could be more than one kind.' })])); return; }
          for (const k of keys) {
            const b = el('button', { type: 'button', class: 'plan-home-action' }, [
              el('span', { class: 'plan-home-name' }, [el('span', { class: 'plan-home-meal', text: k.charAt(0).toUpperCase() + k.slice(1) }), el('span', { class: 'plan-home-note', text: all[k].join(', ') })]),
              el('span', { class: 'plan-home-note', text: 'Ask again' })
            ]);
            b.setAttribute('aria-label', `${k}: ${all[k].join(', ')}. Ask again`);
            b.addEventListener('click', () => { writeChoice(k, []); announce(`Shop will ask about ${k} again.`); paintList(); });
            ul.appendChild(el('li', {}, [b]));
          }
        };
        paintList();
        body.appendChild(ul);
      }
    });
  }

  // ---- v13: trips ---------------------------------------------------------
  function paintTrips(needed, trips, tripState) {
    // A refresh on the timer never rebuilds this under a finger; a choice
    // made here (forceTrips) always does.
    if (!forceTrips && tripsWrap.contains(document.activeElement) && document.activeElement.type !== 'radio') return;
    forceTrips = false;
    tripsWrap.replaceChildren();
    const today = todayIso();
    if (members.length > 1 && needed.length) tripsWrap.appendChild(shopperRow(trips[whichTrip] || trips[0] || null, today));
    if (trips.length < 2) {
      const flags = freshFlags(needed, needs, today);
      const ids = flags.map((f) => f.item.food_id);
      if (flags.length && !wasDeclined(tripState, ids) && !isHearth()) {
        // Free: one quiet line, once per set of things; Not now ends it.
        const line = el('p', { class: 'field-hint shop-hearth-taste' });
        const more = el('button', { type: 'button', class: 'btn btn-small', text: 'What Hearth adds' });
        more.addEventListener('click', () => showHearthCard('freshTrips', { fact: `${foodWords(flags).replace(/^./, (c) => c.toUpperCase())} ${flags.length === 1 ? 'is' : 'are'} for later in the week.` }));
        const hide = el('button', { type: 'button', class: 'btn btn-small btn-quiet', text: 'Not now' });
        hide.addEventListener('click', () => { declineFresh(ids); forceTrips = true; paint(); shareBtn.focus(); });
        line.append(`Hearth spotted ${flags.length} fresh ${flags.length === 1 ? 'thing' : 'things'} best bought nearer the day. `);
        tripsWrap.append(line, el('div', { class: 'list-add-buttons' }, [more, hide]));
        if (needed.length) {
          const split = el('button', { type: 'button', class: 'btn btn-small', text: 'Shopping more than once? Split into two trips', 'aria-haspopup': 'dialog' });
          split.addEventListener('click', () => openTrips(split));
          tripsWrap.appendChild(split);
        }
        return;
      }
      if (flags.length && !wasDeclined(tripState, ids)) {
        const day = topUpDay(flags, today);
        const card = el('div', { class: 'shop-fresh' });
        card.appendChild(el('h2', { class: 'shop-fresh-h', text: 'Buy these nearer the time?' }));
        card.appendChild(el('p', { text: `${foodWords(flags).replace(/^./, (c) => c.toUpperCase())} ${flags.length === 1 ? 'is' : 'are'} for meals on ${needWords(flags)}. Bought today, ${flags.length === 1 ? 'it' : 'they'} might not be at ${flags.length === 1 ? 'its' : 'their'} best by then.` }));
        const yes = el('button', { type: 'button', class: 'btn btn-primary', text: `Yes, a top-up shop on ${shortDay(day)}` });
        yes.addEventListener('click', () => {
          setTrips(today, day);
          whichTrip = 0;
          forceTrips = true;
          paint();
          const words = `Two trips: today and ${longDay(day)}. ${foodWords(flags).replace(/^./, (c) => c.toUpperCase())} ${flags.length === 1 ? 'is' : 'are'} on the top-up.`;
          showToast(words); announce(words);
          const first = tripsWrap.querySelector('input[type="radio"]');
          if (first) first.focus();
        });
        const no = el('button', { type: 'button', class: 'btn', text: 'No, buy them now' });
        no.addEventListener('click', () => { declineFresh(ids); forceTrips = true; paint(); announce('They stay on today’s list.'); shareBtn.focus(); });
        card.appendChild(el('div', { class: 'list-add-buttons' }, [yes, no]));
        tripsWrap.appendChild(card);
        return;
      }
      if (needed.length) {
        const split = el('button', { type: 'button', class: 'btn btn-small', text: 'Shopping more than once? Split into two trips', 'aria-haspopup': 'dialog' });
        split.addEventListener('click', () => openTrips(split));
        tripsWrap.appendChild(split);
      }
      return;
    }
    const group = el('fieldset', { class: 'shop-sort shop-trip-choice' });
    group.appendChild(el('legend', { class: 'shop-sort__legend', text: 'Which trip' }));
    const options = el('div', { class: 'shop-sort__options' });
    trips.forEach((trip, i) => {
      const n = needed.filter((x) => buyOf(x).kind !== 'check' && tripOf(x, tripState, trips, needs, { auto: isHearth() }) === i).length;
      const id = `shop-trip-${i}`;
      const input = el('input', { type: 'radio', name: 'shop-trip', id, value: String(i), class: 'shop-sort__input' });
      input.checked = i === whichTrip;
      input.addEventListener('change', () => {
        if (!input.checked) return;
        whichTrip = i;
        paint();
        status.textContent = `${trip.label}, ${longDay(trip.on)}.`;
        const again = document.getElementById(id);
        if (again) again.focus();
      });
      options.append(input, el('label', { for: id, class: 'shop-sort__label', text: `${trip.label}, ${shortDay(trip.on)} (${n})` }));
    });
    group.appendChild(options);
    tripsWrap.appendChild(group);
    const move = el('button', { type: 'button', class: 'btn btn-small', text: 'Move things', 'aria-haspopup': 'dialog' });
    move.addEventListener('click', () => openMove(move, needed, trips));
    const change = el('button', { type: 'button', class: 'btn btn-small', text: 'Change trips', 'aria-haspopup': 'dialog' });
    change.addEventListener('click', () => openTrips(change));
    tripsWrap.appendChild(el('div', { class: 'list-add-buttons' }, [move, change]));
  }

  // ---- v16: who's doing the shop ------------------------------------------
  function shopperRow(trip, today) {
    const row = el('div', { class: 'shop-shopper' });
    const who = trip ? trip.shopper : null;
    const where = trip ? ` (${trip.label.toLowerCase()}, ${shortDay(trip.on)})` : '';
    row.appendChild(el('p', { class: 'shop-shopper-words', text: `${shopperWords(who, members, self && self.id)}${who ? where : ''}` }));
    const buttons = [];
    if (self && who !== self.id) {
      const mine = el('button', { type: 'button', class: 'btn btn-small', text: 'I’ll go' });
      mine.addEventListener('click', () => {
        setShopper(trip ? trip.on : today, self.id, today);
        forceTrips = true; paint();
        const words = `You’re doing the shop${where}. Everyone can see that.`;
        showToast(words); announce(words);
      });
      buttons.push(mine);
    }
    const change = el('button', { type: 'button', class: 'btn btn-small', text: who ? 'Change' : 'Someone else', 'aria-haspopup': 'dialog',
      'aria-label': `Who’s doing the shop${where}: change` });
    change.addEventListener('click', () => {
      openDetailSheet({
        title: 'Who’s doing the shop?',
        subtitle: trip ? `${trip.label}, ${longDay(trip.on)}` : 'Today',
        returnFocusTo: change,
        onClose: () => { forceTrips = true; paint(); },
        build(body, api) {
          const set = el('fieldset', { class: 'list-slots' }, [el('legend', { text: 'Going' })]);
          for (const m of [...members, { id: '', display_name: 'Nobody yet' }]) {
            const rid = `shop-shopper-${m.id || 'none'}`;
            const radio = el('input', { type: 'radio', name: 'shop-shopper', id: rid, value: m.id });
            radio.checked = (who || '') === m.id;
            // Chosen, then saved: arrow keys move through radios and must
            // not close the sheet on the way.
            radio.addEventListener('change', () => { pick = m; });
            set.appendChild(el('label', { for: rid, class: 'list-day-option' }, [radio, el('span', { text: m.display_name })]));
          }
          let pick = members.find((m) => m.id === who) || { id: '', display_name: 'Nobody yet' };
          body.appendChild(set);
          const save = el('button', { type: 'button', class: 'btn btn-primary', text: 'Save' });
          save.addEventListener('click', () => {
            setShopper(trip ? trip.on : today, pick.id || null, today);
            api.close();
            announce(pick.id ? `${pick.display_name} is doing the shop.` : 'Nobody yet.');
          });
          body.appendChild(save);
        }
      });
    });
    buttons.push(change);
    row.appendChild(el('div', { class: 'list-add-buttons' }, buttons));
    return row;
  }

  function openTrips(opener) {
    const today = todayIso();
    const current = liveTrips(readTrips(), today);
    openDetailSheet({
      title: 'Two trips',
      subtitle: 'A big shop, and a top-up for fresh things nearer the day.',
      returnFocusTo: opener,
      onClose: () => { forceTrips = true; paint(); },
      build(body, api) {
        const big = el('input', { type: 'date', id: 'shop-trip-big', min: today, value: (current[0] && current[0].on) || today });
        const top = el('input', { type: 'date', id: 'shop-trip-top', min: today, value: (current[1] && current[1].on) || addDays(today, 3) });
        body.append(field('Big shop', big), field('Top-up', top));
        const save = el('button', { type: 'button', class: 'btn btn-primary', text: 'Save the trips' });
        save.addEventListener('click', () => {
          if (!big.value || !top.value || top.value <= big.value) { announce('The top-up needs to be after the big shop.'); top.focus(); return; }
          setTrips(big.value, top.value);
          whichTrip = 0;
          api.close();
          announce(`Big shop ${longDay(big.value)}, top-up ${longDay(top.value)}.`);
        });
        body.appendChild(save);
        if (current.length) {
          const one = el('button', { type: 'button', class: 'btn', text: 'Back to one list' });
          one.addEventListener('click', () => { clearTrips(); whichTrip = 0; api.close(); announce('One list again.'); });
          body.appendChild(one);
        }
        big.focus();
      }
    });
  }

  function openMove(opener, needed, trips) {
    const state = readTrips();
    const here = needed.filter((x) => buyOf(x).kind !== 'check' && tripOf(x, state, trips, needs, { auto: isHearth() }) === whichTrip);
    const to = whichTrip === 0 ? 1 : 0;
    openDetailSheet({
      title: `Move to the ${trips[to].label.toLowerCase()}`,
      subtitle: `${trips[to].label}, ${longDay(trips[to].on)}.`,
      returnFocusTo: opener,
      onClose: () => { forceTrips = true; paint(); },
      build(body, api) {
        if (!here.length) { body.appendChild(el('p', { class: 'field-hint', text: 'Nothing on this trip to move.' })); return; }
        const set = el('fieldset', { class: 'days-fill-set' }, [el('legend', { text: `From the ${trips[whichTrip].label.toLowerCase()}` })]);
        const picked = new Set();
        for (const line of here) {
          const id = `shop-move-${line.id}`;
          const box = el('input', { type: 'checkbox', id });
          box.addEventListener('change', () => { if (box.checked) picked.add(line.food_id); else picked.delete(line.food_id); });
          set.appendChild(el('label', { for: id, class: 'list-day-option days-fill-option' }, [box, el('span', { text: nameOf(line) })]));
        }
        body.appendChild(set);
        const go = el('button', { type: 'button', class: 'btn btn-primary', text: `Move to the ${trips[to].label.toLowerCase()}` });
        go.addEventListener('click', () => {
          if (!picked.size) { announce('Tick what to move first.'); return; }
          moveFoods([...picked], to);
          api.close();
          const words = `${picked.size} moved to the ${trips[to].label.toLowerCase()}.`;
          showToast(words); announce(words);
        });
        body.appendChild(go);
      }
    });
  }

  function neededRow(line) {
    const li = el('li', { class: 'shop-line' });
    const id = `shop-${line.id}`;
    const box = el('input', { type: 'checkbox', id, class: 'shop-check' });
    const label = el('label', { for: id, class: 'shop-label' });
    label.appendChild(el('span', { class: 'shop-name', text: nameOf(line) }));
    const b = buyOf(line);
    if (b.kind !== 'check' && b.text) label.appendChild(el('span', { class: 'shop-amount', text: b.text }));
    // v24 (13 Dec trace: 370 words): "Recipes use …" only when the pack is
    // much bigger than the recipes need, which is when it helps.
    if (b.detail && (!(b.qty > 0) || !(Number(line.qty_needed) > 0) || b.qty >= Number(line.qty_needed) * 1.5)) {
      label.appendChild(el('span', { class: 'shop-amount-detail', text: b.detail }));
    }
    // v18: split list — who is getting it, when it is someone else.
    if (line.for_member_id) label.appendChild(el('span', { class: 'shop-for', text: self && line.for_member_id === self.id ? 'You’re getting this' : `${memberName(line.for_member_id)}’s getting this` }));
    box.addEventListener('change', () => { if (box.checked) change(line, 'bought'); }, { signal });
    const have = el('button', { type: 'button', class: 'btn btn-small shop-have', text: 'Have it' });
    have.setAttribute('aria-label', `I already have ${nameOf(line).toLowerCase()}`);
    have.addEventListener('click', () => change(line, 'have'), { signal });
    li.append(box, label);
    if (haveMode) li.appendChild(have);
    return li;
  }

  function basketRow(line) {
    const li = el('li', { class: 'shop-putaway' });
    const top = el('div', { class: 'shop-fold-line' });
    const id = `shop-${line.id}`;
    const box = el('input', { type: 'checkbox', id, class: 'shop-check' });
    box.checked = true;
    const label = el('label', { for: id, class: 'shop-label shop-label-done' });
    label.appendChild(el('span', { class: 'shop-name', text: nameOf(line) }));
    // v18: who got it, when it was someone else.
    if (line.got_by && (!self || line.got_by !== self.id)) label.appendChild(el('span', { class: 'shop-for', text: `Got by ${memberName(line.got_by)}` }));
    box.addEventListener('change', () => { if (!box.checked) change(line, 'needed'); }, { signal });
    top.append(box, label);
    li.appendChild(top);

    // ---- Put it away (3 Oct 2026; 4 Oct: kind, not place) ----
    // Use-by right here in the basket, saved to the pantry on change. Where
    // it lives is no longer asked: "Is location important? I think not."
    // What KIND of thing it is files itself (data/shelves.js), and says so.
    const stock = stockByFood.get(line.food_id) || null;
    const fields = el('div', { class: 'shop-putaway-fields' });
    const dateId = `useby-${line.id}`;
    const useBy = el('input', { type: 'date', id: dateId });
    useBy.value = (stock && stock.use_by) || '';
    const saved = el('span', { class: 'shop-putaway-saved', 'aria-live': 'polite' });
    const kind = el('p', { class: 'shop-putaway-kind', text: `Goes in the pantry under ${shelfLabel(shelfFor(line.foods || {}))}.` });
    const dateWrap = el('div', { class: 'shop-putaway-field' });
    dateWrap.append(el('label', { for: dateId, text: 'Use by (optional)' }), useBy);
    // Leaving it blank is fine: the pantry estimates from how long this kind
    // of food keeps. Say what that estimate is, so blank is a choice.
    const keeps = defaultShelfLife(line.foods && line.foods.category);
    // v7: tins, spices, oils and dried food keep for months. Asking for a
    // date on chilli powder is work for nothing; say it keeps instead.
    const longLife = (keeps && keeps >= LONG_LIFE_DAYS && !useBy.value) || buyOf(line).kind === 'check';
    if (longLife) {
      fields.append(el('p', { class: 'shop-putaway-kind', text: `Goes in the pantry under ${shelfLabel(shelfFor(line.foods || {}))}. Keeps for months, so no date needed.` }));
      li.appendChild(fields);
      return li;
    }
    // v20 (Graeme, 4 Dec 2026; Hearth): the use-by is estimated from what
    // the food is (apples keep 10–14 days, bananas 2–5) and filled in for
    // you, once; change it if the pack says different. Free fills it in by hand.
    if (!useBy.value && isHearth()) {
      const est = useByFor(nameOf(line), line.foods && line.foods.category, todayIso());
      if (est) {
        useBy.value = est.iso;
        const hintId = `useby-hint-${line.id}`;
        dateWrap.appendChild(el('span', { id: hintId, class: 'shop-putaway-hint', text: `Estimated: ${nameOf(line).toLowerCase()} ${keepsWords(est)}. Change it if the pack says different.` }));
        useBy.setAttribute('aria-describedby', hintId);
        if (!estimatedFor.has(line.id)) {
          estimatedFor.add(line.id);
          putAway(line, { use_by: est.iso }).catch(() => null);
        }
      }
    }
    fields.append(kind, dateWrap, saved);
    li.appendChild(fields);

    const save = async () => {
      saved.textContent = 'Saving…';
      const result = await putAway(line, { use_by: useBy.value || null });
      if (destroyed) return;
      saved.textContent = result.ok ? `Saved` : 'Not saved. Try again.';
    };
    useBy.addEventListener('change', save, { signal });
    return li;
  }

  /** Write where a bought thing lives, creating its pantry row if needed. */
  async function putAway(line, patch) {
    const found = await findByFood(line.food_id);
    if (!found.ok) return found;
    if (found.data) {
      const updated = await updateStock(found.data.id, patch);
      if (updated.ok) stockByFood.set(line.food_id, updated.data);
      return updated;
    }
    const unit = ['g', 'ml', 'item'].includes(line.unit) ? line.unit : 'item';
    const created = await addStock({
      food_id: line.food_id,
      unit,
      current_qty: asBought(line).qty_needed == null ? null : Number(asBought(line).qty_needed),
      last_restocked: todayIso(),
      shelf_life_days: defaultShelfLife(line.foods && line.foods.category),
      use_by: patch.use_by
    });
    if (created.ok) stockByFood.set(line.food_id, created.data);
    return created;
  }

  function haveRow(line) {
    const li = el('li', { class: 'shop-fold-line' });
    li.appendChild(el('span', { class: 'shop-name', text: nameOf(line) }));
    const need = el('button', { type: 'button', class: 'btn btn-small', text: 'Need it' });
    need.setAttribute('aria-label', `Put ${nameOf(line).toLowerCase()} back on the list`);
    need.addEventListener('click', () => change(line, 'needed'), { signal });
    li.appendChild(need);
    return li;
  }

  // ------------------------------------------------------------- writes
  const WORDS = {
    bought: (n) => `${n} in the basket.`,
    have: (n) => `${n} moved to already in the cupboard.`,
    needed: (n) => `${n} back on the list.`
  };

  async function change(line, next) {
    const before = line.status;
    line.status = next;
    paint();
    const message = WORDS[next](nameOf(line));
    status.textContent = message;
    announce(message);
    focusAfterChange();

    line.got_by = next === 'bought' ? (self ? self.id : null) : null;
    const result = await setStatus(line.id, next, self ? self.id : null);
    if (destroyed) return;
    if (!result.ok) {
      line.status = before;
      paint();
      showToast('That did not save. Tap it again.');
      return;
    }
    if (result.queued) announce('Saved on this phone. It will sync when you are back online.');

    // Bought means it is in the cupboard (Phase 11). Never for a queued
    // write: stock for a purchase the server has not heard of yet.
    if (next === 'bought' && before !== 'bought') recordBuy(line.food_id, nameOf(line), todayIso());
    if (next === 'bought' && before !== 'bought' && !result.queued) {
      const done = await restockFromPurchase(asBought(line), line.foods || {});
      if (destroyed) return;
      if (!done.ok) {
        showToast(`${nameOf(line)} is in the basket, but the pantry did not update.`);
      } else if (done.outcome === RESTOCK.UNIT_MISMATCH) {
        const words = describeRestock(done.outcome, { foodName: nameOf(line), listUnit: line.unit, stockUnit: done.data ? done.data.unit : null });
        showToast(words);
      }
    }
  }

  // After a row moves, focus stays somewhere sensible: the first thing
  // still to buy, or the heading when nothing is left.
  function focusAfterChange() {
    const nextBox = listWrap.querySelector('.shop-check');
    if (nextBox) nextBox.focus();
    else {
      const h = mountEl.querySelector('.shop-title');
      if (h) { h.setAttribute('tabindex', '-1'); h.focus(); }
    }
  }

  doneBtn.addEventListener('click', () => {
    const bought = items.filter((i) => i.status === 'bought').length;
    basketOpen = false;
    paint();
    const message = `Done. ${bought} thing${bought === 1 ? '' : 's'} went into the pantry.`;
    status.textContent = message;
    showToast(message);
  }, { signal });

  // ------------------------------------------------------------- reads
  async function load() {
    const result = await listItems();
    if (destroyed) return;
    if (!result.ok) {
      summary.textContent = 'The list could not be loaded. Check your connection.';
      return;
    }
    items = result.data || [];
    if (isHearth()) {
      const favs = await listFavourites().catch(() => ({ ok: false }));
      if (destroyed) return;
      favourites = favs.ok ? favs.data : [];
    }
    const stock = await listStock();
    if (destroyed) return;
    if (stock.ok) {
      stockByFood = new Map((stock.data || []).map((r) => [r.food_id, r]));
    }
    await loadShelfChoices();
    if (destroyed) return;
    // v15: the household's trips first, so everyone sees the same split.
    await pullTrips().catch(() => null);
    if (!members.length) {
      const [household, me] = await Promise.all([getHousehold().catch(() => null), myUserId()]);
      if (household && household.ok) { members = household.data.members || []; self = findSelf(household.data, me); }
    }
    if (destroyed) return;
    // v13: when each thing is first needed, read again only when the list's
    // things change (this load runs on a timer).
    const sig = items.filter((i) => i.status === 'needed').map((i) => i.food_id).sort().join(',');
    if (sig !== needsFor) {
      const got = await firstNeeds().catch(() => ({ ok: false }));
      if (destroyed) return;
      if (got.ok) { needs = got.data; needsFor = sig; }
    }
    // Never repaint under someone typing where a thing goes: the refresh
    // would wipe what they are typing. The next refresh picks it up.
    if (basket.contains(document.activeElement)) return;
    paint();
  }

  function startRefresh() {
    stopRefresh();
    timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, REFRESH_MS);
  }
  function stopRefresh() { if (timer) { clearInterval(timer); timer = null; } }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') load();
  }, { signal });

  // Phase 36b: the list built for you, the first time it opens after the
  // chosen day and time (Hearth). Then the usual load.
  (async () => {
    await loadHearth();
    if (destroyed) return;
    if (isHearth() && buildDue(readBuild())) {
      summary.textContent = 'Building your weekly list…';
      const built = await runWeeklyBuild();
      if (destroyed) return;
      if (built.ok) {
        const words = `Your weekly list is ready: ${built.fromPlan} from your plan and ${built.regulars.length} usual${built.regulars.length === 1 ? '' : 's'}.`;
        showToast(words);
        status.textContent = words;
      }
    }
    // v21 (quick-use trace, 12 Dec 2026): a plan made a moment ago is
    // brought in now, not in 20 seconds. Planning seven dinners and opening
    // Shop said "Nothing to buy. The list is clear" until the page reloaded.
    if (listSyncPending()) {
      summary.textContent = 'Bringing in what your plan needs…';
      await flushListSync().catch(() => null);
      if (destroyed) return;
    }
    await load();
  })();
  startRefresh();
  // And whenever the plan changes the list while Shop is open.
  const stopListening = onListSync((result) => { if (result && result.ok && !destroyed) load(); });

  return () => {
    destroyed = true;
    stopRefresh();
    stopListening();
    controller.abort();
  };
}
