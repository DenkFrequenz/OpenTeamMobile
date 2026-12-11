type MarkdownNode = {
  type: string;
  value?: string;
  children?: MarkdownNode[];
};

/** Chat messages keep Enter as a visible line break, including inside list items. */
export function remarkChatBreaks() {
  function visit(node: MarkdownNode): void {
    if (!node.children) return;
    node.children = node.children.flatMap((child) => {
      if (child.type !== "text" || !child.value?.match(/[\r\n]/)) {
        visit(child);
        return [child];
      }
      return child.value.split(/\r\n|\r|\n/).flatMap((value, index) => {
        const text: MarkdownNode = { type: "text", value };
        return index ? [{ type: "break" }, text] : [text];
      });
    });
  }
  return visit;
}
