import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterPrompts, listCollections } from '../../services/libraryOrganizer.js';

const prompts = [
  { id: '1', title: 'Tradutor', tags: ['idiomas'], collection: 'Trabalho' },
  { id: '2', title: 'Poema', tags: [], favorite: true, collection: 'Lazer' },
  { id: '3', title: 'Resumo' }
];
const ids = list => list.map(p => p.id);

test('favoritos aparecem primeiro e a lista original não é alterada', () => {
  assert.deepEqual(ids(filterPrompts(prompts)), ['2', '1', '3']);
  assert.equal(prompts[0].id, '1');
});

test('filtra por termo, coleção e favoritos', () => {
  assert.deepEqual(ids(filterPrompts(prompts, { term: 'IDIOMA' })), ['1']);
  assert.deepEqual(ids(filterPrompts(prompts, { term: 'lazer' })), ['2']);
  assert.deepEqual(ids(filterPrompts(prompts, { collection: 'Trabalho' })), ['1']);
  assert.deepEqual(ids(filterPrompts(prompts, { favoritesOnly: true })), ['2']);
});

test('listCollections devolve nomes únicos ordenados', () => {
  assert.deepEqual(listCollections([...prompts, { collection: 'Lazer' }]), ['Lazer', 'Trabalho']);
});
