// js/components/confirmDialog.js — 12 Dec 2026 v3
// v3: the phone's Back (or any route change) closes the dialog as a Cancel.
//     Persona trace J7: Back left the Hearth card over the library, so no tap
//     anywhere did anything.
// v2: `tone: 'primary'` for a confirm that is an invitation, not a deletion
// (the Hearth card, Phase 36). Default stays the danger style.
// Accessible modal confirm dialog. Deletions (a project, a meal, a
// holiday) must go through this — behavioural principle 9.

/**
 * confirmDialog({ title, message, confirmLabel, cancelLabel }) -> Promise<boolean>
 */
export function confirmDialog({
  title = 'Are you sure?',
  message = '',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger'
} = {}) {
  return new Promise((resolve) => {
    const previouslyFocused = document.activeElement;

    const backdrop = document.createElement('div');
    backdrop.className = 'dialog-backdrop';

    const dialog = document.createElement('div');
    dialog.className = 'dialog';
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    const titleId = 'dialog-title-' + Math.random().toString(36).slice(2, 8);
    const descId = 'dialog-desc-' + Math.random().toString(36).slice(2, 8);
    dialog.setAttribute('aria-labelledby', titleId);
    if (message) dialog.setAttribute('aria-describedby', descId);

    const titleEl = document.createElement('h2');
    titleEl.id = titleId;
    titleEl.textContent = title;

    const msgEl = document.createElement('p');
    msgEl.id = descId;
    msgEl.textContent = message;

    const actions = document.createElement('div');
    actions.className = 'dialog-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn';
    cancelBtn.type = 'button';
    cancelBtn.textContent = cancelLabel;

    const confirmBtn = document.createElement('button');
    confirmBtn.className = tone === 'primary' ? 'btn btn-primary' : 'btn btn-danger';
    confirmBtn.type = 'button';
    confirmBtn.textContent = confirmLabel;

    actions.append(cancelBtn, confirmBtn);
    dialog.append(titleEl, msgEl, actions);
    backdrop.appendChild(dialog);
    document.body.appendChild(backdrop);

    let done = false;
    function cleanup(result, { refocus = true } = {}) {
      if (done) return;
      done = true;
      document.removeEventListener('keydown', onKeydown, true);
      window.removeEventListener('hashchange', onRouteChange);
      window.removeEventListener('popstate', onRouteChange);
      backdrop.remove();
      if (refocus && previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
      resolve(result);
    }

    // The page underneath has changed: the question no longer applies.
    // The new page takes focus, so focus is not pulled back to the old one.
    function onRouteChange() { cleanup(false, { refocus: false }); }

    function onKeydown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        cleanup(false);
        return;
      }
      if (e.key === 'Tab') {
        const focusables = dialog.querySelectorAll('button');
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    cancelBtn.addEventListener('click', () => cleanup(false));
    confirmBtn.addEventListener('click', () => cleanup(true));
    document.addEventListener('keydown', onKeydown, true);
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);

    confirmBtn.focus();
  });
}
