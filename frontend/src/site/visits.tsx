import { useEffect } from "react";
import { api } from "../api/client";
import { queryClient } from "../api/cache";

const calendar = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai",
});
let reportedDate = "";
let flight: Promise<void> | undefined;

export function recordDailyVisit() {
  if (reportedDate === calendar.format(new Date())) return Promise.resolve();
  return (flight ||= api("recordVisit")
    .then(async (result) => {
      reportedDate = result.date;
      // An initial read may predate this write. Replace it with a post-registration read.
      await queryClient.cancelQueries({ queryKey: ["site-activity"] });
      await queryClient.invalidateQueries({ queryKey: ["site-activity"] });
    })
    .catch(() => {
      // Analytics is optional. A later visible visit can retry without interrupting the page.
    })
    .finally(() => {
      flight = undefined;
    }));
}

export function VisitTracker() {
  useEffect(() => {
    const report = () => {
      if (document.visibilityState === "visible") void recordDailyVisit();
    };
    report();
    window.addEventListener("focus", report);
    document.addEventListener("visibilitychange", report);
    const timer = window.setInterval(report, 60_000);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", report);
      document.removeEventListener("visibilitychange", report);
    };
  }, []);
  return null;
}
