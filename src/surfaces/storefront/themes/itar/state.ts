// Memory-only state for «إطار» (nothing is stored on the device): the shopper's «قارن على وجهك» list, which frame
// of it the try-on panel is showing, and a finder preset the face-shape guide can set.
import { useSyncExternalStore } from 'react';
import type { ProductCardProps } from '../contract';
import { nextIn, toggleIn, type FinderSel } from './optics';

type Product = ProductCardProps['product'];
interface State { list: Product[]; cur: string | null; preset: FinderSel | null; presetAt: number }

let state: State = { list: [], cur: null, preset: null, presetAt: 0 };
const subs = new Set<() => void>();
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; subs.forEach((f) => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const get = () => state;

export const MAX_COMPARE = 4;
export const useItar = () => useSyncExternalStore(subscribe, get, get);
export const itar = {
  get,
  toggle(p: Product) {
    const ids = toggleIn(state.list.map((x) => x.id), p.id, MAX_COMPARE);
    const all = [...state.list, p];
    set({ list: ids.map((id) => all.find((x) => x.id === id)!) });
  },
  setList(list: Product[]) { set({ list: list.slice(0, MAX_COMPARE) }); },
  clear() { set({ list: [], cur: null }); },
  setCur(cur: string | null) { if (state.cur !== cur) set({ cur }); },
  next(): Product | null {
    const id = nextIn(state.list.map((x) => x.id), state.cur);
    return state.list.find((x) => x.id === id) ?? null;
  },
  preset(sel: FinderSel) { set({ preset: sel, presetAt: Date.now() }); },
};
