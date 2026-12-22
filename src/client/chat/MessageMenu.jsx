import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/* WhatsApp-style message menu (reactions, reply, copy, delete) and its "Delete message?" box */

export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"]; // the server accepts only these

const layer = () => document.fullscreenElement || document.body; // stays visible in a full-screen call

function useEscape(onClose) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
}

const Icon = ({ d }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

/** anchor: the bubble's position on screen; mine: opens towards the left, like the bubble */
export function MessageMenu({ anchor, mine, reaction, onReact, onReply, onCopy, onForward, onDelete, onClose }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  useEscape(onClose);

  useLayoutEffect(() => {
    const { offsetWidth: w, offsetHeight: h } = ref.current;
    const left = mine ? anchor.right - w : anchor.left;
    const below = anchor.bottom + 6 + h <= window.innerHeight - 8;
    const top = below ? anchor.bottom + 6 : anchor.top - h - 6;
    setPos({
      left: Math.max(8, Math.min(left, window.innerWidth - w - 8)),
      top: Math.max(8, Math.min(top, window.innerHeight - h - 8))
    });
  }, [anchor, mine]);

  const pick = (fn) => () => { onClose(); fn(); };
  return createPortal(
    <div className="wm-layer" onClick={(e) => e.target === e.currentTarget && onClose()} onContextMenu={(e) => { e.preventDefault(); onClose(); }}>
      <div className="wm" ref={ref} role="menu" aria-label="Message options" style={pos || { visibility: "hidden" }}>
        <div className="wm-reacts">
          {REACTIONS.map((e) => (
            <button key={e} type="button" role="menuitem" className={reaction === e ? "active" : ""} aria-label={`React ${e}`} onClick={pick(() => onReact(reaction === e ? null : e))}>{e}</button>
          ))}
        </div>
        <div className="wm-items">
          <button type="button" role="menuitem" onClick={pick(onReply)}><Icon d="M10 7 4 12.5 10 18v-3.6c5 0 8 1.4 10 4.6-.5-5.5-4-8.600-10-8.900V7z" />Reply</button>
          <button type="button" role="menuitem" onClick={pick(onCopy)}><Icon d="M9 9h10v11H9zM5 15V4h10" />Copy</button>
          {onForward && <button type="button" role="menuitem" onClick={pick(onForward)}><Icon d="M14 7l6 5.500L14 18v-3.600c-5 0-8 1.400-10 4.600.5-5.500 4-8.600 10-8.900V7z" />Forward to hosts</button>}
          <button type="button" role="menuitem" className="del" onClick={pick(onDelete)}><Icon d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.8 12.500h9.400L17.500 7M10 10.500v5.500M14 10.500v5.500" />Delete</button>
        </div>
      </div>
    </div>,
    layer()
  );
}

export function DeleteDialog({ mine, onEveryone, onMe, onClose }) {
  useEscape(onClose);
  const pick = (fn) => () => { onClose(); fn(); };
  return createPortal(
    <div className="confirm-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="confirm-card wm-delete" role="alertdialog" aria-modal="true" aria-label="Delete message?">
        <h3>Delete message?</h3>
        <div className="wm-delete-actions">
          {mine && <button type="button" className="cx-btn danger" onClick={pick(onEveryone)}>Delete for everyone</button>}
          <button type="button" className="cx-btn danger" onClick={pick(onMe)}>Delete for me</button>
          <button type="button" className="cx-btn" onClick={onClose} autoFocus>Cancel</button>
        </div>
      </div>
    </div>,
    layer()
  );
}
