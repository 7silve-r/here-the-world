import type { PublicUser } from "../api/generated";

export function UserName({
  user,
  className = "",
}: {
  user: Pick<PublicUser, "displayName" | "role">;
  className?: string;
}) {
  const admin = user.role === "ADMIN";
  return (
    <span
      className={`user-name ${admin ? "user-name--admin" : ""} ${className}`}
    >
      <span className="user-name__text">{user.displayName}</span>
      {admin && (
        <span
          className="user-name__badge"
          role="img"
          aria-label="管理员专属"
          title="管理员专属"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path
              d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z"
              fill="currentColor"
            />
          </svg>
        </span>
      )}
    </span>
  );
}
