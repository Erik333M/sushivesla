import { randomInt, randomUUID } from 'node:crypto';
import express from 'express';
import { createSigner } from './auth.js';
import { createStore } from './store.js';
import { PRIZES, SLICES, STATUSES, cleanPhone, isOpen, priceOrder, today } from '../src/vesla/rules.js';

const WEEK = 7 * 86400;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const LANGS = ['hy', 'ru', 'en'];

// Problems carry a short code; the site and the admin show their own words for each one.
class Problem extends Error {
  constructor(status, code, more) { super(code); this.status = status; this.more = more; }
}
const need = (ok, code, status = 400) => { if (!ok) throw new Problem(status, code); };
const words = (value, max, code) => {
  const s = typeof value === 'string' ? value.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim() : '';
  need(s.length <= max, code);
  return s;
};
const whole = (value, min, max, code) => {
  need(Number.isInteger(value) && value >= min && value <= max, code);
  return value;
};

// What the customer may see about an order. The address of this page is the only key to it.
const forCustomer = ({ id, number, status, at, how, lines, prize, total, off, saved, delivery, pay }) => ({ id, number, status, at, how, lines, prize, total, off, saved, delivery, pay });

function readDish(body, menu) {
  const text = body.text ?? {};
  const dish = {
    cat: String(body.cat),
    ...Object.fromEntries(LANGS.map((l) => [l, words(body[l], 90, 'name')])),
    price: whole(body.price, 1, 1000000, 'price'),
    ...(body.pieces ? { pieces: whole(body.pieces, 1, 999, 'pieces') } : {}),
    ...(body.size ? { size: whole(body.size, 1, 99999, 'size') } : {}),
    ...(body.ml ? { ml: true } : {}),
    ...(body.out ? { out: true } : {}),
    text: Object.fromEntries(LANGS.map((l) => [l, words(text[l], 1500, 'text')])),
  };
  need(LANGS.every((l) => dish[l]), 'name');
  need(menu.cats.some((c) => c.id === dish.cat), 'section');
  if (body.photo) {
    need(/^\/api\/photos\/[0-9a-f-]{36}$/.test(body.photo), 'photo');
    dish.photo = body.photo;
  }
  return dish;
}

const PICTURES = {
  'image/webp': (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP',
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
};

export function createApp({ db, password, now = () => new Date(), secure = true, proxied = false, alwaysOpen = false }) {
  const app = express();
  const store = db && createStore(db);
  const signer = password && createSigner(password);
  app.disable('x-powered-by');
  app.set('trust proxy', proxied);

  const open = (how) => alwaysOpen || isOpen(how, now());

  const api = express.Router();
  api.use((req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    // Other sites cannot send JSON here from a visitor's browser.
    need(req.method === 'GET' || req.is('application/json'), 'json', 415);
    if (!store || !signer) throw new Problem(503, 'setup', { missing: [!store && 'database', !signer && 'ADMIN_PASSWORD'].filter(Boolean) });
    next();
  });
  api.use(express.json({ limit: '1mb' }));
  api.use((req, res, next) => { req.body ??= {}; next(); });

  api.get('/menu', async (req, res) => {
    const menu = await store.menu();
    res.set('Cache-Control', 'public, max-age=0, s-maxage=10, stale-while-revalidate=30');
    res.json(menu.version ? menu : { version: 0 });
  });

  api.get('/photos/:id', async (req, res) => {
    const photo = UUID.test(req.params.id) && (await store.photo(req.params.id));
    need(photo, 'missing', 404);
    res.set({ 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Type': photo.type }).send(photo.body);
  });

  api.get('/open', async (req, res) => res.json({ accepting: await store.accepting(), delivery: open('delivery'), pickup: open('pickup') }));

  api.post('/spin', async (req, res) => {
    need((await store.count(`spin:${req.ip}`, 86400)) <= 30, 'many', 429);
    const slice = randomInt(SLICES.length);
    const day = today(now());
    res.json({ slice, id: SLICES[slice], day, token: signer.issue('prize', { id: SLICES[slice], day }) });
  });

  api.post('/orders', async (req, res) => {
    const { id, how, items, prize: token, lang, pay } = req.body;
    need(UUID.test(id), 'id');
    const before = await store.order(id);
    if (before) return res.json(forCustomer(before));

    need(how === 'delivery' || how === 'pickup', 'how');
    const name = words(req.body.name, 60, 'name');
    need(name, 'name');
    const phone = cleanPhone(req.body.phone);
    need(phone, 'phone');
    const address = how === 'delivery' ? words(req.body.address, 200, 'address') : '';
    need(how === 'pickup' || address.length > 4, 'address');
    const note = words(req.body.note, 400, 'note');

    need(await store.accepting(), 'paused', 409);
    need(open(how), 'closed', 409);
    need((await store.count(`order:${req.ip}`, 3600)) <= 12, 'many', 429);

    need(items && typeof items === 'object' && !Array.isArray(items), 'items');
    const asked = Object.entries(items);
    need(asked.length > 0 && asked.length <= 60, 'items');
    const menu = await store.menu();
    const lines = asked.map(([dishId, count]) => {
      whole(count, 1, 99, 'items');
      const dish = menu.items.find((d) => d.id === dishId);
      need(dish && !dish.out, 'changed', 409);
      return { id: dish.id, hy: dish.hy, ru: dish.ru, en: dish.en, price: dish.price, count };
    });

    let prize = null;
    if (token) {
      prize = signer.open('prize', token);
      need(prize && prize.day === today(now()) && Object.hasOwn(PRIZES, prize.id), 'prize', 409);
    }
    // The total comes from the menu here. If the customer saw another one, they look again before ordering.
    const sums = priceOrder(lines, how, prize?.id);
    need(sums.pay === pay, 'changed', 409);
    if (prize) need(await store.claimPrize(prize.nonce, phone, prize.day, id), 'prize', 409);

    const order = await store.addOrder({ id, how, name, phone, address, note, lang: LANGS.includes(lang) ? lang : 'hy', lines, prize: prize?.id ?? null, ...sums });
    res.status(201).json(forCustomer(order));
  });

  api.get('/orders/:id', async (req, res) => {
    const order = UUID.test(req.params.id) && (await store.order(req.params.id));
    need(order, 'missing', 404);
    res.json(forCustomer(order));
  });

  // ---- Admin ----
  const cookie = { httpOnly: true, sameSite: 'strict', secure, path: '/api/admin' };
  const isAdmin = (req) => {
    const token = /(?:^|;\s*)vesla_admin=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
    return (signer.open('admin', token)?.until ?? 0) > now().getTime();
  };

  api.post('/admin/login', async (req, res) => {
    const key = `login:${req.ip}`;
    // Counted before the check, so many tries at the same moment do not slip through.
    need((await store.count(key, 900)) <= 10, 'many', 429);
    need(typeof req.body.password === 'string' && signer.isPassword(req.body.password), 'password', 401);
    res.cookie('vesla_admin', signer.issue('admin', { until: now().getTime() + WEEK * 1000 }), { ...cookie, maxAge: WEEK * 1000 });
    res.json({ ok: true });
  });
  api.post('/admin/logout', (req, res) => { res.clearCookie('vesla_admin', cookie); res.json({ ok: true }); });

  const admin = express.Router();
  admin.use((req, res, next) => { need(isAdmin(req), 'signin', 401); next(); });

  // The admin page asks every few seconds; the list is sent only when something changed.
  admin.get('/orders', async (req, res) => {
    const from = Math.max(0, Number.parseInt(req.query.from, 10) || 0);
    const [version, accepting] = await Promise.all([store.ordersVersion(), store.accepting()]);
    if (String(version) === req.query.version) return res.json({ version, accepting });
    res.json({ version, accepting, ...(await store.orders(from, 100)) });
  });
  admin.post('/orders/:id', async (req, res) => {
    need(UUID.test(req.params.id), 'missing', 404);
    need(STATUSES.includes(req.body.status), 'status');
    const order = await store.setStatus(req.params.id, req.body.status);
    need(order, 'missing', 404);
    res.json(order);
  });
  admin.post('/open', async (req, res) => {
    need(typeof req.body.accepting === 'boolean', 'accepting');
    await store.setAccepting(req.body.accepting);
    res.json({ accepting: req.body.accepting });
  });

  admin.get('/menu', async (req, res) => res.json(await store.menu()));
  admin.post('/dishes', async (req, res) => {
    const { menu, result } = await store.editMenu((m) => {
      const dish = { id: `dish-${randomUUID().slice(0, 8)}`, photo: '', ...readDish(req.body, m) };
      m.items.push(dish);
      return dish.id;
    });
    res.status(201).json({ menu, id: result });
  });
  admin.put('/dishes/:id', async (req, res) => {
    const { menu } = await store.editMenu((m) => {
      const i = m.items.findIndex((d) => d.id === req.params.id);
      need(i >= 0, 'missing', 404);
      const { page, photo } = m.items[i];
      m.items[i] = { id: req.params.id, ...(page && { page }), ...(photo !== undefined && { photo }), ...readDish(req.body, m) };
    });
    res.json({ menu });
  });
  admin.post('/dishes/:id/out', async (req, res) => {
    const { menu } = await store.editMenu((m) => {
      const dish = m.items.find((d) => d.id === req.params.id);
      need(dish, 'missing', 404);
      if (req.body.out) dish.out = true;
      else delete dish.out;
    });
    res.json({ menu });
  });
  admin.delete('/dishes/:id', async (req, res) => {
    const { menu } = await store.editMenu((m) => {
      const i = m.items.findIndex((d) => d.id === req.params.id);
      need(i >= 0, 'missing', 404);
      m.items.splice(i, 1);
    });
    res.json({ menu });
  });

  const readSection = (body) => {
    const names = Object.fromEntries(LANGS.map((l) => [l, words(body[l], 60, 'name')]));
    need(LANGS.every((l) => names[l]), 'name');
    return names;
  };
  admin.post('/sections', async (req, res) => {
    const { menu } = await store.editMenu((m) => { m.cats.push({ id: `section-${randomUUID().slice(0, 8)}`, ...readSection(req.body) }); });
    res.status(201).json({ menu });
  });
  admin.put('/sections/:id', async (req, res) => {
    const { menu } = await store.editMenu((m) => {
      const section = m.cats.find((c) => c.id === req.params.id);
      need(section, 'missing', 404);
      Object.assign(section, readSection(req.body));
    });
    res.json({ menu });
  });
  admin.delete('/sections/:id', async (req, res) => {
    const { menu } = await store.editMenu((m) => {
      const i = m.cats.findIndex((c) => c.id === req.params.id);
      need(i >= 0, 'missing', 404);
      need(!m.items.some((d) => d.cat === req.params.id), 'full', 409);
      m.cats.splice(i, 1);
    });
    res.json({ menu });
  });

  admin.post('/photos', async (req, res) => {
    const [, type, data] = /^data:(image\/(?:webp|jpeg));base64,([A-Za-z0-9+/]+=*)$/.exec(req.body.image ?? '') ?? [];
    need(type && data.length < 800000 && PICTURES[type](Buffer.from(data, 'base64')), 'photo');
    res.status(201).json({ photo: await store.addPhoto(type, data) });
  });

  api.use('/admin', admin);
  api.use((req, res, next) => next(new Problem(404, 'missing')));
  app.use('/api', api);

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err instanceof Problem ? err.status : (err.status >= 400 && err.status < 500 ? err.status : 500);
    if (status === 500) console.error(err);
    res.set('Cache-Control', 'no-store').status(status).json({ error: err instanceof Problem ? err.message : status === 500 ? 'server' : 'request', ...err.more });
  });
  return app;
}
