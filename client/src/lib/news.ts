import { useSyncExternalStore } from 'react';
import { chime } from './alerts';

export interface NewsItem {
  id: number;
  text: string;
  /** The page it is about. */
  to: string;
}

const MOST = 3;
let items: NewsItem[] = [];
let lastId = 0;
const listeners = new Set<() => void>();
const set = (next: NewsItem[]) => {
  items = next;
  listeners.forEach((listener) => listener());
};

/** A sound, and a short message on top of the page unless the person is already looking at what it is about. */
export function announce(text: string, to: string) {
  chime();
  if (!document.hidden && window.location.pathname === to) return;
  set([...items, { id: ++lastId, text, to }].slice(-MOST));
}

export const dismiss = (id: number) => set(items.filter((item) => item.id !== id));
export const clearNews = () => set([]);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useNews = () => useSyncExternalStore(subscribe, () => items);
