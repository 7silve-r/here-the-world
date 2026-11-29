import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { Settings } from "../api/generated";
import { useAuth } from "../shared/hooks";

export const defaultPreferences: Settings = {
  theme: "LIGHT",
  motion: "SYSTEM",
  autoPlayMedia: false,
};

export function localPreferences(): Settings {
  try {
    return {
      ...defaultPreferences,
      ...JSON.parse(localStorage.getItem("htw.preferences") || "{}"),
    };
  } catch {
    return defaultPreferences;
  }
}

export function applyPreferences(value: Settings) {
  document.documentElement.dataset.theme = "LIGHT";
  document.documentElement.dataset.motion = value.motion;
  window.dispatchEvent(new Event("htw:preferences"));
}

export function PreferencesSync() {
  const { session } = useAuth();
  const query = useQuery({
    queryKey: ["settings", session?.user.id],
    queryFn: ({ signal }) => api("getSettings", undefined, { signal }),
    enabled: !!session,
  });
  useEffect(() => {
    applyPreferences(
      session ? query.data || defaultPreferences : localPreferences(),
    );
  }, [session?.user.id, query.data]);
  return null;
}
