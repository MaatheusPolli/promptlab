function buildTemplateValues(prompt) {
  const names = [...new Set((prompt.match(/{{\s*([^{}]+?)\s*}}/g) || [])
    .map(match => match.slice(2, -2).trim())
    .filter(Boolean))];
  return Object.fromEntries(names.map(name => [name, `<${name}>`]));
}

export class CodeExportService {
  generateJavaScript({ systemPrompt, userPrompt, temperature, topK }) {
    const variables = buildTemplateValues(`${systemPrompt}\n${userPrompt}`);
    return `// Chrome Built-in AI (Gemini Nano)\nconst variables = ${JSON.stringify(variables, null, 2)};\nconst interpolate = (template, values) =>\n  template.replace(/{{\\s*([^{}]+?)\\s*}}/g, (_, key) => values[key.trim()] ?? '');\n\nconst systemPrompt = ${JSON.stringify(systemPrompt)};\nconst userPrompt = ${JSON.stringify(userPrompt)};\n\nif (await LanguageModel.availability() === 'unavailable') {\n  throw new Error('Chrome Built-in AI is unavailable.');\n}\n\nconst session = await LanguageModel.create({\n  temperature: ${Number(temperature)},\n  topK: ${Number(topK)},\n  initialPrompts: [{ role: 'system', content: interpolate(systemPrompt, variables) }]\n});\nconst response = await session.prompt(interpolate(userPrompt, variables));\nconsole.log(response);\nsession.destroy?.();\n`;
  }

  generatePython({ systemPrompt, userPrompt, temperature, topK }) {
    const variables = buildTemplateValues(`${systemPrompt}\n${userPrompt}`);
    return `# Local model example via Ollama (http://localhost:11434).\n# Chrome Built-in AI is only exposed to browser JavaScript; Python needs a local model endpoint.\nimport re\nimport requests\n\nvariables = ${JSON.stringify(variables, null, 2)}\n\ndef interpolate(template, values):\n    return re.sub(r'{{\\s*([^{}]+?)\\s*}}', lambda m: str(values.get(m.group(1).strip(), '')), template)\n\nsystem_prompt = ${JSON.stringify(systemPrompt)}\nuser_prompt = ${JSON.stringify(userPrompt)}\n\npayload = {\n    'model': 'gemma3:latest',  # change to an installed local model\n    'stream': False,\n    'messages': [\n        {'role': 'system', 'content': interpolate(system_prompt, variables)},\n        {'role': 'user', 'content': interpolate(user_prompt, variables)},\n    ],\n    'options': {'temperature': ${Number(temperature)}, 'top_k': ${Number(topK)}},\n}\nresponse = requests.post('http://localhost:11434/api/chat', json=payload, timeout=120)\nresponse.raise_for_status()\nprint(response.json()['message']['content'])\n`;
  }
}
