import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { AIService } from '../../services/aiService.js';

// Mock da API LanguageModel do Chrome (sem navegador).
let created;
const installLM = (overrides = {}) => {
  created = [];
  globalThis.LanguageModel = {
    availability: async () => 'available',
    capabilities: async () => ({ defaultTemperature: 1, defaultTopK: 3 }),
    create: async (opts) => {
      created.push(opts);
      return {
        prompt: async (text) => `echo:${text}`,
        destroy: () => {}
      };
    },
    ...overrides
  };
};

beforeEach(() => {
  globalThis.window = { chrome: {}, isSecureContext: true };
  installLM();
});

afterEach(() => {
  delete globalThis.LanguageModel;
  delete globalThis.window;
});

test('getLanguageModel prefere o global LanguageModel', () => {
  assert.equal(new AIService().getLanguageModel(), globalThis.LanguageModel);
});

test('getLanguageModel usa window.ai.languageModel como fallback', () => {
  delete globalThis.LanguageModel;
  const legacy = { create: async () => ({}) };
  globalThis.window.ai = { languageModel: legacy };
  assert.equal(new AIService().getLanguageModel(), legacy);
});

test('checkRequirements retorna null quando o modelo está disponível', async () => {
  assert.equal(await new AIService().checkRequirements(), null);
});

test('checkRequirements reporta modelo baixável e indisponível', async () => {
  installLM({ availability: async () => 'downloadable' });
  const errs = await new AIService().checkRequirements();
  assert.ok(errs.some(e => /baixado/.test(e)));

  installLM({ availability: async () => 'unavailable' });
  const errs2 = await new AIService().checkRequirements();
  assert.ok(errs2.some(e => /não suporta/.test(e)));
});

test('checkRequirements bloqueia quando a API não existe', async () => {
  delete globalThis.LanguageModel;
  const errs = await new AIService().checkRequirements();
  assert.ok(errs.some(e => /bloqueado/.test(e)));
});

test('runPrompt executa o prompt e devolve a saída', async () => {
  const { output, responseTimeMs } = await new AIService().runPrompt({
    systemPrompt: 'sys', userPrompt: 'oi', temperature: 0.5, topK: 4
  });
  assert.equal(output, 'echo:oi');
  assert.equal(typeof responseTimeMs, 'number');
  assert.equal(created[0].temperature, 0.5);
  assert.equal(created[0].topK, 4);
});

test('runPrompt devolve mensagem de fallback após esgotar as tentativas', async () => {
  installLM({ create: async () => { throw new Error('falhou'); } });
  const r = await new AIService().runPrompt({ systemPrompt: '', userPrompt: 'x', temperature: 1, topK: 1 });
  assert.match(r.output, /Não foi possível/);
  assert.equal(r.error, 'falhou');
});

test('getDefaults usa capabilities() quando disponível', async () => {
  const d = await new AIService().getDefaults();
  assert.equal(d.defaultTopK, 3);
});

test('runPrompt envia o system prompt como initialPrompts na API atual', async () => {
  await new AIService().runPrompt({ systemPrompt: 'sys', userPrompt: 'oi', temperature: 1, topK: 1 });
  assert.deepEqual(created[0].initialPrompts, [{ role: 'system', content: 'sys' }]);
  assert.equal('systemPrompt' in created[0], false);
});

test('runPrompt mantém systemPrompt na API antiga e omite quando vazio', async () => {
  const lm = globalThis.LanguageModel;
  delete globalThis.LanguageModel;
  globalThis.window.ai = { languageModel: lm };
  await new AIService().runPrompt({ systemPrompt: 'sys', userPrompt: 'oi', temperature: 1, topK: 1 });
  assert.equal(created[0].systemPrompt, 'sys');
  await new AIService().runPrompt({ systemPrompt: '', userPrompt: 'oi', temperature: 1, topK: 1 });
  assert.equal('systemPrompt' in created[1], false);
});
