import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { after, describe, test } from 'node:test';
import { createApp } from '../server/app.js';
import { local, openDb, upstash } from '../server/db.js';
import { SLICES, cleanPhone, isOpen, priceOrder } from '../src/vesla/rules.js';

const servers = [];
const serve = (handler) => new Promise((done) => {
  const s = createServer(handler).listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${s.address().port}`));
  servers.push(s);
});
after(() => servers.forEach((s) => { s.closeAllConnections(); s.close(); }));

// Speaks Upstash's web protocol on top of the local storage. Real Redis answers only in text and numbers, so anything else fails.
async function web() {
  const db = local();
  const url = await serve(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    if (req.headers.authorization !== 'Bearer t' || req.url !== '/multi-exec') { res.statusCode = 401; return res.end('{"error":"no"}'); }
    res.end(JSON.stringify((await db(...JSON.parse(body))).map((result) => ({ result }))));
  });
  return upstash(url, 't');
}

const NOON = '2026-12-28T08:00:00Z'; // 12:00 in Yerevan
async function start(db, { password = 'right password', at = NOON } = {}) {
  const clock = { at };
  const url = await serve(createApp({ db, password, now: () => new Date(clock.at), secure: false, proxied: true }));
  let cookie = '';
  const call = async (method, path, body, { ip = '1.1.1.1', signed = true, type = 'application/json', cookie: own } = {}) => {
    const res = await fetch(`${url}/api${path}`, {
      method,
      headers: { ...(method !== 'GET' && { 'Content-Type': type }), 'X-Forwarded-For': ip, ...(own ? { Cookie: own } : signed && cookie && { Cookie: cookie }) },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
    if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    return { status: res.status, headers: res.headers, body: res.headers.get('content-type')?.includes('json') ? await res.json() : await res.arrayBuffer() };
  };
  return { call, clock, login: () => call('POST', '/admin/login', { password: 'right password' }) };
}
const order = (more) => ({ id: randomUUID(), how: 'delivery', name: 'Անի', phone: '091 234 567', address: 'Աբովյան 1, բն. 2', note: '', lang: 'ru', items: { tori: 1 }, pay: 5200 + 1150, ...more });

test('prices, phones and hours', () => {
  const lines = [{ price: 5500, count: 1 }];
  assert.deepEqual(priceOrder(lines, 'delivery'), { total: 5500, off: 0, saved: 0, delivery: 1150, pay: 6650 });
  assert.equal(priceOrder([{ price: 5501, count: 1 }], 'delivery').delivery, 0);
  assert.equal(priceOrder(lines, 'pickup').pay, 4950);
  assert.equal(priceOrder(lines, 'pickup', 'off5').off, 10);
  assert.equal(priceOrder(lines, 'delivery', 'off5').pay, 5225 + 1150);
  assert.equal(priceOrder(lines, 'delivery', 'fries').saved, 0);
  assert.equal(cleanPhone('091 23-45-67'), '+37491234567');
  assert.equal(cleanPhone('+374 (91) 234567'), '+37491234567');
  assert.equal(cleanPhone('00374 91234567'), '+37491234567');
  for (const bad of ['', '123', 'phone', '0912345', null, '+374<b>']) assert.equal(cleanPhone(bad), null);
  assert.equal(isOpen('delivery', new Date('2026-12-28T05:59:00Z')), false);
  assert.equal(isOpen('delivery', new Date('2026-12-28T06:00:00Z')), true);
  assert.equal(isOpen('delivery', new Date('2026-12-28T17:30:00Z')), false);
  assert.equal(isOpen('pickup', new Date('2026-12-28T17:30:00Z')), true);
  assert.equal(isOpen('pickup', new Date('2026-12-28T20:30:00Z')), false); // 00:30
});

for (const [kind, open] of [['local storage', async () => local()], ['web storage', web]]) {
  describe(kind, () => {
    test('an order goes in, is priced here, and moves through its stages', async () => {
      const { call, login } = await start(await open());
      const sent = order({ note: 'առանց կոճապղպեղի' });
      const made = await call('POST', '/orders', sent);
      assert.equal(made.status, 201);
      assert.equal(made.body.pay, 6350);
      assert.equal(made.body.status, 'new');
      assert.equal(made.body.phone, undefined, 'the public view has no personal details');
      assert.equal((await call('GET', `/orders/${sent.id}`)).body.number, made.body.number);

      const again = await call('POST', '/orders', sent);
      assert.equal(again.body.number, made.body.number);
      await login();
      const list = await call('GET', '/admin/orders');
      assert.equal(list.body.orders.length, 1);
      assert.equal(list.body.orders[0].phone, '+37491234567');
      assert.equal(list.body.orders[0].address, sent.address);
      assert.equal(list.body.orders[0].note, sent.note);
      assert.equal((await call('GET', `/admin/orders?version=${list.body.version}`)).body.orders, undefined);

      assert.equal((await call('POST', `/admin/orders/${sent.id}`, { status: 'accepted' })).body.status, 'accepted');
      assert.equal((await call('GET', `/orders/${sent.id}`)).body.status, 'accepted');
      assert.notEqual((await call('GET', '/admin/orders')).body.version, list.body.version);
      assert.equal((await call('POST', `/admin/orders/${sent.id}`, { status: 'eaten' })).status, 400);
      assert.equal((await call('POST', `/admin/orders/${randomUUID()}`, { status: 'done' })).status, 404);
    });

    test('the same order sent ten times at once is one order', async () => {
      const { call, login } = await start(await open());
      const sent = order();
      const all = await Promise.all(Array.from({ length: 10 }, () => call('POST', '/orders', sent)));
      assert.equal(new Set(all.map((r) => r.body.number)).size, 1);
      await login();
      assert.equal((await call('GET', '/admin/orders')).body.orders.length, 1);
    });

    test('bad orders are refused', async () => {
      const { call } = await start(await open());
      const cases = [
        [{ pay: 1 }, 'changed'], [{ items: { tori: 1, nothing: 1 } }, 'changed'], [{ items: {} }, 'items'], [{ items: { tori: -1 } }, 'items'], [{ items: { tori: 1.5 } }, 'items'],
        [{ items: { tori: 100 } }, 'items'], [{ items: [1] }, 'items'], [{ items: { __proto__x: 1 } }, 'changed'], [{ name: ' ' }, 'name'], [{ name: { a: 1 } }, 'name'], [{ phone: '12' }, 'phone'], [{ address: '' }, 'address'],
        [{ how: 'drone' }, 'how'], [{ id: '1' }, 'id'], [{ note: 'x'.repeat(500) }, 'note'], [{ prize: 'made.up' }, 'prize'],
      ];
      for (const [i, [change, code]] of cases.entries()) assert.equal((await call('POST', '/orders', order(change), { ip: `2.2.2.${i}` })).body.error, code, JSON.stringify(change));
      assert.equal((await call('POST', '/orders', order(), { type: 'text/plain' })).status, 415);
      assert.equal((await call('GET', `/orders/${randomUUID()}`)).status, 404);
    });

    test('closed hours, a pause, and too many orders', async () => {
      const { call, clock, login } = await start(await open());
      clock.at = '2026-12-28T19:00:00Z';
      assert.equal((await call('POST', '/orders', order())).body.error, 'closed');
      clock.at = '2026-12-28T17:45:00Z'; // 21:45: pickup only
      assert.equal((await call('POST', '/orders', order())).body.error, 'closed');
      assert.equal((await call('POST', '/orders', order({ how: 'pickup', pay: 4680 }))).status, 201);
      clock.at = NOON;
      await login();
      await call('POST', '/admin/open', { accepting: false });
      assert.equal((await call('GET', '/open')).body.accepting, false);
      assert.equal((await call('POST', '/orders', order())).body.error, 'paused');
      await call('POST', '/admin/open', { accepting: true });
      const codes = [];
      for (let i = 0; i < 14; i++) codes.push((await call('POST', '/orders', order(), { ip: '9.9.9.9' })).status);
      assert.deepEqual(codes, [...Array(12).fill(201), 429, 429]);
    });

    test('a prize counts once, today, and only if really won', async () => {
      const { call, clock } = await start(await open());
      let won;
      do won = (await call('POST', '/spin', {}, { ip: randomUUID() })).body; while (won.id !== 'off10');
      assert.equal(SLICES[won.slice], 'off10');
      const pay = 5200 - 520 + 1150;
      const sent = order({ prize: won.token, pay });
      const made = await call('POST', '/orders', sent);
      assert.equal(made.body.pay, pay);
      assert.equal(made.body.prize, 'off10');
      assert.equal((await call('POST', '/orders', order({ prize: won.token, pay, phone: '099111222' }))).body.error, 'prize', 'same win twice');
      do won = (await call('POST', '/spin', {}, { ip: randomUUID() })).body; while (won.id !== 'off10');
      assert.equal((await call('POST', '/orders', order({ prize: won.token, pay }))).body.error, 'prize', 'same phone twice a day');
      const [text] = won.token.split('.');
      assert.equal((await call('POST', '/orders', order({ prize: `${text}.xxxx`, pay, phone: '099111222' }))).body.error, 'prize', 'forged');
      clock.at = '2026-12-29T08:00:00Z';
      assert.equal((await call('POST', '/orders', order({ prize: won.token, pay, phone: '099111222' }))).body.error, 'prize', 'yesterday');
    });

    test('the admin is locked without the password', async () => {
      const { call, clock, login } = await start(await open());
      const id = randomUUID();
      for (const [m, p] of [['GET', '/admin/orders'], ['GET', '/admin/menu'], ['POST', `/admin/orders/${id}`], ['POST', '/admin/open'], ['POST', '/admin/dishes'], ['PUT', '/admin/dishes/tori'], ['POST', '/admin/dishes/tori/out'], ['DELETE', '/admin/dishes/tori'], ['POST', '/admin/sections'], ['PUT', '/admin/sections/sets'], ['DELETE', '/admin/sections/sets'], ['POST', '/admin/photos']]) {
        assert.equal((await call(m, p)).status, 401, `${m} ${p}`);
      }
      assert.equal((await call('POST', '/admin/login', { password: 'wrong' })).status, 401);
      assert.equal((await call('POST', '/admin/login', { password: ['right password'] })).status, 401);
      const ok = await login();
      assert.equal(ok.status, 200);
      assert.match(ok.headers.get('set-cookie'), /HttpOnly.*SameSite=Strict/);
      assert.equal((await call('GET', '/admin/orders')).status, 200);
      clock.at = '2027-01-05T08:00:01Z';
      assert.equal((await call('GET', '/admin/orders')).status, 401, 'signed out after a week');
      const tries = [];
      for (let i = 0; i < 12; i++) tries.push((await call('POST', '/admin/login', { password: 'guess' }, { ip: '6.6.6.6' })).status);
      assert.deepEqual(tries.slice(9), [401, 429, 429]);
      assert.equal((await call('POST', '/admin/login', { password: 'right password' }, { ip: '6.6.6.6' })).status, 429);
    });

    test('a prize token does not open the admin', async () => {
      const app = await start(await open());
      const { token } = (await app.call('POST', '/spin')).body;
      assert.equal((await app.call('GET', '/admin/orders', null, { cookie: `vesla_admin=${token}` })).status, 401);
    });

    test('menu edits reach the site and change what an order costs', async () => {
      const { call, login } = await start(await open());
      assert.deepEqual((await call('GET', '/menu')).body, { version: 0 });
      await login();
      const { body: menu } = await call('GET', '/admin/menu');
      const tori = menu.items.find((d) => d.id === 'tori');
      assert.equal((await call('PUT', '/admin/dishes/tori', { ...tori, price: 6000 })).status, 200);
      const live = (await call('GET', '/menu')).body;
      assert.equal(live.items.length, 118);
      assert.equal(live.items.find((d) => d.id === 'tori').price, 6000);
      assert.equal((await call('POST', '/orders', order())).body.error, 'changed');
      assert.equal((await call('POST', '/orders', order({ pay: 6000 }))).status, 201);

      await call('POST', '/admin/dishes/tori/out', { out: true });
      assert.equal((await call('POST', '/orders', order({ pay: 6000 }))).body.error, 'changed');
      await call('POST', '/admin/dishes/tori/out', { out: false });

      const jpeg = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64')}`;
      const { photo } = (await call('POST', '/admin/photos', { image: jpeg })).body;
      const shown = await call('GET', photo.replace('/api', ''));
      assert.equal(shown.headers.get('content-type'), 'image/jpeg');
      assert.equal(shown.body.byteLength, 7);
      assert.equal((await call('POST', '/admin/photos', { image: `data:image/webp;base64,${Buffer.from('<script>').toString('base64')}` })).status, 400);
      assert.equal((await call('POST', '/admin/photos', { image: 'data:image/svg+xml;base64,AAAA' })).status, 400);

      const dish = { cat: 'sets', hy: 'Նոր', ru: 'Новый', en: 'New', price: 3000, text: { hy: '', ru: '', en: '' }, photo };
      const made = await call('POST', '/admin/dishes', dish);
      assert.equal(made.status, 201);
      assert.equal(made.body.menu.items.at(-1).photo, photo);
      for (const bad of [{ price: 0 }, { price: '3000' }, { ru: '' }, { cat: 'nope' }, { photo: 'https://x.test/a.webp' }]) assert.equal((await call('POST', '/admin/dishes', { ...dish, ...bad })).status, 400, JSON.stringify(bad));
      assert.equal((await call('DELETE', `/admin/dishes/${made.body.id}`)).status, 200);
      assert.equal((await call('GET', '/menu')).body.items.length, 118);

      assert.equal((await call('DELETE', '/admin/sections/sets')).body.error, 'full');
      const cats = (await call('POST', '/admin/sections', { hy: 'Ա', ru: 'А', en: 'A' })).body.menu.cats;
      assert.equal((await call('PUT', `/admin/sections/${cats.at(-1).id}`, { hy: 'Բ', ru: 'Б', en: 'B' })).body.menu.cats.at(-1).en, 'B');
      assert.equal((await call('DELETE', `/admin/sections/${cats.at(-1).id}`)).body.menu.cats.length, 13);
    });

    test('two people editing at once do not undo each other', async () => {
      const { call, login } = await start(await open());
      await login();
      await Promise.all(['tori', 'tamagochi', 'sushi-set', 'roll-drakon', 'roll-okinava'].map((id) => call('POST', `/admin/dishes/${id}/out`, { out: true })));
      const { items, version } = (await call('GET', '/admin/menu')).body;
      assert.equal(items.filter((d) => d.out).length, 5);
      assert.equal(version, 5);
    });
  });
}

test('without a database or password the server says so and stays closed', async () => {
  const none = await start(null);
  assert.deepEqual((await none.call('POST', '/orders', order())).body, { error: 'setup', missing: ['database'] });
  const open = await start(local(), { password: '' });
  assert.equal((await open.call('GET', '/admin/orders')).status, 503);
  assert.deepEqual((await open.call('POST', '/admin/login', { password: '' })).body.missing, ['ADMIN_PASSWORD']);
  assert.equal(openDb({ VERCEL: '1', REDIS_URL: 'x' }), null);
  assert.equal(openDb({ VERCEL: '1', KV_REST_API_URL: 'x' }), null);
  for (const p of ['KV_REST_API', 'UPSTASH_REDIS_REST', 'SUSHI_KV_REST_API']) assert.ok(openDb({ VERCEL: '1', [`${p}_URL`]: 'x', [`${p}_TOKEN`]: 'y' }), p);
});

test('a broken database gives a plain error, not details', async () => {
  const quiet = console.error;
  console.error = () => {};
  const { call } = await start(async () => { throw new Error('secret address'); });
  const res = await call('GET', '/menu');
  console.error = quiet;
  assert.equal(res.status, 500);
  assert.deepEqual(res.body, { error: 'server' });
});
