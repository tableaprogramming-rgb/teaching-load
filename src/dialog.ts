/**
 * In-page replacements for confirm() and alert(). Browsers in sandboxed frames
 * (such as a hosted preview) can block the native dialogs, so we draw our own.
 */
export function ask(message: string, okLabel = 'OK', cancelLabel: string | null = 'Cancel'): Promise<boolean> {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    const box = document.createElement('div');
    box.className = 'modal dialog';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    const text = document.createElement('p');
    text.textContent = message;
    const row = document.createElement('div');
    row.className = 'toolbar dialog-actions';
    const done = (v: boolean) => {
      document.removeEventListener('keydown', onKey, true);
      backdrop.remove();
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') done(false);
      if (e.key === 'Enter') done(true);
    };
    if (cancelLabel) {
      const cancel = document.createElement('button');
      cancel.textContent = cancelLabel;
      cancel.addEventListener('click', () => done(false));
      row.append(cancel);
    }
    const ok = document.createElement('button');
    ok.className = 'primary';
    ok.textContent = okLabel;
    ok.addEventListener('click', () => done(true));
    row.append(ok);
    box.append(text, row);
    backdrop.append(box);
    backdrop.addEventListener('click', (e) => e.target === backdrop && done(false));
    document.addEventListener('keydown', onKey, true);
    document.body.append(backdrop);
    ok.focus();
  });
}

export const tell = (message: string) => ask(message, 'OK', null).then(() => undefined);
