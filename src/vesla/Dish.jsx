import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { add, remove } from './store';
import { amd, useText } from './text';

// Photos that came with the site are named after the dish. Dishes made in the admin bring their own, or show the logo mark.
export const art = (id, large) => `/menu/${large ? 'large/' : ''}${id}.webp`;
export const photo = (dish) => dish.photo || (dish.photo === '' ? '/favicon-vesla.svg' : art(dish.page ?? dish.id));

export function Counter({ dish, wide }) {
  const { t, name } = useText();
  const count = useSelector((s) => s.order[dish.id] ?? 0);
  const dispatch = useDispatch();
  if (dish.out) return <span className="out">{t.out}</span>;
  if (!count) {
    return (
      <button type="button" className={wide ? 'btn' : 'plus'} aria-label={t.addOne(name(dish))} onClick={() => dispatch(add(dish.id))}>
        {wide ? t.add : '+'}
      </button>
    );
  }
  return (
    <span className="counter">
      <button type="button" aria-label={t.removeOne(name(dish))} onClick={() => dispatch(remove(dish.id))}>−</button>
      <output>{count}</output>
      <button type="button" aria-label={t.addOne(name(dish))} onClick={() => dispatch(add(dish.id))}>+</button>
    </span>
  );
}

export function Card({ dish, eager }) {
  const { name, size } = useText();
  return (
    <li className={dish.out ? 'card is-out' : 'card'}>
      <Link to={`/menu/${dish.id}`}>
        <img src={photo(dish)} alt="" width="560" height="560" loading={eager ? 'eager' : 'lazy'} />
        <h3>{name(dish)}</h3>
      </Link>
      <p>{size(dish)}</p>
      <div className="card-foot"><b>{amd(dish.price)}</b><Counter dish={dish} /></div>
    </li>
  );
}
