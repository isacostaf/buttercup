// Ajudantes dos testes: troca o fetch por respostas falsas (nenhum teste acessa a internet).
const realFetch = globalThis.fetch;

// routes: { 'url': Response | string | (init) => Response }. URL não listada → erro.
export function mockFetch(routes) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const key = String(url);
    calls.push({ url: key, init });
    if (!(key in routes)) throw new Error(`fetch inesperado: ${key}`);
    const r = routes[key];
    const res = typeof r === 'function' ? await r(init) : r;
    return typeof res === 'string' ? new Response(res, { headers: { 'content-type': 'text/html' } }) : res.clone();
  };
  return calls;
}

export function restoreFetch() {
  globalThis.fetch = realFetch;
}

export const html = (body) => `<!doctype html><html><head></head><body>${body}</body></html>`;

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

// req/res falsos para chamar as rotas /api como a Vercel chama
export function fakeReq(body, headers = {}) {
  return { method: 'POST', body, headers };
}
export function fakeRes() {
  const res = { statusCode: 0, headers: {}, body: '' };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.end = (b = '') => { res.body = b; };
  res.json = () => JSON.parse(res.body);
  return res;
}
