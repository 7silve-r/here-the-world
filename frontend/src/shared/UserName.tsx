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
          <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
            <path
              d="M14.5 5.1c.7-1.5 2.3-1.5 3 0l3 5.9 6.5 1c1.7.2 2.2 1.7 1 2.9l-4.7 4.6 1.1 6.5c.3 1.7-1 2.6-2.5 1.8L16 24.7l-5.9 3.1c-1.5.8-2.8-.1-2.5-1.8l1.1-6.5L4 14.9c-1.2-1.2-.7-2.7 1-2.9l6.5-1z"
              fill="#ffe29a"
              stroke="#c28b43"
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
            <path
              d="m7.2 14.1 5.5-.8 2.1-4.2"
              fill="none"
              stroke="#fff8dc"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <ellipse cx="11" cy="19" rx="2" ry="1.1" fill="#efa6a0" />
            <ellipse cx="21" cy="19" rx="2" ry="1.1" fill="#efa6a0" />
            <ellipse cx="12.9" cy="16.7" rx="1" ry="1.5" fill="#725344" />
            <ellipse cx="19.1" cy="16.7" rx="1" ry="1.5" fill="#725344" />
            <path
              d="M14.3 19.1q1.7 1.9 3.4 0"
              fill="none"
              stroke="#725344"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>
        </span>
      )}
    </span>
  );
}
