import { SITE_CONFIG } from "../data/siteData.js";

export default function Logo({ className = "", href = "#top" }) {
  return (
    <a href={href} className={`logo ${className}`} aria-label="The Accidental PhDs home">
      {SITE_CONFIG.logo ? (
        <img className="logo-img" src={SITE_CONFIG.logo} alt="" width="96" height="132" />
      ) : (
        <span className="logo-mark">
          A<em>?</em>
        </span>
      )}
      <span className="logo-text">
        The Accidental <strong>PhDs</strong>
      </span>
    </a>
  );
}
