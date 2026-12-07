// Testes dos livros (experimento): cada label vira um livro.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildShelf, FAV_BOOK, LOOSE_BOOK } from '../public/lib.js';

const r = (name, labels = [], favorite = false) => ({ id: name, name, labels, favorite });

describe('buildShelf', () => {
  test('um livro por label, em ordem alfabética, com as receitas em ordem', () => {
    const shelf = buildShelf([r('Pudim', ['Doces']), r('Arroz', ['Almoço']), r('Bolo', ['doces'])]);
    assert.deepEqual(shelf.map((b) => b.name), ['Almoço', 'Doces']);
    assert.deepEqual(shelf[1].recipes.map((x) => x.name), ['Bolo', 'Pudim']);
  });
  test('receita com várias labels aparece em vários livros', () => {
    const shelf = buildShelf([r('Torta', ['Doces', 'Festa'])]);
    assert.deepEqual(shelf.map((b) => b.recipes.length), [1, 1]);
  });
  test('Favoritas no começo e Sem livro no fim', () => {
    const shelf = buildShelf([r('Pão', [], true), r('Sopa', ['Jantar'])]);
    assert.deepEqual(shelf.map((b) => b.key), [FAV_BOOK, 'jantar', LOOSE_BOOK]);
    assert.equal(shelf[0].name, 'Favoritas');
    assert.equal(shelf[2].recipes[0].name, 'Pão');
  });
  test('livros criados à mão aparecem mesmo vazios, sem repetir', () => {
    const shelf = buildShelf([r('Bolo', ['Doces'])], ['Natal', 'doces', '  ']);
    assert.deepEqual(shelf.map((b) => [b.name, b.recipes.length]), [['Doces', 1], ['Natal', 0]]);
  });
  test('estante vazia', () => assert.deepEqual(buildShelf([]), []));
});
