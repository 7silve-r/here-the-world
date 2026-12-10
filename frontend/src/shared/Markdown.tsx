import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Children, isValidElement, type ReactNode } from "react";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import { Diagram } from "./Diagram";
import "katex/dist/katex.min.css";
import "./markdown.css";

export function Markdown({ children }: { children: string }) {
  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[[remarkGfm, { singleTilde: false }], remarkMath]}
        rehypePlugins={[
          [
            rehypeKatex,
            { trust: false, maxExpand: 500, maxSize: 20, throwOnError: false },
          ],
          [
            rehypeHighlight,
            {
              detect: false,
              ignoreMissing: true,
              plainText: ["mermaid", "flowchart"],
            },
          ],
        ]}
        remarkRehypeOptions={{
          footnoteLabel: "注释",
          footnoteBackLabel: "返回正文",
        }}
        skipHtml
        urlTransform={(url, key) => {
          if (key !== "href") return undefined;
          const safe = defaultUrlTransform(url);
          return /^(https?:|mailto:|\/(?!\/)|#)/i.test(safe) ? safe : undefined;
        }}
        components={{
          pre: ({ children }) => {
            const code = Children.toArray(children)[0];
            if (
              isValidElement<{ className?: string; children?: ReactNode }>(
                code,
              ) &&
              /\blanguage-(mermaid|flowchart)\b/.test(
                code.props.className || "",
              )
            ) {
              return (
                <Diagram
                  source={String(code.props.children).replace(/\n$/, "")}
                />
              );
            }
            return <pre>{children}</pre>;
          },
          h1: "h2",
          a: ({ node: _, href, children, ...props }) =>
            href ? (
              <a
                href={href}
                {...props}
                target={href.startsWith("#") ? undefined : "_blank"}
                rel={href.startsWith("#") ? undefined : "noopener noreferrer"}
              >
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
          img: ({ alt }) => <span>{alt}</span>,
          table: ({ children }) => (
            <div className="markdown-table">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
