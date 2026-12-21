import { sendSignal } from "../admin/backend.js";

/*
  Signalling: how the browsers in a call find each other and exchange connection details.
  - Listen: a Server-Sent Events stream (/api/stream?call=<id>), fed by Redis on the server.
  - Send:   POST /api/call/<id>/signal, which publishes to that Redis channel.
  The server only lets the episode's hosts and its guest use the channel, and stamps each
  message with the sender's real role (only hosts may start/stop recording).
  Messages: { type, from, to?, ... }  (to = only for that participant)
*/
export async function openSignal(roomId, myId, onMessage) {
  const deliver = (m) => {
    if (!m || m.from === myId) return;
    if (m.to && m.to !== myId) return;
    onMessage(m);
  };

  const es = new EventSource(`/api/stream?call=${encodeURIComponent(roomId)}`);
  es.addEventListener("call", (e) => {
    try { deliver(JSON.parse(e.data)); } catch { /* ignore malformed */ }
  });

  // after a reconnect, messages sent while disconnected were missed: let the room re-announce itself
  let connected = false;
  es.addEventListener("ready", () => {
    if (connected) onMessage({ type: "resync" });
    connected = true;
  });

  // wait until the stream is connected, so nothing sent right after this is missed
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Couldn't reach the call server (timed out).")), 15000);
    es.addEventListener("ready", () => { clearTimeout(timer); resolve(); }, { once: true });
    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) {
        clearTimeout(timer);
        reject(new Error("You don't have access to this recording room."));
      }
    };
  });

  // send in order, one at a time (offers before their ICE candidates)
  let queue = Promise.resolve();
  const send = (m) => {
    // leaving: go straight away (the tab may be closing), don't wait behind other messages
    if (m.type === "bye") return sendSignal(roomId, { ...m, from: myId }).catch(() => {});
    queue = queue.then(() => sendSignal(roomId, { ...m, from: myId })).catch((err) => console.warn("signal", err.message));
    return queue;
  };

  return { send, close: () => es.close() };
}
