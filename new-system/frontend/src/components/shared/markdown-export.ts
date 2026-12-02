export function markdownText(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replace(/[\\\x60*_{}\[\]()#!|~\-]/g, '\\$&');
}

export function markdownCode(text: string, language = '') {
  const longest = (text.match(/\x60+/g) ?? []).reduce((length, run) => Math.max(length, run.length), 2);
  const fence = '\x60'.repeat(longest + 1);
  return [fence + language, text, fence].join('\n');
}

export function downloadMarkdown(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], {type: 'text/markdown;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name + '.md';
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
