import type { ReactNode } from 'react';
import { FileCode2 } from 'lucide-react';
import { tokenize, type Language } from './syntax';

const labels: Record<Language, string> = {
  java: 'TaskServer.java',
  javascript: 'JavaScript',
  json: 'JSON',
  http: 'HTTP / JSON',
  sql: 'tasks.sql',
};

export function Syntax({ text, language = 'java' }: { text: string; language?: Language }) {
  return tokenize(text, language).map((token, index) => (
    <span key={index} data-token={token.kind}>
      {token.text}
    </span>
  ));
}

type SurfaceProps = {
  lines: string[];
  language?: Language;
  label?: string;
  tools?: ReactNode;
  active?: number;
  render?: (text: string, index: number) => ReactNode;
  onLine?: (number: number) => void;
  note?: string;
  locked?: boolean;
};

export function CodeSurface({
  lines,
  language = 'java',
  label = labels[language],
  tools,
  active,
  render,
  onLine,
  note,
  locked,
}: SurfaceProps) {
  return (
    <div className="ia-code" translate="no">
      <div className="ia-code-header">
        <span>
          <FileCode2 size={15} aria-hidden="true" />
          {label}
        </span>
        {tools}
      </div>
      <div className="ia-code-scroll" tabIndex={0} role="region" aria-label={label}>
        <div className="ia-code-lines">
          {lines.map((line, index) => {
            const number = index + 1;
            const content = (
              <code>{render ? render(line, index) : <Syntax text={line || ' '} language={language} />}</code>
            );
            return (
              <div className="ia-line" key={number} data-active={active === number}>
                {onLine && line.trim() ? (
                  <button
                    className="ia-line-choice"
                    data-line={number}
                    aria-label={`第 ${number} 行 ${line.trim()}`}
                    aria-pressed={active === number}
                    aria-disabled={locked || undefined}
                    onClick={() => {
                      if (!locked) onLine(number);
                    }}
                  >
                    <span className="ia-line-number" aria-hidden="true">
                      {number}
                    </span>
                    {content}
                  </button>
                ) : (
                  <>
                    <span className="ia-line-number" aria-hidden="true">
                      {number}
                    </span>
                    {content}
                  </>
                )}
                {active === number && note && (
                  <div className="ia-line-note" role="status">
                    {note}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
