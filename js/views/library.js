// js/views/library.js — 12 Dec 2026 v11
// v11: the recipes come first; Help me choose, What can I make, Write your own,
//      Import and Make a plate move below them, under More ways in.
// v10: Help me choose, first of the links (Phase 39).
// v9: called the Community library; back link to Meals (Phase 34).
// v8: Import a recipe, beside Write your own recipe (Phase 33).
// v7: Make a plate, beside Write your own recipe.
// v6: On this phone sits below the library until there is something on it.
// v5: On this phone — recipes saved here, a backup file and restore.
// v4: #/library?course=… opens on that course.
// v3: Write your own recipe and Your recipes, beside What can I make.
// v2: a link to What can I make?
//
// The recipe library, on its own page.
//
// ---- Why ----
// Device test, 5 Sep 2026: "I think the library of recipes should have its
// own space in the kitchen."
//
// He is right, and the history in js/views/meals/library.js already says so
// without following it through. That file records the library being built
// last on the Meals page, behind a collapsed fold, where "a hundred recipes
// were in there and the person who commissioned them could not find them".
// The fix at the time was to move it up the page. It was still a section of
// somebody else's screen, under a heading you only meet by scrolling past
// six of your own recipes and a search box.
//
// A hundred recipes is not a section. It is a place you go.
//
// ---- What this file is NOT ----
// It is not a second copy of the library. createLibraryPanel() owns the DOM,
// the filters, the lazy load and the add-to-my-meals behaviour, exactly as
// it does on the Meals page. This view supplies the page around it. Both
// entry points stay, because arriving from Meals is a real path and removing
// it would break a habit to make a point.

import { el } from '../lib/dom.js';
import { createLibraryPanel } from './meals/library.js';
import { listLocal, exportLocal, importLocal } from '../data/localRecipes.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;

  mountEl.appendChild(el('a', { class: 'back-link', href: '#/meals-home', text: 'Meals' }));
  mountEl.appendChild(el('h1', { text: 'Community library' }));
  mountEl.appendChild(el('p', {
    class: 'field-hint',
    text: 'Recipes that come with the app. Open one to cook, plan it or make your own version.'
  }));

  // 3 Oct 2026: straight to what the cupboard can make.
  const tonight = el('p', { class: 'library-links' });
  // 27 Nov 2026: a few taps narrow the library (Phase 39).
  tonight.appendChild(el('a', { class: 'btn', href: '#/meal-coach', text: 'Help me choose' }));
  tonight.appendChild(el('a', { class: 'btn', href: '#/tonight', text: 'What can I make with what I have?' }));
  // 3 Oct 2026: your own recipes start here too.
  tonight.appendChild(el('a', { class: 'btn', href: '#/recipe-edit', text: 'Write your own recipe' }));
  // 24 Nov 2026: from a web page or a caption (Phase 33).
  tonight.appendChild(el('a', { class: 'btn', href: '#/recipe-import', text: 'Import a recipe' }));
  // 5 Oct 2026: crudités, dips and nibbles, ticked rather than written.
  tonight.appendChild(el('a', { class: 'btn', href: '#/plate', text: 'Make a plate' }));
  tonight.appendChild(el('a', { class: 'btn btn-quiet', href: '#/meals', text: 'Your recipes' }));
  // v11: below the recipes, so the first screen is food (quick-use trace:
  // the first recipe started 905 px down, under the fold).

  // 3 Oct 2026: recipes kept on this phone (data/localRecipes.js). Above
  // the library when there are some; below it, out of the way, when not.
  const phone = phoneSection(signal);
  const hasLocal = listLocal().length > 0;
  if (hasLocal) mountEl.appendChild(phone);

  // #/library?course=pudding opens on puddings (from the plan's "Find a pudding").
  const courseMatch = String(window.location.hash || '').match(/[?&]course=([a-z]+)/);
  const panel = createLibraryPanel({
    course: courseMatch ? courseMatch[1] : '',
    signal,
    // This view already supplies the heading and the blurb.
    ownPage: true,
    isDestroyed: () => destroyed,
    // On the Meals page this reloads that page's list of meals. Here there
    // is no such list to refresh: the panel marks the recipe as owned by
    // itself, and the Meals page will read it fresh next time it is opened.
    onAdded: () => {}
  });

  mountEl.appendChild(panel.section);
  mountEl.appendChild(el('h2', { id: 'library-more-ways-h', text: 'More ways in' }));
  mountEl.appendChild(tonight);
  if (!hasLocal) mountEl.appendChild(phone);

  // The panel loads lazily on open, because it was built as a fold. On a
  // page that IS the library, there is nothing to wait for.
  panel.open();

  return () => {
    destroyed = true;
    controller.abort();
  };
}

/**
 * "On this phone": the recipes you have saved here, and a backup file.
 * Browsers can clear what a site stores, so the backup is offered plainly
 * rather than hidden in settings.
 */
function phoneSection(signal) {
  const section = el('section', { class: 'library-phone', 'aria-labelledby': 'library-phone-h' });
  section.appendChild(el('h2', { id: 'library-phone-h', text: 'On this phone' }));
  const list = el('ul', { class: 'library-phone-list' });
  const empty = el('p', { class: 'field-hint' });
  const status = el('p', { class: 'field-hint', role: 'status' });
  section.append(list, empty);

  const paint = () => {
    const kept = listLocal();
    list.replaceChildren();
    for (const r of kept) {
      const li = el('li');
      li.appendChild(el('a', { href: `#/recipe?l=${encodeURIComponent(r.id)}`, text: r.name }));
      if (r.draft && r.draft.syncedMealId) li.appendChild(el('span', { class: 'field-hint', text: ' Also in your meals' }));
      list.appendChild(li);
    }
    list.hidden = kept.length === 0;
    empty.textContent = kept.length === 0
      ? 'Recipes you save on this phone appear here. Open any recipe and choose Make your own version, or write one.'
      : `${kept.length} recipe${kept.length === 1 ? '' : 's'} kept here. A backup file keeps them safe if this phone is reset.`;
    backup.hidden = kept.length === 0;
  };

  const buttons = el('div', { class: 'library-links' });
  const backup = el('button', { type: 'button', class: 'btn', text: 'Download a backup' });
  const restoreId = 'library-restore-file';
  const restore = el('input', { type: 'file', id: restoreId, accept: '.json,application/json', class: 'visually-hidden' });
  const restoreLabel = el('label', { for: restoreId, class: 'btn', text: 'Restore from a backup' });
  buttons.append(backup, restore, restoreLabel);
  section.append(buttons, status);

  backup.addEventListener('click', () => {
    const blob = new Blob([exportLocal()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: `home-os-recipes-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    status.textContent = 'Backup file downloaded.';
    announce('Backup file downloaded.');
  }, { signal });

  restore.addEventListener('change', async () => {
    const file = restore.files && restore.files[0];
    if (!file) return;
    const result = importLocal(await file.text());
    restore.value = '';
    const words = result.ok
      ? `Restored: ${result.added} added${result.updated ? `, ${result.updated} updated` : ''}.`
      : result.error.message;
    status.textContent = words;
    showToast(words);
    paint();
  }, { signal });

  paint();
  return section;
}
