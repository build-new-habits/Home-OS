// js/views/readyMeal.js — 29 Nov 2026 v1
// v1: Add a ready meal. Graeme, 29 Nov 2026: "what do we do about branded
// food like a frozen meal from Cook or Tesco or M&S?"
//
// A ready meal is a pack you heat and eat. Scan its barcode once (Open Food
// Facts gives the label's own figures and the pack weight) or type them from
// the label, and it becomes one of your meals: one ingredient, one pack,
// shared by however many it serves. It can then be planned, ticked as
// eaten and counted like any recipe. The food list stays brand-free; the
// label is the real figure for a branded pack.
//
// One primary action. Nothing is guessed: a figure the label doesn't give
// stays blank and shows as unknown, never zero.

import { el, field } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { openScanner, describeScanFailure } from '../components/scannerDialog.js';
import { lookupBarcode } from '../lib/openFoodFacts.js';
import { createFood, findByBarcode } from '../data/foods.js';
import { referenceBySlug } from '../data/foodReference.js';
import { emptyDraft, newIngredient, newStep, saveDraft, buildNameIndex } from '../data/ownRecipe.js';

export const READY_KINDS = [['dinner', 'Dinner'], ['lunch', 'Lunch'], ['breakfast', 'Breakfast'], ['snack', 'Snack']];
export const WHERE = [['food_frozen', 'Freezer'], ['food_fresh', 'Fridge'], ['food_ambient', 'Cupboard']];

/** Grams in a pack from Open Food Facts' pack size, or null. Pure. */
export function packGrams(packSize) {
  if (!packSize || !(Number(packSize.amount) > 0)) return null;
  const u = String(packSize.unit || '').toLowerCase();
  if (u === 'g') return Number(packSize.amount);
  if (u === 'kg') return Number(packSize.amount) * 1000;
  return null;
}

/** "Cook Lasagne (400 g)" → "Cook Lasagne": the pack size is its own field. Pure. */
export function mealName(foodName) {
  return String(foodName || '').replace(/\s*\([^)]*\d[^)]*\)\s*$/, '').trim();
}

/**
 * The recipe draft for a ready meal: one pack of the food, one step. Pure.
 */
export function readyDraft({ name, foodName, kind, serves }) {
  return { ...emptyDraft(), name, kind, course: 'main', serves: Number(serves) || 1,
    note: 'Ready meal',
    ingredients: [newIngredient({ name: foodName, quantity: 1, unit: 'item' })],
    steps: [newStep({ instruction: 'Heat it the way the pack says, until it is piping hot all the way through.' })] };
}

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  let barcode = null;
  let existing = null;
  let scanSession = null;

  mountEl.appendChild(el('a', { class: 'back-link', href: '#/meals-home', text: 'Meals' }));
  mountEl.appendChild(el('h1', { text: 'Add a ready meal' }));
  mountEl.appendChild(el('p', { class: 'field-hint', text: 'A pack you heat and eat. Scan it once and it’s a meal you can plan, with the label’s own figures.' }));

  const scanBtn = el('button', { type: 'button', class: 'btn btn-block', text: 'Scan the barcode' });
  const scanNote = el('p', { class: 'field-hint', role: 'status', 'aria-live': 'polite' });
  mountEl.append(scanBtn, scanNote);

  const errors = el('p', { class: 'field-error', role: 'alert' });
  const form = el('form', { class: 'ready-meal-form', novalidate: '' });
  const input = (id, attrs = {}) => el('input', { id, autocomplete: 'off', ...attrs });
  const num = (id, max) => input(id, { type: 'number', inputmode: 'decimal', min: '0', max: String(max), step: 'any' });
  const select = (id, options, value) => {
    const s = el('select', { id });
    for (const [v, label] of options) s.appendChild(el('option', { value: v, text: label }));
    s.value = value;
    return s;
  };
  const name = input('ready-name', { type: 'text', maxlength: '120' });
  const pack = num('ready-pack', 5000);
  const serves = select('ready-serves', [['1', '1 person'], ['2', '2 people'], ['3', '3 people'], ['4', '4 people']], '1');
  const kind = select('ready-kind', READY_KINDS, 'dinner');
  const where = select('ready-where', WHERE, 'food_frozen');
  const kcal = num('ready-kcal', 900);
  const protein = num('ready-protein', 100);
  const fat = num('ready-fat', 100);
  const carbs = num('ready-carbs', 100);

  const per100 = el('fieldset', { class: 'ready-meal-label' });
  per100.append(el('legend', { text: 'From the label, per 100 g' }),
    field('Energy (kcal)', kcal), field('Protein (g)', protein), field('Fat (g)', fat), field('Carbohydrate (g)', carbs),
    el('p', { class: 'field-hint', text: 'Leave a figure blank if the label doesn’t give it. It shows as unknown, not zero.' }));
  form.append(errors, field('Name', name), field('Pack weight (g)', pack, el('p', { class: 'field-hint', text: 'The whole pack, as on the front.' })),
    field('One pack serves', serves), field('Usually for', kind), field('Kept in the', where), per100);
  mountEl.appendChild(form);
  form.addEventListener('submit', (e) => { e.preventDefault(); save(); }, { signal });

  const action = createActionBar({ label: 'Save ready meal', signal, onClick: save });
  mountEl.appendChild(action.element);

  scanBtn.addEventListener('click', async () => {
    if (scanSession) return;
    scanNote.textContent = '';
    scanSession = openScanner({ title: 'Scan the ready meal' });
    const outcome = await scanSession.result;
    scanSession = null;
    if (destroyed) return;
    if (!outcome.ok) { scanNote.textContent = describeScanFailure(outcome.reason); return; }
    barcode = outcome.barcode;
    existing = await findByBarcode(barcode).catch(() => null);
    if (destroyed) return;
    const known = existing && existing.ok && existing.data && !existing.pending ? existing.data : null;
    if (known && known.id) {
      existing = known;
      fill({ name: known.name, packG: known.grams_per_item, figures: known, where: known.category });
      scanNote.textContent = 'You have this one already, with its own figures. Choose who it serves, then save.';
      name.focus();
      return;
    }
    existing = null;
    scanNote.textContent = 'Looking it up…';
    const lookup = await lookupBarcode(barcode);
    if (destroyed) return;
    if (lookup.ok) {
      const f = lookup.data;
      fill({ name: f.name, packG: packGrams(f.packSize), figures: f, where: f.suggestedCategory });
      const missing = lookup.missing || [];
      scanNote.textContent = missing.length
        ? `Found it. The label figures for ${missing.join(', ')} aren’t on record: fill them in from the pack if you can.`
        : 'Found it, with the label’s figures. Check them over, then save.';
    } else {
      scanNote.textContent = lookup.reason === 'not-found'
        ? 'That barcode isn’t on record. Type the name and figures from the label.'
        : 'It couldn’t be looked up right now. Type the name and figures from the label.';
    }
    name.focus();
  }, { signal });

  function fill({ name: n, packG, figures = {}, where: w }) {
    name.value = n || '';
    pack.value = packG ? String(Math.round(packG)) : '';
    const set = (box, v) => { box.value = v === null || v === undefined || v === '' ? '' : String(v); };
    set(kcal, figures.calories_per_100g); set(protein, figures.protein_g); set(fat, figures.fat_g); set(carbs, figures.carbs_g);
    if (WHERE.some(([v]) => v === w)) where.value = w;
  }

  async function save() {
    errors.textContent = '';
    const nm = name.value.trim();
    if (!nm) { errors.textContent = 'Give it a name.'; name.focus(); return; }
    const grams = Number(pack.value);
    if (!(grams > 0)) { errors.textContent = 'Add the pack weight from the front of the pack.'; pack.focus(); return; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      errors.textContent = 'You’re offline. A ready meal needs a connection to save; try again when you’re back online.';
      return;
    }
    const figure = (box) => (box.value === '' ? null : Number(box.value));
    let food = existing;
    if (!food) {
      const made = await createFood({ name: nm, barcode, item_label: 'pack', grams_per_item: grams, category: where.value,
        calories_per_100g: figure(kcal), protein_g: figure(protein), fat_g: figure(fat), carbs_g: figure(carbs),
        source: barcode ? 'openfoodfacts' : 'manual' });
      if (destroyed) return;
      if (!made.ok || made.queued) { errors.textContent = 'The food couldn’t be saved. Try again.'; return; }
      food = made.data;
    }
    const refs = await referenceBySlug().catch(() => new Map());
    const index = buildNameIndex([...refs.values()], [food]);
    const out = await saveDraft(readyDraft({ name: mealName(nm) || nm, foodName: food.name, kind: kind.value, serves: serves.value }), index);
    if (destroyed) return;
    if (!out.ok) { errors.textContent = out.error.message; return; }
    window.location.hash = `#/recipe?m=${encodeURIComponent(out.data.id)}`;
    showToast(`Saved: ${out.data.name}. Add it to the plan from here.`);
    announce(`${out.data.name} saved.`);
  }

  return () => { destroyed = true; if (scanSession) scanSession.abort(); controller.abort(); };
}
