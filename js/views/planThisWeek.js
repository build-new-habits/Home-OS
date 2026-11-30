// js/views/planThisWeek.js — 30 Nov 2026 v6
// v6: the Plan tab opens on views/planHome.js, one day at a time.
// v5 (Graeme, 30 Nov 2026, of the Plan tab: "this hasn't changed at all"):
// the Plan tab opens on the new planning (views/planDays.js): your lists,
// the next seven days, and what is not on a day yet. The grid is still
// here when it is asked for by name (?week=this or ?week=next), when Fill
// the week for me is asked for (&fill=1), and when a meal chosen for a
// square on the grid is on its way back to it (lib/planDraft.js).
// v4: looks ahead on the last day of YOUR food week (lib/foodWeek.js).
// v3: at the weekend Plan looks ahead. On a Sunday, or a Saturday evening,
// "this week" has a day or less left, and that is when most households plan
// (persona re-trace 3), so the board opens on next week. Asking for this
// week by name (#/plan-this-week?week=this) always gets it.
// v2: kitchen-only mode shows the week board (views/kitchenPlan.js, K6).
import { render as renderPlan } from './mealPlan.js';
import { render as renderBoard } from './kitchenPlan.js';
import { render as renderHome } from './planHome.js';
import { KITCHEN_ONLY } from '../navConfig.js';
import { readDraft } from '../lib/planDraft.js';

/** Which Plan page an address asks for. Pure. */
export function planPageFor(hash = '', draft = {}) {
  const week = (/[?&]week=(this|next)\b/.exec(hash) || [])[1];
  if (week === 'this') return 'grid-this';
  if (week === 'next') return 'grid-next';
  if (draft && draft.mealId && draft.origin === 'week') return 'grid-this';
  return 'days';
}

export function render(mountEl) {
  if (!KITCHEN_ONLY) return renderPlan(mountEl, { section: 'week' });
  const page = planPageFor(window.location.hash || '', readDraft());
  if (page === 'grid-this') return renderBoard(mountEl, { week: 'this' });
  if (page === 'grid-next') return renderBoard(mountEl, { week: 'next' });
  return renderHome(mountEl);
}
