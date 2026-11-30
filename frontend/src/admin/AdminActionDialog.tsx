import { useEffect, useId, useRef, useState } from "react";
import { Button, Notice } from "../shared/ui";

export function AdminActionDialog({
  title,
  description,
  confirm,
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  confirm: string;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="admin-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (!reason.trim() || Array.from(reason.trim()).length > 500) {
            setError(new Error("请填写 1–500 个字符的操作原因"));
            return;
          }
          setBusy(true);
          setError(undefined);
          try {
            await onConfirm(reason.trim());
            onClose();
          } catch (failure) {
            setError(failure);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2 id={titleId}>{title}</h2>
        <p>{description}</p>
        <label className="field">
          操作原因
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
            maxLength={1000}
            rows={4}
            disabled={busy}
          />
        </label>
        <Notice error={error} />
        <div className="admin-actions">
          <Button type="button" onClick={onClose} disabled={busy}>
            取消
          </Button>
          <Button type="submit" className="danger" busy={busy}>
            {confirm}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
