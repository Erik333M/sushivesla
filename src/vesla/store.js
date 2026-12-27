import { configureStore, createSelector, createSlice } from '@reduxjs/toolkit';
import { useSelector } from 'react-redux';
import { api } from './api';
import builtIn from './menu.json';
import { PRIZES, today } from './rules';

const KEY = 'sushivesla';

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
    const { id, day, token } = saved.prize ?? {};
    return {
      prize: Object.hasOwn(PRIZES, id ?? '') && day === today() && token ? { id, day, token } : null,
      lang: ['hy', 'ru', 'en'].includes(saved.lang) ? saved.lang : 'hy',
      order: Object.fromEntries(Object.entries(saved.order ?? {}).filter(([, n]) => Number.isInteger(n) && n > 0 && n < 100)),
      last: typeof saved.last === 'string' ? saved.last : null,
    };
  } catch {
    return { lang: 'hy', order: {}, prize: null, last: null };
  }
}
const saved = restore();

const lang = createSlice({ name: 'lang', initialState: saved.lang, reducers: { setLang: (_, { payload }) => payload } });
const prize = createSlice({ name: 'prize', initialState: saved.prize, reducers: { setPrize: (_, { payload }) => payload } });
// The address of the customer's latest order, so they can find it again.
const last = createSlice({ name: 'last', initialState: saved.last, reducers: { setLast: (_, { payload }) => payload } });
const order = createSlice({
  name: 'order',
  initialState: saved.order,
  reducers: {
    add(state, { payload: id }) {
      state[id] = Math.min((state[id] ?? 0) + 1, 99);
    },
    remove(state, { payload: id }) {
      if (state[id] > 1) state[id] -= 1;
      else delete state[id];
    },
    drop(state, { payload: ids }) {
      ids.forEach((id) => delete state[id]);
    },
    clear: () => ({}),
  },
});
// The page opens with the menu built into it. If the restaurant has edited the menu, the edited one replaces it at once.
const menu = createSlice({
  name: 'menu',
  initialState: { ...builtIn, loaded: false },
  reducers: { setMenu: (state, { payload }) => (payload.version ? { cats: payload.cats, items: payload.items, loaded: true } : { ...state, loaded: true }) },
});

export const { setPrize } = prize.actions;
export const { setLang } = lang.actions;
export const { setLast } = last.actions;
export const { add, remove, drop, clear } = order.actions;
export const { setMenu } = menu.actions;
export const store = configureStore({ reducer: { lang: lang.reducer, order: order.reducer, prize: prize.reducer, last: last.reducer, menu: menu.reducer } });

store.subscribe(() => {
  try {
    const { menu: _, ...mine } = store.getState();
    localStorage.setItem(KEY, JSON.stringify(mine));
  } catch {
    // Private mode: the order just lasts until the tab closes.
  }
});

// `fresh` skips copies kept on the way, for when the server says the menu has just changed.
export const loadMenu = (fresh) => api(fresh ? `/menu?at=${Date.now()}` : '/menu').catch(() => ({ version: 0 })).then((m) => { store.dispatch(setMenu(m)); });

const selectMenu = createSelector([(s) => s.menu], ({ cats, items, loaded }) => {
  const count = (list) => new Set(list.map((d) => d.page ?? d.id)).size; // two sizes of one dish are one dish
  return {
    items, loaded,
    cats: cats.filter((c) => items.some((d) => d.cat === c.id)),
    dishes: Object.fromEntries(items.map((d) => [d.id, d])),
    counts: [count(items), count(items.filter((d) => /^(hot-)?rolls$/.test(d.cat))), count(items.filter((d) => d.cat === 'sets'))],
  };
});
export const useMenu = () => useSelector(selectMenu);

export const selectOrder = createSelector([(s) => s.order, (s) => s.prize, selectMenu], (list, won, { dishes }) => {
  const known = Object.entries(list).filter(([id]) => dishes[id]).map(([id, count]) => ({ ...dishes[id], count }));
  const lines = known.filter((l) => !l.out);
  return {
    lines,
    gone: known.filter((l) => l.out),
    prize: won?.day === today() && won.token !== 'used' ? won : null,
    total: lines.reduce((n, l) => n + l.count * l.price, 0),
    count: lines.reduce((n, l) => n + l.count, 0),
  };
});
