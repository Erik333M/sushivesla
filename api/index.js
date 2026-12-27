// Vercel runs the whole server through this one function; vercel.json sends every /api address here.
import { createApp } from '../server/app.js';
import { openDb } from '../server/db.js';

export default createApp({ db: openDb(process.env), password: process.env.ADMIN_PASSWORD, proxied: true });
