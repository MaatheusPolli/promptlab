import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorController } from '../../controllers/editorController.js';
import { uiUtils } from '../../services/uiUtils.js';

const element = () => ({
  textContent: '', disabled: false, placeholder: '',
  classList: { add() {}, remove() {}, contains: () => false },
  querySelector: () => null, insertAdjacentHTML() {}
});
const elements = new Map();
globalThis.document = {
  getElementById: id => elements.get(id) ?? elements.set(id, element()).get(id)
};

function setup({ reply = input => ({ output: `r:${input}`, responseTimeMs: 1 }), batch = [], data = {} } = {}) {
  const calls = { requests: [], saved: [], updated: [], errors: [], results: null };
  const view = {
    getEditorData: () => ({ systemPrompt: '', userPrompt: 'oi', ...data }),
    getVariables: () => ({}),
    getBatchData: () => batch,
    getChainSteps: () => ['resuma {{output}}'],
    showLoading() {}, showOutput() {}, updateMetrics() {}, updateBatchProgress() {}, hideBatchProgress() {},
    showError: message => calls.errors.push(message),
    showBatchResults(results) { calls.results = results; this.lastBatchResults = results; }
  };
  const storage = {
    saveRun: async run => { calls.saved.push(run); return `run-${calls.saved.length}`; },
    updateRunMetrics: async (id, metrics) => { calls.updated.push([id, metrics]); },
    getLastRuns: async () => []
  };
  const ai = { runPrompt: async request => { calls.requests.push(request); return reply(request.userPrompt); } };
  const controller = new EditorController(
    view, ai,
    { estimateTokens: () => 0, computeConsistencyScore: () => 100 },
    { selfEvaluate: async () => ({ score: 9, reasoning: 'ok' }) },
    storage, { init() {}, draw() {} }, {}, { augment: system => system }
  );
  return { controller, calls };
}

test('auto-avaliar uma linha do lote pontua a execução dessa linha', async () => {
  const { controller, calls } = setup({ batch: [['a'], ['b']], data: { userPrompt: 'x {{v}}' } });
  controller.currentRunId = 'execucao-anterior';
  await controller.handleBatchRun();
  controller.showBatchDetail(1);
  await controller.handleSelfEval();
  const id = calls.updated[0][0];
  assert.equal(calls.saved[Number(id.split('-')[1]) - 1].inputText, 'x b');
});

test('coluna vazia no CSV do lote não é preenchida com a primeira coluna', async () => {
  const { controller, calls } = setup({ batch: [['ana', '']], data: { userPrompt: '{{nome}}|{{idade}}' } });
  await controller.handleBatchRun();
  assert.equal(calls.requests[0].userPrompt, 'ana|');
});

test('cadeia para na etapa em que o modelo falha e não grava no histórico', async () => {
  const { controller, calls } = setup({ reply: () => ({ output: 'indisponível', responseTimeMs: 0, error: 'falhou' }) });
  await controller.handleChainRun();
  assert.equal(calls.requests.length, 1);
  assert.equal(calls.saved.length, 0);
  assert.match(calls.errors[0], /falhou/);
});

test('teste de estabilidade não dá nota quando o modelo falha', async () => {
  uiUtils.confirm = async () => true;
  const { controller, calls } = setup({ reply: () => ({ output: 'indisponível', responseTimeMs: 0, error: 'falhou' }) });
  await controller.handleConsistencyTest();
  assert.equal(controller.currentMetrics.consistencyScore, null);
  assert.match(calls.errors[0], /falhou/);
});

test('após o teste de estabilidade, copiar e avaliar usam a resposta exibida', async () => {
  uiUtils.confirm = async () => true;
  const { controller, calls } = setup();
  controller.currentOutput = 'antiga';
  controller.currentRunId = 'execucao-anterior';
  await controller.handleConsistencyTest();
  assert.equal(controller.currentOutput, 'r:oi');
  await controller.handleSelfEval();
  assert.equal(calls.updated.length, 0);
});
