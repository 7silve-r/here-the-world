import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { api, ApiError } from "../api/client";
import { queryClient } from "../api/cache";
import type { Comment, WorkDetail } from "../api/generated";
import { Button, Loading, More, Notice } from "../shared/ui";
import { UserName } from "../shared/UserName";
import { useAuth, useLoginGate } from "../shared/hooks";
import { useIntentKey } from "../shared/forms";
import { ReportButton } from "../reports/ReportButton";

async function refreshComments(workId: string) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["comments", workId] }),
    queryClient.invalidateQueries({ queryKey: ["replies", workId] }),
    queryClient.invalidateQueries({ queryKey: ["work", workId] }),
    queryClient.invalidateQueries({ queryKey: ["admin", "comments"] }),
  ]);
}

function CommentBody({ comment }: { comment: Comment }) {
  return (
    <>
      <Link
        to={`/users/${encodeURIComponent(comment.author.id)}`}
        className="comment-author"
      >
        <UserName user={comment.author} />
      </Link>
      <time dateTime={comment.createdAt}>
        {new Date(comment.createdAt).toLocaleString("zh-CN")}
      </time>
      {comment.rootId && (
        <div className="reply-target">
          {comment.replyTo ? (
            <>
              回复 <UserName user={comment.replyTo} />
            </>
          ) : (
            "回复的评论已删除"
          )}
        </div>
      )}
      <p>{comment.body}</p>
    </>
  );
}

function CommentThread({ root, limit }: { root: Comment; limit: number }) {
  const gate = useLoginGate();
  const [expanded, setExpanded] = useState(false);
  const [target, setTarget] = useState<Comment>();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<unknown>();
  const actionLock = useRef(false);
  const intent = useIntentKey();
  const input = useRef<HTMLTextAreaElement>(null);
  const replies = useInfiniteQuery({
    queryKey: ["replies", root.workId, root.id],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api("listCommentReplies", undefined, {
        params: { commentId: root.id },
        query: { cursor: pageParam, limit: 12 },
        signal,
      }),
    getNextPageParam: (page) => page.nextCursor || undefined,
    enabled: expanded,
  });
  const startReply = (comment: Comment) => {
    if (!gate() || busy) return;
    setError(undefined);
    setTarget(comment);
    requestAnimationFrame(() => input.current?.focus());
  };
  const remove = async (comment: Comment) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await api("deleteComment", undefined, {
        params: { commentId: comment.id },
      });
      if (target?.id === comment.id) setTarget(undefined);
      await refreshComments(root.workId);
    } catch (failure) {
      setError(failure);
      if (failure instanceof ApiError && failure.status === 404)
        await refreshComments(root.workId);
    } finally {
      setBusy(false);
      setConfirm(false);
      actionLock.current = false;
    }
  };
  return (
    <article className="comment comment-thread" id={`comment-${root.id}`}>
      <CommentBody comment={root} />
      <div className="comment-actions">
        <ReportButton targetType="COMMENT" targetId={root.id} />
        <button
          type="button"
          className="text-button"
          disabled={busy}
          onClick={() => startReply(root)}
        >
          回复
        </button>
        {root.replyCount > 0 && (
          <button
            type="button"
            className="text-button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "收起回复" : `查看 ${root.replyCount} 条回复`}
          </button>
        )}
        {root.canDelete && (
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => setConfirm(true)}
          >
            删除
          </button>
        )}
      </div>
      {confirm && (
        <div
          className="delete-confirm"
          role="group"
          aria-label="删除整组评论确认"
        >
          <p>
            删除这条一级评论将同时删除其下全部回复，且无法恢复。当前有{" "}
            {root.replyCount} 条回复。
          </p>
          <Button busy={busy} onClick={() => void remove(root)}>
            确认删除评论
          </Button>
          <Button disabled={busy} onClick={() => setConfirm(false)}>
            取消
          </Button>
        </div>
      )}
      {expanded && (
        <div className="comment-replies" aria-label="评论回复">
          {replies.isPending && <Loading />}
          <Notice error={replies.error} />
          {replies.data?.pages
            .flatMap((page) => page.items)
            .map((reply) => (
              <article
                className="comment-reply"
                key={reply.id}
                id={`comment-${reply.id}`}
              >
                <CommentBody comment={reply} />
                <div className="comment-actions">
                  <ReportButton targetType="COMMENT" targetId={reply.id} />
                  <button
                    type="button"
                    className="text-button"
                    disabled={busy}
                    onClick={() => startReply(reply)}
                  >
                    回复
                  </button>
                  {reply.canDelete && (
                    <button
                      type="button"
                      className="text-button"
                      disabled={busy}
                      onClick={() => void remove(reply)}
                    >
                      删除
                    </button>
                  )}
                </div>
              </article>
            ))}
          <More
            hasMore={!!replies.hasNextPage}
            busy={replies.isFetchingNextPage}
            load={() => void replies.fetchNextPage()}
          />
        </div>
      )}
      {target && (
        <form
          className="reply-form"
          aria-label={`回复 ${target.author.displayName}`}
          onSubmit={async (event) => {
            event.preventDefault();
            if (!gate() || actionLock.current) return;
            if (!text.trim() || Array.from(text).length > limit) {
              setError(new Error(`请填写 1–${limit} 个字符的回复`));
              return;
            }
            actionLock.current = true;
            setBusy(true);
            setError(undefined);
            const body = { body: text };
            try {
              await api("createCommentReply", body, {
                params: { commentId: target.id },
                key: intent.key({ target: target.id, ...body }),
              });
              intent.reset();
              setText("");
              setTarget(undefined);
              setExpanded(true);
              await refreshComments(root.workId);
            } catch (failure) {
              setError(failure);
              if (failure instanceof ApiError && failure.status === 404) {
                setTarget(undefined);
                await refreshComments(root.workId);
              }
            } finally {
              setBusy(false);
              actionLock.current = false;
            }
          }}
        >
          <label className="field">
            <span>回复 {target.author.displayName}</span>
            <textarea
              ref={input}
              aria-label="回复内容"
              value={text}
              onChange={(event) => setText(event.target.value)}
              required
              rows={3}
              disabled={busy}
            />
            <small>
              {Array.from(text).length} / {limit}
            </small>
          </label>
          <Button type="submit" busy={busy}>
            发布回复
          </Button>
          <Button
            type="button"
            disabled={busy}
            onClick={() => setTarget(undefined)}
          >
            取消回复
          </Button>
        </form>
      )}
      <Notice error={error} />
    </article>
  );
}

export default function Comments({ work }: { work: WorkDetail }) {
  const { session } = useAuth();
  const gate = useLoginGate();
  const intent = useIntentKey();
  const actionLock = useRef(false);
  const [text, setText] = useState(
    () => sessionStorage.getItem(`htw.comment.${work.id}`) || "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const capabilities = useQuery({
    queryKey: ["capabilities"],
    queryFn: ({ signal }) => api("getCapabilities", undefined, { signal }),
  });
  const limit = capabilities.data?.maxCommentLength || 2000;
  const comments = useInfiniteQuery({
    queryKey: ["comments", work.id],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api("listComments", undefined, {
        params: { workId: work.id },
        query: { cursor: pageParam, limit: 24 },
        signal,
      }),
    getNextPageParam: (page) => page.nextCursor || undefined,
    enabled: work.status === "PUBLISHED",
  });
  if (work.status !== "PUBLISHED") return null;
  return (
    <section className="comments">
      <h2>
        评论 <span>{work.stats.commentCount}</span>
      </h2>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          sessionStorage.setItem(`htw.comment.${work.id}`, text);
          if (!gate() || actionLock.current) return;
          actionLock.current = true;
          setBusy(true);
          setError(undefined);
          const body = { body: text };
          try {
            if (!text.trim() || Array.from(text).length > limit)
              throw new Error(`请填写 1–${limit} 个字符的评论`);
            await api("createComment", body, {
              params: { workId: work.id },
              key: intent.key(body),
            });
            intent.reset();
            setText("");
            sessionStorage.removeItem(`htw.comment.${work.id}`);
            await refreshComments(work.id);
          } catch (failure) {
            setError(failure);
          } finally {
            setBusy(false);
            actionLock.current = false;
          }
        }}
      >
        <label className="field">
          <span>评论内容</span>
          <textarea
            aria-label="评论内容"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="输入评论"
            required
            rows={3}
            disabled={busy}
          />
          <small>
            {Array.from(text).length} / {limit}
          </small>
        </label>
        <Button character="aru" busy={busy} type="submit">
          {session ? "发布评论" : "登录后评论"} <ArrowUpRight size={14} />
        </Button>
      </form>
      <Notice error={error} />
      <Notice error={comments.error} />
      {comments.isPending && <Loading />}
      {comments.data?.pages
        .flatMap((page) => page.items)
        .map((comment) => (
          <CommentThread key={comment.id} root={comment} limit={limit} />
        ))}
      {comments.data?.pages[0].items.length === 0 && (
        <p className="muted">暂无评论</p>
      )}
      <More
        hasMore={!!comments.hasNextPage}
        load={() => void comments.fetchNextPage()}
        busy={comments.isFetchingNextPage}
      />
    </section>
  );
}
