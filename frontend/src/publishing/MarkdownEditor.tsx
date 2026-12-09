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
        支持 Markdown：标题、加粗、列表、引用、链接、表格和代码块。
      </small>
      <small id={`${id}-count`}>
        {Array.from(value).length} / {limit}
      </small>
    </div>
  );
}
