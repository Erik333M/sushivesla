import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from './api';
import { Counter, photo } from './Dish';
import { useTitle } from './Layout';
import { PICKUP_OFF, cleanPhone, priceOrder } from './rules';
import { clear, drop, loadMenu, selectOrder, setLast, setPrize } from './store';
import { PHONE, amd, useText } from './text';
import Water from './Water';

const Call = () => {
  const { t } = useText();
  return <a className="more" href={`tel:${PHONE.replace(/ /g, '')}`}>{t.call}: {PHONE}</a>;
};

function Sums({ total, saved, off, prize, delivery, pay, how }) {
  const { t } = useText();
  return (
    <dl className="sums">
      <div><dt>{t.food}</dt><dd>{amd(total)}</dd></div>
      {saved > 0 && <div><dt>{t.off}, {off}%</dt><dd>−{amd(saved)}</dd></div>}
      {(prize === 'fries' || prize === 'tempura') && <div><dt>{t.prize}: {t.prizeNames[prize]}</dt><dd>{amd(0)}</dd></div>}
      {how === 'delivery' && <div><dt>{t.deliveryLine}</dt><dd>{delivery ? amd(delivery) : t.free}</dd></div>}
      <div className="sum"><dt>{t.total}</dt><dd>{amd(pay)}</dd></div>
    </dl>
  );
}

function Field({ label, error, long, ...rest }) {
  const Tag = long ? 'textarea' : 'input';
  return (
    <label className="field">
      <span>{label}</span>
      <Tag {...rest} aria-invalid={error ? true : undefined} aria-describedby={error ? `${rest.name}-error` : undefined} />
      {error && <em id={`${rest.name}-error`}>{error}</em>}
    </label>
  );
}

export function OrderPage() {
  const { t, lang, name } = useText();
  const order = useSelector(selectOrder);
  const last = useSelector((s) => s.last);
  const dispatch = useDispatch();
  const go = useNavigate();
  const [how, setHow] = useState('delivery');
  const [wrong, setWrong] = useState({});
  const [problem, setProblem] = useState('');
  const [sending, setSending] = useState(false);
  const [open, setOpen] = useState({ accepting: true, delivery: true, pickup: true });
  const form = useRef(null);
  const sent = useRef(null);
  useTitle(t.order);
  useEffect(() => { api('/open').then(setOpen, () => {}); }, []);
  // The same sums the server will do.
  const sums = priceOrder(order.lines, how, order.prize?.id);

  const send = async (e) => {
    e.preventDefault();
    if (sending) return;
    const f = Object.fromEntries(new FormData(form.current));
    const bad = {
      ...(!f.name.trim() && { name: t.needName }),
      ...(!cleanPhone(f.phone) && { phone: t.needPhone }),
      ...(how === 'delivery' && f.address.trim().length < 5 && { address: t.needAddress }),
    };
    setWrong(bad);
    setProblem('');
    const first = Object.keys(bad)[0];
    if (first) return form.current.elements[first].focus();
    const body = { how, name: f.name, phone: f.phone, address: f.address ?? '', note: f.note, lang, items: Object.fromEntries(order.lines.map((l) => [l.id, l.count])), prize: order.prize?.token, pay: sums.pay };
    // Trying the same order again after a lost connection keeps its number, so it cannot arrive twice.
    const same = JSON.stringify(body);
    if (sent.current?.same !== same) sent.current = { same, id: crypto.randomUUID?.() ?? uuid() };
    setSending(true);
    try {
      const { id } = await api('/orders', { method: 'POST', body: { id: sent.current.id, ...body } });
      dispatch(setLast(id));
      go(`/order/${id}`);
      dispatch(clear());
      if (order.prize) dispatch(setPrize({ ...order.prize, token: 'used' }));
    } catch (err) {
      if (err.code === 'changed') await loadMenu(true);
      if (err.code === 'prize') dispatch(setPrize({ ...order.prize, token: 'used' }));
      if (err.code === 'paused') setOpen((o) => ({ ...o, accepting: false }));
      setProblem(err.code);
      setSending(false);
    }
  };

  return (
    <>
      <section className="band blue"><Water /><div className="wrap"><h1>{t.yourOrder}</h1></div></section>
      <div className="wrap over order">
        {order.count === 0 ? (
          <div>
            {order.prize && <p><b>{t.prize}: {t.prizeNames[order.prize.id]}</b></p>}
            {order.gone.length > 0 && <p>{t.gone(order.gone.map(name).join(', '))}</p>}
            <p>{t.empty}</p>
            <div className="row"><Link className="btn" to="/menu">{t.seeMenu}</Link>{last && <Link className="more" to={`/order/${last}`}>{t.lastOrder}</Link>}</div>
          </div>
        ) : (
          <>
            <div>
              <ul className="lines">
                {order.lines.map((l) => (
                  <li key={l.id}>
                    <img src={photo(l)} alt="" width="560" height="560" />
                    <Link to={`/menu/${l.id}`}>{name(l)}</Link>
                    <Counter dish={l} />
                    <b>{amd(l.count * l.price)}</b>
                  </li>
                ))}
              </ul>
              {order.gone.length > 0 && (
                <p className="gone">{t.gone(order.gone.map(name).join(', '))} <button type="button" className="more" onClick={() => dispatch(drop(order.gone.map((l) => l.id)))}>{t.remove}</button></p>
              )}
              <Sums {...sums} how={how} prize={order.prize?.id} />
              <button type="button" className="more" onClick={() => dispatch(clear())}>{t.clear}</button>
            </div>
            <form ref={form} className="finish" onSubmit={send} noValidate>
              <h2>{t.finish}</h2>
              <fieldset className="how">
                <legend>{t.howTitle}</legend>
                {['delivery', 'pickup'].map((k) => (
                  <label key={k}><input type="radio" name="how" value={k} checked={how === k} onChange={() => setHow(k)} /><span>{t.how[k]}{k === 'pickup' && ` −${PICKUP_OFF}%`}</span></label>
                ))}
              </fieldset>
              <Field label={t.name} name="name" autoComplete="name" maxLength={60} error={wrong.name} />
              <Field label={t.phone} name="phone" type="tel" autoComplete="tel" inputMode="tel" maxLength={24} placeholder="+374 …" error={wrong.phone} />
              {how === 'delivery'
                ? <Field label={t.addressLabel} name="address" autoComplete="street-address" maxLength={200} placeholder={t.addressHint} error={wrong.address} />
                : <p className="pick">{t.pickAt}: {t.address}</p>}
              <Field label={t.note} name="note" long rows={2} maxLength={400} />
              {!open.accepting ? <p className="problem">{t.problems.paused}</p> : !open[how] && !problem && <p className="problem">{t.problems.closed(how)}</p>}
              <button type="submit" className="btn" aria-disabled={sending}>{sending ? t.sending : `${t.send} · ${amd(sums.pay)}`}</button>
              <div role="alert">{problem && <p className="problem">{problem === 'closed' ? t.problems.closed(how) : t.problems[problem] ?? t.problems.server}</p>}</div>
              <p className="fine">{t.payLater}</p>
              <Call />
            </form>
          </>
        )}
      </div>
    </>
  );
}

// Older browsers, and pages opened without https, have no crypto.randomUUID.
function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

const STAGES = ['new', 'accepted', 'ready', 'done'];

export function SentPage() {
  const { t, name } = useText();
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [problem, setProblem] = useState('');
  useTitle(order ? t.number(order.number) : t.order);
  const over = order?.status === 'done' || order?.status === 'cancelled';
  // The page follows the order by itself while it is being made.
  useEffect(() => {
    if (over) return undefined;
    let gone = false;
    const look = () => api(`/orders/${id}`).then((o) => { if (!gone) { setOrder(o); setProblem(''); } }, (e) => { if (!gone) setProblem(e.code); });
    look();
    const timer = setInterval(() => { if (!document.hidden) look(); }, 15000);
    return () => { gone = true; clearInterval(timer); };
  }, [id, over]);
  const head = order ? t.number(order.number) : problem === 'missing' ? t.noOrder : t.order;
  return (
    <>
      <section className="band blue"><Water /><div className="wrap"><h1>{head}</h1></div></section>
      <div className="wrap over order">
        {order ? (
          <>
            <div>
              <h2 className="stage-now" role="status">{t.stages[order.how][order.status]}</h2>
              <p>{t.stageText[order.how][order.status]}</p>
              {order.status !== 'cancelled' && (
                <ol className="stages">{STAGES.map((s) => <li key={s} className={STAGES.indexOf(s) <= STAGES.indexOf(order.status) ? 'on' : ''} aria-current={s === order.status ? 'step' : undefined}>{t.stages[order.how][s]}</li>)}</ol>
              )}
              <Call />
            </div>
            <div className="finish">
              <ul className="bill">{order.lines.map((l) => <li key={l.id}><span>{l.count} × {name(l)}</span><b>{amd(l.count * l.price)}</b></li>)}</ul>
              <Sums {...order} />
            </div>
          </>
        ) : problem && <div><p>{problem === 'missing' ? t.noOrderText : t.problems[problem] ?? t.problems.server}</p><Call /></div>}
      </div>
    </>
  );
}
