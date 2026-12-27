import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { photo } from '../Dish';
import { amd } from '../text';
import { useWords } from './words';

const LANGS = ['hy', 'ru', 'en'];

// Shrinks a photo to the size the menu uses, inside a square, before sending it.
async function shrink(file) {
  const picture = await createImageBitmap(file);
  const side = 560;
  const k = Math.min(side / picture.width, side / picture.height);
  const [w, h] = [picture.width * k, picture.height * k];
  const canvas = Object.assign(document.createElement('canvas'), { width: side, height: side });
  const pen = canvas.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(picture, (side - w) / 2, (side - h) / 2, w, h);
  const webp = canvas.toDataURL('image/webp', 0.85);
  if (webp.startsWith('data:image/webp')) return webp;
  // Safari cannot write WebP. JPEG has no transparency, so it gets the page's white.
  pen.globalCompositeOperation = 'destination-over';
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, side, side);
  return canvas.toDataURL('image/jpeg', 0.88);
}

function Window({ title, onClose, children }) {
  const { w } = useWords();
  const box = useRef(null);
  useEffect(() => { box.current.showModal(); }, []);
  return (
    <dialog ref={box} className="a-window" aria-labelledby="a-window-title" onClose={onClose}>
      <header><h2 id="a-window-title">{title}</h2><button type="button" className="a-btn" onClick={() => box.current.close()}>{w.close}</button></header>
      {children}
    </dialog>
  );
}

const number = (f, key) => (f.get(key).trim() === '' ? 0 : Number(f.get(key)));

function DishWindow({ dish, cats, run, onClose }) {
  const { w, lang, problem } = useWords();
  const [wrong, setWrong] = useState('');
  const [busy, setBusy] = useState(false);
  const [picture, setPicture] = useState(null); // a newly chosen photo, not sent yet
  const isNew = !dish.id;

  const choose = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { setPicture(await shrink(file)); setWrong(''); } catch { setWrong('photo'); }
  };
  const attempt = async (work) => {
    if (busy) return;
    setBusy(true);
    setWrong('');
    try { await work(); onClose(true); } catch (e) { setWrong(e.code ?? 'server'); setBusy(false); }
  };
  const save = (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    attempt(async () => {
      const body = {
        cat: f.get('cat'), price: number(f, 'price'), pieces: number(f, 'pieces'), size: number(f, 'size'), ml: f.get('unit') === 'ml', out: Boolean(dish.out),
        ...Object.fromEntries(LANGS.map((l) => [l, f.get(l)])), text: Object.fromEntries(LANGS.map((l) => [l, f.get(`text-${l}`)])), photo: dish.photo,
      };
      if (picture) body.photo = (await run('/admin/photos', 'POST', { image: picture })).photo;
      await run(isNew ? '/admin/dishes' : `/admin/dishes/${dish.id}`, isNew ? 'POST' : 'PUT', body);
    });
  };
  return (
    <Window title={isNew ? w.addDish : dish[lang]} onClose={() => onClose(false)}>
      <form onSubmit={save} noValidate>
        <div className="a-photo">
          <img src={picture ?? photo(dish)} alt="" width="140" height="140" />
          <div><label className="a-btn">{w.choose}<input type="file" accept="image/*" onChange={choose} /></label><p>{w.photoHint}</p></div>
        </div>
        {LANGS.map((l) => <label key={l}>{w.name} {w.inLang[l]}<input name={l} lang={l} defaultValue={dish[l]} maxLength={90} /></label>)}
        <div className="a-grid">
          <label>{w.section}<select name="cat" defaultValue={dish.cat}>{cats.map((c) => <option key={c.id} value={c.id}>{c[lang]}</option>)}</select></label>
          <label>{w.price}<input name="price" inputMode="numeric" defaultValue={dish.price} /></label>
          <label>{w.pieces}<input name="pieces" inputMode="numeric" defaultValue={dish.pieces} /></label>
          <label>{w.size}<input name="size" inputMode="numeric" defaultValue={dish.size} /></label>
          <label>{w.unit}<select name="unit" defaultValue={dish.ml ? 'ml' : 'g'}><option value="g">{w.g}</option><option value="ml">{w.ml}</option></select></label>
        </div>
        {LANGS.map((l) => <label key={l}>{w.text} {w.inLang[l]}<textarea name={`text-${l}`} lang={l} rows={4} defaultValue={dish.text?.[l]} maxLength={1500} /></label>)}
        <p className="a-problem" role="alert">{wrong && problem(wrong)}</p>
        <footer>
          <button type="submit" className="a-btn main" disabled={busy}>{busy ? w.saving : w.save}</button>
          {!isNew && <button type="button" className="a-btn" disabled={busy} onClick={() => { if (window.confirm(w.sureRemove(dish[lang]))) attempt(() => run(`/admin/dishes/${dish.id}`, 'DELETE')); }}>{w.remove}</button>}
        </footer>
      </form>
    </Window>
  );
}

function SectionWindow({ section, run, onClose }) {
  const { w, lang, problem } = useWords();
  const [wrong, setWrong] = useState('');
  const [busy, setBusy] = useState(false);
  const isNew = !section.id;
  const attempt = async (...request) => {
    if (busy) return;
    setBusy(true);
    try { await run(...request); onClose(true); } catch (e) { setWrong(e.code); setBusy(false); }
  };
  return (
    <Window title={isNew ? w.addSection : w.editSection} onClose={() => onClose(false)}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); attempt(isNew ? '/admin/sections' : `/admin/sections/${section.id}`, isNew ? 'POST' : 'PUT', Object.fromEntries(new FormData(e.target))); }}>
        {LANGS.map((l) => <label key={l}>{w.name} {w.inLang[l]}<input name={l} lang={l} defaultValue={section[l]} maxLength={60} /></label>)}
        <p className="a-problem" role="alert">{wrong && problem(wrong)}</p>
        <footer>
          <button type="submit" className="a-btn main" disabled={busy}>{busy ? w.saving : w.save}</button>
          {!isNew && <button type="button" className="a-btn" disabled={busy} onClick={() => { if (window.confirm(w.sureRemoveSection(section[lang]))) attempt(`/admin/sections/${section.id}`, 'DELETE'); }}>{w.remove}</button>}
        </footer>
      </form>
    </Window>
  );
}

export default function MenuEditor({ onSignedOut }) {
  const { w, lang, problem } = useWords();
  const [menu, setMenu] = useState(null);
  const [find, setFind] = useState('');
  const [dish, setDish] = useState(null);
  const [section, setSection] = useState(null);
  const [wrong, setWrong] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState('');

  const run = async (path, method = 'GET', body) => {
    try {
      const got = await api(path, { method, body: method === 'GET' ? undefined : body ?? {} });
      if (got.menu) { setMenu(got.menu); setSaved(true); }
      return got;
    } catch (e) {
      if (e.code === 'signin') onSignedOut('signin');
      throw e;
    }
  };
  useEffect(() => { run('/admin/menu').then(setMenu, (e) => setWrong(e.code)); }, []);
  const setOut = async (d) => {
    setBusy(d.id);
    setWrong('');
    try { await run(`/admin/dishes/${d.id}/out`, 'POST', { out: !d.out }); } catch (e) { setWrong(e.code); }
    setBusy('');
  };

  if (!menu) return <p className="a-problem" role="alert">{wrong && problem(wrong)}</p>;
  const asked = find.trim().toLocaleLowerCase();
  const found = menu.items.filter((d) => !asked || LANGS.some((l) => d[l].toLocaleLowerCase().includes(asked)));
  const groups = menu.cats.map((c) => [c, found.filter((d) => d.cat === c.id)]).filter(([, list]) => list.length || !asked);
  return (
    <>
      <div className="a-tools">
        <input type="search" aria-label={w.search} placeholder={w.search} value={find} onChange={(e) => setFind(e.target.value)} />
        <button type="button" className="a-btn main" onClick={() => setDish({ cat: menu.cats[0]?.id, photo: '' })}>{w.addDish}</button>
        <button type="button" className="a-btn" onClick={() => setSection({})}>{w.addSection}</button>
      </div>
      <p className="a-saved" role="status">{saved && w.saved}</p>
      {wrong && <p className="a-problem" role="alert">{problem(wrong)}</p>}
      {asked && !found.length && <p className="a-none">{w.nothing}</p>}
      {groups.map(([c, list]) => (
        <section key={c.id} className="a-section">
          <header><h2>{c[lang]}</h2><span>{w.dishes(list.length)}</span><button type="button" className="a-btn" onClick={() => setSection(c)}>{w.editSection}</button></header>
          {!list.length && <p className="a-none">{w.empty}</p>}
          <ul>
            {list.map((d) => (
              <li key={d.id} className={d.out ? 'out-now' : ''}>
                <img src={photo(d)} alt="" width="56" height="56" loading="lazy" />
                <b>{d[lang]}</b>
                <span className="a-price">{amd(d.price)}</span>
                <label className="a-has"><input type="checkbox" checked={!d.out} disabled={busy === d.id} onChange={() => setOut(d)} aria-label={`${d[lang]}: ${w.has}`} />{d.out ? w.outNow : w.has}</label>
                <button type="button" className="a-btn" aria-label={`${w.edit}: ${d[lang]}`} onClick={() => setDish(d)}>{w.edit}</button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {dish && <DishWindow key={dish.id ?? 'new'} dish={dish} cats={menu.cats} run={run} onClose={() => setDish(null)} />}
      {section && <SectionWindow key={section.id ?? 'new'} section={section} run={run} onClose={() => setSection(null)} />}
    </>
  );
}
