export type Language = 'java' | 'javascript' | 'json' | 'http' | 'sql';

export function codeLanguage(text: string): Language {
  const start = text.trimStart();
  if (/^(?:SELECT|WHERE|START TRANSACTION|UPDATE)\b/i.test(start)) return 'sql';
  if (/^(?:GET |POST |HTTP\/)/.test(start)) return 'http';
  if (start.startsWith('{')) return 'json';
  if (/^(?:const|let)\b/.test(start)) return 'javascript';
  return 'java';
}

const keywords = {
  java: /\b(?:import|package|public|private|static|final|class|void|int|boolean|long|var|new|if|else|return|throws|try|catch|null)\b/,
  javascript: /\b(?:const|let|var|new|if|else|return|try|catch|null)\b/,
  json: /\bnull\b/,
  http: /\b(?:GET|POST|PATCH|PUT|DELETE|HEAD|HTTP|Content-Type|Accept)\b/i,
  sql: /\b(?:SELECT|FROM|WHERE|ORDER BY|ASC|DESC|LIMIT|OFFSET|INSERT|INTO|VALUES|UPDATE|SET|DELETE|AND|OR|NULL|CREATE|TABLE|AS|START TRANSACTION|ROLLBACK)\b/i,
};

export function tokenize(line: string, language: Language) {
  const comment =
    language === 'sql' ? /--.*/ : language === 'java' || language === 'javascript' ? /\/\/.*/ : /(?!)/;
  const pattern = new RegExp(
    [
      comment.source,
      /"(?:\\.|[^"\\])*"|'(?:''|\\.|[^'\\])*'/.source,
      keywords[language].source,
      /\b(?:true|false|\d+(?:\.\d+)?)\b/.source,
    ].join('|'),
    language === 'sql' || language === 'http' ? 'gi' : 'g',
  );
  const tokens: { text: string; kind: 'plain' | 'comment' | 'literal' | 'keyword' }[] = [];
  let offset = 0;
  for (const match of line.matchAll(pattern)) {
    const start = match.index;
    const text = match[0];
    if (start > offset) tokens.push({ text: line.slice(offset, start), kind: 'plain' });
    let kind: (typeof tokens)[number]['kind'] = 'keyword';
    if (text.match(comment)?.index === 0) kind = 'comment';
    else if (/^["'\d]|^(true|false)$/i.test(text)) kind = 'literal';
    tokens.push({ text, kind });
    offset = start + text.length;
  }
  if (offset < line.length) tokens.push({ text: line.slice(offset), kind: 'plain' });
  return tokens;
}
