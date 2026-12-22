/*
  Peer-to-peer video mesh for up to ~4 people (3 hosts + 1 guest).
  Every participant connects directly to every other one (WebRTC), using the
  "perfect negotiation" pattern so simultaneous joins don't clash.

  ICE servers: Google's public STUN, plus an optional TURN relay from env vars
  (NEXT_PUBLIC_TURN_URLS comma-separated, NEXT_PUBLIC_TURN_USERNAME, NEXT_PUBLIC_TURN_CREDENTIAL) for strict networks.
*/

/** `extra`: relay (TURN) servers handed out by the server to people allowed in this room */
export function iceServers(extra = []) {
  const servers = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }, ...extra];
  const urls = process.env.NEXT_PUBLIC_TURN_URLS;
  if (urls) {
    servers.push({
      urls: urls.split(",").map((u) => u.trim()).filter(Boolean),
      username: process.env.NEXT_PUBLIC_TURN_USERNAME,
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL
    });
  }
  return servers;
}

export class Mesh {
  /**
   * me: { id, name, role, mic, cam, screen }
   * signal: { send(msg) }
   * onChange(peers[]): peers = [{ id, info, stream, connection }]
   * onEvent(msg): app-level messages (recording state, questions...)
   */
  constructor({ me, signal, localStream, onChange, onEvent, iceServers: extraIce = [] }) {
    this.extraIce = extraIce;
    this.me = me;
    this.signal = signal;
    this.localStream = localStream;
    this.onChange = onChange;
    this.onEvent = onEvent;
    this.peers = new Map();
    this.closed = false;
    this.removed = new Set(); // people a host removed: ignore anything still arriving from them
  }

  start() {
    this.signal.send({ type: "hello", info: this.me });
  }

  emit() {
    if (this.closed) return;
    this.onChange(
      [...this.peers.values()].map((p) => ({ id: p.id, info: p.info, stream: p.stream, connection: p.pc.connectionState }))
    );
  }

  /** Tell everyone something (state changes, recording, questions…) */
  broadcast(msg) {
    this.signal.send(msg);
  }

  updateMe(patch) {
    this.me = { ...this.me, ...patch };
    this.signal.send({ type: "state", info: this.me });
  }

  async handle(msg) {
    if (this.closed || this.removed.has(msg.from)) return;
    switch (msg.type) {
      case "hello":
        this.ensurePeer(msg.from, msg.info);
        this.signal.send({ type: "here", to: msg.from, info: this.me });
        this.onEvent?.({ ...msg, type: msg.resync ? "resynced" : "joined" });
        break;
      case "resync":
        // our live connection dropped for a moment: say hello again so anyone who joined meanwhile finds us
        this.signal.send({ type: "hello", info: this.me, resync: true });
        break;
      case "here":
        this.ensurePeer(msg.from, msg.info);
        break;
      case "state": {
        const p = this.peers.get(msg.from);
        if (p) { p.info = msg.info; this.emit(); }
        break;
      }
      case "desc":
        await this.onDescription(msg.from, msg.description, msg.info);
        break;
      case "ice":
        await this.onIce(msg.from, msg.candidates || (msg.candidate ? [msg.candidate] : []));
        break;
      case "bye":
        this.removePeer(msg.from);
        break;
      default:
        this.onEvent?.(msg);
    }
  }

  ensurePeer(id, info) {
    let p = this.peers.get(id);
    if (p) {
      if (info) p.info = info;
      this.emit();
      return p;
    }
    const pc = new RTCPeerConnection({ iceServers: iceServers(this.extraIce) });
    p = { id, info: info || { name: "…" }, pc, stream: null, makingOffer: false, ignoreOffer: false, polite: this.me.id > id, failTimer: null, outIce: [], iceTimer: null, inIce: [] };
    this.peers.set(id, p);

    this.localStream.getTracks().forEach((t) => pc.addTrack(t, this.localStream));

    pc.onnegotiationneeded = async () => {
      try {
        p.makingOffer = true;
        await pc.setLocalDescription();
        this.signal.send({ type: "desc", to: id, description: { type: pc.localDescription.type, sdp: pc.localDescription.sdp }, info: this.me });
      } catch (e) {
        console.warn("negotiation", e);
      } finally {
        p.makingOffer = false;
      }
    };
    // with a relay there can be dozens of candidates: send them in small batches, so the offer/answer
    // (which the other side needs first) never waits behind a long line of one-by-one messages
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) p.outIce.push(candidate.toJSON());
      if (!candidate) return this.flushIce(p); // gathering finished
      if (!p.iceTimer) p.iceTimer = setTimeout(() => this.flushIce(p), 150);
    };
    pc.ontrack = ({ track, streams }) => {
      p.stream = streams[0] || new MediaStream([track]);
      this.emit();
    };
    pc.onconnectionstatechange = () => {
      clearTimeout(p.failTimer);
      if (pc.connectionState === "failed") pc.restartIce();
      if (pc.connectionState === "disconnected" || pc.connectionState === "failed") {
        // give the network 20 s to come back before removing the tile
        p.failTimer = setTimeout(() => {
          if (pc.connectionState !== "connected") this.removePeer(id);
        }, 20000);
      }
      this.emit();
    };
    this.emit();
    return p;
  }

  async onDescription(from, description, info) {
    const p = this.ensurePeer(from, info);
    const pc = p.pc;
    try {
      const collision = description.type === "offer" && (p.makingOffer || pc.signalingState !== "stable");
      p.ignoreOffer = !p.polite && collision;
      if (p.ignoreOffer) return;
      await pc.setRemoteDescription(description);
      const early = p.inIce.splice(0);
      for (const c of early) await pc.addIceCandidate(c).catch(() => {});
      if (description.type === "offer") {
        await pc.setLocalDescription();
        this.signal.send({ type: "desc", to: from, description: { type: pc.localDescription.type, sdp: pc.localDescription.sdp }, info: this.me });
      }
    } catch (e) {
      console.warn("description", e);
    }
  }

  flushIce(p) {
    clearTimeout(p.iceTimer);
    p.iceTimer = null;
    if (!p.outIce.length || this.closed) return;
    this.signal.send({ type: "ice", to: p.id, candidates: p.outIce.splice(0) });
  }

  async onIce(from, candidates) {
    const p = this.peers.get(from);
    if (!p) return;
    for (const candidate of candidates) {
      // arrived before the offer/answer it belongs to: keep it until that is set
      if (!p.pc.remoteDescription) { if (!p.ignoreOffer) p.inIce.push(candidate); continue; }
      try {
        await p.pc.addIceCandidate(candidate);
      } catch (e) {
        if (!p.ignoreOffer) console.warn("ice", e);
      }
    }
  }

  /** Swap the outgoing camera track (screen sharing, device change) */
  async replaceVideoTrack(track) {
    for (const p of this.peers.values()) {
      const sender = p.pc.getSenders().find((s) => s.track && s.track.kind === "video");
      if (sender) await sender.replaceTrack(track).catch(() => {});
      else p.pc.addTrack(track, this.localStream); // joined without a camera: add video now (renegotiates)
    }
  }

  /** A host removed this person: end the connection to them for good */
  kick(id) {
    this.removed.add(id);
    this.removePeer(id, true);
  }

  removePeer(id, removed = false) {
    const p = this.peers.get(id);
    if (!p) return;
    clearTimeout(p.failTimer);
    clearTimeout(p.iceTimer);
    try { p.pc.close(); } catch { /* already closed */ }
    this.peers.delete(id);
    this.onEvent?.({ type: "left", from: id, info: p.info, removed });
    this.emit();
  }

  close() {
    if (this.closed) return;
    try { this.signal.send({ type: "bye" }); } catch { /* channel gone */ }
    this.closed = true;
    for (const p of this.peers.values()) {
      clearTimeout(p.failTimer);
      try { p.pc.close(); } catch { /* already closed */ }
    }
    this.peers.clear();
  }
}
