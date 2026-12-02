import { useRef, useState } from "react";
import { LogIn, LogOut } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { api, clearSession } from "../api/client";
import { useAuth } from "../shared/hooks";
import { Notice } from "../shared/ui";
import { CharacterBadge } from "../shared/CharacterCard";
import "./account-action.css";

export function HomeAccountAction() {
  const { session } = useAuth();
  const { pathname } = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const submitting = useRef(false);
  if (pathname !== "/") return null;
  async function logout() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await api("logout");
      clearSession();
    } catch (failure) {
      setError(failure);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="home-account">
      {session ? (
        <button
          type="button"
          className="home-account-button"
          disabled={busy}
          onClick={() => void logout()}
        >
          <CharacterBadge character="kai" />
          <span>{busy ? "正在退出…" : "退出登录"}</span>
          <LogOut size={16} aria-hidden="true" />
        </button>
      ) : (
        <Link className="home-account-button" to="/login?returnTo=%2F">
          <CharacterBadge character="sora" />
          <span>登录 / 注册</span>
          <LogIn size={16} aria-hidden="true" />
        </Link>
      )}
      <Notice error={error} />
    </div>
  );
}
