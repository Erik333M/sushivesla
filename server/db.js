// Storage for orders and the edited menu. Everything speaks a few Redis commands.
//
// On Vercel: an Upstash Redis database (Storage → Create → Upstash). It sets KV_REST_API_URL and KV_REST_API_TOKEN.
// On your computer: the file data/db.json, which is not uploaded to GitHub.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

// Each call runs a list of commands as one step and returns their results.
export function upstash(url, token) {
  return async (...commands) => {
    const res = await fetch(`${url.replace(/\/$/, '')}/multi-exec`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json().catch(() => null);
    const failed = !res.ok || !Array.isArray(data) ? (data?.error ?? `status ${res.status}`) : data.find((r) => r.error)?.error;
    if (failed) throw new Error(`Database: ${failed}`);
    return data.map((r) => r.result);
  };
}

// The same commands kept in memory, and in a file when one is given.
export function local(file) {
  let data = file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const get = (key) => {
    const entry = data[key];
    if (entry?.until && entry.until <= Date.now()) { delete data[key]; return null; }
    return entry?.value ?? null;
  };
  const run = {
    GET: (key) => get(key),
    MGET: (...keys) => keys.map(get),
    SET(key, value, ...rest) {
      if (rest.includes('NX') && get(key) !== null) return null;
      const at = rest.indexOf('EX');
      data[key] = { value: String(value), until: at < 0 ? undefined : Date.now() + rest[at + 1] * 1000 };
      return 'OK';
    },
    DEL: (key) => (delete data[key] ? 1 : 0),
    INCR(key) {
      const value = String(Number(get(key) ?? 0) + 1);
      data[key] = { ...data[key], value };
      return Number(value);
    },
    EXPIRE(key, seconds, flag) {
      if (get(key) === null || (flag === 'NX' && data[key].until)) return 0;
      data[key].until = Date.now() + seconds * 1000;
      return 1;
    },
    ZADD(key, flag, score, member) {
      const set = get(key) ?? {};
      if (flag === 'NX' && member in set) return 0;
      data[key] = { value: { ...set, [member]: Number(score) } };
      return 1;
    },
    ZRANGE: (key, from, to) => Object.entries(get(key) ?? {}).sort((a, b) => b[1] - a[1]).slice(from, Number(to) + 1).map(([m]) => m), // always REV
  };
  return async (...commands) => {
    const out = commands.map(([name, ...args]) => run[name](...args));
    if (file && commands.some(([name]) => !/^(GET|MGET|ZRANGE)$/.test(name))) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(`${file}.tmp`, JSON.stringify(data));
      renameSync(`${file}.tmp`, file);
    }
    return out;
  };
}

export function openDb(env) {
  // Vercel may put a prefix of the owner's choice before these names.
  for (const key of Object.keys(env)) {
    if (!/(^|_)(KV_REST_API|REDIS_REST)_URL$/.test(key)) continue;
    const token = env[key.replace(/URL$/, 'TOKEN')];
    if (env[key] && token) return upstash(env[key], token);
  }
  // Vercel keeps no files between requests, so without a database orders cannot be taken there.
  return env.VERCEL ? null : local('data/db.json');
}
