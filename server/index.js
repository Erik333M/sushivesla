// `npm start`: the built site and its server together, on this computer or any Node host.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import express from 'express';
import { createApp } from './app.js';
import { openDb } from './db.js';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const app = createApp({ db: openDb(process.env), password: process.env.ADMIN_PASSWORD, secure: process.env.NODE_ENV === 'production' });
app.use(express.static('dist'));
app.get('/{*page}', (req, res) => res.sendFile(resolve('dist/index.html')));
const port = Number(process.env.PORT) || 5190;
app.listen(port, () => console.log(`Sushivesla: http://localhost:${port}`));
