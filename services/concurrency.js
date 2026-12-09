/**
 * Executa fn para cada item com no máximo `limit` tarefas simultâneas.
 * Preserva a ordem dos resultados. Para de iniciar novas tarefas
 * quando `shouldStop()` retorna true (cancelamento).
 * @template T, R
 * @param {T[]} items
 * @param {number} limit
 * @param {(item: T, index: number) => Promise<R>} fn
 * @param {{ shouldStop?: () => boolean, onProgress?: (done: number, total: number) => void }} [options]
 * @returns {Promise<Array<R | undefined>>}
 */
export async function runWithConcurrency(items, limit, fn, options = {}) {
  const { shouldStop = () => false, onProgress = () => {} } = options;
  const results = new Array(items.length);
  let next = 0;
  let done = 0;

  const worker = async () => {
    while (next < items.length && !shouldStop()) {
      const index = next++;
      results[index] = await fn(items[index], index);
      done++;
      onProgress(done, items.length);
    }
  };

  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker);
  await Promise.all(workers);
  return results;
}
