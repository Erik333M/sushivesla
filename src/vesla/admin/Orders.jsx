import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { LANGS, amd } from '../text';
import { PRIZES } from '../rules';
import { useWords } from './words';

const NEXT = { new: 'accepted', accepted: 'ready', ready: 'done' };
const GROUP = { new: 'new', accepted: 'work', ready: 'work', done: 'old', cancelled: 'old' };
const PRIZE_DISH = { fries: { hy: 'Կարտոֆիլ ֆրի', ru: 'Картофель фри', en: 'French fries' }, tempura: { hy: 'Ծովախեցգետին տեմպուրա', ru: 'Креветки в темпуре', en: 'Tempura shrimp' } };

// Browsers allow sound only after a tap on the page.
let speaker;
function wake() {
  speaker ??= new AudioContext();
  return speaker.resume();
}
function ring() {
  if (speaker?.state !== 'running') return;
  [0, 0.22, 0.44].forEach((at, i) => {
    const tone = speaker.createOscillator();
    const loud = speaker.createGain();
    tone.frequency.value = [660, 880, 1100][i];
    loud.gain.setValueAtTime(0.35, speaker.currentTime + at);
    loud.gain.exponentialRampToValueAtTime(0.001, speaker.currentTime + at + 0.5);
    tone.connect(loud).connect(speaker.destination);
    tone.start(speaker.currentTime + at);
    tone.stop(speaker.currentTime + at + 0.5);
  });
}

function Order({ order, onMove, busy }) {
  const { w, lang } = useWords();
  const { how, status } = order;
  const time = new Intl.DateTimeFormat('ru', { timeZone: 'Asia/Yerevan', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(order.at);
  const move = (to) => onMove(order.id, to);
  return (
    <li className={`a-order ${status}`}>
      <header><h3>№ {order.number}</h3><span className={`a-how a-${how}`}>{w.how[how]}</span><time dateTime={new Date(order.at).toISOString()}>{time}</time></header>
      <p className="a-who"><b>{order.name}</b><a href={`tel:${order.phone}`}>{order.phone}</a><span>{w.speaks}: {LANGS.find(([id]) => id === order.lang)[2]}</span></p>
      {order.address && <p>{order.address} <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${order.address}, Yerevan`)}`} target="_blank" rel="noreferrer">{w.map}</a></p>}
      {order.note && <p className="a-note">{order.note}</p>}
      <ul>
        {order.lines.map((l) => <li key={l.id}><b>{l.count} ×</b><span>{l[lang]}</span><span>{amd(l.count * l.price)}</span></li>)}
        {PRIZES[order.prize]?.dish && <li className="a-gift"><b>1 ×</b><span>{PRIZE_DISH[order.prize][lang]} ({w.gift})</span><span>{amd(0)}</span></li>}
      </ul>
      <p className="a-sum">
        {order.saved > 0 && <span>{w.discount} {order.off}%: −{amd(order.saved)}</span>}
        {how === 'delivery' && <span>{w.deliveryFee}: {amd(order.delivery)}</span>}
        <b>{w.pay}: {amd(order.pay)}</b>
      </p>
      <footer>
        {NEXT[status] ? (
          <>
            <button type="button" className="a-btn main" disabled={busy} onClick={() => move(NEXT[status])}>{w.next[status][how]}</button>
            <button type="button" className="a-btn" disabled={busy} onClick={() => { if (window.confirm(w.sureCancel(order.number))) move('cancelled'); }}>{w.cancel}</button>
          </>
        ) : <button type="button" className="a-btn" disabled={busy} onClick={() => move('accepted')}>{w.reopen}</button>}
        <span className="a-status">{w.status[status]}</span>
      </footer>
    </li>
  );
}

export default function Orders({ onFresh, onSignedOut }) {
  const { w, problem } = useWords();
  const [orders, setOrders] = useState([]);
  const [older, setOlder] = useState([]);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState(true);
  const [group, setGroup] = useState('new');
  const [wrong, setWrong] = useState('');
  const [busy, setBusy] = useState('');
  const [silent, setSilent] = useState(speaker?.state !== 'running');
  const seen = useRef({ version: 'none', ids: null });

  const fail = useCallback((e) => (e.code === 'signin' ? onSignedOut('signin') : setWrong(e.code)), [onSignedOut]);
  const look = useCallback(async () => {
    try {
      const got = await api(`/admin/orders?version=${seen.current.version}`);
      setWrong('');
      setOpen(got.accepting);
      if (!got.orders) return;
      const ids = new Set(got.orders.map((o) => o.id));
      if (seen.current.ids && got.orders.some((o) => o.status === 'new' && !seen.current.ids.has(o.id))) ring();
      seen.current = { version: got.version, ids };
      setOrders(got.orders);
      setMore(got.more);
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  useEffect(() => {
    look();
    const timer = setInterval(look, 10000);
    const tapped = () => wake().then(() => setSilent(false));
    addEventListener('pointerdown', tapped, { once: true });
    return () => { clearInterval(timer); removeEventListener('pointerdown', tapped); };
  }, [look]);

  // Later pages may repeat an order that moved down since.
  const all = [...new Map([...older, ...orders].map((o) => [o.id, o])).values()].sort((a, b) => b.at - a.at);
  const count = (g) => all.filter((o) => GROUP[o.status] === g).length;
  const fresh = count('new');
  useEffect(() => { onFresh(fresh); }, [fresh, onFresh]);
  // The oldest waiting order comes first; finished ones, latest first.
  const shown = all.filter((o) => GROUP[o.status] === group);
  if (group !== 'old') shown.reverse();

  const act = (key, work) => async (...args) => {
    setBusy(key);
    try { await work(...args); setWrong(''); } catch (e) { fail(e); }
    setBusy('');
  };
  const move = act('move', async (id, status) => {
    const next = await api(`/admin/orders/${id}`, { method: 'POST', body: { status } });
    const swap = (list) => list.map((o) => (o.id === id ? next : o));
    setOrders(swap);
    setOlder(swap);
  });
  const toggle = act('open', async () => setOpen((await api('/admin/open', { method: 'POST', body: { accepting: !open } })).accepting));
  const loadOlder = act('older', async () => {
    const got = await api(`/admin/orders?from=${all.length}`);
    setOlder((list) => [...list, ...got.orders]);
    if (!got.more) setMore(false);
  });

  return (
    <>
      <div className={`a-open ${open ? '' : 'off'}`}>
        <b role="status">{open ? w.accepting : w.notAccepting}</b>
        <button type="button" className="a-btn" disabled={busy === 'open'} onClick={toggle}>{open ? w.pause : w.resume}</button>
        {silent && <button type="button" className="a-btn" onClick={() => wake().then(() => { setSilent(false); ring(); })}>{w.sound}</button>}
      </div>
      {wrong && <p className="a-problem" role="alert">{problem(wrong)}</p>}
      <div className="a-tabs">
        {Object.entries(w.groups).map(([g, label]) => <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}>{label}{g !== 'old' && count(g) > 0 && <span className="a-count">{count(g)}</span>}</button>)}
      </div>
      {shown.length ? <ul className="a-orders">{shown.map((o) => <Order key={o.id} order={o} busy={busy === 'move'} onMove={move} />)}</ul> : <p className="a-none">{w.none[group]}</p>}
      {group === 'old' && more && <button type="button" className="a-btn" disabled={busy === 'older'} onClick={loadOlder}>{w.older}</button>}
    </>
  );
}
