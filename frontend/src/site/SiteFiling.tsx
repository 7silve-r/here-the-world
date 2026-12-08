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
    </footer>
  );
}
