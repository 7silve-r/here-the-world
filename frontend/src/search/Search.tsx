import { useInfiniteQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Search as SearchIcon } from "lucide-react";
import { api } from "../api/client";
import {
  Button,
  Empty,
  Loading,
  More,
  Notice,
  Page,
  WorkGrid,
} from "../shared/ui";
import "./search.css";

export default function Search() {
  const [search, setSearch] = useSearchParams();
  const q = search.get("q") || "",
    kind = search.get("kind") || "";
  const list = useInfiniteQuery({
    queryKey: ["search", q, kind],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api("searchWorks", undefined, {
        query: { q, kind: kind || undefined, cursor: pageParam, limit: 24 },
        signal,
      }),
    getNextPageParam: (page) => page.nextCursor || undefined,
  });
  const items = [
    ...new Map(
      list.data?.pages
        .flatMap((page) => page.items)
        .map((work) => [work.id, work]),
    ).values(),
  ];
  return (
    <Page title="搜索作品" eyebrow="FIND A LITTLE WORLD">
      <form
        key={search.toString()}
        className="work-search"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const value = String(data.get("q") || "").trim();
          const selected = String(data.get("kind") || "");
          const next = new URLSearchParams();
          if (value) next.set("q", value);
          if (selected) next.set("kind", selected);
          setSearch(next);
        }}
      >
        <label className="field">
          搜索内容
          <input
            name="q"
            defaultValue={q}
            placeholder="搜索作品标题或正文"
            maxLength={200}
          />
        </label>
        <label className="field">
          作品类型
          <select name="kind" aria-label="作品类型" defaultValue={kind}>
            <option value="">全部类型</option>
            <option value="TEXT">文字</option>
            <option value="IMAGE">图片</option>
            <option value="VIDEO">视频</option>
            <option value="AUDIO">音频</option>
            <option value="MUSIC_LINK">音乐分享</option>
          </select>
        </label>
        <Button type="submit">
          <SearchIcon size={17} aria-hidden="true" />
          搜索
        </Button>
      </form>
      <p className="search-note">按最新发布时间排序，仅展示公开作品。</p>
      <Notice error={list.error} />
      {list.isPending ? (
        <Loading />
      ) : items.length ? (
        <WorkGrid items={items} />
      ) : (
        !list.error && <Empty>没有找到符合条件的作品，换个关键词试试。</Empty>
      )}
      <More
        hasMore={list.hasNextPage}
        load={() => list.fetchNextPage()}
        busy={list.isFetchingNextPage}
      />
    </Page>
  );
}
