import { useCallback, useEffect, useState } from "react";

/*
  In-page "Are you sure?" box. Replaces window.confirm(), which some browsers and embedded
  previews block silently (then every confirmation counts as "Cancel").

  const [confirmDialog, ask] = useConfirm();
  if (!(await ask("Stop the recording?", { confirmLabel: "Stop", danger: true }))) return;
  ...render {confirmDialog} somewhere in the component
*/
export default function useConfirm() {
  const [state, setState] = useState(null);

  const ask = useCallback(
    (message, opts = {}) => new Promise((resolve) => setState({ message, ...opts, resolve })),
    []
  );

  const close = useCallback((answer) => {
    setState((s) => {
      s?.resolve(answer);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!state) return;
    const onKey = (e) => {
      if (e.key === "Escape") close(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state, close]);

  const dialog = state ? (
    <div className="confirm-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close(false)}>
      <div className="confirm-card" role="alertdialog" aria-modal="true" aria-label={state.title || "Please confirm"}>
        {state.title && <h3>{state.title}</h3>}
        <p>{state.message}</p>
        <div className="confirm-actions">
          <button type="button" className="cx-btn" onClick={() => close(false)}>{state.cancelLabel || "Cancel"}</button>
          <button type="button" className={`cx-btn ${state.danger ? "danger" : "primary"}`} onClick={() => close(true)} autoFocus>
            {state.confirmLabel || "OK"}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return [dialog, ask];
}
