import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runWithConcurrency } from '../../services/concurrency.js';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

test('respeita o limite de concorrência', async () => {
  let active = 0, peak = 0;
  await runWithConcurrency([1, 2, 3, 4, 5, 6], 2, async (n) => {
    active++; peak = Math.max(peak, active);
    await sleep(5);
    active--;
    return n;
  });
  assert.equal(peak, 2);
});

test('preserva a ordem dos resultados', async () => {
  const out = await runWithConcurrency([30, 5, 15], 3, async (ms, i) => { await sleep(ms); return i; });
  assert.deepEqual(out, [0, 1, 2]);
});

test('para de iniciar novos itens quando shouldStop vira true', async () => {
  let stop = false;
  const started = [];
  const out = await runWithConcurrency([1, 2, 3, 4, 5], 1, async (n) => {
    started.push(n);
    if (n === 2) stop = true;
    return n;
  }, { shouldStop: () => stop });
  assert.deepEqual(started, [1, 2]);
  assert.equal(out[2], undefined);
});

test('informa o progresso a cada item concluído', async () => {
  const progress = [];
  await runWithConcurrency(['a', 'b', 'c'], 2, async (x) => x, {
    onProgress: (done, total) => progress.push([done, total])
  });
  assert.equal(progress.length, 3);
  assert.deepEqual(progress[progress.length - 1], [3, 3]);
});
