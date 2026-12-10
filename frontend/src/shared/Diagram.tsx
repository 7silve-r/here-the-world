import { useEffect, useRef, useState } from "react";

export function Diagram({ source }: { source: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<{
    document: string;
    width: number;
    height: number;
  }>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setResult(undefined);
    setError(false);
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        void import("./diagramRenderer")
          .then(({ renderDiagram }) => renderDiagram(source))
          .then((value) => {
            if (!cancelled) setResult(value);
          })
          .catch(() => {
            if (!cancelled) setError(true);
          });
      },
      { rootMargin: "200px" },
    );
    observer.observe(host.current!);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [source]);
  return (
    <div className="markdown-diagram" ref={host}>
      {result ? (
        <div
          className="markdown-diagram-scroll"
          tabIndex={0}
          aria-label="图表，可横向滚动"
        >
          <iframe
            title="Mermaid 图表"
            sandbox=""
            srcDoc={result.document}
            style={{ width: result.width, height: result.height }}
          />
        </div>
      ) : (
        <p role="status">
          {error ? "图表暂时无法显示，请检查 Mermaid 语法。" : "正在准备图表…"}
        </p>
      )}
      <details open={error}>
        <summary>查看图表源码</summary>
        <pre>
          <code>{source}</code>
        </pre>
      </details>
    </div>
  );
}
