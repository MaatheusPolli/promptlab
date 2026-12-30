import { escapeHtml } from '../services/uiUtils.js';
import { parseCsv } from '../services/csvParser.js';

export class EditorView {
  constructor() {
    this.container = document.getElementById('view-container');
    this.template = document.getElementById('tpl-editor');
  }

  render() {
    this.container.innerHTML = '';
    const clone = this.template.content.cloneNode(true);
    this.container.appendChild(clone);

    // Initial state
    this.setupParamListeners();
    this.setupVariableDetection();
  }

  setupVariableDetection() {
    const userPrompt = document.getElementById('user-prompt');
    const systemPrompt = document.getElementById('system-prompt');
    
    const detect = () => {
      const text = (systemPrompt.value + ' ' + userPrompt.value);
      const variables = [...new Set(text.match(/{{(.*?)}}/g) || [])];
      this.renderVariableFields(variables.map(v => v.replace(/{{|}}/g, '')));
    };

    userPrompt?.addEventListener('input', detect);
    systemPrompt?.addEventListener('input', detect);
  }

  renderVariableFields(vars) {
    const container = document.getElementById('variables-container');
    const fields = document.getElementById('variables-fields');
    
    // Atualiza também o informativo de mapeamento no painel de Batch
    this.updateBatchMapping(vars);

    if (vars.length === 0) {
      container.classList.add('hidden');
      return;
    }

    container.classList.remove('hidden');
    
    // Preserve existing values if possible
    const currentValues = {};
    fields.querySelectorAll('input').forEach(input => {
      currentValues[input.name] = input.value;
    });

    fields.innerHTML = vars.map(v => {
      const name = escapeHtml(v);
      return `
      <div class="var-field">
        <label title="Variável detectada no prompt">${name}</label>
        <input type="text" name="${name}" value="${escapeHtml(currentValues[v] || '')}" placeholder="Preencher ${name}...">
      </div>
    `;
    }).join('');
  }

  updateBatchMapping(vars) {
    const batchInput = document.getElementById('batch-input');
    if (!batchInput) return;

    const mappingLabel = document.querySelector('.batch-body label');
    if (vars.length > 0) {
      mappingLabel.innerHTML = `Dados (CSV: ${vars.map((v, i) => `<strong>Col ${i+1}: ${escapeHtml(v)}</strong>`).join(', ')})`;
    } else {
      mappingLabel.textContent = 'Dados (CSV)';
    }
  }

  getVariables() {
    const values = {};
    document.querySelectorAll('#variables-fields input').forEach(input => {
      values[input.name] = input.value;
    });
    return values;
  }

  clear() {
    document.getElementById('system-prompt').value = '';
    document.getElementById('user-prompt').value = '';
    document.getElementById('param-temp').value = 0.7;
    document.getElementById('param-topk').value = 10;
    document.getElementById('val-temp').textContent = '0.7';
    document.getElementById('val-topk').textContent = '10';
    document.getElementById('variables-container').classList.add('hidden');
    document.getElementById('variables-fields').innerHTML = '';
    document.getElementById('response-output').innerHTML = `
      <div class="empty-state" style="display: flex; align-items: center; justify-content: center; height: 100%; color: var(--text-dim); flex-direction: column; gap: 1rem;">
          <span class="empty-state-icon">✨</span>
          <p>Aguardando execução...</p>
      </div>
    `;
    this.updateMetrics({
      responseTimeMs: 0,
      inputTokenEstimate: 0,
      outputTokenEstimate: 0,
      consistencyScore: null,
      selfEvalScore: null
    });
    document.getElementById('btn-self-eval').disabled = true;
  }

  showCopyFeedback(btnId) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    const originalText = btn.innerHTML;
    btn.innerHTML = '<span>✅</span> Copiado!';
    btn.classList.add('btn-success');
    setTimeout(() => {
      btn.innerHTML = originalText;
      btn.classList.remove('btn-success');
    }, 2000);
  }

  toggleBatchContainer() {
    const container = document.getElementById('batch-container');
    container.classList.toggle('hidden');
  }

  toggleChainContainer() {
    const container = document.getElementById('chain-container');
    container.classList.toggle('hidden');
    if (!container.classList.contains('hidden') && !document.querySelector('.chain-step')) {
      this.addChainStep();
    }
  }

  addChainStep(value = '') {
    const steps = document.getElementById('chain-steps');
    const index = steps.children.length + 2;
    const wrapper = document.createElement('div');
    wrapper.className = 'chain-step';
    const label = document.createElement('label');
    label.textContent = `Etapa ${index}`;
    const textarea = document.createElement('textarea');
    textarea.className = 'chain-step-prompt';
    textarea.placeholder = 'Ex.: Resuma o resultado anterior: {{output}}';
    textarea.value = value;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn-close chain-remove';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `Remover etapa ${index}`);
    remove.addEventListener('click', () => wrapper.remove());
    wrapper.append(label, textarea, remove);
    steps.appendChild(wrapper);
  }

  getChainSteps() {
    return [...document.querySelectorAll('.chain-step-prompt')]
      .map(input => input.value.trim())
      .filter(Boolean);
  }

  getBatchData() {
    const input = document.getElementById('batch-input').value.trim();
    if (!input) return [];
    
    // Detectar variáveis no prompt para decidir como dar parse
    const userPrompt = document.getElementById('user-prompt').value;
    const systemPrompt = document.getElementById('system-prompt').value;
    const text = (systemPrompt + ' ' + userPrompt);
    const varNames = [...new Set(text.match(/{{(.*?)}}/g) || [])];

    const rows = parseCsv(input);

    // Se houver apenas 1 variável e o input estiver em uma linha com vírgulas
    if (varNames.length === 1 && rows.length === 1) {
      return rows[0].filter(v => v !== '').map(v => [v]);
    }

    // Caso padrão: cada linha é um registro, colunas separadas por vírgula
    return rows.filter(row => row[0] !== '');
  }

  renderDocuments(documents) {
    const list = document.getElementById('rag-list');
    if (!list) return;
    list.innerHTML = documents.map(({ name, chunks }) => `
      <li><span>${escapeHtml(name)} (${chunks} trecho(s))</span>
      <button type="button" class="btn-close doc-remove" data-name="${escapeHtml(name)}" aria-label="Remover ${escapeHtml(name)}">×</button></li>
    `).join('');
  }

  hideBatchProgress() {
    const progress = document.getElementById('batch-progress');
    if (progress) progress.classList.add('hidden');
  }

  updateBatchProgress(current, total) {
    const progress = document.getElementById('batch-progress');
    const curSpan = document.getElementById('batch-current');
    const totSpan = document.getElementById('batch-total');
    
    progress.classList.remove('hidden');
    curSpan.textContent = current;
    totSpan.textContent = total;
  }

  setupParamListeners() {
    const tempInput = document.getElementById('param-temp');
    const topkInput = document.getElementById('param-topk');
    const tempVal = document.getElementById('val-temp');
    const topkVal = document.getElementById('val-topk');

    tempInput?.addEventListener('input', (e) => {
      tempVal.textContent = e.target.value;
    });

    topkInput?.addEventListener('input', (e) => {
      topkVal.textContent = e.target.value;
    });
  }

  getEditorData() {
    return {
      systemPrompt: document.getElementById('system-prompt').value,
      userPrompt: document.getElementById('user-prompt').value,
      temperature: parseFloat(document.getElementById('param-temp').value),
      topK: parseInt(document.getElementById('param-topk').value)
    };
  }

  showBatchResults(results, varNames) {
    const output = document.getElementById('response-output');
    
    const tableHeader = `
      <thead>
        <tr>
          ${varNames.map(v => `<th>${escapeHtml(v)}</th>`).join('')}
          <th>Resposta (Resumo)</th>
          <th>Ação</th>
        </tr>
      </thead>
    `;

    const tableRows = results.map((res, index) => `
      <tr>
        ${res.input.map(val => `<td>${escapeHtml(val)}</td>`).join('')}
        <td class="text-truncate">${this.escapeHtml(res.output.substring(0, 50))}...</td>
        <td>
          <button class="btn-small btn-view-detail" data-index="${index}">Ver Full</button>
        </td>
      </tr>
    `).join('');

    output.innerHTML = `
      <div class="batch-results-wrapper">
        <h4>📊 Relatório de Execução em Lote</h4>
        <div class="individual-export-actions">
          <button id="btn-export-batch-csv" class="btn-export"><span>📄</span> Exportar CSV</button>
        </div>
        <div class="table-scroll">
          <table class="batch-table">
            ${tableHeader}
            <tbody>${tableRows}</tbody>
          </table>
        </div>
      </div>
    `;

    // Armazenar resultados para visualização detalhada
    this.lastBatchResults = results;
  }

  showOutput(text) {
    const output = document.getElementById('response-output');
    
    // Escapa todo o texto do modelo antes de montar o HTML. O parser de blocos
    // de código só envolve o conteúdo já escapado (``` não é alterado pelo escape).
    const safe = escapeHtml(text);
    const formatted = safe.replace(/```(\w+)?\n([\s\S]*?)```/g, (match, lang, code) => {
      const language = (lang || 'javascript').replace(/[^\w-]/g, '');
      return `<pre class="line-numbers"><code class="language-${language}">${code.trim()}</code></pre>`;
    });

    output.innerHTML = `
      <div class="response-text">${formatted}</div>
      <div class="individual-export-actions">
        <button id="btn-export-json" class="btn-export"><span>📄</span> Export JSON</button>
        <button id="btn-export-md" class="btn-export"><span>📝</span> Export Markdown</button>
        <button id="btn-export-js" class="btn-export">Export JS</button>
        <button id="btn-export-python" class="btn-export">Export Python</button>
      </div>
    `;
    
    // Trigger Prism highlight
    if (window.Prism) {
      window.Prism.highlightAllUnder(output);
    }

    document.getElementById('btn-self-eval').disabled = false;
  }

  escapeHtml(unsafe) {
    return escapeHtml(unsafe);
  }

  showLoading(isLoading) {
    const indicator = document.getElementById('loading-indicator');
    if (isLoading) {
      indicator.classList.remove('hidden');
    } else {
      indicator.classList.add('hidden');
    }
  }

  updateMetrics(metrics) {
    const timeEl = document.getElementById('m-time');
    const tokensEl = document.getElementById('m-tokens');
    const consistencyEl = document.getElementById('m-consistency');
    const evalEl = document.getElementById('m-eval');

    if (timeEl) timeEl.textContent = metrics.responseTimeMs ? `${metrics.responseTimeMs}ms` : '-';
    if (tokensEl) tokensEl.textContent = (metrics.inputTokenEstimate + metrics.outputTokenEstimate) ? `${metrics.inputTokenEstimate + metrics.outputTokenEstimate}` : '-';
    if (consistencyEl) consistencyEl.textContent = metrics.consistencyScore ? `${metrics.consistencyScore}%` : '-';
    if (evalEl) evalEl.textContent = metrics.selfEvalScore ? `${metrics.selfEvalScore}/10` : '-';
  }

  showError(msg) {
    const output = document.getElementById('response-output');
    output.innerHTML = `<div class="error-msg" style="color: var(--danger-color)">${escapeHtml(msg)}</div>`;
  }
}
