import { api, ApiError, getAuth } from "../api/client";
import type { FeedPage, InteractionState, WorkCard } from "../api/generated";
import {
  centeredCamera,
  chronologicalSlots,
  visibleSlotCount,
} from "../wall/geometry";

type Memory = {
  featured: boolean;
  camera: { x: number; y: number };
  viewport: { width: number; height: number };
  slots: Record<string, string>;
  order: string[];
  items: Record<string, WorkCard>;
  requested: number;
  cursor: string | null;
  hasMore: boolean;
  loaded: boolean;
  loading: boolean;
  focus: string | null;
  selectedSlot: string | null;
  expired: boolean;
  error: string | null;
  feedSession: FeedPage["feedSession"] | null;
};
const key = "htw.wall.v3";
function initial(featured = false): Memory {
  return {
    featured,
    camera: centeredCamera(
      globalThis.innerWidth || 1280,
      globalThis.innerHeight || 900,
    ),
    viewport: {
      width: globalThis.innerWidth || 1280,
      height: globalThis.innerHeight || 900,
    },
    slots: {},
    order: [],
    items: {},
    requested: 0,
    cursor: null,
    hasMore: true,
    loaded: false,
    loading: false,
    focus: null,
    selectedSlot: null,
    expired: false,
    error: null,
    feedSession: null,
  };
}
function restore(): Memory {
  try {
    sessionStorage.removeItem("htw.wall.v1");
    sessionStorage.removeItem("htw.wall.v2");
    const value = sessionStorage.getItem(key);
    if (!value) return initial();
    const saved = JSON.parse(value);
    if (!Array.isArray(saved.order) || !saved.slots || !saved.items)
      return initial();
    return { ...initial(), ...saved, loading: false };
  } catch {
    return initial();
  }
}
export const wallMemory = restore();
Object.values(wallMemory.items).forEach(
  (w) =>
    (w.viewer = {
      liked: false,
      bookmarked: false,
      isOwner: w.author.id === getAuth().session?.user.id,
    }),
);
export function saveWall() {
  try {
    sessionStorage.setItem(key, JSON.stringify(wallMemory));
  } catch {
    /* Browsing still works if browser storage is unavailable or full. */
  }
}
const listeners = new Set<() => void>();
let revision = 0;
let flight: Promise<void> | undefined;
let controller: AbortController | undefined;
let generation = 0;
export const subscribeFeed = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const feedSnapshot = () => revision;
function emit() {
  revision++;
  saveWall();
  listeners.forEach((fn) => fn());
}
const needsContent = () => wallMemory.order.length < wallMemory.requested;
export function discoverSlots(keys: string[]) {
  if (!wallMemory.hasMore) return;
  wallMemory.requested = Math.max(wallMemory.requested, visibleSlotCount(keys));
  if (needsContent() && !wallMemory.error) void loadFeed();
}
export async function loadFeed() {
  if (flight || wallMemory.expired || !wallMemory.hasMore) return flight;
  const request = new AbortController();
  controller = request;
  const currentGeneration = generation;
  wallMemory.loading = true;
  wallMemory.error = null;
  // Assign flight before the request can complete, even with a synchronous test transport.
  flight = Promise.resolve().then(async () => {
    emit();
    try {
      const page = await api("getFeed", undefined, {
        query: {
          limit: 24,
          cursor: wallMemory.cursor || undefined,
          featured: String(wallMemory.featured),
        },
        signal: request.signal,
      });
      if (currentGeneration !== generation || request.signal.aborted) return;
      const known = new Set(wallMemory.order);
      for (const item of page.items) {
        if (!known.has(item.id)) {
          known.add(item.id);
          wallMemory.order.push(item.id);
          const slot = chronologicalSlots(wallMemory.order.length).at(-1)!;
          wallMemory.slots[slot.key] = item.id;
        }
        wallMemory.items[item.id] = item;
      }
      wallMemory.cursor = page.nextCursor;
      wallMemory.hasMore = page.hasMore;
      wallMemory.loaded = true;
      wallMemory.feedSession = page.feedSession;
    } catch (error) {
      if (currentGeneration !== generation || request.signal.aborted) return;
      if (error instanceof ApiError && error.code === "FEED_SESSION_EXPIRED")
        wallMemory.expired = true;
      else
        wallMemory.error =
          error instanceof Error ? error.message : "作品加载失败";
    } finally {
      if (currentGeneration !== generation) return;
      wallMemory.loading = false;
      flight = undefined;
      emit();
      if (
        !request.signal.aborted &&
        listeners.size &&
        !wallMemory.error &&
        !wallMemory.expired &&
        wallMemory.hasMore &&
        needsContent()
      )
        void loadFeed();
    }
  });
  return flight;
}
export function cancelFeed() {
  generation++;
  controller?.abort();
  flight = undefined;
  wallMemory.loading = false;
}
export function refreshFeed() {
  cancelFeed();
  Object.assign(wallMemory, initial(wallMemory.featured));
  emit();
}
export function setFeaturedFilter(featured: boolean) {
  if (wallMemory.featured === featured) return;
  cancelFeed();
  Object.assign(wallMemory, initial(featured));
  emit();
}
if (typeof window !== "undefined") {
  window.addEventListener("htw:featured", () => {
    if (wallMemory.featured) refreshFeed();
  });
  window.addEventListener("htw:work", ((event: CustomEvent<WorkCard>) => {
    if (wallMemory.items[event.detail.id]) {
      wallMemory.items[event.detail.id] = event.detail;
      emit();
    }
  }) as EventListener);
  window.addEventListener("htw:interaction", ((
    event: CustomEvent<InteractionState>,
  ) => {
    const v = event.detail,
      w = wallMemory.items[v.workId];
    if (w) {
      w.viewer = { ...w.viewer, liked: v.liked, bookmarked: v.bookmarked };
      w.stats = {
        ...w.stats,
        likeCount: v.likeCount,
        bookmarkCount: v.bookmarkCount,
      };
      emit();
    }
  }) as EventListener);
  window.addEventListener("htw:identity", () => {
    Object.values(wallMemory.items).forEach(
      (w) => (w.viewer = { liked: false, bookmarked: false, isOwner: false }),
    );
    emit();
  });
  window.addEventListener("htw:deleted", ((event: CustomEvent<string>) => {
    delete wallMemory.items[event.detail];
    Object.entries(wallMemory.slots).forEach(([slot, id]) => {
      if (id === event.detail) delete wallMemory.slots[slot];
    });
    // A deleted work leaves its position free; other cards stay where they were.
    emit();
  }) as EventListener);
}
