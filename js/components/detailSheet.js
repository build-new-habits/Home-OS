// js/components/detailSheet.js — 16 Dec 2026 v5
// v5: afterSheetsClose(fn) runs fn once a closing sheet's history.back()
//     has landed. Device test 16 Dec 2026: Find a recipe on the plate "does
//     nothing" — it closed the sheet and went to the picker at once, and the
//     late back step undid the move. Go to another page only through this.
// v4: one sheet can open another. Device test 2 Dec 2026: "Moving a meal
//     to another day does not work." Closing the meal sheet calls
//     history.back(), which lands a moment LATER; the Move sheet opened in
//     that moment caught the pop as its own back gesture and shut itself
//     before it was ever seen. Our own unwinding pops are now counted and
//     swallowed, and a sheet opened while one is pending waits for it
//     before taking its history entry. Fixes every sheet-to-sheet hop
//     (Move, Swap, Some left over, Upkeep's job sheet) and a sheet over a
//     sheet, where closing the top one used to close the one beneath too.
// v3: an onClose hook, so a list behind a sheet can refresh itself AFTER
//     the sheet has gone rather than underneath it.
// A slide-out panel for looking at one thing properly.
//
// Cramming an item's details into a list row forces a choice between a row
// you can scan and detail worth reading. A sheet refuses the choice: the row
// stays one line, and everything else — macros, where it lives, freshness,
// the actions — lives here, one tap away.
//
// Accessibility (WCAG 2.2 / 2.1 AA):
//   * role="dialog" + aria-modal, labelled by its own heading.
//   * Focus moves in on open and returns to the trigger on close (3.2.1 —
//     nothing shifts under the user), with Tab trapped inside while open.
//   * Escape closes, and so does the backdrop, so there is always a way out
//     that is not a hunt for the X.
//   * The close button carries a real text label, never an icon alone.
//   * Body scroll is locked so the page behind does not move under the panel.
//
// Content is built by the caller and handed in, so the sheet knows nothing
// about pantries or foods and can be reused by any view.

/**
 * openDetailSheet({ title, subtitle, build, returnFocusTo, onClose }) -> { close }
 *
 * `build(body, api)` fills the panel. `api.close()` dismisses it — pass it
 * to any action that should close the sheet once it has done its work.
 *
 * ---- Why onClose exists ----
 * A sheet that changes something usually leaves the list behind it stale.
 * Rebuilding that list while the sheet is open destroys the element focus
 * is due to return to, so `previouslyFocused.focus()` below lands on a
 * detached node and the person is dumped at the top of the page — the exact
 * 3.2.1 failure this component's comments were written to prevent.
 *
 * So the refresh happens here, after focus has been restored: the caller
 * rebuilds, and puts focus back itself if the row it rebuilt is the row
 * focus is standing on.
 */
// ---- Our own history.back() calls --------------------------------------
// history.back() is asynchronous. Each call a closing sheet makes is
// counted here, and the pop it causes is swallowed before any sheet's own
// listener can mistake it for the person pressing back. Registered at
// import, so it runs ahead of every sheet's listener.
let unwinding = 0;
let waiting = [];
let unwindTimer = null;

function settleUnwinding() {
  unwinding = 0;
  clearTimeout(unwindTimer);
  unwindTimer = null;
  const ready = waiting;
  waiting = [];
  for (const arm of ready) arm();
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (event) => {
    if (unwinding <= 0) return;
    unwinding -= 1;
    event.stopImmediatePropagation();
    if (unwinding === 0) settleUnwinding();
  });
}

function unwindOne() {
  unwinding += 1;
  // A pop that never comes (no history, a sandboxed frame) must not leave
  // the next sheet waiting for ever.
  clearTimeout(unwindTimer);
  unwindTimer = setTimeout(settleUnwinding, 600);
  window.history.back();
}

/** Runs fn after any sheet that is closing has finished with history. */
export function afterSheetsClose(fn) {
  if (unwinding > 0) waiting.push(fn);
  else fn();
}

export function openDetailSheet({ title = '', subtitle = '', build, returnFocusTo, onClose } = {}) {
  // Where focus goes on close is passed in, not inferred from
  // document.activeElement: a tap does not reliably focus a button on every
  // mobile browser, and inferring it means focus silently lands on <body>
  // and the user is dumped at the top of the page (3.2.1).
  const previouslyFocused = returnFocusTo || document.activeElement;
  const uid = Math.random().toString(36).slice(2, 8);

  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';

  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-labelledby', `sheet-title-${uid}`);

  const header = document.createElement('div');
  header.className = 'sheet-header';

  const heading = document.createElement('h2');
  heading.id = `sheet-title-${uid}`;
  heading.className = 'sheet-title';
  heading.textContent = title;
  header.appendChild(heading);

  if (subtitle) {
    const sub = document.createElement('p');
    sub.className = 'sheet-subtitle';
    sub.textContent = subtitle;
    header.appendChild(sub);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn sheet-close';
  closeBtn.textContent = 'Close';

  const body = document.createElement('div');
  body.className = 'sheet-body';

  sheet.append(header, body, closeBtn);
  backdrop.appendChild(sheet);
  document.body.appendChild(backdrop);
  document.body.classList.add('sheet-open');

  let closed = false;

  // ---- The back gesture closes the sheet, not the page ----------------
  // Device test 7 Sep 2026: "pressing close at the end of the recipe, the
  // user gets kicked back to Kitchen, not the recipes."
  //
  // Close was innocent. The back gesture was not: with the sheet holding no
  // history of its own, back left the whole route, so reading one recipe
  // and swiping back put you two screens away from the library you were
  // browsing.
  //
  // The sheet now owns a history entry. Back closes the sheet and leaves
  // you where you were; the Close button unwinds that same entry, so back
  // afterwards does not skip a screen either. This is what a phone user
  // expects of anything that opens over the top of a page.
  // window.history, not a bare `history`. A bare global reference throws
  // outright where it does not exist, and the try/catch around pushState
  // turned that into a silent no-op — the same shape as the sessionStorage
  // bug in planDraft.js two days ago. Guarding an error is not the same as
  // not causing one.
  let poppedByHistory = false;

  function onPopState() {
    poppedByHistory = true;
    close();
  }

  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKeydown, true);
    window.removeEventListener('popstate', onPopState);
    backdrop.remove();
    document.body.classList.remove('sheet-open');

    // Focus first, THEN unwind the history entry. The other way round, the
    // navigation lands after the focus call and puts focus back on <body> —
    // which is the exact "dumped at the top of the page" failure this
    // component's own comments were written to prevent.
    if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();

    // Closing by button or Escape must remove the entry we added, or the
    // next back press does nothing visible and looks broken.
    if (!armed) {
      waiting = waiting.filter((fn) => fn !== arm);
    } else if (!poppedByHistory && window.history.state && window.history.state.homeOsSheet === uid) {
      unwindOne();
    }

    // Last, and never allowed to take the close down with it: a sheet that
    // will not shut because a caller's refresh threw is a trap.
    if (typeof onClose === 'function') {
      try { onClose(); } catch (error) { console.error('A sheet close handler failed:', error); }
    }
  }

  function focusables() {
    return [...sheet.querySelectorAll(
      'button, [href], input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])'
    )].filter((node) => !node.disabled && node.offsetParent !== null || node === closeBtn);
  }

  function onKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = focusables();
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  closeBtn.addEventListener('click', close);
  // A tap on the backdrop closes; a tap inside must not.
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) close();
  });
  document.addEventListener('keydown', onKeydown, true);

  // Same URL, so the hash router does not re-render; this entry exists
  // only to give the back gesture something to consume.
  // If a sheet that just closed is still unwinding its own entry, wait for
  // that to land first; pushing now would put this entry where the pending
  // back() is about to step off it.
  let armed = false;
  function arm() {
    if (closed || armed) return;
    armed = true;
    try {
      window.history.pushState({ homeOsSheet: uid }, '', window.location.href);
      window.addEventListener('popstate', onPopState);
    } catch {
      // No history API (or a sandboxed frame): the sheet still opens and
      // closes by button, which is the behaviour before this change.
    }
  }
  if (unwinding > 0) waiting.push(arm);
  else arm();

  if (typeof build === 'function') build(body, { close });

  // Focus the heading rather than the first control: the point of opening
  // this is to READ it, and a screen reader should hear what it is first.
  heading.setAttribute('tabindex', '-1');
  heading.focus();

  return { close };
}

/**
 * A labelled fact row for use inside a sheet.
 *
 * "Not recorded" is passed through as an ordinary value, never hidden: a
 * missing macro is information, and a blank space is not.
 */
export function sheetFact(label, value) {
  const row = document.createElement('div');
  row.className = 'sheet-fact';
  const dt = document.createElement('span');
  dt.className = 'sheet-fact-label';
  dt.textContent = label;
  const dd = document.createElement('span');
  dd.className = 'sheet-fact-value';
  dd.textContent = value;
  row.append(dt, dd);
  return row;
}
