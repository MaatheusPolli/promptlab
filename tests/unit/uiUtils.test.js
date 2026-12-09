import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, toCsv } from '../../services/uiUtils.js';

test('escapeHtml neutraliza tags e aspas', () => {
  assert.equal(
    escapeHtml(`<img src=x onerror="alert('1')">&`),
    '&lt;img src=x onerror=&quot;alert(&#039;1&#039;)&quot;&gt;&amp;'
  );
});

test('escapeHtml trata null e undefined como texto vazio', () => {
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(42), '42');
});

test('toCsv escapa vírgulas, aspas e quebras de linha', () => {
  const csv = toCsv(['a', 'b'], [['x, y', 'diz "oi"'], ['linha\nnova', 3]]);
  assert.equal(csv, 'a,b\r\n"x, y","diz ""oi"""\r\n"linha\nnova",3');
});
