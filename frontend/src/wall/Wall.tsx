import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, LocateFixed, RefreshCw } from "lucide-react";
import {
  centeredCamera,
  resizedCamera,
  wallScale,
  BLOCK_HEIGHT,
  BLOCK_WIDTH,
  pixel,
  reflow,
  slotsForBlock,
  template,
  visibleBlocks,
  type Rect,
} from "./geometry";
import { MotionDirector } from "./motion";
import {
  cancelFeed,
  discoverSlots,
  feedSnapshot,
  loadFeed,
  refreshFeed,
  setFeaturedFilter,
  saveWall,
  subscribeFeed,
  wallMemory,
} from "../feed/provider";
import { Artwork } from "../shared/ui";
import { useReducedMotion } from "../shared/hooks";
import { prepareWork, transitionRoute } from "../shared/cover-transition";
import { glideFinished, glideOffset } from "./inertia";
import {
  activateSlot,
  requestWallAction,
  type WallAction,
} from "./interaction";

let wallEntered = false;

function Block({
  column,
  row,
  selectedSlot,
  onActivate,
  onClear,
  dragging,
  reduced,
  pendingSlot,
}: {
  column: number;
  row: number;
  selectedSlot: string | null;
  onActivate: (id: string | null, key: string) => void;
  onClear: () => void;
  dragging: React.RefObject<boolean>;
  reduced: boolean;
  pendingSlot: string | null;
}) {
  const elements = useRef<(HTMLButtonElement | null)[]>([]),
    director = useRef<MotionDirector | null>(null);
  const slots = useMemo(() => slotsForBlock(column, row), [column, row]);
  const selectedIndex = slots.findIndex((slot) => slot.key === selectedSlot);
  const target = selectedIndex < 0 ? null : selectedIndex;
  useLayoutEffect(() => {
    const commit = (rects: Rect[]) =>
      rects.forEach((r, i) => {
        const el = elements.current[i];
        if (el) {
          el.style.transform = `translate3d(${r.x}px,${r.y}px,0)`;
          el.style.width = `${r.width}px`;
          el.style.height = `${r.height}px`;
        }
      });
    const rects = template(column, row).map(pixel);
    commit(rects);
    director.current = new MotionDirector(rects, commit);
    return () => {
      director.current?.destroy();
    };
  }, [column, row]);
  useEffect(
    () => director.current?.to(reflow(column, row, target).map(pixel), reduced),
    [column, row, target, reduced],
  );
  return (
    <div
      className="wall-block"
      data-block={`${column},${row}`}
      style={{
        transform: `translate(${column * BLOCK_WIDTH}px,${row * BLOCK_HEIGHT}px)`,
      }}
    >
      {slots.map((slot, i) => {
        const id = wallMemory.slots[slot.key],
          w = id ? wallMemory.items[id] : undefined;
        const interactive = !!w;
        return (
          <button
            ref={(el) => {
              elements.current[i] = el;
            }}
            key={slot.key}
            data-slot={slot.key}
            data-work-id={w?.id}
            style={
              {
                "--arrival-delay": `${i * 16}ms`,
              } as CSSProperties
            }
            className={`wall-tile ${target === i ? "previewing is-selected" : ""} ${w ? "" : "is-empty"}`}
            aria-label={
              w
                ? `${w.title}，${w.author.displayName}，${target === i ? "再次点击进入详情" : "点击展开作品"}`
                : undefined
            }
            tabIndex={interactive ? 0 : -1}
            aria-hidden={!interactive}
            aria-pressed={interactive ? target === i : undefined}
            aria-busy={pendingSlot === slot.key || undefined}
            onFocus={() => {
              wallMemory.focus = slot.key;
              saveWall();
            }}
            onClick={(e) => {
              if (dragging.current) {
                e.preventDefault();
                return;
              }
              if (!interactive) return;
              e.currentTarget.focus({ preventScroll: true });
              wallMemory.focus = slot.key;
              onActivate(w?.id || null, slot.key);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                onClear();
                e.currentTarget.blur();
              }
              if (e.key.startsWith("Arrow")) {
                e.preventDefault();
                const nodes = Array.from(
                  document.querySelectorAll<HTMLButtonElement>(
                    ".wall-tile[aria-pressed]",
                  ),
                );
                const current = e.currentTarget.getBoundingClientRect();
                const cx = current.x + current.width / 2,
                  cy = current.y + current.height / 2;
                const next = nodes
                  .filter((n) => n !== e.currentTarget)
                  .map((n) => {
                    const r = n.getBoundingClientRect(),
                      dx = r.x + r.width / 2 - cx,
                      dy = r.y + r.height / 2 - cy;
                    const forward =
                      e.key === "ArrowRight"
                        ? dx
                        : e.key === "ArrowLeft"
                          ? -dx
                          : e.key === "ArrowDown"
                            ? dy
                            : -dy;
                    const sideways =
                      e.key === "ArrowRight" || e.key === "ArrowLeft" ? dy : dx;
                    return {
                      n,
                      score:
                        forward > 0
                          ? forward + Math.abs(sideways) * 3
                          : Infinity,
                    };
                  })
                  .sort((a, b) => a.score - b.score)[0];
                if (next && Number.isFinite(next.score)) next.n.focus();
              }
            }}
          >
            {w ? (
              <Artwork
                work={w}
                priority={column === 0 && row === 0}
                sharedCover={target === i}
                wallCard
              />
            ) : null}
            {w && target === i && (
              <span className="open-hint">
                {pendingSlot === slot.key ? "正在进入…" : "再次点击，进入详情"}
              </span>
            )}
            {w && (
              <ArrowUpRight
                className="wall-open-arrow"
                size={17}
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

export default function Wall() {
  useSyncExternalStore(subscribeFeed, feedSnapshot);
  const navigate = useNavigate(),
    reduced = useReducedMotion();
  const world = useRef<HTMLDivElement>(null),
    viewport = useRef<HTMLDivElement>(null),
    camera = useRef(
      resizedCamera(wallMemory.camera, wallMemory.viewport, {
        width: window.innerWidth,
        height: window.innerHeight,
      }),
    ),
    dragging = useRef(false),
    pointer = useRef<{
      id: number;
      x: number;
      y: number;
      cx: number;
      cy: number;
      lx: number;
      ly: number;
      time: number;
      vx: number;
      vy: number;
    } | null>(null),
    raf = useRef(0),
    lastClip = useRef({ x: Infinity, y: Infinity }),
    blockedUntil = useRef(0);
  const glide = useRef(0);
  const opening = useRef<string | null>(null);
  const [size, setSize] = useState({
      width: window.innerWidth,
      height: window.innerHeight,
    }),
    [clip, setClip] = useState({ ...camera.current }),
    [moving, setMoving] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(
    wallMemory.selectedSlot,
  );
  const [intro, setIntro] = useState(() => !wallEntered && !reduced);
  const [pendingSlot, setPendingSlot] = useState<string | null>(null);
  useEffect(() => {
    wallEntered = true;
    const timer = setTimeout(() => setIntro(false), 720);
    return () => clearTimeout(timer);
  }, []);
  const selection = useRef(selectedSlot);
  const clearSelection = () => {
    opening.current = null;
    setPendingSlot(null);
    selection.current = null;
    setSelectedSlot(null);
    wallMemory.selectedSlot = null;
    saveWall();
  };
  const activate = (id: string | null, key: string) => {
    const next = activateSlot(selection.current, key, id !== null);
    selection.current = next.selectedSlot;
    setSelectedSlot(next.selectedSlot);
    wallMemory.selectedSlot = next.selectedSlot;
    saveWall();
    if (!id) {
      opening.current = null;
      setPendingSlot(null);
      return;
    }
    if (next.open) {
      if (opening.current === key) return;
      opening.current = key;
      setPendingSlot(key);
      void prepareWork(id)
        .then(() => {
          if (
            viewport.current &&
            opening.current === key &&
            selection.current === key
          )
            transitionRoute(() => navigate(`/works/${encodeURIComponent(id)}`));
        })
        .finally(() => {
          if (opening.current === key) {
            opening.current = null;
            if (viewport.current) setPendingSlot(null);
          }
        });
    } else {
      opening.current = null;
      setPendingSlot(null);
      void prepareWork(id);
    }
  };
  const scale = wallScale(size.width);
  const blocks = useMemo(
    () => visibleBlocks(clip, size, scale),
    [clip, size, scale],
  );
  const orderedSlots = useMemo(
    () =>
      blocks.flatMap((b) =>
        slotsForBlock(b.column, b.row).map((slot) => slot.key),
      ),
    [blocks],
  );
  useEffect(() => {
    discoverSlots(orderedSlots);
  }, [orderedSlots]);
  const paint = useCallback(() => {
    raf.current = 0;
    const c = camera.current;
    if (world.current)
      world.current.style.transform = `translate3d(${c.x}px,${c.y}px,0) scale(${scale})`;
    wallMemory.camera = { ...c };
    wallMemory.viewport = { ...size };
    if (
      Math.abs(c.x - lastClip.current.x) > 100 ||
      Math.abs(c.y - lastClip.current.y) > 100
    ) {
      lastClip.current = { ...c };
      setClip({ ...c });
    }
  }, [scale, size]);
  const schedule = () => {
    if (!raf.current) raf.current = requestAnimationFrame(paint);
  };
  const stopGlide = useCallback(() => {
    cancelAnimationFrame(glide.current);
    glide.current = 0;
  }, []);
  const startGlide = (vx: number, vy: number) => {
    stopGlide();
    if (reduced || Math.hypot(vx, vy) < 0.035) return;
    const from = { ...camera.current },
      start = performance.now();
    const tick = (now: number) => {
      glide.current = 0;
      if (document.hidden) {
        saveWall();
        return;
      }
      const elapsed = now - start;
      camera.current = {
        x: from.x + glideOffset(vx, elapsed),
        y: from.y + glideOffset(vy, elapsed),
      };
      paint();
      if (!glideFinished(elapsed)) glide.current = requestAnimationFrame(tick);
      else saveWall();
    };
    glide.current = requestAnimationFrame(tick);
  };
  useEffect(() => {
    if (reduced) stopGlide();
    const stop = () => {
      stopGlide();
      saveWall();
    };
    window.addEventListener("pointerdown", stop, { passive: true });
    document.addEventListener("visibilitychange", stop);
    return () => {
      stopGlide();
      window.removeEventListener("pointerdown", stop);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [reduced, stopGlide]);
  const previousSize = useRef({
    width: window.innerWidth,
    height: window.innerHeight,
  });
  useLayoutEffect(() => {
    camera.current = resizedCamera(camera.current, previousSize.current, size);
    previousSize.current = size;
    paint();
  }, [paint, size]);
  useEffect(() => {
    const observer = new ResizeObserver((entries) =>
      setSize((previous) => {
        const { width, height } = entries[0].contentRect;
        return previous.width === width && previous.height === height
          ? previous
          : { width, height };
      }),
    );
    observer.observe(viewport.current!);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      stopGlide();
      camera.current.x -= e.shiftKey ? e.deltaY : e.deltaX;
      camera.current.y -= e.shiftKey ? e.deltaX : e.deltaY;
      schedule();
    };
    const node = viewport.current!;
    node.addEventListener("wheel", wheel, { passive: false });
    return () => {
      observer.disconnect();
      node.removeEventListener("wheel", wheel);
      cancelAnimationFrame(raf.current);
      saveWall();
    };
  }, [paint]);
  useEffect(() => {
    if (wallMemory.focus) {
      const node = document.querySelector<HTMLButtonElement>(
        `[data-slot="${wallMemory.focus}"]`,
      );
      node?.focus({ preventScroll: true });
    }
    return () => cancelFeed();
  }, []);
  useEffect(() => {
    const listener = (event: Event) => {
      const action = (event as CustomEvent<WallAction>).detail;
      if (action === "clear" || action === "explore") clearSelection();
      if (action === "center" || action === "explore") {
        stopGlide();
        camera.current = centeredCamera(size.width, size.height);
        paint();
      }
      if (action === "explore" || (action === "retry" && wallMemory.expired)) {
        refreshFeed();
        clearSelection();
        stopGlide();
        camera.current = centeredCamera(size.width, size.height);
        paint();
        setClip({ ...camera.current });
        discoverSlots(
          visibleBlocks(camera.current, size, scale).flatMap((b) =>
            slotsForBlock(b.column, b.row).map((slot) => slot.key),
          ),
        );
      } else if (action === "retry") void loadFeed();
    };
    window.addEventListener("htw:wall-action", listener);
    return () => window.removeEventListener("htw:wall-action", listener);
  }, [orderedSlots, paint]);
  const finish = (e: React.PointerEvent) => {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    if (dragging.current) {
      if (e.type === "pointerup") {
        camera.current = {
          x: p.cx + e.clientX - p.x,
          y: p.cy + e.clientY - p.y,
        };
        paint();
      }
      blockedUntil.current = performance.now() + 180;
      setMoving(false);
      if (e.type === "pointerup" && performance.now() - p.time < 90)
        startGlide(p.vx, p.vy);
    }
    pointer.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    saveWall();
    dragging.current = false;
  };
  return (
    <main
      className={`wall ${moving ? "is-dragging" : ""} ${intro ? "wall-arriving" : ""}`}
      ref={viewport}
      aria-label="可向四个方向拖动的作品墙"
      data-still={reduced || undefined}
      onDragStartCapture={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        stopGlide();
        if (e.key === "Escape") clearSelection();
      }}
      onFocusCapture={(e) => {
        if (!(e.target instanceof HTMLButtonElement) || !e.target.dataset.slot)
          return;
        if (!e.target.matches(":focus-visible")) return;
        const rect = e.target.getBoundingClientRect(),
          bounds = viewport.current!.getBoundingClientRect();
        let dx = 0,
          dy = 0;
        if (rect.left < bounds.left + 12) dx = bounds.left + 12 - rect.left;
        else if (rect.right > bounds.right - 12)
          dx = bounds.right - 12 - rect.right;
        if (rect.top < bounds.top + 60) dy = bounds.top + 60 - rect.top;
        else if (rect.bottom > bounds.bottom - 12)
          dy = bounds.bottom - 12 - rect.bottom;
        if (dx || dy) {
          camera.current = {
            x: camera.current.x + dx,
            y: camera.current.y + dy,
          };
          schedule();
        }
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || e.isPrimary === false) return;
        const element = e.target as HTMLElement;
        if (element.closest(".wall-chrome")) return;
        stopGlide();
        setIntro(false);
        // Keep native image dragging and text selection from stealing the gesture.
        e.preventDefault();
        const owner =
          element.closest<HTMLElement>(".wall-tile") || e.currentTarget;
        owner.setPointerCapture(e.pointerId);
        pointer.current = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          cx: camera.current.x,
          cy: camera.current.y,
          lx: e.clientX,
          ly: e.clientY,
          time: performance.now(),
          vx: 0,
          vy: 0,
        };
        dragging.current = false;
      }}
      onPointerMove={(e) => {
        const p = pointer.current;
        if (!p || p.id !== e.pointerId) return;
        const dx = e.clientX - p.x,
          dy = e.clientY - p.y;
        const now = performance.now(),
          dt = Math.max(1, now - p.time);
        p.vx = p.vx * 0.35 + ((e.clientX - p.lx) / dt) * 0.65;
        p.vy = p.vy * 0.35 + ((e.clientY - p.ly) / dt) * 0.65;
        p.lx = e.clientX;
        p.ly = e.clientY;
        p.time = now;
        if (!dragging.current && Math.hypot(dx, dy) > 6) {
          opening.current = null;
          setPendingSlot(null);
          dragging.current = true;
          setMoving(true);
          // The viewport stays mounted while cards are clipped during a long pan.
          viewport.current!.setPointerCapture(e.pointerId);
        }
        if (dragging.current) {
          camera.current = { x: p.cx + dx, y: p.cy + dy };
          schedule();
        }
      }}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={(e) => {
        if (e.target === e.currentTarget) finish(e);
      }}
      onClickCapture={(e) => {
        if (performance.now() < blockedUntil.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <div className="wall-world" ref={world}>
        {blocks.map((b) => (
          <Block
            key={b.key}
            column={b.column}
            row={b.row}
            dragging={dragging}
            reduced={reduced}
            pendingSlot={pendingSlot}
            selectedSlot={selectedSlot}
            onActivate={activate}
            onClear={clearSelection}
          />
        ))}
      </div>
      <header className="wall-chrome wall-heading">
        <span className="wall-wordmark">
          世界在此<span>.</span>
        </span>
        <span className="wall-subtitle">作品墙</span>
      </header>
      <div className="wall-chrome wall-status" role="status">
        {wallMemory.expired
          ? "浏览会话已过期，刷新以查看最新作品"
          : wallMemory.error
            ? wallMemory.error
            : !wallMemory.loaded
              ? "正在加载作品…"
              : !wallMemory.order.length
                ? wallMemory.featured
                  ? "还没有精华作品"
                  : "还没有公开作品"
                : wallMemory.loading
                  ? "正在加载更早的作品…"
                  : !wallMemory.hasMore
                    ? `共 ${Object.keys(wallMemory.items).length} 件作品 · 已全部展示`
                    : "拖动浏览 · 中心较新，向外更早"}
        {(wallMemory.error || wallMemory.expired) && (
          <button type="button" onClick={() => requestWallAction("retry")}>
            重新加载
          </button>
        )}
      </div>
      <div className="wall-chrome wall-toolbar" aria-label="作品墙操作">
        <button
          type="button"
          aria-pressed={wallMemory.featured}
          onClick={() => {
            setFeaturedFilter(!wallMemory.featured);
            requestWallAction("explore");
          }}
        >
          精华作品
        </button>
        <button type="button" onClick={() => requestWallAction("center")}>
          <LocateFixed size={16} />
          回到中心
        </button>
        <button type="button" onClick={() => requestWallAction("explore")}>
          <RefreshCw size={15} />
          刷新作品
        </button>
      </div>
    </main>
  );
}
