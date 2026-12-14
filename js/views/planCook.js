// js/views/planCook.js — 14 Dec 2026 v4
// v4 (friction trace N7): library steps read with the same names as the
//     recipe page (lib/stepWords.js), not the library's internal ones.
// v3: "for 4" is the plate's portions (entryPortions), not the recipe's own
//     serves, so the plate and its timeline never disagree.
// v2 (Hearth): Send to someone: who's cooking, a message, the steps in order
// and a link, by the phone's share sheet (WhatsApp, Messages, anything).
// v1: one recipe for the meal (Graeme's sketch, 4 Dec 2026). Every part of
// the plate, its steps in time order, each part started so that all of it
// is ready at once. A part with no steps yet says so and goes back to the
// plate to add some or find a recipe.

import { el, field } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { openDetailSheet } from '../components/detailSheet.js';
import { showHearthCard } from '../components/hearthCard.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { getHousehold } from '../data/household.js';
import { setCook } from '../data/claims.js';
import { listPlan, isLeftover } from '../data/mealPlan.js';
import { entryPortions } from '../data/portions.js';
import { planKeys, longDay } from '../data/planLists.js';
import { isGoingOut } from '../data/goingOut.js';
import { listStepsForMeals } from '../data/mealSteps.js';
import { stepWords } from '../lib/stepWords.js';
import { referenceBySlug } from '../data/foodReference.js';
import { loadAllRecipes } from '../data/recipeLibrary.js';
import { readPlace, plateHref, PLATE_WORDS, timeline, clockWords, atWords } from '../lib/plate.js';
import { mainsAndSides } from './planHome.js';

/** "Can you cook dinner tonight? Here's the recipe." Pure. */
export function askWords(slotWord = 'Dinner', iso, todayIso = new Date().toISOString().slice(0, 10)) {
  const when = iso === todayIso ? (slotWord.toLowerCase() === 'dinner' ? 'tonight' : 'today') : `on ${longDay(iso).split(' ')[0]}`;
  return `Can you cook ${slotWord.toLowerCase()} ${when}? Here’s the recipe.`;
}

/** The meal as a message: who, what, then the steps in order. Pure. */
export function recipeText({ message = '', title = '', when = '', plan = { rows: [] }, link = '' } = {}) {
  const lines = [message.trim(), '', title, when, ''];
  (plan.rows || []).forEach((r, i) => lines.push(`${i + 1}. ${r.part}: ${r.instruction}${r.minutes ? ` (${r.minutes} min)` : ''}`));
  if (link) lines.push('', `Open it in Home: ${link}`);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function shareText(text, title) {
  try {
    if ('share' in navigator) { await navigator.share({ title, text }); return true; }
    await navigator.clipboard.writeText(text);
    showToast('Copied. Paste it into a message.');
    return true;
  } catch (error) {
    if (error && error.name === 'AbortError') return false;
    showToast('That could not be sent from here. Try again.');
    return false;
  }
}

export function render(mountEl) {
  let destroyed = false;
  const page = el('div', { class: 'plan-home plate' });
  mountEl.appendChild(page);

  const place = readPlace(window.location.hash);
  const keys = place && planKeys(place.iso);
  if (!place || !keys) {
    page.append(el('a', { class: 'back-link', href: '#/plan-this-week', text: 'Plan' }),
      el('h1', { tabindex: '-1', text: 'That meal could not be found' }));
    return () => { destroyed = true; };
  }
  const { iso, slot } = place;
  const slotWord = PLATE_WORDS[slot];
  const back = el('a', { class: 'back-link', href: plateHref(iso, slot), text: 'The plate' });
  const h1 = el('h1', { class: 'plan-home-title', tabindex: '-1', text: `${slotWord}` });
  const sub = el('p', { class: 'plan-home-sub', text: longDay(iso) });
  const top = el('div', { class: 'plan-home-top plate-top' }, [back, h1, sub]);
  const status = el('p', { class: 'field-hint', role: 'status', text: 'Loading…' });
  const listH = el('h2', { class: 'plate-h', id: 'cook-h', text: 'In order, so it is all ready at once' });
  const ol = el('ol', { class: 'plan-home-meals cook-steps', 'aria-labelledby': 'cook-h' });
  const notes = el('ul', { class: 'cook-notes' });
  // v2 (Hearth): send the meal to someone. "Can you cook dinner tonight?"
  const send = el('button', { type: 'button', class: 'btn btn-block', text: 'Send to someone', 'aria-haspopup': 'dialog' });
  send.hidden = true;
  page.append(top, status, listH, ol, notes, send);
  listH.hidden = true;
  let sharePlan = null;
  let shareEntries = [];

  async function load() {
    const [res, household] = await Promise.all([listPlan(keys.week_start), getHousehold().catch(() => null)]);
    if (destroyed) return;
    const members = household && household.ok ? ((household.data && household.data.members) || []) : [];
    if (!res.ok) { status.textContent = 'This meal could not load. Check your signal.'; return; }
    const here = (res.data || []).filter((e) => e.day_of_week === keys.day_of_week && e.slot === slot);
    const { mains, sides } = mainsAndSides(here);
    const ordered = [...mains, ...sides];
    if (!ordered.length) {
      status.replaceChildren(document.createTextNode('Nothing is on this plate yet. '), el('a', { href: plateHref(iso, slot), text: 'Add to the plate' }));
      return;
    }
    if (mains[0] && mains[0].meals) h1.textContent = mains[0].meals.name;

    const cookable = ordered.filter((e) => !isGoingOut(e.meals) && !isLeftover(e));
    const ids = [...new Set(cookable.map((e) => e.meals && e.meals.id).filter(Boolean))];
    const own = await listStepsForMeals(ids).catch(() => null);
    if (destroyed) return;
    const byMeal = own && own.ok ? own.data : new Map();
    let library = null;
    // Saved copies of library recipes keep the library's {{ing:…}} words, so
    // every step is read with the reference names, as the recipe page does.
    let refMap = await referenceBySlug().catch(() => new Map());
    if (destroyed) return;
    refMap = refMap || new Map();
    if (cookable.some((e) => !(byMeal.get(e.meals.id) || []).length && e.meals.library_ref)) {
      const lib = await loadAllRecipes().catch(() => null);
      if (destroyed) return;
      library = lib && lib.ok ? lib.data : null;
    }
    const parts = cookable.map((e) => {
      let steps = byMeal.get(e.meals.id) || [];
      if (!steps.length && library && e.meals.library_ref) {
        const r = library.find((x) => x.slug === e.meals.library_ref);
        steps = (r && r.steps) || [];
      }
      steps = steps.map((s) => ({ ...s, instruction: stepWords(s.instruction, refMap) }));
      return { id: e.id, name: e.meals.name, steps };
    });
    const plan = timeline(parts);
    sharePlan = plan;
    shareEntries = cookable;
    send.hidden = !plan.rows.length;
    const serves = Math.max(...cookable.map((e) => entryPortions(e, members)), 1);
    sub.textContent = `${longDay(iso)} · for ${serves}${plan.total ? ` · about ${clockWords(plan.total)}` : ''}`;
    status.textContent = '';
    listH.hidden = !plan.rows.length;

    ol.replaceChildren();
    for (const row of plan.rows) {
      ol.appendChild(el('li', { class: 'cook-step' }, [
        el('span', { class: 'cook-at', text: atWords(row.at) }),
        el('span', { class: 'plan-home-name' }, [
          el('span', { class: 'plan-home-note', text: row.part }),
          el('span', { class: 'cook-text', text: row.instruction })
        ]),
        row.minutes ? el('span', { class: 'plan-home-note cook-mins', text: `${row.minutes} min` }) : null
      ].filter(Boolean)));
    }
    notes.replaceChildren();
    for (const part of plan.missing) {
      notes.appendChild(el('li', { class: 'cook-missing' }, [
        el('p', { class: 'cook-missing-name', text: part.name }),
        el('p', { class: 'plan-home-note', text: 'No steps yet.' }),
        el('a', { class: 'btn btn-small', href: plateHref(iso, slot), text: 'Add steps or find a recipe' })
      ]));
    }
    for (const e of ordered.filter((x) => isLeftover(x))) {
      notes.appendChild(el('li', { class: 'cook-missing' }, [el('p', { text: `${e.meals.name}: cooked already, warm it through.` })]));
    }
  }

  send.addEventListener('click', async () => {
    await loadHearth().catch(() => null);
    if (!isHearth()) { showHearthCard('sendRecipe'); return; }
    const household = await getHousehold().catch(() => null);
    const members = household && household.ok ? ((household.data && household.data.members) || []) : [];
    openDetailSheet({
      title: 'Send to someone',
      subtitle: `${h1.textContent}, ${longDay(iso)}`,
      returnFocusTo: send,
      build(body, api) {
        let cook = null;
        if (members.length) {
          const set = el('fieldset', { class: 'plate-how' }, [el('legend', { text: 'Who’s cooking?' })]);
          const row = el('div', { class: 'plan-sides-chips' });
          members.forEach((m, i) => {
            const r = el('input', { type: 'radio', name: 'cook-who', id: `cook-who-${i}`, value: m.id });
            r.addEventListener('change', () => { cook = m; });
            row.appendChild(el('label', { for: r.id, class: 'plan-sides-chip' }, [r, el('span', { text: m.display_name || 'Someone' })]));
          });
          set.appendChild(row);
          body.appendChild(set);
        }
        const msg = el('textarea', { id: 'cook-send-msg', rows: '3', maxlength: '400' });
        msg.value = askWords(slotWord, iso);
        body.appendChild(field('Your message', msg));
        const go = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Send' });
        body.appendChild(go);
        go.addEventListener('click', async () => {
          go.disabled = true;
          if (cook) await setCook(shareEntries.map((e) => e.id), cook.id).catch(() => null);
          const text = recipeText({ message: msg.value, title: h1.textContent, when: sub.textContent, plan: sharePlan, link: window.location.href });
          const sent = await shareText(text, h1.textContent);
          if (destroyed) return;
          go.disabled = false;
          if (sent) {
            api.close();
            const words = cook ? `${cook.display_name || 'They'} is cooking. Sent.` : 'Sent.';
            showToast(words); announce(words);
          }
        });
        msg.focus();
      }
    });
  });

  load();
  h1.focus();
  return () => { destroyed = true; };
}
