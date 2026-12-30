/** Fine-Tuning Assistant: monta um dataset JSONL a partir das execuções bem avaliadas. */
import { FALLBACK_MESSAGE } from './aiService.js';

export function buildDataset(runs, { minScore = 8 } = {}) {
  const discarded = { score: 0, invalid: 0, template: 0, duplicate: 0 };
  const seen = new Set();
  const examples = [];

  for (const run of runs) {
    const score = run.metrics?.selfEvalScore;
    const input = (run.inputText ?? run.promptText ?? '').trim();
    const system = (run.systemText ?? '').trim();
    const output = (run.output ?? '').trim();

    if (run.failed || !input || !output || output === FALLBACK_MESSAGE) discarded.invalid++;
    else if (!Number.isFinite(score) || score < minScore) discarded.score++;
    else if (/{{[^{}]*}}/.test(`${system}${input}`)) discarded.template++;
    else {
      const key = JSON.stringify([system, input, output]);
      if (seen.has(key)) discarded.duplicate++;
      else {
        seen.add(key);
        examples.push({ system, input, output });
      }
    }
  }
  return { examples, discarded };
}

/**
 * @param {Array<{system: string, input: string, output: string}>} examples
 * @param {'chat'|'completion'} [format]
 */
export function toJsonl(examples, format = 'chat') {
  return examples.map(({ system, input, output }) => JSON.stringify(format === 'completion'
    ? { prompt: system ? `${system}\n\n${input}` : input, completion: output }
    : {
      messages: [
        ...(system ? [{ role: 'system', content: system }] : []),
        { role: 'user', content: input },
        { role: 'assistant', content: output }
      ]
    })).join('\n');
}
