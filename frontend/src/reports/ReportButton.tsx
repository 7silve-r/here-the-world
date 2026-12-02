import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Flag } from "lucide-react";
import { api } from "../api/client";
import type { Report, ReportTargetType } from "../api/generated";
import { Button, Notice } from "../shared/ui";
import { useLoginGate } from "../shared/hooks";
import { useIntentKey } from "../shared/forms";
import "./reports.css";

export function ReportButton({
  targetType,
  targetId,
}: {
  targetType: ReportTargetType;
  targetId: string;
}) {
  const gate = useLoginGate();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="report-trigger"
        onClick={() => {
          if (gate()) setOpen(true);
        }}
      >
        <Flag size={14} aria-hidden="true" />
        {targetType === "WORK" ? "举报作品" : "举报评论"}
      </button>
      {open && (
        <ReportDialog
          targetType={targetType}
          targetId={targetId}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function ReportDialog({
  targetType,
  targetId,
  close,
}: {
  targetType: ReportTargetType;
  targetId: string;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    lock = useRef(false),
    title = useId();
  const [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(),
    [result, setResult] = useState<Report>();
  const intent = useIntentKey();
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="report-dialog"
      aria-labelledby={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <h2 id={title}>举报{targetType === "WORK" ? "作品" : "评论"}</h2>
      {result ? (
        <>
          <p>举报已提交，我们会核查并记录处理结果。</p>
          <Link
            className="button"
            to={`/me/reports/${encodeURIComponent(result.id)}`}
          >
            查看举报进度
          </Link>
        </>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (lock.current) return;
            const value = reason.trim();
            if (!value || Array.from(value).length > 500) {
              setError(new Error("请填写1–500个字符的举报原因"));
              return;
            }
            lock.current = true;
            setBusy(true);
            setError(undefined);
            const body = { targetType, targetId, reason: value };
            try {
              setResult(
                await api("createReport", body, { key: intent.key(body) }),
              );
              intent.reset();
            } catch (failure) {
              setError(failure);
            } finally {
              lock.current = false;
              setBusy(false);
            }
          }}
        >
          <p>请说明需要核查的问题，管理员将依据内容进行处理。</p>
          <label className="field">
            举报原因
            <textarea
              aria-label="举报原因"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
              rows={5}
              required
              disabled={busy}
            />
            <small>{Array.from(reason).length}/500</small>
          </label>
          <Notice error={error} />
          <Link to="/me/reports">查看我的举报</Link>
          <div className="report-actions">
            <Button type="button" onClick={close} disabled={busy}>
              取消
            </Button>
            <Button type="submit" busy={busy}>
              提交举报
            </Button>
          </div>
        </form>
      )}
      {result && (
        <div className="report-actions">
          <Button onClick={close}>关闭</Button>
        </div>
      )}
    </dialog>
  );
}
