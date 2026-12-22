import { ytId } from "../utils.js";

const PALETTES = [
  ["#ff5a3c", "#8b5cf6"], ["#1b1b26", "#ff3d7f"], ["#8b5cf6", "#0f766e"],
  ["#ff3d7f", "#ffc65c"], ["#1e1b4b", "#8b5cf6"], ["#0f766e", "#1b1b26"]
];

/**
 * Episode thumbnail: real YouTube image if the episode has a video link, otherwise a gradient card.
 * priority: it is at the top of the page, so load it first
 */
export default function Thumb({ episode, showPlay = true, priority = false }) {
  const id = ytId(episode.youtubeUrl);
  const [a, b] = PALETTES[episode.number % PALETTES.length];

  return (
    <div className="thumb">
      {id ? (
        <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" width="480" height="360" {...(priority ? { fetchPriority: "high" } : { loading: "lazy" })} />
      ) : (
        <div className="thumb-placeholder" style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}>
          <span className="ep-label">Episode</span>
          <span className="ep-big">{episode.number}</span>
        </div>
      )}
      {showPlay && (
        <span className="play" aria-hidden="true">
          ▶
        </span>
      )}
      {episode.duration && <span className="duration">{episode.duration}</span>}
    </div>
  );
}
