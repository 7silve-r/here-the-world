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
      {admin && <span className="user-name__badge">管理员</span>}
    </span>
  );
}
