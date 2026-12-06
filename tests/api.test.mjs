// Testes das rotas /api (como a Vercel chama) e da conversão receita ⇄ linha do Supabase.
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import share from '../api/share.js';
import parse from '../api/parse.js';
import { SUPABASE_URL } from '../api/_lib.js';
import { toRow, fromRow } from '../public/db.js';
import { mockFetch, restoreFetch, html, json, fakeReq, fakeRes } from './helpers.mjs';

const RECIPE_URL = 'https://site.test/brigadeiro';
const recipePage = html(`<script type="application/ld+json">${JSON.stringify({
  '@type': 'Recipe', name: 'Brigadeiro', recipeIngredient: ['1 lata de leite condensado'], recipeInstructions: 'Mexa.',
  image: 'https://site.test/b.jpg',
})}</script>`);
const photo = () => new Response(Buffer.from('jpg'), { headers: { 'content-type': 'image/jpeg' } });

const ENV_KEYS = ['BUTTERCUP_IMPORT_TOKEN', 'SUPABASE_SECRET_KEY', 'BUTTERCUP_USER_ID', 'BUTTERCUP_DEV_NO_AUTH'];
let savedEnv;
beforeEach(() => { savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]])); ENV_KEYS.forEach((k) => delete process.env[k]); });
afterEach(() => {
  restoreFetch();
  for (const [k, v] of Object.entries(savedEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
});

async function call(handler, body, headers) {
  const res = fakeRes();
  await handler(fakeReq(body, headers), res);
  return res;
}

describe('/api/share (Atalho do iPhone)', () => {
  test('só aceita POST', async () => {
    const res = fakeRes();
    await share({ method: 'GET', headers: {} }, res);
    assert.equal(res.statusCode, 405);
  });

  test('sem código configurado na Vercel → 500 com aviso', async () => {
    const res = await call(share, { text: RECIPE_URL, token: 'x' });
    assert.equal(res.statusCode, 500);
    assert.match(res.body, /BUTTERCUP_IMPORT_TOKEN/);
  });

  test('código errado ou ausente → 401', async () => {
    process.env.BUTTERCUP_IMPORT_TOKEN = 'segredo-certo';
    assert.equal((await call(share, { text: RECIPE_URL, token: 'segredo-errado' })).statusCode, 401);
    assert.equal((await call(share, { text: RECIPE_URL })).statusCode, 401);
    assert.equal((await call(share, { text: RECIPE_URL, token: 'segredo' })).statusCode, 401); // tamanho diferente
  });

  test('aceita o código no cabeçalho Authorization', async () => {
    process.env.BUTTERCUP_IMPORT_TOKEN = 'abc';
    const res = await call(share, { text: 'sem link' }, { authorization: 'Bearer abc' });
    assert.equal(res.statusCode, 400);
  });

  test('sem link no texto → 400', async () => {
    process.env.BUTTERCUP_IMPORT_TOKEN = 'abc';
    const res = await call(share, { text: 'olha essa receita', token: 'abc' });
    assert.equal(res.statusCode, 400);
    assert.match(res.body, /Não achei um link/);
  });

  test('link sem receita → 422', async () => {
    process.env.BUTTERCUP_IMPORT_TOKEN = 'abc';
    mockFetch({ 'https://site.test/blog': html('<p>nada</p>') });
    const res = await call(share, { text: 'https://site.test/blog', token: 'abc' });
    assert.equal(res.statusCode, 422);
  });

  test('importa e salva a receita no Supabase da dona do app', async () => {
    process.env.BUTTERCUP_IMPORT_TOKEN = 'abc';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_teste';
    process.env.BUTTERCUP_USER_ID = 'user-1';
    let saved;
    mockFetch({
      [RECIPE_URL]: recipePage,
      'https://site.test/b.jpg': photo(),
      [`${SUPABASE_URL}/rest/v1/recipes`]: (init) => {
        saved = { headers: init.headers, row: JSON.parse(init.body) };
        return json([{ id: 'r1' }], 201);
      },
    });
    const res = await call(share, { text: `Olha ${RECIPE_URL}`, token: 'abc' });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body, '🌼 "Brigadeiro" salva no Buttercup');
    assert.equal(saved.headers.apikey, 'sb_secret_teste');
    assert.equal(saved.headers.Authorization, undefined); // chave nova vai só no apikey
    assert.equal(saved.row.user_id, 'user-1');
    assert.equal(saved.row.name, 'Brigadeiro');
    assert.deepEqual(saved.row.ingredients, ['1 lata de leite condensado']);
    assert.equal(saved.row.photo, 'data:image/jpeg;base64,anBn');
    assert.equal(saved.row.thumb, saved.row.photo); // foto pequena serve de miniatura
  });

  test('sem BUTTERCUP_USER_ID: descobre a única usuária', async () => {
    process.env.BUTTERCUP_IMPORT_TOKEN = 'abc';
    process.env.SUPABASE_SECRET_KEY = 'eyJ-chave-antiga';
    let saved;
    mockFetch({
      [RECIPE_URL]: recipePage,
      'https://site.test/b.jpg': photo(),
      [`${SUPABASE_URL}/auth/v1/admin/users?page=1&per_page=1000`]: json({ users: [{ id: 'unica' }] }),
      [`${SUPABASE_URL}/rest/v1/recipes`]: (init) => { saved = init; return json([{}], 201); },
    });
    const res = await call(share, { text: RECIPE_URL, token: 'abc' });
    assert.equal(res.statusCode, 200);
    assert.equal(JSON.parse(saved.body).user_id, 'unica');
    assert.equal(saved.headers.Authorization, 'Bearer eyJ-chave-antiga'); // chave antiga vai nos dois
  });

  test('com várias contas: salva na mais antiga (a dona do app)', async () => {
    process.env.BUTTERCUP_IMPORT_TOKEN = 'abc';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_teste';
    let saved;
    mockFetch({
      [RECIPE_URL]: recipePage,
      'https://site.test/b.jpg': photo(),
      [`${SUPABASE_URL}/auth/v1/admin/users?page=1&per_page=1000`]: json({ users: [
        { id: 'amiga', created_at: '2026-12-01T00:00:00Z' },
        { id: 'dona', created_at: '2026-01-10T00:00:00Z' },
        { id: 'outra', created_at: '2026-06-01T00:00:00Z' },
      ] }),
      [`${SUPABASE_URL}/rest/v1/recipes`]: (init) => { saved = JSON.parse(init.body); return json([{}], 201); },
    });
    const res = await call(share, { text: RECIPE_URL, token: 'abc' });
    assert.equal(res.statusCode, 200);
    assert.equal(saved.user_id, 'dona');
  });

  test('erro do Supabase aparece na mensagem', async () => {
    process.env.BUTTERCUP_IMPORT_TOKEN = 'abc';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_teste';
    process.env.BUTTERCUP_USER_ID = 'user-1';
    mockFetch({
      [RECIPE_URL]: recipePage,
      'https://site.test/b.jpg': photo(),
      [`${SUPABASE_URL}/rest/v1/recipes`]: new Response('column x does not exist', { status: 400 }),
    });
    const res = await call(share, { text: RECIPE_URL, token: 'abc' });
    assert.equal(res.statusCode, 502);
    assert.match(res.body, /Supabase respondeu 400: column x does not exist/);
  });
});

describe('/api/parse (Importar de um link, dentro do app)', () => {
  test('sem login → 401', async () => {
    mockFetch({ [`${SUPABASE_URL}/auth/v1/user`]: json({ msg: 'invalid' }, 401) });
    const res = await call(parse, { url: RECIPE_URL }, { authorization: 'Bearer token-ruim' });
    assert.equal(res.statusCode, 401);
    assert.deepEqual(res.json(), { error: 'Entre no app de novo' });
  });

  test('sem token nem consulta o Supabase', async () => {
    const calls = mockFetch({});
    const res = await call(parse, { url: RECIPE_URL });
    assert.equal(res.statusCode, 401);
    assert.equal(calls.length, 0);
  });

  test('logada: devolve a receita e a foto para preencher o formulário', async () => {
    mockFetch({
      [`${SUPABASE_URL}/auth/v1/user`]: json({ id: 'user-1' }),
      [RECIPE_URL]: recipePage,
      'https://site.test/b.jpg': photo(),
    });
    const res = await call(parse, { text: `veja ${RECIPE_URL}` }, { authorization: 'Bearer token-bom' });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.name, 'Brigadeiro');
    assert.equal(body.photo, 'data:image/jpeg;base64,anBn');
  });

  test('sem link → 400 e sem receita → 422', async () => {
    process.env.BUTTERCUP_DEV_NO_AUTH = '1';
    assert.equal((await call(parse, { text: 'nada' })).statusCode, 400);
    mockFetch({ 'https://site.test/blog': html('') });
    assert.equal((await call(parse, { url: 'https://site.test/blog' })).statusCode, 422);
  });
});

describe('receita ⇄ linha do Supabase (db.js)', () => {
  const recipe = {
    id: '6f0c6a0e-1111-4222-8333-444455556666',
    name: 'Bolo', labels: ['doce'], ingredients: ['# Massa', '2 ovos'], steps: ['Asse.'],
    notes: 'obs', source: 'vó', thumb: 'data:thumb', photo: 'data:photo', favorite: true,
    diary: [{ id: 'd1', date: '2026-01-01', stars: 5, text: 'top' }],
    createdAt: Date.parse('2026-01-01T10:00:00Z'), updatedAt: Date.parse('2026-02-01T10:00:00Z'),
  };

  test('toRow usa os nomes das colunas e só manda a foto grande quando pedido', () => {
    const row = toRow(recipe, false);
    assert.equal(row.created_at, '2026-01-01T10:00:00.000Z');
    assert.equal(row.updated_at, '2026-02-01T10:00:00.000Z');
    assert.equal('photo' in row, false);
    assert.equal(toRow(recipe, true).photo, 'data:photo');
  });

  test('toRow preenche campos vazios com padrões', () => {
    const row = toRow({ id: 'x', name: 'Só nome' }, true);
    assert.deepEqual([row.labels, row.ingredients, row.steps, row.diary], [[], [], [], []]);
    assert.equal(row.notes, '');
    assert.equal(row.favorite, false);
    assert.equal(row.photo, null);
  });

  test('ida e volta mantém a receita', () => {
    const back = fromRow({ ...toRow(recipe, false), has_photo: true });
    const { photo, ...rest } = recipe;
    assert.deepEqual(back, { ...rest, hasPhoto: true });
  });

  test('fromRow aguenta colunas nulas', () => {
    const r = fromRow({ id: 'x', name: 'n', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' });
    assert.deepEqual([r.labels, r.ingredients, r.steps, r.diary, r.notes, r.source], [[], [], [], [], '', '']);
    assert.equal(r.favorite, false);
    assert.equal(r.hasPhoto, false);
  });
});
