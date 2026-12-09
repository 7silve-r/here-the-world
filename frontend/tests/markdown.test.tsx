import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Markdown } from "../src/shared/Markdown";
import { markdownExcerpt } from "./mocks/markdown";

const render = (source: string) =>
  renderToStaticMarkup(<Markdown>{source}</Markdown>);

describe("Markdown", () => {
  it("renders headings, emphasis, lists, tables, tasks and code", () => {
    const html = render(
      "# 标题\n\n**加粗** *斜体* ~~删除~~\n\n> 引用\n\n- [x] 完成\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n```java\nSystem.out.println(1);\n```",
    );
    for (const tag of [
      "<h2>",
      "<strong>",
      "<em>",
      "<del>",
      "<blockquote>",
      "<ul",
      "<table>",
      "<pre>",
    ])
      expect(html).toContain(tag);
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('disabled=""');
    expect(html).toContain("System.out.println(1);");
  });

  it("does not execute HTML or turn unsafe links into anchors", () => {
    const html = render(
      "<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[危险](javascript:alert(1)) [数据](data:text/html,test) [协议相对](//evil.example)",
    );
    expect(html).not.toMatch(/<script|<img|onerror=|href=/);
    expect(html).toContain("危险");
    expect(html).not.toContain("alert(1)");
  });

  it("keeps safe links and escapes code containing HTML", () => {
    const html = render(
      "[示例](https://example.com)\n\n`<script>alert(1)</script>`",
    );
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("shows image descriptions without requesting inline images", () => {
    const html = render("![图片说明](https://example.com/track.png)");
    expect(html).toContain("图片说明");
    expect(html).not.toMatch(/<img|track\.png/);
  });

  it("uses plain excerpts while preserving readable code and Unicode", () => {
    const source =
      "# 标题\n\n**重点**和[链接](https://example.com)\n\n- [x] 完成\n\n| A | B |\n| --- | --- |\n| 1 | 2 |";
    expect(markdownExcerpt(source, 280)).toBe("标题 重点和链接 完成 A B 1 2");
    expect(markdownExcerpt("**" + "🌍".repeat(300) + "**", 280)).toBe(
      "🌍".repeat(280),
    );
  });
});
