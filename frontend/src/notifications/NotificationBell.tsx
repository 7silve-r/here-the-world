import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../shared/hooks";
import "./notifications.css";

export function NotificationBell() {
  const { session } = useAuth();
  const count = useQuery({
    queryKey: ["notification-count", session?.user.id],
    queryFn: ({ signal }) => api("getUnreadCount", undefined, { signal }),
    enabled: !!session,
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
  if (!session) return null;
  const unread = count.data?.count || 0;
  const label = count.isError
    ? "站内通知，未读数暂时不可用"
    : unread
      ? `站内通知，${unread} 条未读`
      : "站内通知";
  return (
    <Link
      to="/notifications"
      className="notification-bell icon-button"
      aria-label={label}
      title={label}
    >
      <Bell size={21} aria-hidden="true" />
      {unread > 0 && (
        <span className="notification-badge" aria-hidden="true">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
