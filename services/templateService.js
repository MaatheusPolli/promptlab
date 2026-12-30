/**
 * Substitui {{variavel}} pelos valores informados. Marcadores sem valor são mantidos.
 * @param {string} template
 * @param {Record<string, string>} variables
 * @returns {string}
 */
export function applyVariables(template, variables) {
  return Object.entries(variables).reduce((result, [key, value]) => {
    const escapedKey = key.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Função de substituição: "$" no valor não é interpretado.
    return result.replace(new RegExp(`{{\\s*${escapedKey}\\s*}}`, 'g'), () => value);
  }, template);
}
