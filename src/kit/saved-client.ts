// Save buttons on issue pages and the Saved count in the masthead. Loaded only in tune mode.
import { explain, store, syncSoon } from './saved-browser';

const buttons = [...document.querySelectorAll<HTMLButtonElement>('.save-btn[data-save]')];
const count = document.querySelector<HTMLElement>('.saved-count');

function label(btn: HTMLButtonElement, text: string, title = '') {
  btn.querySelector('span')!.textContent = text;
  btn.title = title;
}
function paint() {
  for (const btn of buttons) {
    const saved = !!store.get(btn.dataset.save!);
    btn.setAttribute('aria-pressed', String(saved));
    if (!btn.disabled) label(btn, saved ? 'Saved' : 'Save');
  }
  const n = store.records().filter((r) => !r.done).length;
  if (count) { count.textContent = String(n); count.hidden = n === 0; }
}

for (const btn of buttons) {
  btn.addEventListener('click', async () => {
    const key = btn.dataset.save!;
    const rec = store.get(key);
    if (rec) {
      if (rec.note && !confirm('Remove this from Saved? Your note goes with it.')) return;
      store.remove(key);
      return syncSoon();
    }
    btn.disabled = true;
    label(btn, 'Saving');
    let problem = '';
    try { await store.save(key); } catch (e) { problem = explain(e); }
    btn.disabled = false;
    paint();
    if (problem) label(btn, 'Not saved', problem);
    else syncSoon();
  });
}

store.onChange(paint);
// Another tab changed the collection.
window.addEventListener('storage', (e) => { if (e.key === 'radar-saved') paint(); });
paint();
// Pick up what other devices saved, and send anything that did not make it last time.
// The Saved page runs its own sync, because it also reports on it.
if (!document.querySelector('.saved-app')) store.sync().catch(() => {});
