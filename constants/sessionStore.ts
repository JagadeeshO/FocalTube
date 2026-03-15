/**
 * A tiny module-level reactive store so multiple screens
 * (index, channels) can share the same focus-session state.
 */

export type Session = {
  active: boolean;
  startTime: number;
  duration: number; // minutes
  intent: 'search' | 'channel';
  allowedChannels: string[];
  endTime: number;
};

type Listener = (session: Session | null) => void;

let _session: Session | null = null;
const _listeners: Set<Listener> = new Set();

export function getSession(): Session | null {
  return _session;
}

export function setSession(session: Session | null): void {
  _session = session;
  _listeners.forEach((l) => l(session));
}

export function subscribeSession(listener: Listener): () => void {
  _listeners.add(listener);
  return () => _listeners.delete(listener);
}
