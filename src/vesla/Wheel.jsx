import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { api } from './api';
import { PRIZES, SLICES, today } from './rules';
import { setPrize } from './store';
import { useText } from './text';

const STEP = 360 / SLICES.length;
const FILL = ['#ee0030', '#ffe2c4', '#86d7fa', '#aef09a'];
const SPIN = 6200;
const load = () => import('./wheel3d');

// Pictures of the same 3D wheel: the face turns under a rim that keeps its light.
const Small = ({ className = '', style }) => (
  <span className={`wheel-small ${className}`} aria-hidden="true">
    <img src="/wheel-face.webp" alt="" width="256" height="256" style={style} />
    <img src="/wheel-rim.webp" alt="" width="256" height="256" />
  </span>
);

function Stage({ calm, angle, engine }) {
  const { t } = useText();
  const holder = useRef(null);
  const [ready, setReady] = useState(false);
  const start = useRef(angle);
  const words = SLICES.map((id) => (PRIZES[id].off ? `−${PRIZES[id].off}%` : t.prizes[id]));
  const text = useRef(words);
  text.current = words;
  useEffect(() => {
    let gone = false;
    let wheel;
    (async () => {
      try {
        const { createWheel } = await load();
        if (gone) return;
        wheel = await createWheel(holder.current, { slices: SLICES.map((id) => ({ photo: PRIZES[id].art, wide: id === 'fries' })), fills: FILL, calm });
        if (gone) { wheel.destroy(); return; }
        wheel.turnTo(start.current);
        await wheel.write(text.current);
        if (gone) return;
        engine.current = wheel;
        setReady(true);
      } catch {
        // No WebGL: the picture of the wheel stays and turns instead.
      }
    })();
    return () => {
      gone = true;
      engine.current = null;
      wheel?.destroy();
    };
  }, [calm, engine]);
  useEffect(() => { engine.current?.write(text.current); }, [t, engine]);
  return (
    <div className="wheel-stage">
      {!ready && <Small className="big" style={{ transform: `rotate(${angle}deg)`, animation: 'none', transition: calm ? 'none' : `transform ${SPIN}ms cubic-bezier(0.12, 0.7, 0.08, 1)` }} />}
      <div ref={holder} className={`wheel-3d ${ready ? 'ready' : ''}`} aria-hidden="true" />
    </div>
  );
}

export default function Wheel({ calm }) {
  const { t } = useText();
  const prize = useSelector((s) => s.prize);
  const dispatch = useDispatch();
  const box = useRef(null);
  const engine = useRef(null);
  const run = useRef(0);
  const [open, setOpen] = useState(false);
  const [angle, setAngle] = useState(() => (prize ? -SLICES.indexOf(prize.id) * STEP : 0));
  const [spinning, setSpinning] = useState(false);
  const [problem, setProblem] = useState('');
  const won = prize?.day === today() ? prize.id : null;

  const spin = async () => {
    if (won || spinning) return;
    setSpinning(true);
    setProblem('');
    // The server draws the slice and signs the prize; the wheel only shows it.
    let drawn;
    try {
      drawn = await api('/spin', { method: 'POST', body: {} });
    } catch (err) {
      setProblem(err.code);
      setSpinning(false);
      return;
    }
    const i = drawn.slice;
    const rest = -i * STEP + (Math.random() - 0.5) * STEP * 0.7;
    const end = (Math.ceil(angle / 360) + 7) * 360 + rest;
    setAngle(end);
    // Saved at once, so closing the window does not lose it.
    dispatch(setPrize({ id: drawn.id, day: drawn.day, token: drawn.token }));
    if (calm || !box.current.open) {
      setSpinning(false);
      engine.current?.turnTo(end);
      return;
    }
    const mine = ++run.current;
    await (engine.current ? engine.current.spinTo(end, SPIN) : new Promise((done) => { setTimeout(done, SPIN); }));
    if (mine === run.current) setSpinning(false);
  };
  const closed = () => {
    run.current++;
    setSpinning(false);
    setOpen(false);
  };

  return (
    <>
      <button type="button" className="wheel-open" onPointerEnter={load} onFocus={load} onClick={() => { setOpen(true); box.current.showModal(); }} aria-label={t.wheel} title={t.wheel}><Small /></button>
      <dialog ref={box} className="wheel" aria-labelledby="wheel-title" onClose={closed} onClick={(e) => { if (e.target === box.current) box.current.close(); }}>
        <div className="wheel-in">
          <button type="button" className="wheel-close" aria-label={t.close} onClick={() => box.current.close()}>×</button>
          <h2 id="wheel-title">{t.wheel}</h2>
          {open && <Stage calm={calm} angle={angle} engine={engine} />}
          <div role="status">
            {won && !spinning ? <><p className="won">{t.won(t.prizeNames[won])}</p><p>{prize.token === 'used' ? t.usedText : t.wonText}</p></> : <p>{problem ? t.problems[problem] ?? t.problems.server : t.wheelText}</p>}
          </div>
          {won && !spinning
            ? <Link className="btn" to="/order" onClick={() => box.current.close()}>{t.review}</Link>
            : <button type="button" className="btn" aria-disabled={spinning} onClick={spin}>{t.spin}</button>}
        </div>
      </dialog>
    </>
  );
}
