// Testes do "Salvar como imagem / PDF": pedaços do ingrediente, nome do arquivo, PDF e paginação.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { qtySegments, slugify, buildPdf, TONE_COLORS } from '../public/lib.js';
import { paginate } from '../public/export.js';

describe('qtySegments', () => {
  test('quantidade com unidade em negrito', () => {
    assert.deepEqual(qtySegments('200g de farinha'), [{ t: '200g', b: true }, { t: ' de farinha' }]);
  });
  test('aplica a porção', () => {
    assert.deepEqual(qtySegments('3 ovos', 2), [{ t: '6', b: true }, { t: ' ovos' }]);
    assert.deepEqual(qtySegments('1 1/2 xícara', 0.5), [{ t: '¾', b: true }, { t: ' xícara' }]);
  });
  test('parênteses ficam discretos, mesmo com número dentro', () => {
    assert.deepEqual(qtySegments('2 xícaras (240ml) de leite', 0.5), [
      { t: '1', b: true }, { t: ' xícara ' }, { t: '(', a: true }, { t: '120ml', b: true, a: true }, { t: ')', a: true }, { t: ' de leite' },
    ]);
  });
  test('modo de preparo: só medidas viram negrito', () => {
    assert.deepEqual(qtySegments('Despeje 100ml de leite e asse por 40 min', 0.5, { steps: true }), [
      { t: 'Despeje ' }, { t: '50ml', b: true }, { t: ' de leite e asse por 40 min' },
    ]);
  });
  test('sem número: um pedaço só', () => {
    assert.deepEqual(qtySegments('sal a gosto'), [{ t: 'sal a gosto' }]);
  });
  test('juntando os pedaços volta o texto (com a porção aplicada)', () => {
    const t = '1 lata (395 g) de leite condensado e 2 colheres (sopa) de manteiga';
    assert.equal(qtySegments(t).map((s) => s.t).join(''), t);
  });
});

describe('slugify (nome do arquivo)', () => {
  test('sem acento, minúsculo e com hífens', () => {
    assert.equal(slugify('Bolo de Cenoura da Vó!'), 'bolo-de-cenoura-da-vo');
    assert.equal(slugify('  Pão   de queijo 🧀 '), 'pao-de-queijo');
  });
  test('nome vazio ou só emoji → "receita"', () => {
    assert.equal(slugify(''), 'receita');
    assert.equal(slugify('🍰'), 'receita');
  });
  test('limita o tamanho', () => assert.ok(slugify('a'.repeat(200)).length <= 60));
});

describe('buildPdf', () => {
  const jpeg = (n) => new Uint8Array([0xFF, 0xD8, ...Array(n).fill(7), 0xFF, 0xD9]);
  const text = (bytes) => Buffer.from(bytes).toString('latin1');

  test('arquivo PDF válido com uma página A4', () => {
    const pdf = text(buildPdf([{ jpeg: jpeg(10), width: 1240, height: 1754 }]));
    assert.ok(pdf.startsWith('%PDF-1.4\n'));
    assert.ok(pdf.endsWith('%%EOF\n'));
    assert.match(pdf, /\/Type \/Pages \/Kids \[3 0 R\] \/Count 1/);
    assert.match(pdf, /\/MediaBox \[0 0 595\.28 842\.03\]/);
    assert.match(pdf, /\/Filter \/DCTDecode \/Length 14 /);
  });

  test('a tabela xref aponta para cada objeto (o leitor de PDF acha tudo)', () => {
    const bytes = buildPdf([{ jpeg: jpeg(5), width: 100, height: 200 }, { jpeg: jpeg(50), width: 100, height: 100 }]);
    const pdf = text(bytes);
    const start = +pdf.match(/startxref\n(\d+)\n%%EOF/)[1];
    assert.ok(pdf.slice(start).startsWith('xref\n0 9\n'));
    const offsets = pdf.slice(start).split('\n').slice(3, 11).map((l) => +l.slice(0, 10));
    offsets.forEach((off, i) => assert.ok(pdf.slice(off).startsWith(`${i + 1} 0 obj`), `objeto ${i + 1}`));
    assert.match(pdf, /\/Count 2/);
    assert.match(pdf, /\/MediaBox \[0 0 595\.28 1190\.56\]/); // página com a proporção da imagem
    assert.match(pdf, /\/MediaBox \[0 0 595\.28 595\.28\]/);
  });

  test('o tamanho do conteúdo de cada página bate com /Length', () => {
    const pdf = text(buildPdf([{ jpeg: jpeg(3), width: 10, height: 10 }]));
    const m = pdf.match(/<< \/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/);
    assert.equal(Buffer.byteLength(m[2], 'latin1'), +m[1]);
  });

  test('os bytes da foto vão intactos', () => {
    const img = jpeg(30);
    const bytes = buildPdf([{ jpeg: img, width: 10, height: 10 }]);
    const at = Buffer.from(bytes).indexOf(Buffer.from(img));
    assert.ok(at > 0);
  });
});

describe('paginate (PDF em páginas A4)', () => {
  const b = (h, keep = false) => ({ h, keep, draw() {} });

  test('tudo cabe numa página', () => {
    const pages = paginate([b(300), b(300), b(300)], 1754, 100, 150);
    assert.equal(pages.length, 1);
    assert.deepEqual(pages[0].map((p) => p.y), [0, 300, 600]);
  });

  test('quebra de página começa na margem de cima', () => {
    const pages = paginate([b(800), b(700), b(400)], 1754, 100, 150);
    assert.equal(pages.length, 2);
    assert.deepEqual(pages[1].map((p) => p.y), [100]);
  });

  test('título nunca fica sozinho no fim da página', () => {
    // 1500 + título(118) cabem até 1604, mas título + primeiro item não → o título vai junto para a próxima
    const pages = paginate([b(1450), b(118, true), b(60)], 1754, 100, 150);
    assert.equal(pages.length, 2);
    assert.equal(pages[0].length, 1);
    assert.deepEqual(pages[1].map((p) => p.b.h), [118, 60]);
  });

  test('bloco maior que a página não cria páginas vazias', () => {
    const pages = paginate([b(2000), b(50)], 1754, 100, 150);
    assert.ok(pages.every((p) => p.length > 0));
  });
});

describe('TONE_COLORS', () => {
  test('são as mesmas cores das labels no CSS', () => {
    const css = readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');
    TONE_COLORS.forEach(([bg, ink], i) => {
      const m = css.match(new RegExp(`\\.tone-${i} \\{ --tone-bg: (#[0-9A-F]{6}); --tone-ink: (#[0-9A-F]{6}); \\}`, 'i'));
      assert.ok(m, `.tone-${i} no CSS`);
      assert.deepEqual([m[1].toUpperCase(), m[2].toUpperCase()], [bg.toUpperCase(), ink.toUpperCase()]);
    });
  });
});
