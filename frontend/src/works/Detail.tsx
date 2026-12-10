import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Star, Heart, MessageCircle, Trash2 } from "lucide-react";
import { api, ApiError, refreshSession } from "../api/client";
import { queryClient, syncInteraction, syncWork } from "../api/cache";
import {
  Artwork,
  Button,
  Empty,
  Loading,
  Notice,
  Page,
  kindNames,
} from "../shared/ui";
import { useAuth, useLoginGate } from "../shared/hooks";
import { UserName } from "../shared/UserName";
import { ReportButton } from "../reports/ReportButton";
import Comments from "./Comments";
import type { WorkDetail } from "../api/generated";
import { AnimatedNumber, Reveal } from "../shared/animation";
import { coverName } from "../shared/cover-transition";
import { localPreferences } from "../settings/preferences";
import { Markdown } from "../shared/Markdown";
function Media({ work }: { work: WorkDetail }) {
  const asset = work.assets[0];
  const [failed, setFailed] = useState(false);
  const [mediaUrl, setMediaUrl] = useState(asset?.url);
  const player = useRef<HTMLMediaElement | null>(null);
  const retried = useRef(false);
  const request = useRef(new AbortController());
  const playback = useRef<{
    time: number;
    playing: boolean;
    rate: number;
    volume: number;
    muted: boolean;
  } | null>(null);
  useEffect(() => {
    setFailed(false);
    setMediaUrl(asset?.url);
    retried.current = false;
    playback.current = null;
    request.current = new AbortController();
    return () => request.current.abort();
  }, [work.id, asset?.id, asset?.url]);
  const { session } = useAuth();
  const { data: settings } = useQuery({
    queryKey: ["settings", session?.user.id],
    queryFn: ({ signal }) => api("getSettings", undefined, { signal }),
    enabled: !!session,
  });
  const { data: capabilities } = useQuery({
    queryKey: ["capabilities"],
    queryFn: ({ signal }) => api("getCapabilities", undefined, { signal }),
  });
  const autoPlayMedia = session
    ? settings?.autoPlayMedia
    : localPreferences().autoPlayMedia;
  const play = (e: React.SyntheticEvent<HTMLMediaElement>) => {
    document.querySelectorAll<HTMLMediaElement>("audio,video").forEach((el) => {
      if (el !== e.currentTarget) el.pause();
    });
  };
  async function retryMedia() {
    if (retried.current || !asset || !player.current) {
      setFailed(true);
      return;
    }
    retried.current = true;
    const element = player.current;
    playback.current ??= {
      time: element.currentTime,
      playing: !element.paused,
      rate: element.playbackRate,
      volume: element.volume,
      muted: element.muted,
    };
    const signal = request.current.signal;
    try {
      if (mediaUrl?.includes("/media/private/")) await refreshSession();
      if (signal.aborted) return;
      const latest = await api("getAsset", undefined, {
        params: { assetId: asset.id },
        signal,
      });
      if (signal.aborted) return;
      if (!latest.url) throw new Error("媒体暂不可用");
      setFailed(false);
      setMediaUrl(latest.url);
      if (latest.url === mediaUrl) player.current?.load();
    } catch {
      if (!signal.aborted) setFailed(true);
    }
  }
  const mediaProps = {
    ref: (element: HTMLMediaElement | null) => {
      player.current = element;
    },
    controls: true,
    preload: "metadata" as const,
    onPlay: play,
    onError: () => void retryMedia(),
    onLoadedMetadata: () => {
      const element = player.current;
      const saved = playback.current;
      if (!element || !saved) return;
      playback.current = null;
      element.currentTime = Number.isFinite(element.duration)
        ? Math.min(saved.time, element.duration)
        : saved.time;
      element.playbackRate = saved.rate;
      element.volume = saved.volume;
      element.muted = saved.muted;
      if (saved.playing) void element.play().catch(() => {});
      else element.pause();
    },
    autoPlay: autoPlayMedia && document.visibilityState === "visible",
  };
  if (work.kind === "TEXT")
    return (
      <article className="detail-text">
        <Markdown>{work.body}</Markdown>
        <span className="text-signature">
          — <UserName user={work.author} />
        </span>
      </article>
    );
  if (work.kind === "IMAGE")
    return (
      <div className="image-group">
        {work.assets.map((a, index) => (
          <figure key={a.id}>
            {a.url ? (
              <img
                src={a.url}
                alt={work.title}
                width={a.width ?? undefined}
                height={a.height ?? undefined}
                className={index === 0 ? "detail-hero" : undefined}
                data-work-cover={work.id}
                style={
                  index === 0
                    ? { viewTransitionName: coverName(work.id) }
                    : undefined
                }
                onError={(e) => {
                  e.currentTarget.hidden = true;
                  e.currentTarget.parentElement!.classList.add(
                    "media-unavailable",
                  );
                }}
              />
            ) : (
              <p>图片正在准备</p>
            )}
          </figure>
        ))}
      </div>
    );
  if (work.kind === "MUSIC_LINK" && work.musicLink) {
    const m = work.musicLink;
    const canEmbed =
      m.playback.mode === "EMBED" &&
      capabilities?.musicEmbedProviders.includes(m.provider) &&
      m.playback.embedUrl?.startsWith("https://");
    return (
      <div className="music-detail">
        <Artwork work={work} sharedCover />
        <p>
          {m.title || work.title} {m.artist && ` / ${m.artist}`}
        </p>
        {!canEmbed ? (
          <a
            className="button primary"
            href={m.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            在原平台打开 <ArrowUpRight size={16} />
          </a>
        ) : (
          m.playback.embedUrl && (
            <iframe
              src={m.playback.embedUrl}
              title={m.title || "官方音乐播放器"}
              sandbox="allow-scripts allow-same-origin allow-popups"
              allow="encrypted-media"
            />
          )
        )}
      </div>
    );
  }
  return (
    <div
      className={`media-detail${work.kind === "VIDEO" ? " media-visual" : ""}`}
    >
      {work.kind === "AUDIO" && <Artwork work={work} sharedCover />}
      <Notice
        message={
          failed ? "资源暂时无法播放，请检查登录状态或重试。" : undefined
        }
      />
      {failed && (
        <Button
          onClick={() => {
            retried.current = false;
            void retryMedia();
          }}
        >
          重试播放
        </Button>
      )}
      {mediaUrl && asset ? (
        work.kind === "VIDEO" ? (
          <video
            key={mediaUrl}
            {...mediaProps}
            width={asset.width ?? undefined}
            height={asset.height ?? undefined}
            playsInline
            poster={work.cover?.url}
          >
            <source src={mediaUrl} type={asset.mimeType} />
            <track kind="captions" />
          </video>
        ) : (
          <audio key={mediaUrl} {...mediaProps} src={mediaUrl} />
        )
      ) : (
        <p>媒体暂不可用</p>
      )}
    </div>
  );
}
export default function Detail() {
  const { workId = "" } = useParams(),
    navigate = useNavigate(),
    location = useLocation(),
    gate = useLoginGate(),
    { session } = useAuth();
  const query = useQuery({
    queryKey: ["work", workId],
    queryFn: ({ signal }) =>
      api("getWork", undefined, { params: { workId }, signal }),
    refetchInterval: (q) =>
      q.state.data?.status === "PROCESSING" &&
      document.visibilityState === "visible"
        ? 2500
        : false,
  });
  const [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false),
    actionLock = useRef(false),
    resumed = useRef(false);
  const work = query.data;
  useEffect(() => {
    if (work?.status === "PUBLISHED") syncWork(work);
  }, [work]);
  async function interaction(action: "like" | "bookmark") {
    if (
      !work ||
      !gate(JSON.stringify({ type: action, workId })) ||
      actionLock.current
    )
      return;
    actionLock.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const active =
        action === "like" ? work.viewer.liked : work.viewer.bookmarked;
      const operation =
        action === "like"
          ? active
            ? "unlikeWork"
            : "likeWork"
          : active
            ? "unbookmarkWork"
            : "bookmarkWork";
      const value = await api(operation, undefined, { params: { workId } });
      syncInteraction(value);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
      actionLock.current = false;
    }
  }
  useEffect(() => {
    if (!work || !session || resumed.current) return;
    const stored = sessionStorage.getItem("htw.intent");
    if (!stored) return;
    try {
      const pending = JSON.parse(stored);
      if (
        pending.workId === workId &&
        ["like", "bookmark"].includes(pending.type)
      ) {
        resumed.current = true;
        sessionStorage.removeItem("htw.intent");
        void interaction(pending.type);
      }
    } catch {}
  }, [work, session]);
  if (query.isPending) return <Loading />;
  if (query.error)
    return (
      <Page title="作品无法加载">
        <Notice error={query.error} />
        <Empty>作品可能已被移除，或者还未公开。</Empty>
      </Page>
    );
  if (!work) return null;
  return (
    <Page
      eyebrow={`${kindNames[work.kind]} / ${new Date(work.createdAt).toLocaleDateString("zh-CN")}`}
      title={
        <>
          {work.title}
          {work.featured && <span className="featured-badge">精华</span>}
        </>
      }
    >
      <div className="detail-layout">
        <div className="detail-main">
          <Media work={work} />
          {work.kind !== "TEXT" && work.body && (
            <Reveal>
              <div className="work-body">
                <Markdown>{work.body}</Markdown>
              </div>
            </Reveal>
          )}
          <div className="detail-actions">
            <Button
              className={work.viewer.liked ? "selected" : ""}
              busy={busy}
              onClick={() => interaction("like")}
              aria-pressed={work.viewer.liked}
            >
              <Heart
                size={17}
                fill={work.viewer.liked ? "currentColor" : "none"}
              />
              <AnimatedNumber value={work.stats.likeCount} /> 喜欢
            </Button>
            <Button
              className={`bookmark-action ${work.viewer.bookmarked ? "selected" : ""}`}
              busy={busy}
              onClick={() => interaction("bookmark")}
              aria-pressed={work.viewer.bookmarked}
            >
              <Star
                size={17}
                fill={work.viewer.bookmarked ? "currentColor" : "none"}
              />
              <AnimatedNumber value={work.stats.bookmarkCount} /> 收藏
            </Button>
            <span>
              <MessageCircle size={16} />
              {work.stats.commentCount}
            </span>
          </div>
          <Notice error={error} />
          {work.status === "PUBLISHED" && (
            <ReportButton targetType="WORK" targetId={work.id} />
          )}
          <Comments key={work.id} work={work} />
        </div>
        <aside className="detail-aside">
          <Link
            to={`/users/${encodeURIComponent(work.author.id)}`}
            className="author-block"
          >
            <span className="avatar large">
              {work.author.avatarUrl ? (
                <img src={work.author.avatarUrl} alt="作者头像" />
              ) : (
                work.author.displayName[0]
              )}
            </span>
            <h3>
              <UserName user={work.author} /> <ArrowUpRight size={16} />
            </h3>
            <small>@{work.author.username}</small>
            <p>{work.author.bio}</p>
          </Link>
          {work.viewer.isOwner && (
            <div className="owner-tools">
              {work.status === "PUBLISHED" && (
                <Link
                  className="button"
                  to={`/works/${encodeURIComponent(workId)}/edit`}
                  state={location.state}
                >
                  编辑作品
                </Link>
              )}
              {work.status !== "PUBLISHED" && (
                <Link
                  className="button"
                  to={`/publish/${encodeURIComponent(workId)}`}
                >
                  管理草稿 · {work.status}
                </Link>
              )}
              <Button onClick={() => setConfirm(true)}>
                <Trash2 size={15} />
                删除作品
              </Button>
              {confirm && (
                <div className="delete-confirm">
                  <p>作品删除后将退出所有公开列表。确认删除？</p>
                  <Button
                    busy={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await api("deleteWork", undefined, {
                          params: { workId },
                          version: work.version,
                        });
                        queryClient.invalidateQueries();
                        window.dispatchEvent(
                          new CustomEvent("htw:deleted", { detail: workId }),
                        );
                        navigate("/me/works");
                      } catch (e) {
                        if (e instanceof ApiError && e.status === 412)
                          await query.refetch();
                        setError(e);
                      } finally {
                        setBusy(false);
                        setConfirm(false);
                      }
                    }}
                  >
                    确认删除
                  </Button>
                  <Button onClick={() => setConfirm(false)}>取消</Button>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </Page>
  );
}
