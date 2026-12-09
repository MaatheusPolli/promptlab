import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CodeExportService } from '../../services/codeExportService.js';

const service = new CodeExportService();
const prompt = {
  systemPrompt: 'Você traduz para {{idioma}}.',
  userPrompt: 'Traduza {{texto}}.',
  temperature: 0.4,
  topK: 12
};

test('gera exportação JavaScript para a API Built-in AI com variáveis', () => {
  const code = service.generateJavaScript(prompt);
  assert.match(code, /LanguageModel\.create/);
  assert.match(code, /"idioma": "<idioma>"/);
  assert.match(code, /"texto": "<texto>"/);
  assert.match(code, /temperature: 0.4/);
  assert.match(code, /topK: 12/);
});

test('gera exportação Python para um endpoint local sem credenciais', () => {
  const code = service.generatePython(prompt);
  assert.match(code, /http:\/\/localhost:11434\/api\/chat/);
  assert.match(code, /requests\.post/);
  assert.match(code, /'temperature': 0.4/);
  assert.doesNotMatch(code, /api_key/i);
});
