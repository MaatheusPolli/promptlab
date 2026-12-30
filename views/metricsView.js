export class MetricsView {
  constructor() {
    this.canvas = null;
    this.ctx = null;
  }

  init(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = null;
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    
    // Resize to fit container
    const container = this.canvas.parentElement;
    this.canvas.width = container.clientWidth;
    this.canvas.height = container.clientHeight;
  }

  /**
   * Draws a bar chart showing the last 10 runs.
   * @param {Array} runs 
   */
  draw(runs) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    
    ctx.clearRect(0, 0, w, h);
    if (runs.length === 0) return;

    const last10 = runs.slice(-10);
    const hasQualityScores = last10.some(run => Number.isFinite(run.metrics?.selfEvalScore));
    const maxValue = hasQualityScores
      ? 10
      : Math.max(...last10.map(run => run.metrics?.responseTimeMs || 0), 1000);
    const barWidth = (w - 40) / last10.length;
    
    last10.forEach((run, i) => {
      const score = run.metrics?.selfEvalScore;
      const latency = run.metrics?.responseTimeMs || 0;
      let color = '#6366f1'; // default primary

      if (Number.isFinite(score)) {
        if (score >= 7) color = '#22c55e'; // green
        else if (score >= 4) color = '#f59e0b'; // yellow
        else color = '#ef4444'; // red
      } else {
        // Fallback para latência
        if (latency < 500) color = '#22c55e';
        else if (latency < 1500) color = '#f59e0b';
        else color = '#ef4444';
      }

      const value = hasQualityScores ? (score ?? 0) : latency;
      const barHeight = (value / maxValue) * (h - 40);
      const x = 30 + i * barWidth;
      const y = h - 20 - barHeight;

      ctx.fillStyle = color;
      ctx.fillRect(x, y, barWidth - 10, barHeight);

      // Label
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(i + 1, x + (barWidth - 10) / 2, h - 5);
      if (hasQualityScores && score !== null && score !== undefined) {
        ctx.fillText(`${score}/10`, x + (barWidth - 10) / 2, Math.max(10, y - 4));
      }
    });

    // Axis
    ctx.strokeStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(25, 0);
    ctx.lineTo(25, h - 20);
    ctx.lineTo(w, h - 20);
    ctx.stroke();
  }

  /** Cartão do Fine-Tuning Assistant: contagem e download do dataset. */
  renderDatasetPanel() {
    const dashboard = document.querySelector('.metrics-dashboard');
    dashboard?.insertAdjacentHTML('beforeend', `
      <div class="dataset-card">
        <h3>Dataset para fine-tuning</h3>
        <p class="chart-legend">Usa execuções auto-avaliadas, sem repetições. Revise o arquivo: ele pode conter dados pessoais dos seus prompts.</p>
        <div class="dataset-controls">
          <label>Nota mínima <input type="number" id="dataset-min-score" min="1" max="10" value="8"></label>
          <label>Formato <select id="dataset-format">
            <option value="chat">Chat (messages)</option>
            <option value="completion">Prompt/completion</option>
          </select></label>
          <button type="button" id="btn-export-dataset" class="btn-small">Baixar JSONL</button>
        </div>
        <p id="dataset-summary" class="chart-legend" role="status"></p>
      </div>`);
  }

  renderDashboard(runs) {
    const container = document.getElementById('view-container');
    const scoredRuns = runs.filter(run => Number.isFinite(run.metrics?.selfEvalScore));
    const averageScore = scoredRuns.length
      ? (scoredRuns.reduce((sum, run) => sum + run.metrics.selfEvalScore, 0) / scoredRuns.length).toFixed(1)
      : '—';
    const averageLatency = runs.length
      ? Math.round(runs.reduce((sum, run) => sum + (run.metrics?.responseTimeMs || 0), 0) / runs.length)
      : '—';

    container.innerHTML = `
      <section class="metrics-dashboard">
        <div class="dashboard-heading"><h2>Evolução da qualidade</h2><p>Histórico local das últimas ${runs.length} execuções.</p></div>
        <div class="dashboard-summary">
          <div class="dashboard-card"><span>Execuções</span><strong>${runs.length}</strong></div>
          <div class="dashboard-card"><span>Auto-avaliação média</span><strong>${averageScore}${averageScore === '—' ? '' : '/10'}</strong></div>
          <div class="dashboard-card"><span>Latência média</span><strong>${averageLatency}${averageLatency === '—' ? '' : ' ms'}</strong></div>
        </div>
        <div class="quality-chart-card"><h3>Qualidade por execução</h3><canvas id="metrics-chart" aria-label="Gráfico de qualidade por execução"></canvas><p class="chart-legend">A altura mostra a auto-avaliação (0–10); a cor indica verde (≥7), amarelo (4–6) e vermelho (&lt;4). Sem notas, o gráfico mostra latência.</p></div>
      </section>`;
    this.init('metrics-chart');
    this.draw([...runs].reverse());
  }
}
