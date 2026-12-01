// Development only: pretend the phone has no signal, to test offline behaviour in the simulator
// (which shares the Mac's network). Toggle with exp://<host>/--/dev/offline?on=1 (or on=0).
// In production builds __DEV__ is false, so the network is never faked.

type Listener = (offline: boolean) => void;

let offline = false;
const listeners = new Set<Listener>();

export function isDevOffline(): boolean {
  return __DEV__ && offline;
}

export function setDevOffline(next: boolean): void {
  if (!__DEV__ || next === offline) return;
  offline = next;
  listeners.forEach((l) => l(offline));
}

export function onDevOfflineChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** fetch that fails like a dropped connection while pretending to be offline. */
export const devAwareFetch: typeof fetch = (input, init) =>
  isDevOffline()
    ? Promise.reject(new TypeError("Network request failed (dev: pretending to be offline)"))
    : fetch(input, init);
