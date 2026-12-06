// Testes do import de receitas (api/_lib.js): links, legendas do TikTok e sites com schema.org.
// Nada aqui acessa a internet: o fetch é trocado por respostas falsas.
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractUrl, extractHandle, splitIngredients, parseCaption,
  fetchRecipe, fetchImageDataUrl, readJson,
} from '../api/_lib.js';
import { mockFetch, restoreFetch, html } from './helpers.mjs';

afterEach(restoreFetch);

describe('extractUrl', () => {
  test('acha o link no meio do texto compartilhado', () => {
    assert.equal(
      extractUrl("Check out @gabi's BOLO on ReciMe 🙌. https://recime.app/r/abc123."),
      'https://recime.app/r/abc123',
    );
  });
  test('tira pontuação do fim', () => {
    assert.equal(extractUrl('(veja https://site.com/receita!)'), 'https://site.com/receita');
  });
  test('sem link → null', () => {
    assert.equal(extractUrl('só texto'), null);
    assert.equal(extractUrl(), null);
  });
  test('recusa endereços internos (proteção do servidor)', () => {
    for (const u of ['http://localhost:3000/x', 'http://127.0.0.1/x', 'http://192.168.0.1/x', 'http://10.0.0.5/x', 'http://169.254.169.254/latest', 'http://172.16.0.1/x', 'http://[::1]/x']) {
      assert.equal(extractUrl(u), null, u);
    }
  });
});

describe('extractHandle', () => {
  test('pega o @ do autor', () => {
    assert.equal(extractHandle("Check out @gabi.brandt's recipe"), 'gabi.brandt');
    assert.equal(extractHandle('sem autor'), null);
  });
});

describe('splitIngredients', () => {
  test('separa uma linha corrida pelas quantidades', () => {
    assert.deepEqual(splitIngredients('5 ovos 130g de açúcar 30g de amido de milho'), ['5 ovos', '130g de açúcar', '30g de amido de milho']);
  });
  test('não separa "1 e ½" nem frações', () => {
    assert.deepEqual(splitIngredients('1 e ½ xícara de açúcar ¾ de xícara de óleo'), ['1 e ½ xícara de açúcar', '¾ de xícara de óleo']);
    assert.deepEqual(splitIngredients('1 e 1/2 xícara de leite'), ['1 e 1/2 xícara de leite']);
  });
  test('não separa dentro de parênteses nem depois de "+/-"', () => {
    assert.deepEqual(splitIngredients('1 lata (395 g) de leite condensado'), ['1 lata (395 g) de leite condensado']);
    assert.deepEqual(splitIngredients('+/- 75ml de óleo'), ['+/- 75ml de óleo']);
  });
  test('entende "meia" e tira marcadores', () => {
    assert.deepEqual(splitIngredients('- 2 xícaras de farinha meia xícara de leite'), ['2 xícaras de farinha', 'meia xícara de leite']);
  });
});

describe('parseCaption (legenda do TikTok)', () => {
  test('receita completa com título, seções e modo de preparo', () => {
    const r = parseCaption(
      'BOLO DE CENOURA FOFINHO 🥕  Ingredientes massa: 3 cenouras médias 4 ovos 1 xícara de óleo  '
      + 'Cobertura: 200g de chocolate 1 caixa de creme de leite  '
      + 'Modo de preparo: Bata tudo no liquidificador. Asse a 180°C por 40 minutos. #bolo #receita',
    );
    assert.equal(r.name, 'Bolo de cenoura fofinho');
    assert.deepEqual(r.ingredients, ['# Massa', '3 cenouras médias', '4 ovos', '1 xícara de óleo', '# Cobertura', '200g de chocolate', '1 caixa de creme de leite']);
    assert.deepEqual(r.steps, ['Bata tudo no liquidificador.', 'Asse a 180°C por 40 minutos.']);
  });

  test('título de seção colado no ingrediente anterior ("…de trigo Recheio:")', () => {
    const r = parseCaption('Pavê  Ingredientes: 120g de farinha de trigo Recheio: 400g de doce de leite');
    assert.deepEqual(r.ingredients, ['120g de farinha de trigo', '# Recheio', '400g de doce de leite']);
  });

  test('marcadores em emoji grudados e sem a palavra "Ingredientes"', () => {
    const r = parseCaption(
      '🍝 Salada de macarrão 🍝 ▪️200g de macarrão ▪️1 lata de atum ▪️suco de 1 limão ▪️sal a gosto '
      + 'Cozinhe o macarrão em água com sal e deixe esfriar bem. Misture tudo e sirva gelado.',
    );
    assert.equal(r.name, 'Salada de macarrão');
    assert.deepEqual(r.ingredients, ['200g de macarrão', '1 lata de atum', 'suco de 1 limão', 'sal a gosto']);
    assert.deepEqual(r.steps, ['Cozinhe o macarrão em água com sal e deixe esfriar bem.', 'Misture tudo e sirva gelado.']);
  });

  test('passos numerados "1 – … 2 – …"', () => {
    const r = parseCaption('Pudim  Ingredientes: 3 ovos 1 lata de leite condensado  Modo de Preparo: 1 – Bata tudo. 2 – Asse em banho-maria. 3 – Leve à geladeira.');
    assert.deepEqual(r.steps, ['Bata tudo.', 'Asse em banho-maria.', 'Leve à geladeira.']);
  });

  test('itens com "-" e separadores invisíveis', () => {
    const r = parseCaption('Bolo simples⁣⁣ Ingredientes:⁣ - 3 ovos⁣ - 1 xícara de leite⁣ - 2 xícaras de farinha');
    assert.deepEqual(r.ingredients, ['3 ovos', '1 xícara de leite', '2 xícaras de farinha']);
  });

  test('"modo de preparo no vídeo" vai para as observações', () => {
    const r = parseCaption('Bolo de coco  Ingredientes: 3 ovos 200ml de leite de coco Modo de preparo no vídeo. Forma de 20cm.');
    assert.deepEqual(r.ingredients, ['3 ovos', '200ml de leite de coco']);
    assert.deepEqual(r.steps, []);
    assert.match(r.notes, /Modo de preparo no vídeo/);
    assert.match(r.notes, /Forma de 20cm/);
  });

  test('"Obs:" e medidas vão para as observações', () => {
    const r = parseCaption('Bolo  Ingredientes: 3 ovos 2 xícaras de farinha *Obs: Xícara de 240ml');
    assert.deepEqual(r.ingredients, ['3 ovos', '2 xícaras de farinha']);
    assert.equal(r.notes, 'Xícara de 240ml');
  });

  test('remove propaganda, hashtags e linhas só de emoji', () => {
    const r = parseCaption('Cookie  Ingredientes: 100g de manteiga 1 ovo  Asse por 12 minutos. Gostou? Marque quem vai fazer pra você ❤️  Link na bio 💖 #cookie #receitas');
    assert.deepEqual(r.steps, ['Asse por 12 minutos.']);
    assert.equal(r.notes, '');
    assert.ok(!JSON.stringify(r).includes('#cookie'));
  });

  test('legenda sem receita não tem ingredientes', () => {
    const r = parseCaption('Olha que lindo esse bolo que eu fiz hoje 😍 #bolo');
    assert.deepEqual(r.ingredients, []);
  });

  test('vazia ou ausente não quebra', () => {
    assert.deepEqual(parseCaption(''), { name: '', ingredients: [], steps: [], notes: '' });
    assert.deepEqual(parseCaption(undefined).ingredients, []);
  });
});

describe('fetchRecipe: TikTok', () => {
  const page = (desc, extra = {}) => html(`<script id="api-data" type="application/json">${JSON.stringify({
    videoDetail: { itemInfo: { itemStruct: {
      id: '7000000000000000001', desc,
      author: { uniqueId: 'cozinha.teste' },
      video: { cover: 'https://cdn.test/cover.jpg', originCover: 'https://cdn.test/origin.jpg' },
      ...extra,
    } } },
  })}</script>`);

  test('lê a legenda, a capa e monta a fonte com link limpo', async () => {
    mockFetch({ 'https://www.tiktok.com/@cozinha.teste/video/7000000000000000001?is_from_webapp=1': page('Brigadeiro  Ingredientes: 1 lata de leite condensado 1 colher de manteiga  Modo de preparo: Mexa até desgrudar.') });
    const r = await fetchRecipe('https://www.tiktok.com/@cozinha.teste/video/7000000000000000001?is_from_webapp=1');
    assert.equal(r.name, 'Brigadeiro');
    assert.deepEqual(r.ingredients, ['1 lata de leite condensado', '1 colher de manteiga']);
    assert.deepEqual(r.steps, ['Mexa até desgrudar.']);
    assert.equal(r.imageUrl, 'https://cdn.test/origin.jpg');
    assert.equal(r.source, 'TikTok · @cozinha.teste — https://www.tiktok.com/@cozinha.teste/video/7000000000000000001');
    assert.deepEqual(r.labels, []);
  });

  test('link curto (vm.tiktok.com) também funciona', async () => {
    mockFetch({ 'https://vm.tiktok.com/ZMabc/': page('Pipoca doce  Ingredientes: 1 xícara de milho 3 colheres de açúcar') });
    const r = await fetchRecipe('https://vm.tiktok.com/ZMabc/');
    assert.equal(r.name, 'Pipoca doce');
    assert.equal(r.ingredients.length, 2);
  });

  test('legenda sem receita → erro NO_RECIPE', async () => {
    mockFetch({ 'https://www.tiktok.com/@a/video/1': page('Só um vídeo fofo #gato') });
    await assert.rejects(fetchRecipe('https://www.tiktok.com/@a/video/1'), { code: 'NO_RECIPE', message: 'Não achei a receita na legenda desse TikTok' });
  });

  test('TikTok fora do ar → erro com o código', async () => {
    mockFetch({ 'https://www.tiktok.com/@a/video/2': new Response('x', { status: 403 }) });
    await assert.rejects(fetchRecipe('https://www.tiktok.com/@a/video/2'), /O site respondeu 403/);
  });
});

describe('fetchRecipe: sites com schema.org/Recipe', () => {
  const ld = (obj) => html(`<script type="application/ld+json">${JSON.stringify(obj)}</script><meta property="og:image" content="https://site.test/og.jpg">`);

  test('lê nome, ingredientes, passos com seções, rendimento e labels', async () => {
    mockFetch({
      'https://site.test/bolo': ld({
        '@context': 'https://schema.org',
        '@graph': [{ '@type': 'WebPage' }, {
          '@type': ['Recipe'],
          name: 'BOLO DE FUBÁ',
          author: { name: 'Vó Lena' },
          recipeYield: '12',
          description: 'Bolo de fubá &amp; erva-doce',
          recipeCategory: 'Doce',
          keywords: 'café, Lanche',
          recipeIngredient: ['2 xícaras de fubá', 'Cobertura:', '1 xícara de açúcar'],
          recipeInstructions: [
            { '@type': 'HowToSection', name: 'Massa', itemListElement: [{ '@type': 'HowToStep', text: 'Misture <b>tudo</b>.' }] },
            { '@type': 'HowToStep', text: 'Asse.' },
          ],
          image: ['https://site.test/foto.jpg'],
        }],
      }),
    });
    const r = await fetchRecipe('https://site.test/bolo');
    assert.equal(r.name, 'Bolo de fubá');
    assert.deepEqual(r.ingredients, ['2 xícaras de fubá', '# Cobertura', '1 xícara de açúcar']);
    assert.deepEqual(r.steps, ['# Massa', 'Misture tudo .', 'Asse.']);
    assert.equal(r.notes, 'Rende: 12 porções\nBolo de fubá & erva-doce');
    assert.deepEqual(r.labels, ['doce', 'café', 'lanche']);
    assert.equal(r.source, 'site.test · Vó Lena — https://site.test/bolo');
    assert.equal(r.imageUrl, 'https://site.test/foto.jpg');
  });

  test('ReciMe: usa o @ do texto compartilhado como autor', async () => {
    mockFetch({ 'https://recime.app/r/1': ld({ '@type': 'Recipe', name: 'Cookies', recipeIngredient: ['1 ovo'], recipeInstructions: 'Asse.' }) });
    const r = await fetchRecipe('https://recime.app/r/1', 'gabi');
    assert.equal(r.source, 'ReciMe · @gabi — https://recime.app/r/1');
    assert.equal(r.imageUrl, 'https://site.test/og.jpg'); // sem imagem na receita: usa a og:image
  });

  test('página sem receita → erro NO_RECIPE', async () => {
    mockFetch({ 'https://site.test/blog': html('<h1>Meu blog</h1>') });
    await assert.rejects(fetchRecipe('https://site.test/blog'), { code: 'NO_RECIPE' });
  });

  test('JSON-LD quebrado é ignorado', async () => {
    mockFetch({ 'https://site.test/x': html('<script type="application/ld+json">{ quebrado</script>') });
    await assert.rejects(fetchRecipe('https://site.test/x'), { code: 'NO_RECIPE' });
  });
});

describe('fetchImageDataUrl', () => {
  test('baixa a foto e devolve data URL', async () => {
    mockFetch({ 'https://cdn.test/a.jpg': new Response(Buffer.from([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } }) });
    assert.equal(await fetchImageDataUrl('https://cdn.test/a.jpg'), 'data:image/jpeg;base64,AQID');
  });
  test('não é imagem, erro ou sem link → null', async () => {
    mockFetch({
      'https://cdn.test/page': new Response('<html>', { headers: { 'content-type': 'text/html' } }),
      'https://cdn.test/404': new Response('', { status: 404 }),
    });
    assert.equal(await fetchImageDataUrl('https://cdn.test/page'), null);
    assert.equal(await fetchImageDataUrl('https://cdn.test/404'), null);
    assert.equal(await fetchImageDataUrl(null), null);
  });
  test('imagem grande demais → null', async () => {
    mockFetch({ 'https://cdn.test/big.jpg': new Response('x', { headers: { 'content-type': 'image/jpeg', 'content-length': '99000000' } }) });
    assert.equal(await fetchImageDataUrl('https://cdn.test/big.jpg'), null);
  });
});

describe('readJson', () => {
  test('aceita corpo já lido, texto JSON ou texto puro do Atalho', async () => {
    assert.deepEqual(await readJson({ body: { a: 1 } }), { a: 1 });
    assert.deepEqual(await readJson({ body: '{"a":2}' }), { a: 2 });
    const stream = (s) => (async function* () { yield Buffer.from(s); })();
    assert.deepEqual(await readJson(stream('{"text":"oi"}')), { text: 'oi' });
    assert.deepEqual(await readJson(stream('https://site.com')), { text: 'https://site.com' });
    assert.deepEqual(await readJson(stream('')), {});
  });
  test('recusa pedido grande demais', async () => {
    const big = (async function* () { yield Buffer.alloc(150_000, 'a'); })();
    await assert.rejects(readJson(big), /grande demais/);
  });
});
