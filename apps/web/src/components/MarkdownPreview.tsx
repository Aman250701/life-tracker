import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';

/**
 * Renders untrusted/user-authored Markdown safely using `react-markdown` and
 * `rehype-sanitize` (raw HTML stripped, zero `dangerouslySetInnerHTML`).
 */
export function MarkdownPreview({
  content,
  emptyText = 'Nothing written yet. Switch to Write mode to start capturing this week.',
}: {
  content: string;
  emptyText?: string;
}) {
  if (content.trim().length === 0) {
    return <p className="text-sm italic text-zinc-500">{emptyText}</p>;
  }

  return (
    <div className="space-y-3 text-sm leading-relaxed text-zinc-200 [&_a]:text-emerald-300 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-white/15 [&_blockquote]:pl-3 [&_blockquote]:text-zinc-400 [&_code]:rounded [&_code]:bg-white/[0.08] [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_h1]:text-xl [&_h1]:font-semibold [&_h1]:text-zinc-50 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-zinc-100 [&_h3]:text-base [&_h3]:font-medium [&_h3]:text-zinc-100 [&_li]:ml-5 [&_ol]:list-decimal [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-white/[0.07] [&_pre]:bg-[#0b0c0e] [&_pre]:p-3 [&_ul]:list-disc">
      <ReactMarkdown rehypePlugins={[rehypeSanitize]}>{content}</ReactMarkdown>
    </div>
  );
}
