import { useEffect } from "react";
import { Link, Outlet, useOutletContext } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, ApiError, updateSessionUser } from "../api/client";
import type { Me } from "../api/generated";
import { useAuth } from "../shared/hooks";
import { Loading, Notice, Page } from "../shared/ui";
import { UserName } from "../shared/UserName";
import "./admin.css";

export function useAdmin() {
  return useOutletContext<Me>();
}

export default function AdminLayout() {
  const { session } = useAuth();
  const identity = useQuery({
    queryKey: ["admin", "identity", session?.user.id],
    queryFn: ({ signal }) => api("getAdminMe", undefined, { signal }),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  useEffect(() => {
    const denied = () => {
      void identity.refetch();
    };
    window.addEventListener("htw:admin-denied", denied);
    return () => window.removeEventListener("htw:admin-denied", denied);
  }, [identity.refetch]);
  useEffect(() => {
    if (identity.data && session?.user.role !== identity.data.role) {
      updateSessionUser(identity.data);
    }
    if (identity.error instanceof ApiError && identity.error.status === 403) {
      void api("getMe")
        .then(updateSessionUser)
        .catch(() => {});
    }
  }, [identity.data, identity.error, session?.user.role]);
  if (identity.isPending) return <Loading />;
  if (identity.error) {
    return (
      <Page title="管理后台">
        <Notice error={identity.error} />
        <Link className="button" to="/">
          返回作品墙
        </Link>
      </Page>
    );
  }
  return (
    <Page title="管理后台" eyebrow="HERE THE WORLD">
      <div className="admin-heading">
        <UserName user={identity.data} />
        <Link to={`/users/${encodeURIComponent(identity.data.id)}`}>
          我的个人主页
        </Link>
      </div>
      <nav className="admin-tabs" aria-label="管理功能">
        <Link to="/admin">管理首页</Link>
        <Link to="/admin/users">用户管理</Link>
        <Link to="/admin/works">作品管理</Link>
        <Link to="/admin/comments">评论管理</Link>
        <Link to="/admin/reports">举报处理</Link>
        <Link to="/admin/audit-logs">操作记录</Link>
      </nav>
      <Outlet context={identity.data} />
    </Page>
  );
}

export function AdminHome() {
  const user = useAdmin();
  return (
    <section className="admin-panel">
      <h2>
        你好，
        <UserName user={user} />
      </h2>
      <p>当前账号具有管理员权限，也可以照常发布作品、收藏和评论。</p>
      <div className="admin-actions">
        <Link className="button" to="/admin/users">
          查询与管理用户
        </Link>
        <Link className="button" to="/admin/works">
          处理公开作品
        </Link>
        <Link className="button" to="/admin/comments">
          处理公开评论
        </Link>
        <Link className="button" to="/admin/reports">
          核查举报
        </Link>
        <Link className="button" to="/admin/audit-logs">
          查看管理记录
        </Link>
      </div>
      <div className="admin-actions">
        <Link className="button" to="/publish">
          发布作品
        </Link>
        <Link className="button" to="/me/works">
          我的作品
        </Link>
      </div>
    </section>
  );
}
