// Testes do link para compartilhar a receita: assinatura, rota que gera o link e página pública.
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import link from '../api/link.js';
import view from '../api/view.js';
import { SUPABASE_URL, signShare, verifyShare } from '../api/_lib.js';
import { mockFetch, restoreFetch, json, fakeReq, fakeRes } from './helpers.mjs';

const ID = '6f0c6a0e-1111-4222-8333-444455556666';
const OTHER = '6f0c6a0e-1111-4222-8333-777788889999';
const RECIPE = {
  id: ID, name: 'Bolo <da vó>', labels: ['doce'], has_photo: true, updated_at: '2026-02-01T10:00:00Z',
  ingredients: ['# Massa', '2 ovos', '1 xícara de açúcar (peneirado)'], steps: ['Misture.', '# Forno', 'Asse <b>40 min</b>.'],
  notes: 'Fica ótimo frio.', source: 'https://site.test/bolo',
};
const recipeUrl = (cols = 'id,name,labels,ingredients,steps,notes,source,has_photo,updated_at') =>
  `${SUPABASE_URL}/rest/v1/recipes?id=eq.${ID}&select=${cols}`;

const ENV_KEYS = ['SUPABASE_SECRET_KEY', 'BUTTERCUP_DEV_NO_AUTH'];
let savedEnv;
beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  ENV_KEYS.forEach((k) => delete process.env[k]);
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_teste';
});
afterEach(() => {
  restoreFetch();
  for (const [k, v] of Object.entries(savedEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
});

async function get(path, headers = { host: 'buttercup.test' }) {
  const res = fakeRes();
  await view({ method: 'GET', url: path, headers }, res);
  return res;
}

describe('assinatura do link', () => {
  test('ida e volta devolve a receita e a cor', () => {
    assert.deepEqual(verifyShare(signShare(ID, 'rosa')), { id: ID, color: 'rosa' });
  });

  test('cor estranha vira azul', () => {
    assert.equal(verifyShare(signShare(ID, '<script>')).color, 'azul');
  });

  test('não dá para trocar a receita, a cor ou a assinatura', () => {
    const [, color, sig] = signShare(ID, 'rosa').split('.');
    assert.equal(verifyShare(`${OTHER}.${color}.${sig}`), null);
    assert.equal(verifyShare(`${ID}.azul.${sig}`), null);
    assert.equal(verifyShare(`${ID}.${color}.${sig.slice(0, -1)}${sig.endsWith('A') ? 'B' : 'A'}`), null);
    assert.equal(verifyShare(`${ID}.${color}`), null);
    assert.equal(verifyShare(''), null);
  });

  test('outra chave secreta → link antigo deixa de valer', () => {
    const t = signShare(ID);
    process.env.SUPABASE_SECRET_KEY = 'outra-chave';
    assert.equal(verifyShare(t), null);
  });

  test('id que não é de receita é recusado', () => {
    assert.throws(() => signShare('../../etc'), /Receita inválida/);
  });
});

describe('/api/link (gera o link, dentro do app)', () => {
  test('sem login → 401', async () => {
    const calls = mockFetch({});
    const res = fakeRes();
    await link(fakeReq({ id: ID }), res);
    assert.equal(res.statusCode, 401);
    assert.equal(calls.length, 0);
  });

  test('receita de outra pessoa → 404', async () => {
    mockFetch({
      [`${SUPABASE_URL}/auth/v1/user`]: json({ id: 'user-1' }),
      [`${SUPABASE_URL}/rest/v1/recipes?id=eq.${ID}&select=id`]: json([]),
    });
    const res = fakeRes();
    await link(fakeReq({ id: ID }, { authorization: 'Bearer tk', host: 'buttercup.test' }), res);
    assert.equal(res.statusCode, 404);
  });

  test('id inválido → 400', async () => {
    mockFetch({ [`${SUPABASE_URL}/auth/v1/user`]: json({ id: 'user-1' }) });
    const res = fakeRes();
    await link(fakeReq({ id: 'abc' }, { authorization: 'Bearer tk' }), res);
    assert.equal(res.statusCode, 400);
  });

  test('dona da receita recebe o link com a cor', async () => {
    let auth;
    mockFetch({
      [`${SUPABASE_URL}/auth/v1/user`]: json({ id: 'user-1' }),
      [`${SUPABASE_URL}/rest/v1/recipes?id=eq.${ID}&select=id`]: (init) => { auth = init.headers.Authorization; return json([{ id: ID }]); },
    });
    const res = fakeRes();
    await link(fakeReq({ id: ID, color: 'salvia' }, { authorization: 'Bearer tk', host: 'buttercup.test' }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(auth, 'Bearer tk'); // confere com o login da pessoa, não com a chave secreta
    const { url } = res.json();
    assert.match(url, /^https:\/\/buttercup\.test\/r\//);
    assert.deepEqual(verifyShare(url.split('/r/')[1]), { id: ID, color: 'salvia' });
  });
});

describe('/r/<link> (página pública)', () => {
  test('mostra a receita bonita, com seções, numeração e prévia do WhatsApp', async () => {
    mockFetch({ [recipeUrl()]: json([RECIPE]) });
    const t = signShare(ID, 'rosa');
    const res = await get(`/api/view?t=${t}`);
    assert.equal(res.statusCode, 200);
    assert.match(res.headers['content-type'], /text\/html/);
    const b = res.body;
    assert.match(b, /<h1>Bolo &lt;da vó&gt;<\/h1>/);
    assert.match(b, /<meta property="og:title" content="Bolo &lt;da vó&gt;">/);
    assert.match(b, /og:description" content="2 ingredientes · 2 passos"/);
    assert.ok(b.includes(`og:image" content="https://buttercup.test/api/view?t=${t}&amp;photo=1&amp;v=`));
    assert.ok(b.includes(`og:url" content="https://buttercup.test/r/${t}"`));
    assert.match(b, /--h1:#D29CAB/); // cor rosa
    assert.match(b, /<p class="sec">Massa<\/p>/);
    assert.match(b, /<b class="qty">2<\/b> ovos/);
    assert.match(b, /<span class="aside">\(peneirado\)<\/span>/);
    assert.match(b, /Asse &lt;b&gt;40 min&lt;\/b&gt;\./); // nada de HTML vindo da receita
    assert.match(b, /counter-reset: s 1/); // passos continuam numerados depois da seção
    assert.match(b, /href="https:\/\/site\.test\/bolo"/);
    assert.match(b, /Fica ótimo frio\./);
  });

  test('lê do banco com a chave secreta', async () => {
    let headers;
    mockFetch({ [recipeUrl()]: (init) => { headers = init.headers; return json([RECIPE]); } });
    await get(`/api/view?t=${signShare(ID)}`);
    assert.equal(headers.apikey, 'sb_secret_teste');
  });

  test('receita sem foto não tem og:image', async () => {
    mockFetch({ [recipeUrl()]: json([{ ...RECIPE, has_photo: false }]) });
    const res = await get(`/api/view?t=${signShare(ID)}`);
    assert.doesNotMatch(res.body, /og:image/);
    assert.doesNotMatch(res.body, /class="photo"/);
  });

  test('link falso → 404 sem consultar o banco', async () => {
    const calls = mockFetch({});
    const res = await get(`/api/view?t=${ID}.azul.AAAAAAAAAAAAAAAAAAAAAA`);
    assert.equal(res.statusCode, 404);
    assert.match(res.body, /não existe mais/);
    assert.equal(calls.length, 0);
  });

  test('receita apagada → 404', async () => {
    mockFetch({ [recipeUrl()]: json([]) });
    assert.equal((await get(`/api/view?t=${signShare(ID)}`)).statusCode, 404);
  });

  test('foto: devolve os bytes da imagem', async () => {
    mockFetch({ [recipeUrl('photo,thumb')]: json([{ photo: 'data:image/jpeg;base64,anBn', thumb: null }]) });
    const res = await get(`/api/view?t=${signShare(ID)}&photo=1`);
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['content-type'], 'image/jpeg');
    assert.equal(Buffer.from(res.body).toString(), 'jpg');
  });

  test('foto que não é imagem (ex.: svg) não é servida', async () => {
    mockFetch({ [recipeUrl('photo,thumb')]: json([{ photo: 'data:image/svg+xml;base64,PHN2Zz4=', thumb: null }]) });
    assert.equal((await get(`/api/view?t=${signShare(ID)}&photo=1`)).statusCode, 404);
  });

  test('erro do banco → 500 sem quebrar', async () => {
    mockFetch({ [recipeUrl()]: new Response('x', { status: 500 }) });
    assert.equal((await get(`/api/view?t=${signShare(ID)}`)).statusCode, 500);
  });
});
