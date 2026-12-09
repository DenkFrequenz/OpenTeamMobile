import type { ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// Keep previews inside their parent control: no nested links, remote images or
// block layout. Parse before visual truncation so formatting stays balanced.
const block = ({ children }: { children?: ReactNode }) => <>{children} </>;
const components: Components = {
  p: block,
  h1: block,
  h2: block,
  h3: block,
  h4: block,
  h5: block,
  h6: block,
  blockquote: block,
  pre: block,
  ul: block,
  ol: block,
  li: block,
  table: block,
  thead: block,
  tbody: block,
  tr: block,
  th: block,
  td: block,
  a: ({ children }) => <>{children}</>,
  img: ({ alt }) => <>{alt}</>,
  input: () => null,
  br: () => <> </>,
  hr: () => <> </>,
};

export function MarkdownPreview({ text }: { text: string }) {
  return (
    <span className="markdown-preview">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={components}
      >
        {text}
      </ReactMarkdown>
    </span>
  );
}
