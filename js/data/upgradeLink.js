// js/data/upgradeLink.js — 10 Dec 2026 v1
// v1: where "Upgrade to Hearth" goes, and what it may say, by where the app
//     was installed from (Graeme, 10 Dec 2026).
//
// ---- The rules, as checked on 10 Dec 2026 ----
// Web (today: GitHub Pages, later home.buildnewhabits.co.uk): no store, no
//   store rules. The button opens the Hearth page on our website.
// Google Play (UK, from 30 June 2026): a link to our website to pay is
//   allowed only through Play's billing choice programme: Google Play
//   Billing must be offered beside it, the app must say where the link goes
//   before it leaves, and Google still takes its fee on website sales that
//   follow the link. So the Play build shows a choice: "Upgrade with Google
//   Play" or "Upgrade on our website".
// Apple App Store (UK): no buttons, links or words that send people to pay
//   outside the app (App Review Guideline 3.1.1); only the US storefront is
//   exempt. The CMA has proposed changing this in the UK but has not
//   decided. So the Apple build offers Apple's in-app purchase only and
//   never mentions the website as a place to pay.
//
// Only the web build exists today. A store build sets
// <html data-store="play"> or <html data-store="apple">; until then every
// install is 'web'. Re-check the rules before either store build ships.

import { el } from '../lib/dom.js';

export const HEARTH_PAGE = 'https://buildnewhabits.co.uk/home/free-and-hearth/';

/** 'web', 'play' or 'apple'. */
export function storeChannel() {
  try {
    const value = document.documentElement.dataset.store;
    if (value === 'play' || value === 'apple') return value;
  } catch { /* no document: tests, or a worker */ }
  return 'web';
}

/**
 * The method-lock button on a library recipe Free cannot cook from.
 * On the web it opens the Hearth page in a new tab and says so. In a store
 * build it goes to the in-app Hearth page, where the store's own rules apply.
 */
export function methodUpgradeButton({ recipeName = '' } = {}) {
  const channel = storeChannel();
  const text = channel === 'web'
    ? 'Upgrade to Hearth for method (opens website)'
    : 'Upgrade to Hearth for method';
  const link = channel === 'web'
    ? el('a', { class: 'btn btn-primary', href: HEARTH_PAGE, target: '_blank', rel: 'noopener noreferrer', text })
    : el('a', { class: 'btn btn-primary', href: '#/hearth', text });
  if (recipeName) link.setAttribute('aria-label', `${text}: ${recipeName}`);
  return link;
}
