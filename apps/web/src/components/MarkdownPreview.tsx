import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';

/**
 * Renders untrusted/user-authored Markdown safely using `react-markdown` and
 * `rehype-sanitize` (raw HTML stripped, zero `dangerouslySetInnerHTML`).
 */
export function MarkdownPreview({ content }: { content: string }) {
  if (content.trim().length === 0) {
    return (
      <p className="text-sm italic text-stone-500">
        Nothing written yet. Switch to Write mode to start capturing this week.
      </p>
    );
  }

  return (
    <div className="space-y-3 text-sm leading-relaxed text-stone-200 [&_a]:text-emerald-300 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-stone-700 [&_blockquote]:pl-3 [&_blockquote]:text-stone-400 [&_code]:rounded [&_code]:bg-stone-800 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_h1]:text-xl [&_h1]:font-semibold [&_h1]:text-stone-50 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-stone-100 [&_h3]:text-base [&_h3]:font-medium [&_h3]:text-stone-100 [&_li]:ml-5 [&_ol]:list-decimal [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-stone-950 [&_pre]:p-3 [&_ul]:list-disc">
      <ReactMarkdown rehypePlugins={[rehypeSanitize]}>{content}</ReactMarkdown>
    </div>
  );
}
