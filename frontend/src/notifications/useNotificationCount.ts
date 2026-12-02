import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { useAuth } from "../shared/hooks";

export function useNotificationCount() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ["notification-count", session?.user.id],
    queryFn: ({ signal }) => api("getUnreadCount", undefined, { signal }),
    enabled: !!session,
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}
