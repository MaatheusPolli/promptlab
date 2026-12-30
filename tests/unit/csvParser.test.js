import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../../services/csvParser.js';

test('parseCsv separa linhas e colunas, ignorando linhas vazias', () => {
  assert.deepEqual(parseCsv('joão, 25\r\n\r\nmaria, 30\n'), [['joão', '25'], ['maria', '30']]);
});

test('parseCsv respeita aspas, vírgulas, aspas duplicadas e quebra de linha no campo', () => {
  assert.deepEqual(parseCsv('"Silva, João", "disse ""oi""","a\nb"'), [['Silva, João', 'disse "oi"', 'a\nb']]);
});

test('parseCsv remove o BOM e mantém aspas no meio do campo', () => {
  assert.deepEqual(parseCsv('﻿tela 15",ok'), [['tela 15"', 'ok']]);
});

test('parseCsv devolve lista vazia para entrada vazia', () => {
  assert.deepEqual(parseCsv('  \n '), []);
});
