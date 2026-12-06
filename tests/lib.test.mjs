// Testes das funções puras do app (public/lib.js).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  esc, norm, byName, hash, hue, toneFor, linkifyText,
  isSection, sectionName, countItems, madeCount, avgStars,
  PORTIONS, parseQty, formatQty, scaleText, scaleStep, stepNote, portionLabel,
  NAME_MAX, cleanName, nameSize, filterRecipes,
} from '../public/lib.js';

describe('esc', () => {
  test('escapa HTML', () => {
    assert.equal(esc(`<b a="1">'x' & y</b>`), '&lt;b a=&quot;1&quot;&gt;&#39;x&#39; &amp; y&lt;/b&gt;');
  });
  test('aceita vazio e números', () => {
    assert.equal(esc(), '');
    assert.equal(esc(42), '42');
  });
});

describe('norm (busca sem acento)', () => {
  test('tira acentos e deixa minúsculo', () => {
    assert.equal(norm('Pão de Açúcar'), 'pao de acucar');
    assert.equal(norm('CRÈME BRÛLÉE'), 'creme brulee');
  });
});

describe('byName', () => {
  test('ordena em português ignorando acento e caixa', () => {
    const list = [{ name: 'bolo' }, { name: 'Ábacaxi' }, { name: 'Cuca' }];
    assert.deepEqual(list.sort(byName).map((r) => r.name), ['Ábacaxi', 'bolo', 'Cuca']);
  });
});

describe('cores das labels', () => {
  test('hash e hue são estáveis e ignoram caixa', () => {
    assert.equal(hash('Doce'), hash('doce'));
    assert.equal(hue('Doce'), hue('DOCE'));
    for (const l of ['doce', 'salgado', 'vegano', 'café da manhã']) {
      const h = hue(l);
      assert.ok(Number.isInteger(h) && h >= 0 && h < 6);
    }
  });
  test('toneFor usa a cor escolhida, senão a automática', () => {
    assert.equal(toneFor('Doce', { doce: 7 }), 7);
    assert.equal(toneFor('Doce', { doce: 0 }), 0); // 0 é uma cor válida
    assert.equal(toneFor('Salgado', { doce: 7 }), hue('Salgado'));
    assert.equal(toneFor('Salgado'), hue('Salgado'));
  });
});

describe('linkifyText (campo Fonte)', () => {
  test('transforma link em <a> mostrando só o site', () => {
    const html = linkifyText('Vi em https://www.panelinha.com.br/receita/bolo');
    assert.match(html, /^Vi em <a class="source__link" href="https:\/\/www\.panelinha\.com\.br\/receita\/bolo"/);
    assert.match(html, />panelinha\.com\.br\/…<\/a>$/);
    assert.match(html, /target="_blank" rel="noopener noreferrer"/);
  });
  test('domínio sem https vira https', () => {
    assert.match(linkifyText('tudogostoso.com.br'), /href="https:\/\/tudogostoso\.com\.br"/);
  });
  test('pontuação no fim não entra no link', () => {
    const html = linkifyText('Veja recime.app.');
    assert.match(html, /href="https:\/\/recime\.app"/);
    assert.ok(html.endsWith('</a>.'));
  });
  test('texto sem link só é escapado', () => {
    assert.equal(linkifyText('Vó <Maria>'), 'Vó &lt;Maria&gt;');
  });
  test('coloca o ícone recebido dentro do link', () => {
    assert.match(linkifyText('site.com', '<svg/>'), /<svg\/><\/a>$/);
  });
});

describe('seções', () => {
  test('reconhece "# Nome" e o formato antigo "— Nome —"', () => {
    assert.equal(isSection('# Massa'), true);
    assert.equal(isSection('— Recheio —'), true);
    assert.equal(isSection('2 ovos'), false);
    assert.equal(isSection(null), false);
  });
  test('sectionName tira o marcador', () => {
    assert.equal(sectionName('# Massa '), 'Massa');
    assert.equal(sectionName('— Recheio —'), 'Recheio');
  });
  test('countItems não conta as seções', () => {
    assert.equal(countItems(['# Massa', '2 ovos', '1 xícara de açúcar', '# Recheio', '1 lata de leite condensado']), 3);
    assert.equal(countItems([]), 0);
  });
});

describe('diário', () => {
  test('madeCount conta as entradas', () => {
    assert.equal(madeCount({ diary: [{}, {}] }), 2);
    assert.equal(madeCount({}), 0);
  });
  test('avgStars faz a média, 0 sem entradas', () => {
    assert.equal(avgStars({ diary: [{ stars: 5 }, { stars: 3 }] }), 4);
    assert.equal(avgStars({ diary: [] }), 0);
  });
});

describe('parseQty', () => {
  const cases = [
    ['3', 3], ['1,5', 1.5], ['0.5', 0.5], ['1/2', 0.5], ['3/4', 0.75],
    ['1 1/2', 1.5], ['1½', 1.5], ['2 ¼', 2.25], ['½', 0.5], ['⅓', 1 / 3],
  ];
  for (const [input, expected] of cases) {
    test(`"${input}" → ${expected}`, () => assert.ok(Math.abs(parseQty(input) - expected) < 1e-9));
  }
  test('divisão por zero não vira número', () => assert.ok(Number.isNaN(parseQty('1/0'))));
});

describe('formatQty', () => {
  const cases = [
    [1, '1'], [0.5, '½'], [0.25, '¼'], [0.75, '¾'], [1.5, '1½'], [2 / 3, '⅔'],
    [0.125, '⅛'], [0.98, '1'], [2.4, '2⅜'], [2.45, '2,45'], [12.25, '12,3'], [45.6, '46'], [100, '100'],
  ];
  for (const [input, expected] of cases) {
    test(`${input} → "${expected}"`, () => assert.equal(formatQty(input), expected));
  }
});

describe('scaleText (porções)', () => {
  test('1× só destaca a quantidade e a unidade', () => {
    assert.equal(scaleText('200g de farinha', 1), '<b class="qty">200g</b> de farinha');
  });
  test('½ divide as quantidades', () => {
    assert.equal(scaleText('2 xícaras de leite', 0.5), '<b class="qty qty--scaled">1</b> xícara de leite');
    assert.equal(scaleText('1 colher de manteiga', 3), '<b class="qty qty--scaled">3</b> colheres de manteiga');
    assert.equal(scaleText('1 1/2 xícara de açúcar', 0.5), '<b class="qty qty--scaled">¾</b> xícara de açúcar');
  });
  test('2× dobra e mantém a unidade colada', () => {
    assert.equal(scaleText('100 ml de óleo', 2), '<b class="qty qty--scaled">200 ml</b> de óleo');
  });
  test('várias quantidades na mesma linha', () => {
    assert.equal(
      scaleText('3 ovos e 50g de manteiga', 3),
      '<b class="qty qty--scaled">9</b> ovos e <b class="qty qty--scaled">150g</b> de manteiga',
    );
  });
  test('parênteses ficam discretos', () => {
    assert.equal(scaleText('1 lata (395g)', 1), '<b class="qty">1</b> lata <span class="aside">(<b class="qty">395g</b>)</span>');
  });
  test('sem número só escapa o texto', () => {
    assert.equal(scaleText('sal a gosto & <pimenta>', 2), 'sal a gosto &amp; &lt;pimenta&gt;');
  });
  test('todas as porções do botão funcionam', () => {
    assert.deepEqual(PORTIONS.map((p) => p.label), ['¼', '⅓', '½', '1×', '2×', '3×']);
    for (const p of PORTIONS) assert.match(scaleText('6 ovos', p.v), /<b class="qty/);
  });
});

describe('scaleStep (quantidades no modo de preparo)', () => {
  const b = (t) => `<b class="qty qty--scaled">${t}</b>`;
  test('medida no texto do passo acompanha a porção e fica em negrito', () => {
    assert.equal(scaleStep('Agora despeje 100ml de leite.', 0.5), `Agora despeje ${b('50ml')} de leite.`);
    assert.equal(scaleStep('Junte 200 g de chocolate', 2), `Junte ${b('400 g')} de chocolate`);
  });
  test('1× também deixa a medida em negrito', () => {
    assert.equal(scaleStep('Despeje 100 ml de leite', 1), 'Despeje <b class="qty">100 ml</b> de leite');
  });
  test('tempo, temperatura e tamanho de forma não mudam', () => {
    const t = 'Asse a 180 °C por 40 min numa forma de 20 cm e deixe 1 hora na geladeira.';
    assert.equal(scaleStep(t, 0.5), t);
    assert.equal(scaleStep('Bata por 5 minutos', 3), 'Bata por 5 minutos');
  });
  test('medidas por extenso, com o plural certo', () => {
    assert.equal(scaleStep('Bata 2 xícaras de açúcar', 0.5), `Bata ${b('1 xícara')} de açúcar`);
    assert.equal(scaleStep('Use 1 colher de manteiga', 2), `Use ${b('2 colheres')} de manteiga`);
    assert.equal(scaleStep('Coloque 1 lata de leite condensado', 0.5), `Coloque ${b('½ lata')} de leite condensado`);
    assert.equal(scaleStep('Adicione os 4 ovos', 0.5), `Adicione os ${b('2 ovos')}`);
  });
  test('faixa "2 a 3 colheres": os dois números mudam', () => {
    assert.equal(scaleStep('Adicione 2 a 3 colheres de óleo', 2), `Adicione ${b('4')} a ${b('6 colheres')} de óleo`);
  });
  test('número de passo e palavras parecidas não contam', () => {
    assert.equal(scaleStep('1. Misture tudo', 2), '1. Misture tudo');
    assert.equal(scaleStep('Separe 2 gaveteiros', 2), 'Separe 2 gaveteiros'); // "g" sozinho é grama, "gaveteiros" não
  });
  test('escapa o texto', () => {
    assert.equal(scaleStep('<b>mexa</b>', 2), '&lt;b&gt;mexa&lt;/b&gt;');
  });
});

describe('aviso de medida ajustada no passo', () => {
  test('aparece só quando o passo tem medida e a porção não é 1×', () => {
    assert.equal(stepNote('Despeje 100ml de leite', 0.5), 'Atenção: quantidade ajustada para ½ da receita. Confira antes de usar.');
    assert.equal(stepNote('Despeje 100ml de leite', 2), 'Atenção: quantidade ajustada para 2× a receita. Confira antes de usar.');
    assert.equal(stepNote('Despeje 100ml de leite', 1), '');
    assert.equal(stepNote('Asse por 40 min a 180 °C', 0.5), '');
  });
  test('nome de cada porção', () => {
    assert.deepEqual(PORTIONS.map((p) => portionLabel(p.v)),
      ['¼ da receita', '⅓ da receita', '½ da receita', '1× a receita', '2× a receita', '3× a receita']);
  });
});

describe('nome da saudação', () => {
  test('cleanName junta espaços, corta nas pontas e limita a 12', () => {
    assert.equal(NAME_MAX, 12);
    assert.equal(cleanName('  Ana   Clara  '), 'Ana Clara');
    assert.equal(cleanName('Maria Eduarda Silva'), 'Maria Eduard');
    assert.equal(cleanName(undefined), '');
    assert.equal(cleanName('   '), '');
  });
  test('nameSize diminui o título para nomes compridos', () => {
    assert.equal(nameSize('Marta'), '');
    assert.equal(nameSize('Gabriela'), 'is-long');
    assert.equal(nameSize('Maria Eduard'), 'is-xlong');
  });
});

describe('filterRecipes (lista da tela inicial)', () => {
  const recipes = [
    { name: 'Pão de queijo', labels: ['Lanche'], ingredients: ['polvilho'], favorite: true },
    { name: 'brownie', labels: ['Doce', 'Sobremesa'], ingredients: ['chocolate'] },
    { name: 'Açaí', labels: ['doce'], ingredients: ['banana'] },
  ];
  const names = (list) => list.map((r) => r.name);

  test('sem filtro: todas em ordem alfabética', () => {
    assert.deepEqual(names(filterRecipes(recipes)), ['Açaí', 'brownie', 'Pão de queijo']);
  });
  test('filtro por label ignora maiúsculas', () => {
    assert.deepEqual(names(filterRecipes(recipes, { filter: 'DOCE' })), ['Açaí', 'brownie']);
  });
  test('filtro de favoritas', () => {
    assert.deepEqual(names(filterRecipes(recipes, { filter: '__fav' })), ['Pão de queijo']);
  });
  test('busca por nome, label ou ingrediente, sem acento', () => {
    assert.deepEqual(names(filterRecipes(recipes, { query: 'pao' })), ['Pão de queijo']);
    assert.deepEqual(names(filterRecipes(recipes, { query: ' CHOCOLATE ' })), ['brownie']);
    assert.deepEqual(names(filterRecipes(recipes, { query: 'sobremesa' })), ['brownie']);
  });
  test('filtro e busca juntos', () => {
    assert.deepEqual(names(filterRecipes(recipes, { filter: 'doce', query: 'banana' })), ['Açaí']);
  });
  test('não altera a lista original', () => {
    const copy = recipes.map((r) => r.name);
    filterRecipes(recipes);
    assert.deepEqual(recipes.map((r) => r.name), copy);
  });
});
