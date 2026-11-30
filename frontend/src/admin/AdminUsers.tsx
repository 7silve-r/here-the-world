import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { queryClient } from "../api/cache";
import type { AdminUser } from "../api/generated";
import { Button, Empty, Loading, More, Notice } from "../shared/ui";
import { UserName } from "../shared/UserName";
import { AdminActionDialog } from "./AdminActionDialog";
import { useAdmin } from "./AdminLayout";

export default function AdminUsers() {
  const admin = useAdmin();
  const [search, setSearch] = useSearchParams();
  const q = search.get("q") || "";
  const status = search.get("status") || "";
  const role = search.get("role") || "";
  const [selected, setSelected] = useState<AdminUser>();
  const list = useInfiniteQuery({
    queryKey: ["admin", "users", admin.id, q, status, role],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api("listAdminUsers", undefined, {
        query: {
          q,
          status: status || undefined,
          role: role || undefined,
          cursor: pageParam,
          limit: 24,
        },
        signal,
      }),
    getNextPageParam: (page) => page.nextCursor || undefined,
  });
  const rows = list.data?.pages.flatMap((page) => page.items) || [];
  return (
    <section className="admin-panel">
      <h2>用户管理</h2>
      <p>
        查询账号和邮箱验证状态；封禁会撤销已有登录会话，解封后需要重新登录。
      </p>
      <form
        key={JSON.stringify([q, status, role])}
        className="admin-filter"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const next = new URLSearchParams();
          for (const key of ["q", "status", "role"]) {
            const value = String(form.get(key) || "").trim();
            if (value) next.set(key, value);
          }
          setSearch(next);
        }}
      >
        <label className="field">
          搜索用户
          <input
            name="q"
            defaultValue={q}
            maxLength={100}
            placeholder="用户名、昵称、邮箱或用户 ID"
          />
        </label>
        <label className="field">
          账号状态
          <select name="status" defaultValue={status}>
            <option value="">全部状态</option>
            <option value="ACTIVE">正常</option>
            <option value="BANNED">已封禁</option>
          </select>
        </label>
        <label className="field">
          用户角色
          <select name="role" defaultValue={role}>
            <option value="">全部角色</option>
            <option value="USER">普通用户</option>
            <option value="ADMIN">管理员</option>
          </select>
        </label>
        <Button type="submit">查询</Button>
      </form>
      <Notice error={list.error} />
      {list.isPending ? (
        <Loading />
      ) : rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>用户</th>
                <th>邮箱</th>
                <th>状态</th>
                <th>注册时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((user) => (
                <tr key={user.id}>
                  <td>
                    <Link to={`/users/${encodeURIComponent(user.id)}`}>
                      <UserName user={user} />
                    </Link>
                    <small>@{user.username}</small>
                    <small>{user.id}</small>
                  </td>
                  <td>
                    {user.email}
                    <small>{user.emailVerified ? "已验证" : "未验证"}</small>
                  </td>
                  <td>{user.status === "BANNED" ? "已封禁" : "正常"}</td>
                  <td>
                    <time dateTime={user.createdAt}>
                      {new Date(user.createdAt).toLocaleString()}
                    </time>
                  </td>
                  <td>
                    <Button
                      type="button"
                      onClick={() => setSelected(user)}
                      disabled={
                        user.role === "ADMIN" && user.status === "ACTIVE"
                      }
                      title={
                        user.role === "ADMIN"
                          ? "管理员账号不能被封禁"
                          : undefined
                      }
                    >
                      {user.status === "BANNED" ? "解封" : "封禁"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        !list.error && <Empty>没有匹配的用户</Empty>
      )}
      <More
        hasMore={!!list.hasNextPage}
        busy={list.isFetchingNextPage}
        load={() => void list.fetchNextPage()}
      />
      {selected && (
        <AdminActionDialog
          title={`${selected.status === "BANNED" ? "解封" : "封禁"}用户`}
          description={`目标账号：${selected.displayName}（@${selected.username}）。操作原因会记录在管理员操作记录中。`}
          confirm={selected.status === "BANNED" ? "确认解封" : "确认封禁"}
          onClose={() => setSelected(undefined)}
          onConfirm={async (reason) => {
            await api(
              "setAdminUserStatus",
              {
                status: selected.status === "BANNED" ? "ACTIVE" : "BANNED",
                reason,
              },
              { params: { userId: selected.id } },
            );
            await queryClient.invalidateQueries({
              queryKey: ["admin", "users"],
            });
            await queryClient.invalidateQueries({
              queryKey: ["admin", "audit"],
            });
          }}
        />
      )}
    </section>
  );
}
