import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SelfEvalService } from '../../services/selfEvalService.js';

const fakeAI = (impl) => ({ runRawPrompt: impl });

test('selfEvaluate usa o JSON devolvido pelo modelo', async () => {
  const svc = new SelfEvalService(fakeAI(async () => '{"score": 8, "reasoning": "boa"}'));
  const r = await svc.selfEvaluate('prompt', 'resposta');
  assert.equal(r.score, 8);
  assert.match(r.reasoning, /boa/);
});

test('selfEvaluate limita a nota entre 1 e 10', async () => {
  const svc = new SelfEvalService(fakeAI(async () => '{"score": 99, "reasoning": "x"}'));
  assert.equal((await svc.selfEvaluate('p', 'r')).score, 10);
});

test('selfEvaluate interpreta a nota do texto quando não há JSON', async () => {
  const svc = new SelfEvalService(fakeAI(async () => 'Eu daria 7 para essa resposta.'));
  const r = await svc.selfEvaluate('p', 'r');
  assert.equal(r.score, 7);
});

test('selfEvaluate cai na heurística quando o modelo falha', async () => {
  const svc = new SelfEvalService(fakeAI(async () => { throw new Error('quota'); }));
  const r = await svc.selfEvaluate('p', 'uma resposta curta');
  assert.match(r.reasoning, /Limite de Cota/);
  assert.ok(r.score >= 1 && r.score <= 10);
});

test('heuristicFallback pontua respostas longas e com código acima das curtas', () => {
  const svc = new SelfEvalService(null);
  const curta = svc.heuristicFallback('ok', 'teste');
  const longa = svc.heuristicFallback(
    Array.from({ length: 100 }, (_, i) => `palavra${i}`).join(' ') + ' ```código```',
    'teste'
  );
  assert.ok(longa.score > curta.score);
});
