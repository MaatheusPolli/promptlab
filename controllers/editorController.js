import { uiUtils, escapeHtml, toCsv } from '../services/uiUtils.js';
import { runWithConcurrency } from '../services/concurrency.js';
import { applyVariables } from '../services/templateService.js';

// Quantidade de execuções simultâneas no lote (Gemini Nano roda poucas sessões em paralelo).
const BATCH_CONCURRENCY = 2;

export class EditorController {
  constructor(view, aiService, metricsService, selfEvalService, storageService, metricsView, codeExportService, ragService) {
    this.view = view;
    this.aiService = aiService;
    this.metricsService = metricsService;
    this.selfEvalService = selfEvalService;
    this.storageService = storageService;
    this.metricsView = metricsView;
    this.codeExportService = codeExportService;
    this.ragService = ragService;
    this.globalListenersBound = false;
    
    this.currentOutput = null;
    this.currentMetrics = {
      responseTimeMs: 0,
      inputTokenEstimate: 0,
      outputTokenEstimate: 0,
      consistencyScore: null,
      selfEvalScore: null
    };
  }

  init() {
    this.view.render();
    this.view.renderDocuments(this.ragService.listDocuments());
    this.setupEventListeners();
    this.refreshChart();
  }

  async refreshChart() {
    const runs = await this.storageService.getLastRuns();
    this.metricsView.init('metrics-chart');
    this.metricsView.draw(runs);
  }

  /** Aplica variáveis e acrescenta o contexto dos documentos (RAG) ao system prompt. */
  buildPrompt(data, variables) {
    const userPrompt = applyVariables(data.userPrompt, variables);
    const systemPrompt = this.ragService.augment(applyVariables(data.systemPrompt, variables), userPrompt);
    return { ...data, systemPrompt, userPrompt };
  }

  async handleDocuments(input) {
    const errors = [];
    for (const file of input.files) {
      try {
        this.ragService.addDocument(file.name, await file.text());
      } catch (error) {
        errors.push(error.message);
      }
    }
    input.value = '';
    this.view.renderDocuments(this.ragService.listDocuments());
    if (errors.length) await uiUtils.notify('Documentos', errors.join(' '));
  }

  setupEventListeners() {
    const container = document.getElementById('view-container');
    
    // Static delegates or direct listeners
    document.getElementById('btn-run')?.addEventListener('click', () => this.handleRun());
    document.getElementById('btn-consistency')?.addEventListener('click', () => this.handleConsistencyTest());
    document.getElementById('btn-batch')?.addEventListener('click', () => this.view.toggleBatchContainer());
    document.getElementById('btn-chain')?.addEventListener('click', () => this.view.toggleChainContainer());
    
    document.getElementById('rag-files')?.addEventListener('change', (e) => this.handleDocuments(e.target));
    document.getElementById('btn-self-eval')?.addEventListener('click', () => this.handleSelfEval());
    document.getElementById('save-prompt')?.addEventListener('click', () => this.handleSavePrompt());
    document.getElementById('clear-editor')?.addEventListener('click', () => this.handleClearEditor());
    document.getElementById('copy-response')?.addEventListener('click', () => this.handleCopyResponse());

    // O container e a janela sobrevivem à troca de abas: registrar uma única vez.
    if (this.globalListenersBound) return;
    this.globalListenersBound = true;

    // Add event listener for container elements (using delegation)
    container.addEventListener('click', (e) => {
      if (e.target.id === 'btn-batch-run') this.handleBatchRun();
      if (e.target.id === 'btn-close-batch') this.view.toggleBatchContainer();
      if (e.target.id === 'btn-close-chain') this.view.toggleChainContainer();
      if (e.target.id === 'btn-add-chain-step') this.view.addChainStep();
      if (e.target.id === 'btn-run-chain') this.handleChainRun();
      if (e.target.id === 'btn-export-json') this.handleExport('json');
      if (e.target.id === 'btn-export-md') this.handleExport('markdown');
      if (e.target.id === 'btn-export-js') this.handleCodeExport('javascript');
      if (e.target.id === 'btn-export-python') this.handleCodeExport('python');
      if (e.target.id === 'btn-export-batch-csv') this.handleExportBatchCsv();
      
      if (e.target.classList.contains('doc-remove')) {
        this.ragService.removeDocument(e.target.dataset.name);
        this.view.renderDocuments(this.ragService.listDocuments());
      }

      // Botão Ver Full na tabela de lote
      if (e.target.classList.contains('btn-view-detail')) {
        this.showBatchDetail(e.target.dataset.index);
      }
    });

    // Shortcuts
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        const runBtn = document.getElementById('btn-run');
        if (runBtn && !runBtn.disabled) {
          this.handleRun();
        }
      }
    });
  }

  showBatchDetail(index) {
    const result = this.view.lastBatchResults[index];
    this.currentOutput = result.output;
    // A auto-avaliação deve pontuar a execução desta linha, não a anterior.
    this.currentRunId = result.runId ?? null;
    this.view.showOutput(result.output);
  }

  /** Para fluxos em que a mensagem de fallback não pode ser tratada como resposta. */
  async runOrThrow(request) {
    const { output, error } = await this.aiService.runPrompt(request);
    if (error) throw new Error(error);
    return output;
  }

  async handleClearEditor() {
    const confirmed = await uiUtils.confirm(
      'Limpar Editor', 
      'Tem certeza que deseja limpar todos os campos do prompt? Esta ação não pode ser desfeita.'
    );
    
    if (confirmed) {
      this.view.clear();
      this.currentOutput = null;
    }
  }

  async handleCopyResponse() {
    if (!this.currentOutput) return;
    try {
      await navigator.clipboard.writeText(this.currentOutput);
      this.view.showCopyFeedback('copy-response');
    } catch (err) {
      console.error('Falha ao copiar:', err);
    }
  }

  async handleBatchRun() {
    // Segundo clique durante a execução cancela o lote (itens já em andamento terminam).
    if (this.batchRunning) {
      this.batchCancelRequested = true;
      return;
    }

    const batchInput = document.getElementById('batch-input');
    const batchData = this.view.getBatchData();
    
    // Validação
    if (batchData.length === 0) {
      batchInput.classList.add('input-error');
      batchInput.placeholder = "⚠️ Por favor, insira dados para o lote (ex: valor1, valor2)";
      setTimeout(() => batchInput.classList.remove('input-error'), 2000);
      return;
    }

    const data = this.view.getEditorData();
    const btn = document.getElementById('btn-batch-run');
    
    // Get variable names from current template
    const text = (data.systemPrompt + ' ' + data.userPrompt);
    const varNames = [...new Set(text.match(/{{(.*?)}}/g) || [])].map(v => v.replace(/{{|}}/g, ''));

    if (varNames.length === 0) {
      await uiUtils.notify('Lote', 'Nenhuma variável {{}} encontrada no prompt para preencher com os dados do lote.');
      return;
    }

    const originalBtnText = btn.textContent;
    this.batchRunning = true;
    this.batchCancelRequested = false;
    btn.classList.add('loading');
    btn.textContent = '⏹ Cancelar lote';
    this.view.showLoading(true);
    this.view.updateBatchProgress(0, batchData.length);

    // Processa uma linha do lote: substitui as variáveis e executa o prompt.
    const processRow = async (row) => {
      // Mapeamento dinâmico: Coluna 1 vai para a primeira variável, Coluna 2 para a segunda, etc.
      // Fallback para a primeira coluna se houver apenas uma.
      const variables = Object.fromEntries(varNames.map((name, idx) => [name, (row.length === 1 ? row[0] : row[idx]) ?? '']));
      const request = this.buildPrompt(data, variables);
      const { systemPrompt: processedSystem, userPrompt: processedUser } = request;

      try {
        const { output, responseTimeMs, error } = await this.aiService.runPrompt(request);

        const metrics = {
          responseTimeMs,
          inputTokenEstimate: this.metricsService.estimateTokens(processedSystem + processedUser),
          outputTokenEstimate: this.metricsService.estimateTokens(output)
        };

        // Save each run
        const runId = await this.storageService.saveRun({
          promptId: null, promptText: processedUser, inputText: processedUser,
          systemText: processedSystem, failed: Boolean(error), output, metrics
        });

        return { input: row, output, runId, status: error ? 'erro' : 'ok', ...metrics };
      } catch (itemError) {
        console.error('Erro no item do lote:', itemError);
        return { input: row, output: `❌ Erro: ${itemError.message}`, status: 'erro', responseTimeMs: 0, inputTokenEstimate: 0, outputTokenEstimate: 0 };
      }
    };

    try {
      const processed = await runWithConcurrency(batchData, BATCH_CONCURRENCY, processRow, {
        shouldStop: () => this.batchCancelRequested,
        onProgress: (done, total) => this.view.updateBatchProgress(done, total)
      });

      // Itens que não chegaram a iniciar (cancelamento) ficam como "cancelado".
      const results = processed.map((res, i) => res ?? {
        input: batchData[i],
        output: '— cancelado pelo usuário —',
        status: 'cancelado',
        responseTimeMs: 0,
        inputTokenEstimate: 0,
        outputTokenEstimate: 0
      });

      this.lastBatchVarNames = varNames;
      // Renderiza a tabela de resultados completa
      this.view.showBatchResults(results, varNames);
      this.refreshChart();
    } catch (error) {
      this.view.showError(`Erro crítico no lote: ${error.message}`);
    } finally {
      this.batchRunning = false;
      this.batchCancelRequested = false;
      this.view.showLoading(false);
      this.view.hideBatchProgress();
      btn.classList.remove('loading');
      btn.textContent = originalBtnText;
      btn.disabled = false;
    }
  }

  handleExportBatchCsv() {
    const results = this.view.lastBatchResults;
    if (!results || results.length === 0) return;

    const varNames = this.lastBatchVarNames || [];
    const headers = [...varNames, 'resposta', 'status', 'latencia_ms', 'tokens_entrada', 'tokens_saida'];
    const rows = results.map(res => [
      ...varNames.map((_, idx) => res.input[idx] ?? ''),
      res.output,
      res.status ?? '',
      res.responseTimeMs ?? 0,
      res.inputTokenEstimate ?? 0,
      res.outputTokenEstimate ?? 0
    ]);

    // BOM UTF-8 para o Excel abrir acentos corretamente
    const blob = new Blob(['﻿' + toCsv(headers, rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `promptlab-lote-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  handleExport(format) {
    if (!this.currentOutput) return;

    const data = this.view.getEditorData();
    const exportData = {
      title: "PromptLab Export",
      systemPrompt: data.systemPrompt,
      userPrompt: data.userPrompt,
      output: this.currentOutput,
      metrics: this.currentMetrics,
      timestamp: new Date().toISOString()
    };

    let blob, filename;

    if (format === 'json') {
      blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      filename = `prompt-export-${Date.now()}.json`;
    } else {
      const content = `# PromptLab Export\n\n## System Prompt\n${data.systemPrompt}\n\n## User Prompt\n${data.userPrompt}\n\n## Output\n${this.currentOutput}\n\n--- \n*Generated via Gemini Nano*`;
      blob = new Blob([content], { type: 'text/markdown' });
      filename = `prompt-export-${Date.now()}.md`;
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  handleCodeExport(language) {
    const data = this.view.getEditorData();
    if (!data.userPrompt) return;
    const content = language === 'javascript'
      ? this.codeExportService.generateJavaScript(data)
      : this.codeExportService.generatePython(data);
    const extension = language === 'javascript' ? 'js' : 'py';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `promptlab-${Date.now()}.${extension}`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async handleChainRun() {
    const data = this.view.getEditorData();
    const steps = this.view.getChainSteps();
    if (!data.userPrompt || steps.length === 0) return;

    const button = document.getElementById('btn-run-chain');
    button?.classList.add('loading');
    this.view.showLoading(true);
    try {
      const variables = this.view.getVariables();
      let request = this.buildPrompt(data, variables);
      let output = await this.runOrThrow(request);

      for (const step of steps) {
        request = this.buildPrompt({ ...data, userPrompt: step }, { ...variables, output });
        output = await this.runOrThrow(request);
      }

      this.currentOutput = output;
      this.currentMetrics = {
        responseTimeMs: 0,
        inputTokenEstimate: 0,
        outputTokenEstimate: this.metricsService.estimateTokens(output),
        consistencyScore: null,
        selfEvalScore: null
      };
      this.view.showOutput(output);
      this.view.updateMetrics(this.currentMetrics);
      this.currentRunId = await this.storageService.saveRun({
        promptId: null, promptText: data.userPrompt, inputText: request.userPrompt,
        systemText: request.systemPrompt, output, metrics: this.currentMetrics
      });
      this.refreshChart();
    } catch (error) {
      this.view.showError(`Erro na cadeia: ${error.message}`);
    } finally {
      this.view.showLoading(false);
      button?.classList.remove('loading');
    }
  }

  async handleRun() {
    const data = this.view.getEditorData();
    if (!data.userPrompt) return;

    const btn = document.getElementById('btn-run');
    btn?.classList.add('loading');
    this.view.showLoading(true);

    try {
      const request = this.buildPrompt(data, this.view.getVariables());
      const { output, responseTimeMs, error } = await this.aiService.runPrompt(request);
      
      this.currentOutput = output;
      this.currentMetrics = {
        responseTimeMs,
        inputTokenEstimate: this.metricsService.estimateTokens(data.systemPrompt + data.userPrompt),
        outputTokenEstimate: this.metricsService.estimateTokens(output),
        consistencyScore: null,
        selfEvalScore: null
      };

      this.view.showOutput(output);
      this.view.updateMetrics(this.currentMetrics);
      
      // Auto-save run to history
      this.currentRunId = await this.storageService.saveRun({
        promptId: null, // to be updated if saved
        promptText: data.userPrompt,
        inputText: request.userPrompt,
        systemText: request.systemPrompt,
        failed: Boolean(error),
        output,
        metrics: this.currentMetrics
      });

      // Refresh Chart
      this.refreshChart();

    } catch (error) {
      this.view.showError(`Erro: ${error.message}`);
    } finally {
      this.view.showLoading(false);
      btn?.classList.remove('loading');
    }
  }

  async handleConsistencyTest() {
    const data = this.view.getEditorData();
    if (!data.userPrompt) return;

    const confirmed = await uiUtils.confirm(
      'Teste de Estabilidade',
      'Este teste executará o mesmo prompt 3 vezes para medir a variação. Isso pode levar alguns segundos. Deseja continuar?'
    );

    if (!confirmed) return;

    const btn = document.getElementById('btn-consistency');
    btn?.classList.add('loading');
    this.view.showLoading(true);

    try {
      const outputs = [];
      const request = this.buildPrompt(data, this.view.getVariables());
      for (let i = 0; i < 3; i++) {
        outputs.push(await this.runOrThrow(request));
      }

      const score = this.metricsService.computeConsistencyScore(outputs);
      this.currentMetrics.consistencyScore = score;
      // Copiar/exportar/avaliar passam a valer para a resposta exibida, que não vai ao histórico.
      this.currentOutput = outputs[outputs.length - 1];
      this.currentRunId = null;
      this.view.showOutput(outputs[outputs.length - 1]);
      this.view.updateMetrics(this.currentMetrics);
    } catch (error) {
      this.view.showError(`Erro no teste de consistência: ${error.message}`);
    } finally {
      this.view.showLoading(false);
      btn?.classList.remove('loading');
    }
  }

  async handleSelfEval() {
    if (!this.currentOutput) return;

    const data = this.view.getEditorData();
    const btn = document.getElementById('btn-self-eval');
    
    btn?.classList.add('loading');
    this.view.showLoading(true);

    // Resetar a métrica visualmente para indicar que uma nova análise começou
    this.currentMetrics.selfEvalScore = null;
    this.view.updateMetrics(this.currentMetrics);

    // Pequena pausa para a API do Chrome respirar entre chamadas consecutivas
    await new Promise(r => setTimeout(r, 500));

    try {
      const { score, reasoning } = await this.selfEvalService.selfEvaluate(data.userPrompt, this.currentOutput);
      this.currentMetrics.selfEvalScore = score;
      this.view.updateMetrics(this.currentMetrics);
      if (this.currentRunId) {
        await this.storageService.updateRunMetrics(this.currentRunId, { selfEvalScore: score });
        this.refreshChart();
      }
      
      // Injetar resultado visualmente em vez de alert
      const outputArea = document.getElementById('response-output');
      const evalHtml = `
        <div class="eval-result">
          <div style="margin-bottom: 0.5rem; font-weight: bold; color: var(--accent-color);">⭐ Auto-Avaliação da IA</div>
          <div>
            <span class="eval-score-badge">${score}/10</span>
            <span class="eval-reasoning">${escapeHtml(reasoning)}</span>
          </div>
        </div>
      `;
      
      const existingEval = outputArea.querySelector('.eval-result');
      if (existingEval) existingEval.remove();
      outputArea.insertAdjacentHTML('beforeend', evalHtml);

    } catch (error) {
      await uiUtils.notify('Auto-avaliação', `Erro na auto-avaliação: ${error.message}`);
    } finally {
      this.view.showLoading(false);
      btn?.classList.remove('loading');
    }
  }

  async handleSavePrompt() {
    const data = this.view.getEditorData();
    if (!data.userPrompt) return;

    const answers = await uiUtils.ask('Salvar na biblioteca', [
      { name: 'title', label: 'Título' },
      { name: 'tags', label: 'Tags (separadas por vírgula)' },
      { name: 'collection', label: 'Coleção (opcional)' }
    ]);
    if (!answers?.title) return;

    const { title, collection } = answers;
    const tags = answers.tags.split(',').map(t => t.trim()).filter(Boolean);

    try {
      const promptObj = {
        id: crypto.randomUUID(),
        title,
        systemPrompt: data.systemPrompt,
        userPrompt: data.userPrompt,
        parameters: {
          temperature: data.temperature,
          topK: data.topK
        },
        tags,
        collection,
        favorite: false,
        runCount: 1,
        bestScore: this.currentMetrics.selfEvalScore
      };

      await this.storageService.savePrompt(promptObj);
      await uiUtils.notify('Biblioteca', 'Prompt salvo na biblioteca!');
    } catch (error) {
      await uiUtils.notify('Biblioteca', `Erro ao salvar: ${error.message}`);
    }
  }
}
