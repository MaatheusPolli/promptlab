import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyVariables } from '../../services/templateService.js';

test('applyVariables aceita espaços, caracteres especiais e valores com $', () => {
  assert.equal(applyVariables('{{ a }} {{b(1)}} {{c}}', { a: '$&', 'b(1)': 'x' }), '$& x {{c}}');
});
