import { describe, expect, it } from "vitest";
import { readingText, speechChunks } from "../src/read-aloud-text";
describe("message reading", () => {
  it("keeps message content, links and paragraph pauses without Markdown markers", () => {
    expect(readingText("**Sehr geehrte Frau Springmann,**\n\nBitte lies [die Nachricht](https://example.org).\n\nViele Grüße"))
      .toBe("Sehr geehrte Frau Springmann,\n\nBitte lies die Nachricht.\n\nViele Grüße");
  });
  it("keeps long messages complete across engine limits", () => {
    const text = "Das ist ein vollständiger Satz. ".repeat(900).trim();
    const parts = speechChunks(text);
    expect(parts.length).toBeGreaterThan(10);
    expect(parts.every(p => p.length <= 2400)).toBe(true);
    expect(parts.join(" ")).toBe(text);
  });
  it("does not split supplementary Unicode characters or drop unbroken text", () => {
    const text = "a".repeat(39) + "😀".repeat(140);
    const parts = speechChunks(text, 40);
    expect(parts.join("")).toBe(text);
    expect(parts.every(p => p.length <= 40 && !/[\uD800-\uDBFF]$/.test(p))).toBe(true);
  });
  it("reads code content without the fence language label", () => {
    expect(readingText("Befehl:\n\n```sh\necho Hallo\n```\n\nFertig."))
      .toBe("Befehl:\n\necho Hallo\n\nFertig.");
  });
});
