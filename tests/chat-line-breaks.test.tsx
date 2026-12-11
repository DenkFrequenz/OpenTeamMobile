import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { remarkChatBreaks } from "../src/remark-chat-breaks";

const render = (text: string) => renderToStaticMarkup(
  <ReactMarkdown remarkPlugins={[remarkGfm, remarkChatBreaks]}>{text}</ReactMarkdown>,
);

describe("chat line breaks", () => {
  it("keeps ordinary Enter presses and Windows newlines visible", () => {
    expect(render("Apfel\nBirne\r\nBanane")).toBe("<p>Apfel<br/>\nBirne<br/>\nBanane</p>");
  });
  it("keeps paragraphs and existing explicit breaks without doubling them", () => {
    expect(render("Eins  \nZwei\n\nDrei")).toBe("<p>Eins<br/>\nZwei</p>\n<p>Drei</p>");
  });
  it("keeps formatting, links and line breaks inside a list item", () => {
    const html = render("- **Erstens**\n  Fortsetzung\n- [Zweitens](https://example.com)");
    expect(html).toContain("<strong>Erstens</strong><br/>\nFortsetzung");
    expect(html).toContain('<li><a href="https://example.com">Zweitens</a></li>');
  });
  it("leaves code blocks and inline code literal", () => {
    const html = render("```text\na\nb\n```\n\n`x y`");
    expect(html).toContain('<pre><code class="language-text">a\nb\n</code></pre>');
    expect(html).toContain("<code>x y</code>");
    expect(html).not.toContain("<br");
  });
});
