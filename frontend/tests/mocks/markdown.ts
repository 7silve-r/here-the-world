import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";

const parser = unified()
  .use(remarkParse)
  .use(remarkGfm, { singleTilde: false });

export function markdownExcerpt(source: string, limit: number) {
  const parts: string[] = [];
  const visit = (node: {
    type: string;
    value?: string;
    alt?: string | null;
    lang?: string | null;
    children?: (typeof node)[];
  }) => {
    if (node.type === "html") return;
    if (node.type === "code" && /^(mermaid|flowchart)$/i.test(node.lang || ""))
      parts.push("图表");
    else if (node.type === "image") parts.push(node.alt || "");
    else if (node.value) parts.push(node.value);
    else node.children?.forEach(visit);
    if (
      [
        "paragraph",
        "heading",
        "code",
        "listItem",
        "blockquote",
        "tableCell",
        "tableRow",
        "break",
      ].includes(node.type)
    )
      parts.push(" ");
  };
  visit(parser.parse(source));
  return Array.from(parts.join("").replace(/\s+/gu, " ").trim())
    .slice(0, limit)
    .join("");
}
