import { Sparkles, User } from 'lucide-react';
import type { ChatMessage } from '../types';
import { ToolTraceCard } from './ToolTraceCard';

function renderInlineFormatting(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-stone-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded bg-stone-100 px-1 py-0.5 font-mono text-[11px] text-brand-700"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function FormattedContent({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (/^---+$/.test(trimmed)) {
          return <hr key={i} className="my-2 border-stone-200" />;
        }
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={i} className="pt-1 font-display text-sm font-bold text-stone-900">
              {renderInlineFormatting(trimmed.slice(4))}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={i} className="pt-1 font-display text-base font-bold text-stone-900">
              {renderInlineFormatting(trimmed.slice(3))}
            </h3>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
              <span>{renderInlineFormatting(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={i}>{renderInlineFormatting(trimmed)}</p>;
      })}
    </div>
  );
}

export function MessageBubble({
  message,
  isStreaming,
}: {
  message: ChatMessage;
  isStreaming?: boolean;
}) {
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <div className="flex justify-end gap-2.5">
        <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-brand-500 px-4 py-2.5 text-sm text-white shadow-sm">
          {message.content}
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-200 text-stone-700">
          <User className="h-4 w-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-2.5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1C1917] to-[#C2410C] text-white shadow-sm">
        <Sparkles className="h-4 w-4" />
      </div>
      <div className="min-w-0 max-w-[86%] flex-1">
        {message.toolTraces && message.toolTraces.length > 0 && (
          <ToolTraceCard traces={message.toolTraces} />
        )}
        <div className="rounded-2xl rounded-tl-sm border border-stone-200/80 bg-white px-4 py-3 text-stone-800 shadow-soft">
          {message.content ? (
            <FormattedContent content={message.content} />
          ) : isStreaming ? (
            <div className="flex items-center gap-1 py-1">
              <span className="typing-dot h-2 w-2 rounded-full bg-brand-400" />
              <span className="typing-dot h-2 w-2 rounded-full bg-brand-400" />
              <span className="typing-dot h-2 w-2 rounded-full bg-brand-400" />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
