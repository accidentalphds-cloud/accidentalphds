import { SITE_CONFIG } from "../data/siteData.js";

export default function Logo({ className = "" }) {
  return (
    <a href="#top" className={`logo ${className}`} aria-label="The Accidental PhDs home">
      {SITE_CONFIG.logo ? (
        <img className="logo-img" src={SITE_CONFIG.logo} alt="" width="44" height="44" />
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
