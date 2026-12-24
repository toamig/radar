// The one store both saved scripts share, wired to this browser.
import { createStore, SyncError } from './saved-store.mjs';

const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
export const store = createStore({
  storage: localStorage,
  caches: 'caches' in window ? window.caches : undefined,
  fetch: (...args) => window.fetch(...args),
  base,
});

/** A message for the reader from any failure. */
export const explain = (e: unknown) =>
  e instanceof SyncError ? e.message
    : e instanceof DOMException && e.name === 'QuotaExceededError' ? 'This browser has no room left for more saves.'
      : 'Something went wrong. Reload the page and try again.';

let timer = 0;
/** Sync shortly after the last of a run of changes. */
export function syncSoon(done: (error?: string) => void = () => {}) {
  if (!store.connected()) return;
  clearTimeout(timer);
  timer = window.setTimeout(() => { store.sync().then(() => done(), (e) => done(explain(e))); }, 1200);
}
