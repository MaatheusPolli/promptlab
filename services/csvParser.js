/**
 * Parser de CSV (RFC 4180): aspas, vírgula e quebra de linha dentro do campo e BOM.
 * Campos sem aspas têm os espaços das pontas removidos; linhas vazias são ignoradas.
 * @param {string} text
 * @returns {string[][]}
 */
export function parseCsv(text) {
  const source = String(text ?? '').replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let inQuotes = false;

  const endField = () => {
    row.push(quoted ? field : field.trim());
    field = '';
    quoted = false;
  };
  const endRow = () => {
    endField();
    if (row.length > 1 || row[0] !== '') rows.push(row);
    row = [];
  };

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (inQuotes) {
      if (char !== '"') field += char;
      else if (source[i + 1] === '"') field += source[++i];
      else inQuotes = false;
    } else if (char === '"' && !quoted && field.trim() === '') {
      field = '';
      quoted = inQuotes = true;
    } else if (char === ',') {
      endField();
    } else if (char === '\n') {
      endRow();
    } else if (char !== '\r' && !(quoted && char === ' ')) {
      field += char;
    }
  }
  endRow();
  return rows;
}
