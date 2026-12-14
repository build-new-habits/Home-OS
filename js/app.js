// js/app.js — 14 Dec 2026 v13
// v13: watchCameFrom(main) points every page's back link at where you came from.
// v12: watchCameFrom() before the router, so back links know where you came from (lib/cameFrom.js).
// v11: Settings beside Help on every screen.
// v10:
// v10: the Help link, drawn once by the shell (how-to guides).
// v9: --bottom-nav-h, so the sticky action bar is never hidden behind the nav.
// v8: a fifth display attribute, data-text-size, applied like the other four;
// and applied from the phone's copy before sign-in, so the sign-in screen is
// already the size somebody chose.
// v7: DEFECT FIX, recorded like v6: new versions arrive on the next return
// to the app (lib/updates.js) instead of the second reopen.
// v6: DEFECT FIX, breaking the write-once convention deliberately. The
// shell leaked a store listener on every rebuild and had no guard against
// a rebuild landing on a live one. See the note above buildAppShell().
// WRITE-ONCE RULE AMENDED (17 Aug 2026, architect decision). This file was
// declared write-once in Phase 2, but it also owned the entire sign-in UI —
// so every change to authentication forced an edit here anyway. Rather than
// keep breaking the rule, the auth UI is extracted to views/signin.js and
// app.js keeps only the auth *state machine*. The rule now reads: app.js
// owns bootstrap and auth state; auth UI lives in views/signin.js.
//
// v4: sign-in UI extracted; PASSWORD_RECOVERY handled so a reset link lands
// on a set-new-password screen instead of a shell the user cannot use.
// Single entry point. Boots the app: checks the session, loads settings,
// applies theme, starts the router. Write-once — later phases do not
// edit this file; they add view files that routes.js already points at.

import { icon } from './lib/icons.js';
import { supabase } from './supabaseClient.js';
import { getSettings, effectiveTextSize, readLetters } from './data/settings.js';
import { startRouter, navigate } from './router.js';
import { watchCameFrom } from './lib/cameFrom.js';
import { mountBottomNav } from './components/bottomNav.js';
import { mountLiveRegion } from './components/liveRegion.js';
import { setSession, setSettings, subscribe, getState } from './lib/store.js';
import { buildSignInView, buildSetPasswordView } from './views/signin.js';
import { watchForUpdates } from './lib/updates.js';

let bottomNavHandle = null;
let hasBootstrapped = false; // guards against Supabase firing a duplicate
// SIGNED_IN event alongside the initial getSession() check on page load —
// without this, buildAppShell() (and startRouter()) can run twice for one
// real login, racing two renders into the same mount point.

function applyTheme(settings) {
  const root = document.documentElement;
  root.setAttribute('data-theme', settings?.theme || 'default');
  root.setAttribute('data-contrast', settings?.contrast_mode || 'standard');
  root.setAttribute('data-brightness', settings?.brightness_pref || 'standard');
  // Phase 26. A fourth display attribute of exactly the same kind as the
  // three above — applying it here is this function doing its job, not a
  // break of the write-once rule, which reads "app.js owns bootstrap".
  root.setAttribute('data-density', settings?.density || 'comfortable');
  root.setAttribute('data-text-size', effectiveTextSize(settings));
  root.setAttribute('data-letters', readLetters());
}

// ---- app.js is write-once by convention; this is a defect fix ----------
// Recorded deliberately rather than done quietly. Device test 5 Sep 2026
// produced screens with the navigation bar present and <main> completely
// empty — Shopping list, Chores and Calendar, all recovering later in the
// same session with no redeploy. One screenshot shows TWO navigation bars,
// which means the shell was built twice and the visible half was the empty
// one.
//
// The cause is NOT yet proven and this is not claimed as the fix. What is
// proven is below: every rebuild leaked a store listener, and nothing
// stopped a rebuild landing on top of a live one. Both are real, both make
// the symptom more likely, and both are cheap to remove.
let shellUnsubscribe = null;
let shellBuilding = false;

function buildAppShell() {
  // A second build starting while the first is mid-flight would leave the
  // router pointed at a <main> that is no longer in the document.
  if (shellBuilding) {
    console.warn('buildAppShell() called while a build was in progress — ignored.');
    return;
  }
  shellBuilding = true;

  // subscribe() returns an unsubscribe function and this one was discarded,
  // so every rebuild left a listener behind holding a detached banner. The
  // old listeners kept firing at nodes nobody could see.
  if (typeof shellUnsubscribe === 'function') {
    shellUnsubscribe();
    shellUnsubscribe = null;
  }

  document.body.replaceChildren();

  mountLiveRegion(document.body);

  const offlineBanner = document.createElement('div');
  offlineBanner.className = 'offline-banner';
  offlineBanner.hidden = true;
  offlineBanner.textContent = "You're offline — daily screens still work and will sync later.";
  document.body.appendChild(offlineBanner);

  const skipLink = document.createElement('a');
  skipLink.href = '#app-main';
  skipLink.className = 'visually-hidden skip-link';
  skipLink.textContent = 'Skip to main content';
  document.body.appendChild(skipLink);

  const shell = document.createElement('div');
  shell.id = 'app-shell';
  shell.setAttribute('data-has-bottom-nav', 'true');

  const main = document.createElement('main');
  main.id = 'app-main';
  main.setAttribute('tabindex', '-1');

  // v10 (13 Dec 2026): Help, in words with an icon, drawn once by the shell
  // so it sits in the same place on every screen (WCAG 2.2 SC 3.2.6). Not
  // fixed over content; hidden while cooking or doing a job step by step.
  const helpBar = document.createElement('div');
  helpBar.className = 'help-bar';
  const helpLink = document.createElement('a');
  helpLink.className = 'help-link';
  helpLink.href = '#/help';
  helpLink.appendChild(icon('help'));
  helpLink.appendChild(document.createTextNode('Help'));
  // v11 (Graeme, 13 Dec 2026: "fix the settings issue so it's findable
  // anywhere"): Settings sits beside Help, on every screen.
  const settingsLink = document.createElement('a');
  settingsLink.className = 'help-link';
  settingsLink.href = '#/settings';
  settingsLink.appendChild(icon('settings'));
  settingsLink.appendChild(document.createTextNode('Settings'));
  helpBar.append(settingsLink, helpLink);
  shell.appendChild(helpBar);

  shell.appendChild(main);
  document.body.appendChild(shell);

  bottomNavHandle = mountBottomNav(shell);
  // v9 (quick-use trace): the action bar (Fill 7 open dinners, Add a meal)
  // sits ABOVE the bottom nav, not behind it, at any text size.
  try {
    const navEl = shell.querySelector('.bottom-nav');
    if (navEl && 'ResizeObserver' in window) {
      const setNavHeight = () => document.documentElement.style.setProperty('--bottom-nav-h', `${navEl.offsetHeight}px`);
      new ResizeObserver(setNavHeight).observe(navEl);
      setNavHeight();
    }
  } catch { /* the bar falls back to the bottom edge */ }

  shellUnsubscribe = subscribe((state) => {
    offlineBanner.hidden = state.online;
  });

  const NO_HELP = new Set(['help', 'plan-cook', 'upkeep-guide', 'first-run', 'cook']);
  watchCameFrom(main);
  startRouter(main, (path) => {
    if (bottomNavHandle) bottomNavHandle.setActive(path);
    helpBar.hidden = NO_HELP.has(path);
    settingsLink.hidden = path === 'settings';
    helpLink.href = `#/help?from=${encodeURIComponent(window.location.hash || '#/dashboard')}`;
  });

  shellBuilding = false;
}

async function bootAuthedShell() {
  const result = await getSettings();
  if (!result.ok) {
    console.error('Failed to load settings:', result.error);
  }
  const settings = result.ok ? result.data : null;
  setSettings(settings);
  applyTheme(settings);
  buildAppShell();
  hasBootstrapped = true;
}

async function init() {
  document.documentElement.setAttribute('data-text-size', effectiveTextSize(null));
  document.documentElement.setAttribute('data-letters', readLetters());
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').catch((err) => {
      console.error('Service worker registration failed:', err);
    });
    // 4 Oct 2026, a defect fix like v6's: updates reached the phone only on
    // the second reopen. lib/updates.js checks on every return to the app
    // and reloads into a new version (see that file).
    watchForUpdates();
  }

  const { data: { session } } = await supabase.auth.getSession();
  setSession(session);

  if (session) {
    await bootAuthedShell();
  } else {
    buildSignInView();
  }

  supabase.auth.onAuthStateChange(async (event, session) => {
    setSession(session);
    if (event === 'PASSWORD_RECOVERY') {
      // Arrived via a reset link. Supabase has already established a
      // recovery session, so SIGNED_IN may fire alongside this — mark the
      // shell as built so it does not race in underneath the form.
      hasBootstrapped = true;
      buildSetPasswordView();
      return;
    }
    if (event === 'USER_UPDATED' && session) {
      // Password just set via recovery: now boot the real shell.
      hasBootstrapped = false;
      await bootAuthedShell();
      navigate('dashboard');
      return;
    }
    if (event === 'SIGNED_IN' && session) {
      if (hasBootstrapped) return; // already built for this session — Supabase
      // can fire SIGNED_IN a second time on page load alongside the initial
      // getSession() check; treat that as a no-op rather than rebuilding.
      await bootAuthedShell();
      navigate('dashboard');
    } else if (event === 'SIGNED_OUT') {
      hasBootstrapped = false;
      buildSignInView();
    }
  });
}

init();
