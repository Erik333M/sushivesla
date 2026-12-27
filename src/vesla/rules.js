// Prices, prizes and hours. The site and the server both use this file, so they always agree on the total.

// The prize wheel. `off` is a percentage off the dishes, `dish` a free portion of that dish, `art` its picture on the wheel.
// SLICES lists the wheel clockwise; repeat a prize to make it more likely.
export const PRIZES = {
  off5: { off: 5 },
  off10: { off: 10 },
  fries: { dish: 'kartofel-fri-standard', art: '/wheel-fries.webp' },
  tempura: { dish: 'krevetki-v-tempure', art: '/wheel-tempura.webp' },
};
export const SLICES = ['off10', 'fries', 'off5', 'tempura', 'off10', 'fries', 'off5', 'tempura'];

// Terms published on yerevan.sushivesla.org. Hours are minutes after midnight in Yerevan.
export const DELIVERY = { fee: 1150, freeAbove: 5500 };
export const PICKUP_OFF = 10;
export const HOURS = { delivery: [600, 1290], pickup: [600, 1320] };

export const STATUSES = ['new', 'accepted', 'ready', 'done', 'cancelled'];

const yerevan = (at, options) => new Intl.DateTimeFormat('sv', { timeZone: 'Asia/Yerevan', ...options }).format(at);
export const today = (at = new Date()) => yerevan(at, { dateStyle: 'short' });
export function isOpen(how, at = new Date()) {
  const [h, m] = yerevan(at, { hour: '2-digit', minute: '2-digit', hour12: false }).split(':').map(Number);
  const now = (h % 24) * 60 + m;
  return now >= HOURS[how][0] && now < HOURS[how][1];
}

// The pickup discount and a wheel discount do not add up: the bigger one counts.
export function priceOrder(lines, how, prizeId) {
  const total = lines.reduce((n, l) => n + l.count * l.price, 0);
  const off = Math.max(how === 'pickup' ? PICKUP_OFF : 0, PRIZES[prizeId]?.off ?? 0);
  const saved = Math.round((total * off) / 100);
  const delivery = how === 'pickup' || total > DELIVERY.freeAbove ? 0 : DELIVERY.fee;
  return { total, off, saved, delivery, pay: total - saved + delivery };
}

// Armenian numbers may be typed as 0XX XXXXXX. Returns +374…, or null when it is not a phone number.
export function cleanPhone(text) {
  let s = String(text ?? '').replace(/[\s().-]/g, '');
  if (/^0[1-9]\d{7}$/.test(s)) s = `+374${s.slice(1)}`;
  else if (/^00\d+$/.test(s)) s = `+${s.slice(2)}`;
  else if (/^374\d{8}$/.test(s)) s = `+${s}`;
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}
