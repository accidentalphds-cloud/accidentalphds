import { fmtWhen } from "./time.js";

/* Confirmed recording date for the chat header: full on computers, short on phones (always in the viewer's own time) */
export default function RecordingWhen({ at }) {
  const d = new Date(at);
  return (
    <span className="cx-rec-when" title={`Recording confirmed: ${fmtWhen(at)}`}>
      <span className="full"><em>📌 Recording confirmed</em><strong>{fmtWhen(at)}</strong></span>
      <span className="short">
        <em>📌 {d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</em>
        <strong>{d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</strong>
      </span>
    </span>
  );
}
