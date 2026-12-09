import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MetricsService } from '../../services/metricsService.js';

const m = new MetricsService();

test('estimateTokens conta palavras, pontuação e espaços separadamente', () => {
  assert.equal(m.estimateTokens('PromptLab Test'), 3);
  assert.equal(m.estimateTokens('Olá, mundo!'), 6);
  assert.equal(m.estimateTokens(''), 0);
  assert.equal(m.estimateTokens(null), 0);
});

test('computeConsistencyScore: respostas idênticas dão 100 e nulo com menos de 2 saídas', () => {
  assert.equal(m.computeConsistencyScore(['A b c', 'a B c', 'A b c']), 100);
  assert.equal(m.computeConsistencyScore(['só uma']), null);
});

test('computeConsistencyScore: conjuntos disjuntos dão 0', () => {
  assert.equal(m.computeConsistencyScore(['alpha beta', 'gamma delta']), 0);
});

test('computeConsistencyScore: similaridade parcial (Jaccard)', () => {
  // {a,b,c} x {a,b,d}: interseção 2 / união 4 = 0.5
  assert.equal(m.computeConsistencyScore(['a b c', 'a b d']), 50);
});

test('computeDiff marca palavras iguais, adicionadas e removidas', () => {
  const diff = m.computeDiff('ola mundo', 'ola planeta');
  const statuses = diff.map(d => `${d.status}:${d.word}`);
  assert.ok(statuses.includes('same:ola'));
  assert.ok(statuses.includes('added:planeta'));
  assert.ok(statuses.includes('removed:mundo'));
});

test('computeDiff com textos vazios não gera diferenças', () => {
  assert.deepEqual(m.computeDiff('', ''), []);
});
