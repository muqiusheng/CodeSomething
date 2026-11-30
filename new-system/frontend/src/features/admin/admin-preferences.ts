import {useSyncExternalStore} from 'react';
import {
  adminDefaults,
  adminOptions,
  readAdminPreferences,
  serializeAdminPreferences,
} from './admin-preferences-state.mjs';

export {adminOptions};

const key = 'cs-admin-preferences';
type Preferences = {[K in keyof typeof adminOptions]: keyof (typeof adminOptions)[K]};
const defaults = adminDefaults as Preferences;

function read(raw: string | null): Preferences {
  return readAdminPreferences(raw) as Preferences;
}

let preferences = defaults;
try { preferences = read(localStorage.getItem(key)); } catch { /* Initial defaults are usable without storage. */ }
const listeners = new Set<() => void>();
function publish(next: Preferences) {
  preferences = next;
  document.documentElement.dataset.adminPalette = next.palette;
  listeners.forEach(listener => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) publish(read(event.newValue));
});
document.documentElement.dataset.adminPalette = preferences.palette;

export function useAdminPreferences() {
  return useSyncExternalStore(subscribe, () => preferences);
}
export function setAdminPreference<K extends keyof Preferences>(name: K, value: string) {
  if (!Object.hasOwn(adminOptions[name],value)) return false;
  const next = {...preferences,[name]:value};
  publish(next);
  try { localStorage.setItem(key, serializeAdminPreferences(next)); return true; }
  catch { return false; }
}
