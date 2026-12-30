import test from 'node:test';
import assert from 'node:assert/strict';
import { uiUtils } from '../../services/uiUtils.js';
import { MetricsView } from '../../views/metricsView.js';
import { LibraryView } from '../../views/libraryView.js';

function fakeElement() {
  const listeners = [];
  return {
    textContent: '', innerHTML: '', children: [],
    classList: { add() {}, remove() {} },
    addEventListener(type, fn, options) { listeners.push({ type, fn, once: options?.once }); },
    removeEventListener(type, fn) {
      const i = listeners.findIndex(l => l.type === type && l.fn === fn);
      if (i >= 0) listeners.splice(i, 1);
    },
    click(target = this) {
      for (const l of [...listeners]) {
        if (l.once) this.removeEventListener(l.type, l.fn);
        l.fn({ target });
      }
    },
    appendChild(child) { this.children.push(child); }
  };
}

test('clicar fora fecha o modal mesmo depois de clicar dentro dele', async () => {
  const elements = {};
  globalThis.document = { getElementById: id => (elements[id] ??= fakeElement()) };
  let result;
  const pending = uiUtils.confirm('t', 'm').then(value => { result = value; });
  elements['custom-modal'].click({}); // clique em um campo do modal
  elements['custom-modal'].click();   // clique no fundo
  await Promise.race([pending, new Promise(resolve => setImmediate(resolve))]);
  assert.equal(result, false);
});

test('gráfico usa a latência para a cor quando a execução não tem nota', () => {
  const view = new MetricsView();
  const colors = [];
  view.canvas = { width: 300, height: 100 };
  view.ctx = new Proxy({ fillRect() { colors.push(this.fillStyle); } }, {
    get: (target, key) => key in target ? target[key] : () => {}
  });
  view.draw([{ metrics: { responseTimeMs: 100 } }]);
  assert.deepEqual(colors, ['#22c55e']);
});

test('cartão da biblioteca mostra a data de criação do prompt', () => {
  const list = fakeElement();
  globalThis.document = {
    getElementById: id => id === 'lib-list' ? list : null,
    createElement: () => fakeElement()
  };
  const createdAt = new Date(2020, 0, 15);
  new LibraryView().renderPrompts([{ id: '1', createdAt }]);
  assert.ok(list.children[0].innerHTML.includes(createdAt.toLocaleDateString()));
});
