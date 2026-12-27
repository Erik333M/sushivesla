// Talks to our own server. A failure carries a short code: the server's own, or 'offline' when there is no answer.
export async function api(path, { method = 'GET', body } = {}) {
  let res;
  let data;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    data = await res.json();
  } catch {
    throw Object.assign(new Error('offline'), { code: 'offline' });
  }
  if (!res.ok) throw Object.assign(new Error(data.error), { code: data.error });
  return data;
}
