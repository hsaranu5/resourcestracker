/**
 * Whether the browser says it has a connection. It follows the browser's own
 * `online` and `offline` events, so a phone that loses its signal after the
 * list loaded says so at once, with no request failing first. It is a hint,
 * not proof: a failed request is still how the lists learn the server can't
 * be reached (serverList.js).
 */
import { useSyncExternalStore } from 'react';

const subscribe = (listener) => {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
};

const read = () => typeof navigator === 'undefined' || navigator.onLine !== false;

export const useOnline = () => useSyncExternalStore(subscribe, read, () => true);
