import { useEffect, useState } from 'react';
import { currentToken, isSignedIn, requestToken } from './auth';
import { db, mergeRecipes } from './db';
import { AuthError, dataFileId, download, fetchEmail, keepWeeklyRevision, upload } from './drive';
import { fromJSON, toJSON } from './exporters';

export type SyncState =
  | { kind: 'off' }                       // never connected on this device
  | { kind: 'idle'; last?: number }       // connected, up to date as far as we know
  | { kind: 'syncing' }
  | { kind: 'needs-tap'; dirty: boolean } // token expired; one tap to refresh
  | { kind: 'error'; message: string };

const LAST = 'last_sync';
const SEEN = 'drive_version'; // the Drive file version this device last merged
const seenVersion = () => { try { return localStorage.getItem(SEEN); } catch { return null; } };
// Set by any local write (edits, imports, restores) so a sync never skips them, whatever their timestamps.
const DIRTY = 'sync_dirty';
const isDirty = () => { try { return localStorage.getItem(DIRTY) === '1'; } catch { return true; } };
const setDirty = (on: boolean) => { try { if (on) localStorage.setItem(DIRTY, '1'); else localStorage.removeItem(DIRTY); } catch { /* ignore */ } };
let state: SyncState = initial();
const subs = new Set<(s: SyncState) => void>();

function initial(): SyncState {
  if (!isSignedIn()) return { kind: 'off' };
  return currentToken() ? { kind: 'idle', last: lastSync() } : { kind: 'needs-tap', dirty: false };
}
function lastSync(): number | undefined {
  try { return Number(localStorage.getItem(LAST)) || undefined; } catch { return undefined; }
}
function setState(s: SyncState) { state = s; subs.forEach((f) => f(s)); }

export function useSyncState(): SyncState {
  const [s, set] = useState(state);
  useEffect(() => { subs.add(set); set(state); return () => { subs.delete(set); }; }, []);
  return s;
}

async function hasLocalChanges(): Promise<boolean> {
  const since = lastSync() ?? 0;
  return (await db.recipes.where('updatedAt').above(since).count()) > 0;
}

let running: Promise<void> | null = null;
let again = false;      // an edit arrived mid-sync; run once more afterwards
let applying = false;   // merging Drive data: not a local edit

/** Download, merge, upload. Uses only a valid token unless `interactive` (must be from a tap). */
export function syncNow(interactive = false): Promise<void> {
  if (running) { again = true; return running; }
  running = (async () => {
    let token = currentToken();
    if (!token) {
      if (!interactive) {
        if (isSignedIn()) setState({ kind: 'needs-tap', dirty: isDirty() || (await hasLocalChanges()) });
        return;
      }
      token = await requestToken();
    }
    if (!navigator.onLine) { setState({ kind: 'idle', last: lastSync() }); return; }
    setState({ kind: 'syncing' });
    if (!localStorage.getItem('g_email')) fetchEmail(token).catch(() => {});
    const started = Date.now();
    const dirty = isDirty() || (await hasLocalChanges());
    setDirty(false); // writes from here on mark it again and get their own sync
    const { id, version } = await dataFileId(token);
    // Nothing changed here or in Drive since the last sync: one small metadata request is enough.
    if (!interactive && version && version === seenVersion() && !dirty) {
      localStorage.setItem(LAST, String(started));
      setState({ kind: 'idle', last: Date.now() });
      return;
    }
    const remote = fromJSON(await download(token, id));
    applying = true;
    try { await mergeRecipes(remote); } finally { applying = false; }
    const local = await db.recipes.toArray();
    const remoteMap = new Map(remote.map((r) => [r.id, r.updatedAt]));
    const needUpload = local.length !== remote.length || local.some((r) => remoteMap.get(r.id) !== r.updatedAt);
    const uploaded = needUpload ? await upload(token, id, toJSON(local)) : version;
    try { if (uploaded) localStorage.setItem(SEEN, uploaded); else localStorage.removeItem(SEEN); } catch { /* ignore */ }
    keepWeeklyRevision(token, id).catch(() => {});
    localStorage.setItem(LAST, String(started));
    setState({ kind: 'idle', last: Date.now() });
  })()
    .catch((e: Error) => {
      setDirty(true); // try everything again next time
      if (e instanceof AuthError) setState({ kind: 'needs-tap', dirty: true });
      else setState({ kind: 'error', message: e.message });
      if (interactive) throw e;
    })
    .finally(() => {
      running = null;
      if (again) { again = false; setTimeout(() => syncNow(false).catch(() => {}), 500); }
    });
  return running;
}

export function markSignedOut() { setState({ kind: 'off' }); }

/** Background sync: on start, when the app regains focus, when back online, and shortly after edits. */
export function startAutoSync() {
  const quiet = () => { if (isSignedIn()) syncNow(false).catch(() => {}); };
  quiet();
  // Coming back to the app checks Drive, at most every 30 seconds (a quick switch away and back needs nothing).
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - (lastSync() ?? 0) > 30_000) quiet();
  });
  addEventListener('online', quiet);
  let t: ReturnType<typeof setTimeout> | undefined;
  const edited = () => { if (applying) return; setDirty(true); clearTimeout(t); t = setTimeout(quiet, 3000); };
  db.recipes.hook('creating', edited);
  db.recipes.hook('updating', edited);
  // Token expiry: flip to "needs tap" when it lapses.
  setInterval(() => { if (isSignedIn() && !currentToken() && state.kind === 'idle') quiet(); }, 60_000);
}
