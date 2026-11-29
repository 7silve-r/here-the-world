import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trash2 } from "lucide-react";
import { api, ApiError } from "../api/client";
import { queryClient } from "../api/cache";
import type { WorkDetail } from "../api/generated";
import { Button, Notice } from "../shared/ui";

export default function DeleteDraft({
  work,
  onConflict,
}: {
  work: WorkDetail;
  onConflict: (latest: WorkDetail) => void;
}) {
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  return (
    <div className="draft-delete">
      <Notice error={error} />
      <Button type="button" onClick={() => setConfirm(true)}>
        <Trash2 size={15} /> 删除草稿
      </Button>
      {confirm && (
        <div className="delete-confirm" role="group" aria-label="删除草稿确认">
          <p>草稿删除后无法恢复。确认删除？</p>
          <Button
            type="button"
            busy={busy}
            onClick={async () => {
              setBusy(true);
              setError(undefined);
              try {
                await api("deleteWork", undefined, {
                  params: { workId: work.id },
                  version: work.version,
                });
                queryClient.removeQueries({ queryKey: ["work", work.id], exact: true });
                void queryClient.invalidateQueries();
                window.dispatchEvent(new CustomEvent("htw:deleted", { detail: work.id }));
                navigate("/me/works", { replace: true });
              } catch (failure) {
                if (failure instanceof ApiError && failure.status === 412) {
                  const latest = await api("getWork", undefined, {
                    params: { workId: work.id },
                  }).catch(() => null);
                  if (latest) onConflict(latest);
                }
                setError(failure);
              } finally {
                setBusy(false);
                setConfirm(false);
              }
            }}
          >
            确认删除草稿
          </Button>
          <Button type="button" disabled={busy} onClick={() => setConfirm(false)}>
            取消
          </Button>
        </div>
      )}
    </div>
  );
}
