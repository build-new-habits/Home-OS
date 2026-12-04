// js/components/linkedHomesSection.js — 4 Dec 2026 v1
// Settings › Household: Linked homes (Hearth). Migration 046.
// The canvas "Linked accounts", screens Main and Link.
//
// Living here is the household above. A linked home is someone living away:
// their own plan, shopping and Upkeep. You can share family recipes and send
// meals. Up to 3. The link is sent as a message and lasts 7 days.

import { el, field } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from './toast.js';
import { openDetailSheet } from './detailSheet.js';
import { confirmDialog } from './confirmDialog.js';
import { showHearthCard } from './hearthCard.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import {
  MAX_LINKS, listLinks, homesILinked, linkSummary, linkedHomeHref, linkUrl,
  createLinkInvite, listLinkInvites, cancelLinkInvite
} from '../data/linkedHomes.js';

/** The message that carries the link. Pure. */
export function inviteText({ fromName = '', linkedName = '', url = '' } = {}) {
  const from = fromName ? `${fromName} has` : 'I have';
  return `${from} linked your home to ours in Home${linkedName ? `, ${linkedName}` : ''}. `
    + 'You plan and shop for your own home; we can share family recipes and send you meals. '
    + `Open this to accept (it lasts 7 days): ${url}`;
}

async function shareLink(text) {
  try {
    if ('share' in navigator) { await navigator.share({ title: 'Link our homes', text }); return true; }
    await navigator.clipboard.writeText(text);
    showToast('Link copied. Paste it into a message.');
    return true;
  } catch (error) {
    if (error && error.name === 'AbortError') return false;
    showToast('That could not be shared from here. Try again.');
    return false;
  }
}

function untilWords(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

/**
 * @param {object} o
 * @param {object} o.household  getHousehold().data
 * @param {AbortSignal} o.signal
 */
export function buildLinkedHomesSection({ household, signal }) {
  const fieldset = el('fieldset', { class: 'linked-homes' }, [el('legend', { text: 'Linked homes' })]);
  const hint = el('p', { class: 'field-hint', text: 'A home of their own, linked to yours: someone living away, like a son or daughter at university. '
    + 'They plan, shop and do Upkeep for their own home. You can share family recipes and send them meals.' });
  const status = el('p', { class: 'field-hint', role: 'status', text: 'Loading…' });
  const list = el('ul', { class: 'plain-list linked-list', 'aria-label': 'Linked homes' });
  const waiting = el('ul', { class: 'plain-list linked-list', 'aria-label': 'Links waiting to be accepted' });
  const add = el('button', { type: 'button', class: 'btn btn-block', text: '+ Link someone’s home', 'aria-haspopup': 'dialog' });
  const full = el('p', { class: 'field-hint', text: `You have ${MAX_LINKS} linked homes, the most there can be. Unlink one to add another.` });
  full.hidden = true;
  fieldset.append(hint, status, list, waiting, add, full);

  const fromName = (household && household.name) || '';

  async function load() {
    await loadHearth().catch(() => null);
    const [links, invites] = await Promise.all([listLinks(), listLinkInvites()]);
    if (signal && signal.aborted) return;
    list.replaceChildren();
    waiting.replaceChildren();
    if (!links.ok) { status.textContent = 'Linked homes could not load. Check your signal.'; return; }
    status.textContent = links.missing ? 'Linked homes need a database update first. It is on its way.' : '';
    for (const seen of links.data) {
      const a = el('a', { class: 'linked-row', href: linkedHomeHref(seen.id) }, [
        el('span', { class: 'member-text' }, [
          el('span', { class: 'member-name', text: seen.name }),
          el('span', { class: 'member-detail', text: seen.side === 'linked' ? `Linked you · ${linkSummary(seen)}` : linkSummary(seen) })
        ]),
        el('span', { class: 'row-chev', 'aria-hidden': 'true', text: '›' })
      ]);
      list.appendChild(el('li', {}, [a]));
    }
    const live = invites.ok ? invites.data : [];
    for (const inv of live) {
      const again = el('button', { type: 'button', class: 'btn btn-small', text: 'Send again' });
      const cancel = el('button', { type: 'button', class: 'btn btn-small', text: 'Cancel' });
      again.setAttribute('aria-label', `Send the link for ${inv.linked_name} again`);
      cancel.setAttribute('aria-label', `Cancel the link for ${inv.linked_name}`);
      again.addEventListener('click', () => shareLink(inviteText({ fromName, linkedName: inv.linked_name, url: linkUrl(inv.code) })), { signal });
      cancel.addEventListener('click', async () => {
        const res = await cancelLinkInvite(inv.id);
        if (!res.ok) { showToast('That could not be cancelled just now.'); return; }
        announce(`Link for ${inv.linked_name} cancelled.`);
        load();
      }, { signal });
      waiting.appendChild(el('li', { class: 'member-row' }, [
        el('span', { class: 'member-text' }, [
          el('span', { class: 'member-name', text: inv.linked_name }),
          el('span', { class: 'member-detail', text: `Waiting for them to accept · until ${untilWords(inv.expires_at)}` })
        ]),
        el('span', { class: 'member-actions' }, [again, cancel])
      ]));
    }
    const count = homesILinked(links.data).length + live.length;
    full.hidden = count < MAX_LINKS;
    add.hidden = count >= MAX_LINKS || Boolean(links.missing);
  }

  add.addEventListener('click', () => {
    if (!isHearth()) { showHearthCard('linkedHomes'); return; }
    openDetailSheet({
      title: 'Link someone’s home',
      subtitle: 'They get their own plan, shopping and Upkeep',
      returnFocusTo: add,
      build(body, api) {
        const name = el('input', { type: 'text', id: 'link-name', maxlength: '60', autocomplete: 'off' });
        const where = el('input', { type: 'text', id: 'link-where', maxlength: '40', autocomplete: 'off' });
        body.append(field('Whose home? (for example, Sam)', name), field('Where? (you can leave this, for example Bristol, university)', where));
        const recipes = el('input', { type: 'checkbox', id: 'link-recipes', checked: '' });
        const meals = el('input', { type: 'checkbox', id: 'link-meals', checked: '' });
        const box = el('fieldset', { class: 'linked-choices' }, [
          el('legend', { text: 'What you share' }),
          el('div', { class: 'check-row' }, [recipes, el('label', { for: 'link-recipes', text: 'Share our family recipes' })]),
          el('div', { class: 'check-row' }, [meals, el('label', { for: 'link-meals', text: 'Send them meals, with a note' })]),
          el('p', { class: 'field-hint', text: 'They choose whether to share their recipes back. Either of you can change this, or unlink, at any time.' })
        ]);
        const go = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Make the link and send it' });
        body.append(box, go);
        go.addEventListener('click', async () => {
          if (!name.value.trim()) { showToast('Say whose home it is.'); name.focus(); return; }
          go.disabled = true;
          const made = await createLinkInvite({ linkedName: name.value, where: where.value, shareRecipes: recipes.checked, sendMeals: meals.checked, fromName });
          go.disabled = false;
          if (!made.ok) { showToast(made.error.message); return; }
          await shareLink(inviteText({ fromName, linkedName: made.data.linked_name, url: linkUrl(made.data.code) }));
          api.close();
          announce(`Link for ${made.data.linked_name} made. It lasts 7 days.`);
          load();
        });
        name.focus();
      }
    });
  }, { signal });

  load().catch(() => { status.textContent = 'Linked homes could not load. Check your signal.'; });
  return fieldset;
}

/** Asks before unlinking. Used by the linked home page. */
export function confirmUnlink(name) {
  return confirmDialog({
    title: `Unlink ${name}?`,
    message: 'Your homes stop sharing recipes and meals. Recipes either of you copied, and anything on a plan, stay where they are.',
    confirmLabel: 'Unlink',
    cancelLabel: 'Keep linked'
  });
}
