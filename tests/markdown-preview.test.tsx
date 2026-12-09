import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MarkdownPreview } from "../src/MarkdownPreview";

describe("formatted chat previews", () => {
  it("keeps emphasis and code without leaving Markdown delimiters", () => {
    const html = renderToStaticMarkup(
      <MarkdownPreview
        text={
          "Der **Verkaufsagent ist angelegt**. Auch _kursiv_, ~~alt~~ und `code`."
        }
      />,
    );
    expect(html).toContain("<strong>Verkaufsagent ist angelegt</strong>");
    expect(html).toContain("<em>kursiv</em>");
    expect(html).toContain("<del>alt</del>");
    expect(html).toContain("<code>code</code>");
    expect(html).not.toContain("**");
  });
  it("flattens blocks and links without nested controls or remote images", () => {
    const html = renderToStaticMarkup(
      <MarkdownPreview
        text={
          "## Titel\n\n[Link](https://example.com) ![Bild](https://example.com/p.png)\n\n* eins\n* zwei\n\n<script>alert(1)</script>"
        }
      />,
    );
    expect(html).toContain("Titel");
    expect(html).toContain("Link");
    expect(html).toContain("Bild");
    expect(html).toContain("eins");
    expect(html).toContain("zwei");
    expect(html).not.toMatch(/<(a|img|script|h2|p|ul|li)[ >]/);
    expect(html).not.toContain("https://");
  });
  it("preserves literal escaped punctuation and code", () => {
    const html = renderToStaticMarkup(
      <MarkdownPreview text={"\\*literal\\* `**code**`"} />,
    );
    expect(html).toContain("*literal*");
    expect(html).toContain("<code>**code**</code>");
  });
});
