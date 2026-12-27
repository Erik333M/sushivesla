import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useTitle } from './Layout';
import Water from './Water';
import { Card, Counter, photo } from './Dish';
import { useMenu } from './store';
import { amd, useText } from './text';

export function Menu() {
  const { cats, items } = useMenu();
  const { t, name } = useText();
  const { hash } = useLocation();
  const [now, setNow] = useState(cats[0]?.id);
  useTitle(t.menu);
  useEffect(() => {
    const seen = new IntersectionObserver(
      (list) => list.forEach((e) => { if (e.isIntersecting) setNow(e.target.id); }),
      { rootMargin: '-25% 0px -70% 0px' },
    );
    cats.forEach((c) => seen.observe(document.getElementById(c.id)));
    return () => seen.disconnect();
  }, [cats]);
  // Keep the current section's chip in view without moving the page itself.
  useEffect(() => {
    const chip = document.querySelector('.chips [aria-current]');
    if (!chip) return;
    const row = chip.parentElement;
    row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2 });
  }, [now]);
  return (
    <>
      <section className="band blue"><Water /><div className="wrap"><h1>{t.menu}</h1></div></section>
      <nav className="chips" aria-label={t.menu}>
        {cats.map((c) => <Link key={c.id} to={{ hash: c.id }} aria-current={c.id === now ? 'true' : undefined}>{name(c)}</Link>)}
      </nav>
      <div className="wrap over">
        {cats.map((c) => (
          <section key={c.id} id={c.id} className="cat">
            <h2>{name(c)}</h2>
            <ul className="cards">{items.filter((d) => d.cat === c.id).map((d) => <Card key={d.id} dish={d} eager={c === cats[0] || hash === `#${c.id}`} />)}</ul>
          </section>
        ))}
      </div>
    </>
  );
}

export function DishPage() {
  const { id } = useParams();
  const { dishes, loaded } = useMenu();
  if (Object.hasOwn(dishes, id)) return <Dish dish={dishes[id]} />;
  return loaded ? <NotFound /> : <section className="band blue tall" />; // it may be a new dish that is still on its way
}

function Dish({ dish }) {
  const { t, lang, name, size } = useText();
  const { cats, items } = useMenu();
  useTitle(name(dish));
  const section = items.filter((d) => d.cat === dish.cat);
  const i = section.indexOf(dish);
  const alike = [1, 2, 3, 4].map((k) => section[(i + k) % section.length]).filter((d, k, all) => d !== dish && all.indexOf(d) === k);
  return (
    <>
      <section className="blue dish">
        <Water />
        <div className="wrap dish-grid">
          <div className="plate"><span className="sun" /><img src={photo(dish)} alt={name(dish)} width="560" height="560" /></div>
          <div className="over">
            <Link className="more" to={`/menu#${dish.cat}`}>{name(cats.find((c) => c.id === dish.cat))}</Link>
            <h1>{name(dish)}</h1>
            <p>{size(dish)}</p>
            <div className="row"><b className="price">{amd(dish.price)}</b><Counter dish={dish} wide /></div>
            {dish.text[lang] && <><h2 className="small">{t.ingredients}</h2><p className="ingredients">{dish.text[lang]}</p></>}
          </div>
        </div>
      </section>
      {alike.length > 0 && (
        <section className="wrap over cat"><h2>{t.alike}</h2><ul className="cards">{alike.map((d) => <Card key={d.id} dish={d} />)}</ul></section>
      )}
    </>
  );
}

export function NotFound() {
  const { t } = useText();
  useTitle(t.lost);
  return (
    <section className="band blue tall"><Water /><div className="wrap"><h1>{t.lost}</h1><p>{t.lostText}</p><Link className="btn over" to="/menu">{t.seeMenu}</Link></div></section>
  );
}
