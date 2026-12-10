import { beforeEach, describe, expect, it, vi } from "vitest";
import { setTransport } from "../src/api/client";
import { mockFetch, setMockScenario } from "./mocks/server";
import {
  chronologicalSlots,
  slotsForBlock,
  WALL_ORIGIN,
} from "../src/wall/geometry";
import {
  cancelFeed,
  discoverSlots,
  loadFeed,
  refreshFeed,
  setFeaturedFilter,
  saveWall,
  wallMemory,
} from "../src/feed/provider";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "window", {
    value: new EventTarget(),
    configurable: true,
  });
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setTransport(mockFetch);
  setFeaturedFilter(false);
  refreshFeed();
});
const all = () => chronologicalSlots(80).map((slot) => slot.key);
async function complete() {
  discoverSlots(all());
  await loadFeed();
  await loadFeed();
}
describe("chronological wall with one position per work", () => {
  it("places publications from the fixed centre outward and never creates visual copies", async () => {
    await complete();
    expect(wallMemory.hasMore).toBe(false);
    expect(wallMemory.order).toHaveLength(32);
    expect(Object.values(wallMemory.slots)).toHaveLength(32);
    expect(new Set(Object.values(wallMemory.slots)).size).toBe(32);
    const slots = chronologicalSlots(32);
    expect(slots[0].key).toBe("0,0:0");
    const ordered = slots.map(
      (slot) => wallMemory.items[wallMemory.slots[slot.key]],
    );
    for (let i = 1; i < ordered.length; i++) {
      const previous = ordered[i - 1],
        current = ordered[i];
      expect(Date.parse(previous.publishedAt!)).toBeGreaterThanOrEqual(
        Date.parse(current.publishedAt!),
      );
      if (previous.publishedAt === current.publishedAt)
        expect(previous.id >= current.id).toBe(true);
    }
    expect(Object.keys(wallMemory.slots).length).toBeLessThan(all().length);
  });
  it("gives the same works the same positions regardless of pan direction", async () => {
    discoverSlots(slotsForBlock(-1, -1).map((s) => s.key));
    await loadFeed();
    await loadFeed();
    const original = { ...wallMemory.slots };
    refreshFeed();
    discoverSlots(slotsForBlock(1, 1).map((s) => s.key));
    await loadFeed();
    await loadFeed();
    expect(wallMemory.slots).toEqual(original);
  });
  it("keeps existing positions when more pages arrive and persists the camera", async () => {
    discoverSlots(["0,0:0"]);
    await loadFeed();
    const original = { ...wallMemory.slots };
    wallMemory.camera = { x: -1234, y: 678 };
    wallMemory.focus = "0,0:0";
    await loadFeed();
    for (const [slot, id] of Object.entries(original))
      expect(wallMemory.slots[slot]).toBe(id);
    saveWall();
    const saved = JSON.parse(sessionStorage.getItem("htw.wall.v3")!);
    expect(saved.camera).toEqual(wallMemory.camera);
    expect(saved.focus).toBe("0,0:0");
    expect(saved.slots).toEqual(wallMemory.slots);
    expect(sessionStorage.getItem("htw.wall.v1")).toBeNull();
  });
  it("does not restart pagination or repeat works after the last page", async () => {
    const transport = vi.fn(mockFetch);
    setTransport(transport);
    await complete();
    transport.mockClear();
    const original = { ...wallMemory.slots };
    discoverSlots(slotsForBlock(-99, 80).map((s) => s.key));
    await loadFeed();
    expect(transport).not.toHaveBeenCalled();
    expect(wallMemory.slots).toEqual(original);
  });
  it("leaves a deleted position empty instead of moving or repeating other works", async () => {
    await complete();
    const original = { ...wallMemory.slots },
      slot = chronologicalSlots(32)[5].key,
      id = original[slot];
    window.dispatchEvent(new CustomEvent("htw:deleted", { detail: id }));
    expect(wallMemory.slots[slot]).toBeUndefined();
    expect(wallMemory.items[id]).toBeUndefined();
    for (const [key, value] of Object.entries(original))
      if (key !== slot) expect(wallMemory.slots[key]).toBe(value);
    discoverSlots(all());
    await loadFeed();
    expect(wallMemory.slots[slot]).toBeUndefined();
  });
  it("preserves the current wall when its session expires", async () => {
    discoverSlots(["0,0:0"]);
    await loadFeed();
    const original = { ...wallMemory.slots };
    setMockScenario("feed-expired");
    await loadFeed();
    expect(wallMemory.expired).toBe(true);
    expect(wallMemory.hasMore).toBe(true);
    expect(wallMemory.slots).toEqual(original);
  });
  it("finishes an empty feed without filler or further requests", async () => {
    const transport = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              items: [],
              nextCursor: null,
              hasMore: false,
              feedSession: {
                id: "empty",
                expiresAt: new Date(Date.now() + 60000).toISOString(),
              },
            },
            requestId: "empty",
          }),
          { headers: { "Content-Type": "application/json" } },
        ),
    );
    setTransport(transport);
    await complete();
    discoverSlots(all());
    await loadFeed();
    expect(transport).toHaveBeenCalledOnce();
    expect(wallMemory.items).toEqual({});
    expect(wallMemory.slots).toEqual({});
  });
  it("ignores a response from an abandoned request after refresh", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    setTransport(async (input, init) => {
      await gate;
      return mockFetch(input, init);
    });
    discoverSlots(["0,0:0"]);
    const old = loadFeed();
    await Promise.resolve();
    refreshFeed();
    setTransport(mockFetch);
    await loadFeed();
    const session = wallMemory.feedSession!.id;
    release();
    await old;
    expect(wallMemory.feedSession!.id).toBe(session);
    expect(wallMemory.order).toHaveLength(24);
    cancelFeed();
  });
});

describe("featured wall", () => {
  it("starts a new snapshot on each filter change and keeps only featured cards", async () => {
    await complete();
    const original = wallMemory.feedSession!.id;
    expect(Object.values(wallMemory.items).some((work) => !work.featured)).toBe(
      true,
    );
    setFeaturedFilter(true);
    expect(wallMemory.order).toEqual([]);
    await complete();
    expect(wallMemory.feedSession!.id).not.toBe(original);
    expect(Object.values(wallMemory.items).length).toBeGreaterThan(0);
    expect(Object.values(wallMemory.items).every((work) => work.featured)).toBe(
      true,
    );
    const filtered = wallMemory.feedSession!.id;
    refreshFeed();
    expect(wallMemory.featured).toBe(true);
    await complete();
    expect(wallMemory.feedSession!.id).not.toBe(filtered);
    setFeaturedFilter(false);
    await complete();
    expect(Object.values(wallMemory.items).some((work) => !work.featured)).toBe(
      true,
    );
  });
});

describe("radial publication positions", () => {
  it("preserves every prefix when extending the wall in every direction", () => {
    const first = chronologicalSlots(100);
    const more = chronologicalSlots(800);
    expect(more.slice(0, first.length)).toEqual(first);
    expect(new Set(more.map((s) => s.key)).size).toBe(800);
    const distance = (s: (typeof more)[number]) =>
      Math.hypot(
        s.x + s.width / 2 - WALL_ORIGIN.x,
        s.y + s.height / 2 - WALL_ORIGIN.y,
      );
    for (let i = 1; i < more.length; i++)
      expect(distance(more[i])).toBeGreaterThanOrEqual(distance(more[i - 1]));
    expect(more.some((s) => s.column < 0)).toBe(true);
    expect(more.some((s) => s.row < 0)).toBe(true);
  });
});
