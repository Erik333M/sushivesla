import { useCallback, useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { api } from '../api';
import { Logo } from '../Logo';
import { setLang } from '../store';
import { LANGS } from '../text';
import MenuEditor from './MenuEditor';
import Orders from './Orders';
import { useWords } from './words';
import './admin.css';

function SignIn({ onDone, code }) {
  const { w, problem } = useWords();
  const [wrong, setWrong] = useState(code);
  const [busy, setBusy] = useState(false);
  const enter = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await api('/admin/login', { method: 'POST', body: { password: new FormData(e.target).get('password') } });
      onDone();
    } catch (err) {
      setWrong(err.code);
      setBusy(false);
    }
  };
  return (
    <form className="a-signin" onSubmit={enter}>
      <Logo />
      <h1>{w.title}</h1>
      <input type="text" name="username" autoComplete="username" defaultValue="admin" hidden readOnly />
      <label>{w.password}<input type="password" name="password" autoComplete="current-password" required autoFocus /></label>
      <button type="submit" className="a-btn main" disabled={busy}>{w.enter}</button>
      <p role="alert">{wrong && problem(wrong)}</p>
    </form>
  );
}

export function Component() {
  const { w, lang } = useWords();
  const dispatch = useDispatch();
  const [state, setState] = useState('checking');
  const [code, setCode] = useState('');
  const [tab, setTab] = useState('orders');
  const [fresh, setFresh] = useState(0);
  // Any answer of "sign in" from the server brings the sign-in form back.
  const signedOut = useCallback((why = '') => { setCode(why); setState('out'); }, []);

  useEffect(() => {
    api('/admin/orders?version=none').then(() => setState('in'), (e) => signedOut(e.code === 'signin' ? '' : e.code));
  }, [signedOut]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { document.title = `${fresh ? `(${fresh}) ` : ''}${w.title} | Sushivesla`; }, [fresh, w]);
  useEffect(() => {
    const tag = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' });
    document.head.append(tag);
    return () => tag.remove();
  }, []);

  const picker = (
    <select className="a-lang" aria-label={w.language} value={lang} onChange={(e) => dispatch(setLang(e.target.value))}>
      {LANGS.map(([id, , full]) => <option key={id} value={id} lang={id}>{full}</option>)}
    </select>
  );
  if (state === 'checking') return null;
  if (state === 'out') return <main className="admin">{picker}<SignIn code={code} onDone={() => setState('in')} /></main>;
  return (
    <div className="admin">
      <header className="a-top">
        <Logo className="a-logo" />
        <nav aria-label={w.title}>
          {['orders', 'menu'].map((k) => (
            <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>{w[k]}{k === 'orders' && fresh > 0 && <span className="a-count">{fresh}</span>}</button>
          ))}
        </nav>
        <span className="a-side">
          <a href="/" target="_blank" rel="noreferrer">{w.site}</a>
          {picker}
          <button type="button" onClick={() => api('/admin/logout', { method: 'POST', body: {} }).then(() => signedOut(), () => {})}>{w.leave}</button>
        </span>
      </header>
      {/* Orders stay loaded behind the menu, so a new one still rings. */}
      <main hidden={tab !== 'orders'}><Orders onFresh={setFresh} onSignedOut={signedOut} /></main>
      {tab === 'menu' && <main><MenuEditor onSignedOut={signedOut} /></main>}
    </div>
  );
}
