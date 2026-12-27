import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

// Signs small notes (the admin's sign-in, a won prize) so nobody can forge them.
// The key comes from the admin password: changing the password signs everybody out.
export function createSigner(password) {
  const sign = (kind, text) => createHmac('sha256', `sushivesla:${password}`).update(`${kind}:${text}`).digest('base64url');
  const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
  return {
    issue(kind, data) {
      const text = Buffer.from(JSON.stringify({ ...data, nonce: randomUUID() })).toString('base64url');
      return `${text}.${sign(kind, text)}`;
    },
    open(kind, token) {
      const [text, mark, extra] = String(token ?? '').split('.');
      if (!text || !mark || extra !== undefined || !same(Buffer.from(mark).toString('latin1'), sign(kind, text))) return null;
      return JSON.parse(Buffer.from(text, 'base64url').toString());
    },
    isPassword: (given) => same(sign('password', String(given)), sign('password', password)),
  };
}
