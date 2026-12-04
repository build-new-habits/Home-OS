// js/components/sentMealsCard.js — 4 Dec 2026 v1
// Kitchen: Sent from home. The canvas "Linked accounts", screen Theirs.
// A meal sent from a linked home, with its note. Put it on my plan (the day
// sheet), Save for later, or Not this time. Planning or saving copies the
// recipe into this home first, so unlinking never breaks a plan.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from './toast.js';
import { openDaySheet } from './daySheet.js';
import { sentToMe, keepSent, answerSent } from '../data/linkedHomes.js';
import { addPlanEntry } from '../data/mealPlan.js';
import { planKeys, longDay } from '../data/planLists.js';
import { todayIso } from '../lib/dates.js';

/** "From Mum" or "From Mum, saved for later". Pure. */
export function sentLabel(row) {
  const from = `From ${(row && row.from_name) || 'home'}`;
  return row && row.status === 'saved' ? `${from}, saved for later` : from;
}

/** Returns the element; it stays empty and hidden when nothing has been sent. */
export function sentMealsCard({ isDestroyed = () => false } = {}) {
  const wrap = el('section', { class: 'sent-meals', 'aria-labelledby': 'sent-h' });
  wrap.hidden = true;

  async function load() {
    const res = await sentToMe();
    if (isDestroyed()) return;
    wrap.replaceChildren();
    if (!res.ok || !res.data.length) { wrap.hidden = true; return; }
    wrap.hidden = false;
    wrap.appendChild(el('h2', { class: 'sent-h', id: 'sent-h', text: 'Sent from home' }));
    const list = el('ul', { class: 'plain-list sent-list' });
    wrap.appendChild(list);
    for (const row of res.data) list.appendChild(item(row));
  }

  function item(row) {
    const li = el('li', { class: 'sent-card' });
    li.append(
      el('p', { class: 'sent-from', text: sentLabel(row) }),
      el('p', { class: 'sent-name', text: row.meal_name })
    );
    if (row.note) li.appendChild(el('p', { class: 'sent-note', text: `“${row.note}”` }));
    const plan = el('button', { type: 'button', class: 'btn btn-primary btn-small', text: 'Put it on my plan', 'aria-haspopup': 'dialog' });
    const save = el('button', { type: 'button', class: 'btn btn-small', text: 'Save for later' });
    const skip = el('button', { type: 'button', class: 'btn btn-small btn-quiet', text: 'Not this time' });
    for (const b of [plan, save, skip]) b.setAttribute('aria-label', `${b.textContent}: ${row.meal_name}`);
    const actions = el('div', { class: 'sent-actions' }, row.status === 'saved' ? [plan, skip] : [plan, save, skip]);
    li.appendChild(actions);

    plan.addEventListener('click', () => {
      openDaySheet({
        opener: plan, title: 'Put on a day', subtitle: row.meal_name, todayIso: todayIso(), slot: 'dinner',
        async onChoose({ iso, slot }) {
          const keys = planKeys(iso);
          const kept = await keepSent(row);
          if (!kept.ok) { showToast(kept.error.message); return false; }
          const added = await addPlanEntry({ meal_id: kept.data, day_of_week: keys.day_of_week, slot, week_start: keys.week_start });
          if (!added.ok) { showToast(added.error.message); return false; }
          await answerSent(row.id, 'planned', kept.data);
          const msg = `${row.meal_name} is on ${longDay(iso)}.`;
          showToast(msg); announce(msg);
          load();
          return true;
        }
      });
    });
    save.addEventListener('click', async () => {
      save.disabled = true;
      const kept = await keepSent(row);
      if (!kept.ok) { save.disabled = false; showToast(kept.error.message); return; }
      await answerSent(row.id, 'saved', kept.data);
      const msg = `${row.meal_name} is in your recipes.`;
      showToast(msg); announce(msg);
      load();
    });
    skip.addEventListener('click', async () => {
      const res = await answerSent(row.id, 'dismissed');
      if (!res.ok) { showToast('That could not be changed just now.'); return; }
      announce(`${row.meal_name} put away.`);
      load();
    });
    return li;
  }

  load().catch(() => { wrap.hidden = true; });
  return wrap;
}
