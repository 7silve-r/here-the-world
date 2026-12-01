import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Github, Users } from "lucide-react";
import { api } from "../api/client";
import { Button, Loading, Notice, Page } from "../shared/ui";
import "./site.css";
import { site } from "./identity";

export default function About() {
  const activity = useQuery({
    queryKey: ["site-activity"],
    queryFn: ({ signal }) => api("getSiteActivity", undefined, { signal }),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
  const maximum = Math.max(
    1,
    ...(activity.data?.days.map((day) => day.visitors) || []),
  );
  return (
    <Page title="关于本站" eyebrow="HERE THE WORLD">
      <section
        className="site-card site-intro"
        aria-labelledby="site-intro-title"
      >
        <span className="eyebrow">WORLD, ON A LITTLE TABLE</span>
        <h2 id="site-intro-title">世界很大，先在这里遇见。</h2>
        <p>一张可以自由探索的作品墙，放下文字、影像与声音，也留下你的回应。</p>
        <a
          className="button site-source"
          href={site.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Github size={18} aria-hidden="true" />
          GitHub · 项目源码
          <ArrowUpRight size={15} aria-hidden="true" />
        </a>
        <p className="site-note">欢迎查看实现、提出问题，或分享你的想法。</p>
      </section>
      <section
        className="site-card site-activity"
        aria-labelledby="activity-title"
      >
        <div className="activity-heading">
          <div>
            <span className="eyebrow">LITTLE FOOTPRINTS</span>
            <h2 id="activity-title">访问活跃度</h2>
          </div>
          {activity.data && (
            <div className="activity-today">
              <Users size={17} aria-hidden="true" />
              <span>今日访客</span>
              <strong>{activity.data.todayVisitors.toLocaleString()}</strong>
            </div>
          )}
        </div>
        <p className="site-note">最近 30 天，每一个小方格都是一天。</p>
        {activity.isPending ? (
          <Loading />
        ) : activity.error ? (
          <div>
            <Notice
              message="暂时无法读取活跃度，不影响浏览和创作。"
              error={activity.error}
            />
            <Button onClick={() => void activity.refetch()}>重新读取</Button>
          </div>
        ) : (
          activity.data && (
            <>
              <ol className="activity-days" aria-label="最近30天每日访客数">
                {activity.data.days.map((day) => (
                  <li
                    key={day.date}
                    className="activity-day"
                    data-level={
                      day.visitors === 0
                        ? 0
                        : Math.max(1, Math.ceil((day.visitors / maximum) * 4))
                    }
                    title={`${day.date} · ${day.visitors} 位访客`}
                    aria-label={`${day.date}，${day.visitors} 位访客`}
                  >
                    <span>{day.date.slice(5).replace("-", "/")}</span>
                    <strong>{day.visitors.toLocaleString()}</strong>
                  </li>
                ))}
              </ol>
              <div className="activity-legend" aria-hidden="true">
                <span>少</span>
                {[0, 1, 2, 3, 4].map((level) => (
                  <i key={level} data-level={level} />
                ))}
                <span>多</span>
              </div>
            </>
          )
        )}
        <p className="site-note activity-explanation">
          按北京时间记录，同一浏览器每天只计一次，不要求登录。 更换设备或清除
          Cookie 可能重复计数，因此这里展示的是独立浏览器的近似访问人数。
        </p>
      </section>
    </Page>
  );
}
