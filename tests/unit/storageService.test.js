import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { StorageService } from '../../services/storageService.js';
import { installFakeIndexedDB } from './helpers/fakeIndexedDB.js';

beforeEach(installFakeIndexedDB);
afterEach(() => { delete globalThis.indexedDB; delete globalThis.IDBKeyRange; });

test('salva, atualiza preservando createdAt e remove prompts', async () => {
  const storage = new StorageService();
  await storage.savePrompt({ id: 'p', title: 't' });
  const [saved] = await storage.getPrompts();
  await storage.savePrompt({ ...saved, favorite: true, collection: 'C' });
  const [updated] = await storage.getPrompts();
  assert.equal(updated.createdAt, saved.createdAt);
  assert.equal(updated.collection, 'C');
  await storage.deletePrompt('p');
  assert.deepEqual(await storage.getPrompts(), []);
});

test('salva execuções, atualiza métricas e respeita o limite', async () => {
  const storage = new StorageService();
  const id = await storage.saveRun({ promptId: 'p', metrics: { responseTimeMs: 1 } });
  await storage.saveRun({ promptId: null, metrics: {} });
  await storage.updateRunMetrics(id, { selfEvalScore: 8 });
  const [run] = await storage.getRunsByPromptId('p');
  assert.deepEqual(run.metrics, { responseTimeMs: 1, selfEvalScore: 8 });
  assert.equal((await storage.getLastRuns(1)).length, 1);
  await assert.rejects(storage.updateRunMetrics('nao-existe', {}), /não encontrada/);
});

test('salva e lista testes A/B', async () => {
  const storage = new StorageService();
  await storage.saveABTest({ configA: {} });
  assert.equal((await storage.getABTests()).length, 1);
});
