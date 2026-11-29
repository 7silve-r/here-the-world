let token = "";

// Capture before rendering or making requests, then remove the secret from the URL.
export function captureResetToken() {
  if (location.pathname === "/reset-password" && location.hash) {
    token = new URLSearchParams(location.hash.slice(1)).get("token") || "";
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
  }
  return token;
}

export function clearResetToken() {
  token = "";
}
