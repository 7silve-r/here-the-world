import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { safeReturnTo } from "../api/client";
import { useAuth } from "../shared/hooks";
import { Loading } from "../shared/ui";

export function Protected({ children }: { children: ReactNode }) {
  const { session, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Loading />;
  if (!session) {
    return (
      <Navigate
        replace
        to={`/login?returnTo=${encodeURIComponent(safeReturnTo(location.pathname + location.search))}`}
      />
    );
  }
  return <div key={session.user.id}>{children}</div>;
}
