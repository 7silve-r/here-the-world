import { useEffect, useRef } from "react";
import { LoaderCircle } from "lucide-react";

export default function SubmissionDialog({ publishing }: { publishing: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="submission-dialog"
      aria-label={publishing ? "正在发布作品" : "正在保存草稿"}
      onCancel={(event) => event.preventDefault()}
    >
      <LoaderCircle className="spin" size={32} aria-hidden="true" />
      <p role="status">{publishing ? "正在发布作品，请稍候…" : "正在保存草稿，请稍候…"}</p>
    </dialog>
  );
}
