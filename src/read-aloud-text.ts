import { markdownToPlainText } from "../vendor/packages/contracts/src/message-preview";

/** Speak the message itself, without Markdown markers or a generated rewrite. */
export function readingText(markdown: string): string {
  return markdown.replace(/^\s*(`{3,}|~{3,})[^\n]*$/gm, "")
    .split(/\n\s*\n/).map(markdownToPlainText).filter(Boolean).join("\n\n");
}
export function speechChunks(text: string, limit = 2400): string[] {
  if (limit < 32) throw new Error("Speech chunk limit is too small");
  const result: string[] = [];
  let rest = text.trim();
  while (rest.length > limit) {
    const head = rest.slice(0, limit);
    let cut = Math.max(head.lastIndexOf("\n\n"), ...[...head.matchAll(/[.!?][”’"']?\s/g)].map(m => m.index! + m[0].length));
    if (cut < limit / 3) cut = head.lastIndexOf(" ");
    if (cut < limit / 3) cut = limit;
    if (/[\uD800-\uDBFF]/.test(rest[cut - 1])) cut--;
    result.push(rest.slice(0, cut).trim()); rest = rest.slice(cut).trim();
  }
  if (rest) result.push(rest);
  return result;
}
