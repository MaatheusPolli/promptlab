/**
 * Utilitários globais de UI para o PromptLab
 */
export const uiUtils = {
  /**
   * Exibe um modal de confirmação customizado em vez do confirm() nativo.
   * @param {string} title Título do modal
   * @param {string} message Mensagem descritiva
   * @returns {Promise<boolean>} Retorna true se confirmado, false se cancelado
   */
  confirm: (title, message) => {
    return new Promise((resolve) => {
      const modal = document.getElementById('custom-modal');
      const titleEl = document.getElementById('modal-title');
      const messageEl = document.getElementById('modal-message');
      const btnConfirm = document.getElementById('modal-confirm');
      const btnCancel = document.getElementById('modal-cancel');

      if (!modal) {
        // Fallback para o nativo se o HTML não estiver pronto
        resolve(window.confirm(message));
        return;
      }

      titleEl.textContent = title;
      messageEl.textContent = message;
      modal.classList.remove('hidden');

      const cleanup = (result) => {
        modal.classList.add('hidden');
        btnConfirm.removeEventListener('click', onConfirm);
        btnCancel.removeEventListener('click', onCancel);
        resolve(result);
      };

      const onConfirm = () => cleanup(true);
      const onCancel = () => cleanup(false);

      btnConfirm.addEventListener('click', onConfirm);
      btnCancel.addEventListener('click', onCancel);
      
      // Fechar ao clicar fora do conteúdo
      modal.addEventListener('click', (e) => {
        if (e.target === modal) cleanup(false);
      }, { once: true });
    });
  }
};

/**
 * Escapa texto para uso seguro em innerHTML e atributos.
 * Aplicar em todo dado vindo do usuário, do CSV ou do modelo.
 * @param {*} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Gera CSV (RFC 4180) a partir de cabeçalhos e linhas.
 * @param {string[]} headers
 * @param {Array<Array<*>>} rows
 * @returns {string}
 */
export function toCsv(headers, rows) {
  const cell = (v) => {
    const s = String(v ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
}
