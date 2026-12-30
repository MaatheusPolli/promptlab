import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDataset, toJsonl } from '../../services/datasetService.js';

const run = (extra = {}, score = 9) => ({
  promptText: 'oi', output: 'olá', metrics: { selfEvalScore: score }, ...extra
});

test('mantém só execuções bem avaliadas e conta os descartes', () => {
  const { examples, discarded } = buildDataset([
    run(),
    run(),
    run({ inputText: 'x' }, 5),
    run({ inputText: 'y' }, null),
    run({ inputText: 'z', failed: true }),
    run({ promptText: 'traduza {{texto}}' }),
    run({ inputText: 'w', output: '  ' })
  ], { minScore: 8 });

  assert.equal(examples.length, 1);
  assert.deepEqual(discarded, { score: 2, invalid: 2, template: 1, duplicate: 1 });
});

test('prefere o texto processado e inclui o system prompt', () => {
  const { examples } = buildDataset([run({ promptText: '{{a}}', inputText: 'valor', systemText: 'seja breve' })]);
  assert.deepEqual(examples[0], { system: 'seja breve', input: 'valor', output: 'olá' });
});

test('toJsonl gera formato chat e prompt/completion', () => {
  const examples = [{ system: 's', input: 'i', output: 'o' }, { system: '', input: 'j', output: 'p' }];
  const chat = toJsonl(examples).split('\n').map(JSON.parse);
  assert.deepEqual(chat[0].messages.map(m => m.role), ['system', 'user', 'assistant']);
  assert.deepEqual(chat[1].messages.map(m => m.role), ['user', 'assistant']);
  const pc = toJsonl(examples, 'completion').split('\n').map(JSON.parse);
  assert.deepEqual(pc, [{ prompt: 's\n\ni', completion: 'o' }, { prompt: 'j', completion: 'p' }]);
});
