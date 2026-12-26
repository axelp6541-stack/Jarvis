import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface SafeMarkdownProps {
  text: string;
}

function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Match **bold**, `code`, or *italic*
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={match.index} className="font-semibold text-slate-50">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={match.index}
          className="font-mono text-[0.88em] px-1.5 py-0.5 rounded bg-cyan-500/12 text-cyan-200 border border-cyan-500/20"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={match.index} className="italic text-slate-200">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-sky-400/20 bg-[#040914]">
      <div className="flex items-center justify-between px-3 py-2 border-b border-sky-400/12 bg-slate-900/70">
        <span className="text-xs font-mono text-slate-400">{language || 'código'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-xs text-cyan-300 hover:text-cyan-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-xs leading-relaxed font-mono text-slate-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function SafeMarkdown({ text }: SafeMarkdownProps) {
  const blocks: React.ReactNode[] = [];
  const segments = text.split(/```/);

  segments.forEach((segment, idx) => {
    if (idx % 2 === 1) {
      const firstNewline = segment.indexOf('\n');
      const language = firstNewline >= 0 ? segment.slice(0, firstNewline).trim() : '';
      const code = firstNewline >= 0 ? segment.slice(firstNewline + 1).replace(/\n$/, '') : segment;
      blocks.push(<CodeBlock key={`code-${idx}`} code={code} language={language} />);
      return;
    }

    const lines = segment.split('\n');
    let listItems: string[] = [];
    let orderedItems: string[] = [];

    const flushLists = (keySuffix: string) => {
      if (listItems.length > 0) {
        blocks.push(
          <ul key={`ul-${idx}-${keySuffix}`} className="my-2 ml-4 list-disc space-y-1 text-slate-200">
            {listItems.map((item, i) => (
              <li key={i} className="leading-relaxed">
                {renderInline(item)}
              </li>
            ))}
          </ul>
        );
        listItems = [];
      }
      if (orderedItems.length > 0) {
        blocks.push(
          <ol key={`ol-${idx}-${keySuffix}`} className="my-2 ml-4 list-decimal space-y-1 text-slate-200">
            {orderedItems.map((item, i) => (
              <li key={i} className="leading-relaxed">
                {renderInline(item)}
              </li>
            ))}
          </ol>
        );
        orderedItems = [];
      }
    };

    lines.forEach((rawLine, lineIdx) => {
      const line = rawLine.trim();
      if (!line) {
        flushLists(`e-${lineIdx}`);
        return;
      }

      if (line.startsWith('### ')) {
        flushLists(`h3-${lineIdx}`);
        blocks.push(
          <h4 key={`h3-${idx}-${lineIdx}`} className="mt-3 mb-1.5 text-sm font-semibold text-cyan-200">
            {renderInline(line.slice(4))}
          </h4>
        );
        return;
      }
      if (line.startsWith('## ')) {
        flushLists(`h2-${lineIdx}`);
        blocks.push(
          <h3 key={`h2-${idx}-${lineIdx}`} className="mt-3.5 mb-1.5 text-base font-semibold text-slate-50">
            {renderInline(line.slice(3))}
          </h3>
        );
        return;
      }
      if (line.startsWith('# ')) {
        flushLists(`h1-${lineIdx}`);
        blocks.push(
          <h3 key={`h1-${idx}-${lineIdx}`} className="mt-3.5 mb-1.5 text-base font-semibold text-slate-50">
            {renderInline(line.slice(2))}
          </h3>
        );
        return;
      }
      if (line.startsWith('- ') || line.startsWith('* ')) {
        if (orderedItems.length > 0) flushLists(`sw-${lineIdx}`);
        listItems.push(line.slice(2));
        return;
      }
      const orderedMatch = line.match(/^\d+\.\s+(.*)$/);
      if (orderedMatch) {
        if (listItems.length > 0) flushLists(`swo-${lineIdx}`);
        orderedItems.push(orderedMatch[1]);
        return;
      }

      flushLists(`p-${lineIdx}`);
      blocks.push(
        <p key={`p-${idx}-${lineIdx}`} className="my-1.5 leading-relaxed text-slate-200">
          {renderInline(line)}
        </p>
      );
    });

    flushLists('end');
  });

  return <div className="text-[15px] break-words space-y-0.5">{blocks}</div>;
}
