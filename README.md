# Sushivesla, Yerevan

Website for сушивёсла (Sushivesla), 5 Mashtots Avenue. React, Redux Toolkit and Vite, plain CSS.

```bash
npm install
npm run dev      # the site, its server and /admin on http://localhost:5180
npm test         # checks the server
npm run build
npm start        # the built site with its server, on any Node host
```

Pages: `/` home, `/menu`, `/menu/:id` one dish, `/order`, `/order/:id` the state of a sent order, `/admin`. Routes are in `src/vesla/main.jsx`.
The host must send every address to `index.html`; `vercel.json` does this on Vercel.

Everything is in `src/vesla/`:

- `menu.json`: dishes, prices in AMD and descriptions, copied from yerevan.sushivesla.org on 26 December 2026. It is the starting menu: after the first edit in the admin, the menu lives in the database and this file is no longer read. Photos are in `public/menu/`, named by dish id.
- `text.js`: every word of the interface in Armenian and English, the phone number and links.
- `store.js`: the order, the language and the menu.
- `rules.js`: delivery fee, pickup discount, hours and prizes, shared by the site and the server.
- `Order.jsx`: the order form and the page that follows a sent order.
- `admin/`: the staff's pages.
- `Wheel.jsx`: the prize wheel in the header, one spin a day per browser. Prizes and their odds are `PRIZES` and `SLICES` in `rules.js`. The server draws and signs each prize; it works once, on the same day, and once a day per phone number.
- `betta.js`: the brandbook fish. `public/fish.webp` is its photo, merged from three pages of the brandbook PDF; WebGL bends it as it swims. `Swim.jsx` moves it over the page.
- `Water.jsx`: the light on the blue areas, with rings that follow the pointer.
- `Home.jsx`: the home page scenes.
- `Logo.jsx`: the logo outlines from the brandbook PDF.
- `vesla.css`: brand colours and layout. The brandbook allows the fish only on white and blue, so other colours cover it.

The brand typeface, Gilroy, is commercial. Montserrat and Noto Sans Armenian stand in for it.

Earlier designs open with `npm run dev` only and are not part of the build: `/option-1.html` (drawn koi pond, `src/pond/`), `/option-2.html` (photographic, `src/studio/`) and `/option-3.html` (stick fish, `src/site/`).

## Languages, fish and wheel

- Languages: Armenian, Russian, English. Interface words are in `src/vesla/text.js`; dish names (`hy`, `ru`, `en`) and descriptions (`text`) are in `src/vesla/menu.json`.
- `lanes.js` finds the empty stripes between words, prices and buttons. The fish swims only inside them.
- `wheel3d.js` is the prize wheel in three.js, loaded when somebody opens it. `public/wheel-face.webp` and `public/wheel-rim.webp` are pictures of that same wheel for the header. Prizes are set in `rules.js`.

## Server and admin

`server/app.js` is an Express app. Vercel runs it through `api/index.js`; `npm run dev` and `npm start` run the same app. It works out every price itself, so an order cannot arrive with a changed total.

`/admin`: orders (new, in progress, finished), a switch that pauses ordering, and the menu: dishes, prices, photos, "not today" and sections.

To switch it on at Vercel, once:

1. Project → **Storage** → **Create** → **Upstash** (Redis) → connect it to this project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
2. Project → **Settings** → **Environment Variables** → add `ADMIN_PASSWORD`, a long password for the staff.
3. **Deployments** → latest → **Redeploy**.

Until then the site works, but ordering says it is not switched on and asks the customer to call.

On this computer the password is in `.env.local`, and orders are kept in `data/db.json`. Neither goes to GitHub. `.env.example` lists every setting.
