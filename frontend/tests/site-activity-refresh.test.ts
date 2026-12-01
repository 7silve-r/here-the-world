import { expect, it } from "vitest";
import { QueryObserver } from "@tanstack/react-query";
import { queryClient } from "../src/api/cache";
import { api, setTransport } from "../src/api/client";
import { recordDailyVisit } from "../src/site/visits";
import type { SiteActivity } from "../src/api/generated";

it("refreshes an initial read that started before the visitor was recorded", async () => {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai",
  }).format(new Date());
  let release: () => void = () => {},
    started: () => void = () => {};
  const initial = new Promise<void>((resolve) => {
    release = resolve;
  });
  const reading = new Promise<void>((resolve) => {
    started = resolve;
  });
  let reads = 0;
  setTransport(async (input) => {
    if (String(input).endsWith("/system/visits")) {
      return new Response(
        JSON.stringify({ data: { date: today }, requestId: "visit" }),
      );
    }
    const first = ++reads === 1;
    if (first) {
      started();
      await initial;
    }
    return new Response(
      JSON.stringify({
        data: {
          timezone: "Asia/Shanghai",
          today,
          todayVisitors: first ? 0 : 1,
          days: Array.from({ length: 30 }, (_, i) => ({
            date: new Date(
              Date.parse(today + "T00:00:00Z") - (29 - i) * 86400000,
            )
              .toISOString()
              .slice(0, 10),
            visitors: !first && i === 29 ? 1 : 0,
          })),
        },
        requestId: "activity",
      }),
    );
  });
  const observer = new QueryObserver(queryClient, {
    queryKey: ["site-activity"],
    queryFn: ({ signal }) => api("getSiteActivity", undefined, { signal }),
  });
  const stop = observer.subscribe(() => {});
  try {
    await reading;
    const report = recordDailyVisit();
    await report;
    release();
    await expect
      .poll(
        () =>
          queryClient.getQueryData<SiteActivity>(["site-activity"])
            ?.todayVisitors,
      )
      .toBe(1);
    expect(reads).toBe(2);
  } finally {
    release();
    stop();
    observer.destroy();
    queryClient.clear();
  }
});
