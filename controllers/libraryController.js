import { uiUtils } from '../services/uiUtils.js';
import { filterPrompts, listCollections } from '../services/libraryOrganizer.js';

export class LibraryController {
  constructor(view, storageService, editorController) {
    this.view = view;
    this.storageService = storageService;
    this.editorController = editorController;
  }

  async init() {
    const prompts = await this.storageService.getPrompts();
    this.view.render(filterPrompts(prompts));
    this.view.renderCollections(listCollections(prompts));
    this.setupEventListeners();
    this.updateTagSuggestions(prompts);
  }

  updateTagSuggestions(prompts) {
    const allTags = prompts.flatMap(p => p.tags || []);
    const uniqueTags = [...new Set(allTags)].sort();
    this.view.renderSuggestions(uniqueTags);
  }

  setupEventListeners() {
    document.getElementById('lib-search')?.addEventListener('input', () => this.handleSearch());
    document.getElementById('lib-collection')?.addEventListener('change', () => this.handleSearch());
    document.getElementById('lib-favorites')?.addEventListener('change', () => this.handleSearch());
    
    // Delegate clicks for dynamic buttons
    document.getElementById('lib-list')?.addEventListener('click', (e) => {
      const target = e.target;
      const id = target.getAttribute('data-id');
      
      if (target.classList.contains('btn-load')) {
        this.handleLoadPrompt(id);
      } else if (target.classList.contains('btn-delete')) {
        this.handleDeletePrompt(id);
      } else if (target.classList.contains('btn-favorite')) {
        this.updatePrompt(id, p => ({ ...p, favorite: !p.favorite }));
      } else if (target.classList.contains('btn-collection')) {
        this.handleMovePrompt(id);
      }
    });
  }

  async handleSearch() {
    const allPrompts = await this.storageService.getPrompts();
    this.view.renderPrompts(filterPrompts(allPrompts, this.view.getFilters()));
  }

  async updatePrompt(id, change) {
    const prompts = await this.storageService.getPrompts();
    const current = prompts.find(p => p.id === id);
    if (!current) return;
    await this.storageService.savePrompt(change(current));
    const updated = await this.storageService.getPrompts();
    this.view.renderCollections(listCollections(updated));
    this.view.renderPrompts(filterPrompts(updated, this.view.getFilters()));
  }

  async handleMovePrompt(id) {
    const current = (await this.storageService.getPrompts()).find(p => p.id === id);
    if (!current) return;
    const answers = await uiUtils.ask('Mover para coleção', [
      { name: 'collection', label: 'Coleção (vazio para remover)', value: current.collection }
    ]);
    if (answers) await this.updatePrompt(id, p => ({ ...p, collection: answers.collection }));
  }

  async handleLoadPrompt(id) {
    const prompts = await this.storageService.getPrompts();
    const prompt = prompts.find(p => p.id === id);
    if (!prompt) return;

    // Switch to editor view first
    document.getElementById('nav-single').click();
    
    // Fill editor (wait for render)
    setTimeout(() => {
      document.getElementById('system-prompt').value = prompt.systemPrompt || '';
      document.getElementById('user-prompt').value = prompt.userPrompt || '';
      document.getElementById('param-temp').value = prompt.parameters.temperature;
      document.getElementById('param-topk').value = prompt.parameters.topK;
      
      // Trigger input events to update displays
      document.getElementById('param-temp').dispatchEvent(new Event('input'));
      document.getElementById('param-topk').dispatchEvent(new Event('input'));
      document.getElementById('user-prompt').dispatchEvent(new Event('input'));
    }, 50);
  }

  async handleDeletePrompt(id) {
    const confirmed = await uiUtils.confirm(
      'Excluir Prompt',
      'Tem certeza que deseja remover este prompt da sua biblioteca? Esta ação é irreversível.'
    );

    if (!confirmed) return;
    
    try {
      await this.storageService.deletePrompt(id);
      this.init(); // re-render
    } catch (error) {
      await uiUtils.notify('Biblioteca', `Erro ao deletar: ${error.message}`);
    }
  }
}
