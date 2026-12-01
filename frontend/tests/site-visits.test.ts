import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../src/api/client", () => ({ api: vi.fn() }));
vi.mock("../src/api/cache", () => ({
  queryClient: { cancelQueries: vi.fn(), invalidateQueries: vi.fn() },
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2030-06-01T15:59:00Z"));
});
afterEach(() => vi.useRealTimers());

it("shares an in-flight report and reports again after Beijing midnight", async () => {
  const { api } = await import("../src/api/client");
  vi.mocked(api).mockResolvedValueOnce({ date: "2030-06-01" });
  const { recordDailyVisit } = await import("../src/site/visits");
  await Promise.all([recordDailyVisit(), recordDailyVisit()]);
  await recordDailyVisit();
  expect(api).toHaveBeenCalledTimes(1);
  vi.setSystemTime(new Date("2030-06-01T16:00:00Z"));
  vi.mocked(api).mockResolvedValueOnce({ date: "2030-06-02" });
  await recordDailyVisit();
  expect(api).toHaveBeenCalledTimes(2);
});

it("does not block the page on failure and allows a later retry", async () => {
  const { api } = await import("../src/api/client");
  vi.mocked(api).mockRejectedValueOnce(new Error("offline"));
  const { recordDailyVisit } = await import("../src/site/visits");
  await expect(recordDailyVisit()).resolves.toBeUndefined();
  vi.mocked(api).mockResolvedValueOnce({ date: "2030-06-01" });
  await recordDailyVisit();
  expect(api).toHaveBeenCalledTimes(2);
});
