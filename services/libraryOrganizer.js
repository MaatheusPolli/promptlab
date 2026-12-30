/** Busca, coleções e favoritos da biblioteca (funções puras). */
export function filterPrompts(prompts, { term = '', collection = '', favoritesOnly = false } = {}) {
  const needle = term.trim().toLowerCase();
  return prompts
    .filter(p => !favoritesOnly || p.favorite)
    .filter(p => !collection || p.collection === collection)
    .filter(p => !needle || [p.title, p.collection, ...(p.tags || [])]
      .some(value => (value || '').toLowerCase().includes(needle)))
    .sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)));
}

export function listCollections(prompts) {
  return [...new Set(prompts.map(p => p.collection).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
