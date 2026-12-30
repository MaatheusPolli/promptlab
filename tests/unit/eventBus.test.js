import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../../services/eventBus.js';

test('on/emit entregam os dados e a função retornada cancela a inscrição', () => {
  const bus = new EventBus();
  const got = [];
  const off = bus.on('e', v => got.push(v));
  bus.emit('e', 1);
  off();
  bus.emit('e', 2);
  bus.emit('sem-ouvintes');
  assert.deepEqual(got, [1]);
});
