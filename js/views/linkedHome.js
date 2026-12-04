// js/views/linkedHome.js — 4 Dec 2026 v1
// One linked home (#/linked-home?id=). The canvas "Linked accounts", screen Person.
//   Send a meal, with a note (the home that linked them, if sending is on)
//   Sent lately, and how each stands
//   What you share (your side only), what they share
//   Their recipes, live, folded away; copy one into yours
//   Unlink

import { el, field } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { confirmUnlink } from '../components/linkedHomesSection.js';
import { listMeals } from '../data/meals.js';
import { getHousehold } from '../data/household.js';
import {
  getLink, linkSummary, sendMeal, sentOnLink, sentWords, setLinkSharing, unlink,
  theirRecipes, copyLinkedMeal, NOTE_MAX
} from '../data/linkedHomes.js';
import { navigate } from '../router.js';

function idFromHash(hash = window.location.hash) {
  return new URLSearchParams(String(hash).split('?')[1] || '').get('id') || '';
}

function dayWords(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function render(mountEl) {
  let destroyed = false;
  const page = el('div', { class: 'linked-home' });
  mountEl.appendChild(page);
  const back = el('a', { class: 'back-link', href: '#/settings', text: 'Settings' });
  const h1 = el('h1', { tabindex: '-1', text: 'Linked home' });
  const sub = el('p', { class: 'field-hint', text: '' });
  const status = el('p', { class: 'field-hint', role: 'status', text: 'Loading…' });
  page.append(back, h1, sub, status);

  async function load() {
    const res = await getLink(idFromHash());
    if (destroyed) return;
    if (!res.ok) { status.textContent = res.error.message; return; }
    const link = res.data;
    status.textContent = '';
    h1.textContent = link.side === 'home' ? `${link.name}’s home` : link.name;
    sub.textContent = link.side === 'home' ? linkSummary(link) : `Linked your home · ${linkSummary(link)}`;
    document.title = `${h1.textContent} · Home`;
    const household = await getHousehold().catch(() => null);
    const myName = household && household.ok ? household.data.name : '';

    if (link.iSendMeals) page.appendChild(sendSection(link, myName));
    page.appendChild(shareSection(link));
    if (link.theyShareRecipes) page.appendChild(recipesSection(link));

    const unlinkBtn = el('button', { type: 'button', class: 'btn btn-block btn-danger', text: `Unlink ${link.name}` });
    unlinkBtn.addEventListener('click', async () => {
      if (!(await confirmUnlink(link.name))) return;
      const done = await unlink(link.id);
      if (!done.ok) { showToast('That could not be unlinked just now.'); return; }
      showToast(`${link.name} unlinked.`);
      navigate('settings');
    });
    page.appendChild(unlinkBtn);
  }

  function sendSection(link, myName) {
    const section = el('section', { class: 'linked-section', 'aria-labelledby': 'send-h' }, [
      el('h2', { id: 'send-h', text: 'Send a meal' }),
      el('p', { class: 'field-hint', text: `It lands in ${link.name}’s Kitchen with your note. They put it on their own plan, or save it for later.` })
    ]);
    const pick = el('select', { id: 'send-meal' }, [el('option', { value: '', text: 'Loading your recipes…' })]);
    const note = el('textarea', { id: 'send-note', rows: '3', maxlength: String(NOTE_MAX) });
    const go = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Send' });
    const lately = el('ul', { class: 'plain-list linked-list', 'aria-label': 'Sent lately' });
    const latelyH = el('h3', { class: 'linked-sub-h', text: 'Sent lately' });
    latelyH.hidden = true;
    section.append(field('Which meal', pick), field('A note (you can leave this, for example “Easy one for a Tuesday”)', note), go, latelyH, lately);

    let meals = [];
    listMeals().then((r) => {
      if (destroyed) return;
      meals = r.ok ? (r.data || []).filter((m) => m.name) : [];
      pick.replaceChildren(el('option', { value: '', text: meals.length ? 'Choose a meal' : 'No recipes of your own yet' }),
        ...meals.map((m) => el('option', { value: m.id, text: m.name })));
    });

    async function loadLately() {
      const r = await sentOnLink(link.id);
      if (destroyed || !r.ok) return;
      lately.replaceChildren(...r.data.map((s) => el('li', { class: 'member-row' }, [
        el('span', { class: 'member-text' }, [
          el('span', { class: 'member-name', text: s.meal_name }),
          el('span', { class: 'member-detail', text: `${dayWords(s.created_at)} · ${sentWords(s)}` })
        ])
      ])));
      latelyH.hidden = !r.data.length;
    }
    loadLately();

    go.addEventListener('click', async () => {
      const meal = meals.find((m) => m.id === pick.value);
      if (!meal) { showToast('Choose a meal to send.'); pick.focus(); return; }
      go.disabled = true;
      const res = await sendMeal({ linkId: link.id, toHousehold: link.otherId, mealId: meal.id, mealName: meal.name, note: note.value, fromName: myName });
      go.disabled = false;
      if (!res.ok) { showToast(res.error.message); return; }
      const msg = `${meal.name} sent to ${link.name}.`;
      showToast(msg); announce(msg);
      note.value = ''; pick.value = '';
      loadLately();
    });
    return section;
  }

  function shareSection(link) {
    const section = el('section', { class: 'linked-section', 'aria-labelledby': 'share-h' }, [el('h2', { id: 'share-h', text: 'What you share' })]);
    const recipes = el('input', { type: 'checkbox', id: 'share-recipes' });
    recipes.checked = link.iShareRecipes;
    section.appendChild(el('div', { class: 'check-row' }, [recipes,
      el('label', { for: 'share-recipes', text: link.side === 'home' ? 'Our family recipes' : 'My recipes, back to them' })]));
    recipes.addEventListener('change', async () => {
      const res = await setLinkSharing(link.id, { recipes: recipes.checked });
      if (!res.ok) { recipes.checked = !recipes.checked; showToast(res.error.message); return; }
      announce(recipes.checked ? 'Recipes shared.' : 'Recipes no longer shared.');
    });
    if (link.side === 'home') {
      const meals = el('input', { type: 'checkbox', id: 'share-meals' });
      meals.checked = link.iSendMeals;
      section.appendChild(el('div', { class: 'check-row' }, [meals, el('label', { for: 'share-meals', text: 'Send them meals' })]));
      meals.addEventListener('change', async () => {
        const res = await setLinkSharing(link.id, { meals: meals.checked });
        if (!res.ok) { meals.checked = !meals.checked; showToast(res.error.message); return; }
        announce(meals.checked ? 'Sending meals is on.' : 'Sending meals is off.');
        load2();
      });
    }
    section.appendChild(el('p', { class: 'field-hint', text: 'Your plan, shopping, cupboard and Upkeep are never shared. Usuals and smart choices stay on each phone.' }));
    const words = [link.theyShareRecipes ? 'their recipes' : '', link.theySendMeals ? 'meals, with a note' : ''].filter(Boolean);
    section.appendChild(el('h3', { class: 'linked-sub-h', text: 'What they share' }));
    section.appendChild(el('p', { class: 'field-hint', text: words.length ? `They share ${words.join(' and ')}.` : 'Nothing yet. They can choose to share their recipes.' }));
    return section;
  }

  function load2() { page.replaceChildren(back, h1, sub, status); load(); }

  function recipesSection(link) {
    const fold = el('details', { class: 'linked-section linked-fold' });
    const summary = el('summary', { text: `${link.side === 'home' ? `${link.name}’s` : 'Their'} recipes` });
    const list = el('ul', { class: 'plain-list linked-list', 'aria-label': 'Their recipes' });
    const note = el('p', { class: 'field-hint', text: 'Kept up to date as they change them. Copy one to cook it from your own recipes.' });
    fold.append(summary, note, list);
    let loaded = false;
    fold.addEventListener('toggle', async () => {
      if (!fold.open || loaded) return;
      loaded = true;
      list.replaceChildren(el('li', { class: 'field-hint', text: 'Loading…' }));
      const r = await theirRecipes(link.otherId);
      if (destroyed) return;
      if (!r.ok) { list.replaceChildren(el('li', { class: 'field-hint', text: 'Their recipes could not load. Check your signal.' })); loaded = false; return; }
      if (!r.data.length) { list.replaceChildren(el('li', { class: 'field-hint', text: 'No recipes of their own yet.' })); return; }
      list.replaceChildren(...r.data.map((m) => {
        const copy = el('button', { type: 'button', class: 'btn btn-small', text: 'Copy to mine' });
        copy.setAttribute('aria-label', `Copy ${m.name} to my recipes`);
        copy.addEventListener('click', async () => {
          copy.disabled = true;
          const made = await copyLinkedMeal(m.id);
          if (!made.ok) { copy.disabled = false; showToast(made.error.message); return; }
          copy.textContent = 'Copied';
          const msg = `${m.name} is in your recipes.`;
          showToast(msg); announce(msg);
        });
        const mins = (Number(m.prep_minutes) || 0) + (Number(m.cook_minutes) || 0);
        return el('li', { class: 'member-row' }, [
          el('span', { class: 'member-text' }, [
            el('span', { class: 'member-name', text: m.name }),
            mins ? el('span', { class: 'member-detail', text: `${mins} min` }) : el('span', { class: 'member-detail', text: m.cuisine || '' })
          ]),
          el('span', { class: 'member-actions' }, [copy])
        ]);
      }));
    });
    return fold;
  }

  load().catch(() => { status.textContent = 'This linked home could not load. Check your signal.'; });
  return () => { destroyed = true; };
}
