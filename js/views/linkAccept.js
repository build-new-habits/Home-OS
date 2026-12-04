// js/views/linkAccept.js — 4 Dec 2026 v1
// Accepting a linked home (#/link?code=). The canvas "Linked accounts", screen Invite.
// Says who is linking, what they share, and asks one thing: share your
// recipes back? Off unless you choose. Your plan, shopping and Upkeep stay yours.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { codeFromHash, peekLinkInvite, acceptLink, describeLinkReason } from '../data/linkedHomes.js';
import { clearHouseholdCache } from '../data/household.js';
import { loadHearth } from '../data/hearth.js';
import { navigate } from '../router.js';

/** What the invite offers, as list items. Pure. */
export function offerLines(peek = {}) {
  const lines = [];
  if (peek.share_recipes) lines.push('Their family recipes, kept up to date');
  if (peek.send_meals) lines.push('Meals they send you, with a note');
  lines.push('Hearth, while their home has it');
  return lines;
}

export function render(mountEl) {
  let destroyed = false;
  const page = el('div', { class: 'linked-home' });
  mountEl.appendChild(page);
  const h1 = el('h1', { tabindex: '-1', text: 'Link your home' });
  const status = el('p', { class: 'field-hint', role: 'status', text: 'Checking the link…' });
  page.append(h1, status);
  const code = codeFromHash(window.location.hash);

  async function load() {
    const peek = await peekLinkInvite(code);
    if (destroyed) return;
    if (!peek.ok) {
      status.textContent = describeLinkReason(peek.reason);
      page.appendChild(el('a', { class: 'btn btn-block', href: '#/today', text: 'Go to Today' }));
      return;
    }
    const from = peek.data.from_name || 'Someone';
    h1.textContent = `${from} wants to link your home`;
    status.textContent = '';
    page.append(
      el('p', { text: `Your home stays your own: your plan, shopping, cupboard and Upkeep are never shared.` }),
      el('h2', { class: 'linked-sub-h', id: 'offer-h', text: 'You get' }),
      el('ul', { class: 'linked-offer', 'aria-labelledby': 'offer-h' }, offerLines(peek.data).map((t) => el('li', { text: t })))
    );
    const back = el('input', { type: 'checkbox', id: 'share-back' });
    page.appendChild(el('div', { class: 'check-row' }, [back, el('label', { for: 'share-back', text: `Share my recipes with ${from} too` })]));
    page.appendChild(el('p', { class: 'field-hint', text: 'You can change this, or unlink, at any time in Settings.' }));
    const go = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Link our homes' });
    const no = el('a', { class: 'btn btn-block', href: '#/today', text: 'Not now' });
    page.append(go, no);
    go.addEventListener('click', async () => {
      go.disabled = true;
      const res = await acceptLink(code, back.checked);
      if (destroyed) return;
      if (!res.ok) { go.disabled = false; showToast(describeLinkReason(res.reason)); return; }
      clearHouseholdCache();
      await loadHearth({ force: true }).catch(() => null);
      const msg = `Linked with ${from}.`;
      showToast(msg); announce(msg);
      navigate('settings');
    });
  }

  load().catch(() => { status.textContent = describeLinkReason('failed'); });
  return () => { destroyed = true; };
}
