import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';

const SEED = JSON.parse(readFileSync(new URL('../src/vesla/menu.json', import.meta.url), 'utf8'));
const DAY = 86400;

export function createStore(db) {
  // Two people saving at once take turns, so neither loses the other's change.
  async function locked(name, work) {
    const key = `lock:${name}`;
    const mine = randomUUID();
    for (let i = 0; ; i++) {
      const [got] = await db(['SET', key, mine, 'NX', 'EX', 20]);
      if (got) break;
      if (i > 40) throw new Error('Storage is busy');
      await wait(50 + Math.random() * 150);
    }
    try {
      return await work();
    } finally {
      const [owner] = await db(['GET', key]);
      if (owner === mine) await db(['DEL', key]);
    }
  }

  // Until somebody edits the menu, version is 0 and the menu is the one built into the site.
  async function menu() {
    const [raw, version] = await db(['GET', 'menu'], ['GET', 'menu:version']);
    return { version: Number(version ?? 0), ...(raw ? JSON.parse(raw) : structuredClone(SEED)) };
  }

  const read = async (id) => {
    const [raw] = await db(['GET', `order:${id}`]);
    return raw ? JSON.parse(raw) : null;
  };

  return {
    menu,
    editMenu: (change) => locked('menu', async () => {
      const { version, ...now } = await menu();
      const result = change(now);
      const [, next] = await db(['SET', 'menu', JSON.stringify(now)], ['INCR', 'menu:version']);
      return { menu: { version: next, ...now }, result };
    }),

    order: read,
    // Sending the same order twice (a double tap, a lost connection) keeps one copy.
    async addOrder(order) {
      const [number] = await db(['INCR', 'orders:number']);
      const full = { ...order, number, status: 'new', at: Date.now() };
      const [fresh] = await db(
        ['SET', `order:${order.id}`, JSON.stringify(full), 'NX'],
        ['ZADD', 'orders', 'NX', full.at, order.id],
        ['INCR', 'orders:version'],
      );
      return fresh ? full : read(order.id);
    },
    setStatus: (id, status) => locked(`order:${id}`, async () => {
      const order = await read(id);
      if (!order) return null;
      const next = { ...order, status, changed: Date.now() };
      await db(['SET', `order:${id}`, JSON.stringify(next)], ['INCR', 'orders:version']);
      return next;
    }),
    async ordersVersion() {
      const [v] = await db(['GET', 'orders:version']);
      return Number(v ?? 0);
    },
    async orders(from, count) {
      const [ids] = await db(['ZRANGE', 'orders', from, from + count, 'REV']);
      const page = ids.slice(0, count);
      const [rows] = page.length ? await db(['MGET', ...page.map((id) => `order:${id}`)]) : [[]];
      return { orders: rows.filter(Boolean).map((r) => JSON.parse(r)), more: ids.length > count };
    },

    async accepting() {
      const [v] = await db(['GET', 'closed']);
      return v !== '1';
    },
    setAccepting: (yes) => db(['SET', 'closed', yes ? '0' : '1']),

    // A won prize works once, and once a day for one phone. The same order may ask again.
    async claimPrize(nonce, phone, day, orderId) {
      for (const key of [`prize:${nonce}`, `prize:${day}:${phone}`]) {
        const [, owner] = await db(['SET', key, orderId, 'NX', 'EX', 2 * DAY], ['GET', key]);
        if (owner !== orderId) return false;
      }
      return true;
    },

    async addPhoto(type, base64) {
      const id = randomUUID();
      await db(['SET', `photo:${id}`, `${type};${base64}`]);
      return `/api/photos/${id}`;
    },
    async photo(id) {
      const [raw] = await db(['GET', `photo:${id}`]);
      if (!raw) return null;
      const at = raw.indexOf(';');
      return { type: raw.slice(0, at), body: Buffer.from(raw.slice(at + 1), 'base64') };
    },

    // How many times something happened within a stretch of time.
    async count(key, seconds) {
      const [n] = await db(['INCR', `count:${key}`], ['EXPIRE', `count:${key}`, seconds, 'NX']);
      return n;
    },
  };
}
