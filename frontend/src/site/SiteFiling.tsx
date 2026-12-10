import { useLocation } from "react-router-dom";
import { site } from "./identity";
import "./filing.css";

export function SiteFiling() {
  const { pathname } = useLocation();
  if (pathname !== "/" && pathname !== "/about") return null;
  return (
    <footer
      className={`site-filing${pathname === "/" ? " is-wall" : ""}`}
      aria-label="网站备案信息"
    >
      <a href={site.icpUrl} target="_blank" rel="noopener noreferrer">
        {site.icpFiling}
      </a>
      <a
        href={site.publicSecurityUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        <img
          src="/beian-mps.png"
          width="16"
          height="16"
          alt=""
          aria-hidden="true"
        />
        {site.publicSecurityFiling}
      </a>
    </footer>
  );
}
