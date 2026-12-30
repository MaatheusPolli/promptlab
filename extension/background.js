// Clicar no ícone da extensão abre o PromptLab no painel lateral.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
  .catch(error => console.error('PromptLab: painel lateral indisponível.', error));
