import mermaid from "mermaid";
import DOMPurify from "dompurify";

mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  theme: "neutral",
  fontFamily: "sans-serif",
  htmlLabels: false,
  flowchart: { htmlLabels: false },
  maxTextSize: 20000,
  maxEdges: 300,
  suppressErrorRendering: true,
});
let sequence = 0;
let queue = Promise.resolve();

export function renderDiagram(source: string) {
  // User directives could change security or CSS; diagrams use only the site's configuration.
  if (
    source.length > 20000 ||
    /^\s*---/m.test(source) ||
    /%%\s*\{/.test(source) ||
    /(?:^|[;\n])\s*(?:classDef|style|linkStyle|click)\b/i.test(source) ||
    /url\s*\(|@import|@font-face|\b(?:img|image)\s*:|<\/?[a-z][^>]*>/i.test(
      source,
    )
  ) {
    return Promise.reject(new Error("Diagram configuration is not supported"));
  }
  const render = async () => {
    const container = document.createElement("div");
    container.style.cssText = "position:fixed;left:-100000px;visibility:hidden";
    document.body.append(container);
    try {
      const { svg } = await mermaid.render(
        `htw-diagram-${++sequence}`,
        source,
        container,
      );
      const clean = DOMPurify.sanitize(svg, {
        USE_PROFILES: { svg: true, svgFilters: true },
        FORBID_TAGS: ["foreignObject", "a", "image"],
      });
      const element = new DOMParser().parseFromString(
        clean,
        "image/svg+xml",
      ).documentElement;
      const [, , rawWidth, rawHeight] = (
        element.getAttribute("viewBox") || "0 0 600 400"
      )
        .split(/[\s,]+/)
        .map(Number);
      const naturalWidth = rawWidth || 600;
      const width = Math.min(1400, Math.max(160, naturalWidth));
      const height = Math.min(
        1000,
        Math.max(
          96,
          (rawHeight || 400) * Math.min(1, width / naturalWidth) + 16,
        ),
      );
      // The sandbox has no scripts or same-origin access; CSP prevents external requests.
      const document = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>body{margin:0;background:white}svg{display:block;width:100%;height:auto;max-width:${naturalWidth}px!important;margin:0 auto}</style></head><body>${clean}</body></html>`;
      return { document, width, height };
    } finally {
      container.remove();
    }
  };
  const pending = queue.then(render);
  queue = pending.then(
    () => undefined,
    () => undefined,
  );
  return pending;
}
