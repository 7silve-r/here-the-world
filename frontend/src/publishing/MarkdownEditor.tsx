import { useId, useState } from "react";
import { Markdown } from "../shared/Markdown";

export default function MarkdownEditor({
  label,
  value,
  onChange,
  limit,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  limit: number;
}) {
  const id = useId();
  const [preview, setPreview] = useState(false);
  return (
    <div className="field markdown-editor">
      <div className="markdown-editor-header">
        <label htmlFor={id}>{label}</label>
        <div className="markdown-editor-modes" aria-label="正文显示方式">
          <button
            type="button"
            className="button"
            aria-pressed={!preview}
            onClick={() => setPreview(false)}
          >
            编辑
          </button>
          <button
            type="button"
            className="button"
            aria-pressed={preview}
            onClick={() => setPreview(true)}
          >
            预览
          </button>
        </div>
      </div>
      {preview ? (
        <div
          className="markdown-preview"
          role="region"
          aria-label={`${label}预览`}
        >
          {value.trim() ? (
            <Markdown>{value}</Markdown>
          ) : (
            <p className="markdown-preview-empty">暂无预览内容</p>
          )}
        </div>
      ) : (
        <textarea
          id={id}
          name="body"
          aria-describedby={`${id}-help ${id}-count`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={10}
        />
      )}
      <small id={`${id}-help`} className="markdown-help">
        支持 Markdown：标题、列表、表格、任务清单、脚注、代码高亮、$公式$ 和
        Mermaid 图表。
      </small>
      <details className="markdown-syntax-help">
        <summary>查看公式与图表示例</summary>
        <pre>
          {
            "行内公式：$E = mc^2$\n\n独立公式：\n$$\na^2 + b^2 = c^2\n$$\n\n流程图：\n```mermaid\nflowchart TD\n  A[开始] --> B{完成了吗}\n  B -->|是| C[结束]\n  B -->|否| A\n```\n\n时序图：\n```mermaid\nsequenceDiagram\n  浏览器->>服务器: 请求\n  服务器-->>浏览器: 响应\n```"
          }
        </pre>
      </details>
      <small id={`${id}-count`}>
        {Array.from(value).length} / {limit}
      </small>
    </div>
  );
}
