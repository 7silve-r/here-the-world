import { useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { api, ApiError } from "../api/client";
import { queryClient, syncWork } from "../api/cache";
import type {
  Capabilities,
  WorkContentInput,
  WorkDetail,
} from "../api/generated";
import { Button, Loading, Notice, Page } from "../shared/ui";
import { Field } from "../shared/forms";
import MarkdownEditor from "./MarkdownEditor";

function ContentForm({
  work,
  capabilities,
}: {
  work: WorkDetail;
  capabilities: Capabilities;
}) {
  const navigate = useNavigate(),
    location = useLocation();
  const [input, setInput] = useState<WorkContentInput>({
    title: work.title,
    body: work.body,
  });
  const [version, setVersion] = useState(work.version);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [conflict, setConflict] = useState<WorkDetail>();
  const saving = useRef(false);
  const path = `/works/${encodeURIComponent(work.id)}`;

  async function save() {
    if (saving.current || conflict) return;
    saving.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const updated = await api("updateWorkContent", input, {
        params: { workId: work.id },
        version,
      });
      queryClient.setQueryData(["work", updated.id], updated);
      syncWork(updated);
      await queryClient.invalidateQueries();
      navigate(path, { replace: true, state: location.state });
    } catch (failure) {
      setError(failure);
      if (failure instanceof ApiError && failure.status === 412) {
        try {
          const latest = await api("getWork", undefined, {
            params: { workId: work.id },
          });
          setConflict(latest);
        } catch (readFailure) {
          setError(readFailure);
        }
      }
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <Page title="编辑作品">
      <div className="publish-layout">
        <section className="publish-editor">
          <p>
            保存后，公开的标题和{work.kind === "TEXT" ? "正文" : "作品说明"}
            会立即更新。
          </p>
          <Notice error={error} />
          {conflict && (
            <div className="conflict-panel" role="status">
              <p>
                作品已更新，服务器当前版本为 v{conflict.version}
                。本地输入已保留。
              </p>
              <Button
                type="button"
                onClick={() => {
                  setInput({ title: conflict.title, body: conflict.body });
                  setVersion(conflict.version);
                  setConflict(undefined);
                  setError(undefined);
                }}
              >
                使用服务器最新版本
              </Button>
            </div>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <fieldset disabled={busy} className="content-editor-fields">
              <Field
                label="作品标题"
                name="title"
                value={input.title}
                required
                error={error}
                hint={`${Array.from(input.title).length} / ${capabilities.maxTitleLength}`}
                onChange={(event) =>
                  setInput({ ...input, title: event.target.value })
                }
              />
              <MarkdownEditor
                label={work.kind === "TEXT" ? "正文" : "作品说明"}
                value={input.body}
                onChange={(body) => setInput({ ...input, body })}
                limit={capabilities.maxBodyLength}
              />
            </fieldset>
            <div className="publish-buttons">
              <Link className="button" to={path} state={location.state}>
                返回作品
              </Link>
              <Button
                type="submit"
                className="primary"
                busy={busy}
                disabled={!!conflict}
              >
                <Save size={16} />
                保存修改
              </Button>
            </div>
          </form>
        </section>
      </div>
    </Page>
  );
}

export default function EditContent() {
  const { workId = "" } = useParams();
  const query = useQuery({
    queryKey: ["work", workId],
    staleTime: 0,
    queryFn: ({ signal }) =>
      api("getWork", undefined, { params: { workId }, signal }),
  });
  const capabilities = useQuery({
    queryKey: ["capabilities"],
    queryFn: ({ signal }) => api("getCapabilities", undefined, { signal }),
  });
  if (
    query.isPending ||
    capabilities.isPending ||
    (!query.isFetchedAfterMount && query.isFetching)
  )
    return <Loading />;
  const work = query.data;
  if (!work || !work.viewer.isOwner || !capabilities.data)
    return (
      <Page title="无法编辑作品">
        <Notice
          error={query.error || capabilities.error}
          message={
            work && !work.viewer.isOwner
              ? "只有作者可以修改作品内容。"
              : undefined
          }
        />
        <Link className="button" to="/me/works">
          回到我的作品
        </Link>
      </Page>
    );
  if (work.status !== "PUBLISHED")
    return (
      <Page title="作品当前不可编辑">
        <p>请前往发布页面管理草稿或查看处理状态。</p>
        <Link className="button" to={`/publish/${encodeURIComponent(workId)}`}>
          管理作品
        </Link>
      </Page>
    );
  return (
    <ContentForm key={work.id} work={work} capabilities={capabilities.data} />
  );
}
