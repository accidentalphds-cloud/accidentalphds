/*
  Episode recorder.
  - Draws everyone's video into one 1280x720 picture (the same grid as the call) and mixes all audio.
  - Saves to this computer's disk EVERY SECOND (IndexedDB), so a crash, power cut or closed tab
    loses at most the last second. Unfinished recordings can be recovered and downloaded later.
  - Every host records in parallel (see CallApp), so if one host's computer dies the others still
    have complete copies.
*/

import { completeCloudRecording, startCloudRecording, uploadRecordingPart } from "../admin/backend.js";

/* ---------------- cloud upload to Google Drive or Cloudflare R2 (links come from our API) ---------------- */
const PART_SIZE = 5 * 1024 * 1024; // R2: every piece but the last the same size; Drive: a multiple of 256 KB

/**
 * Uploads the recording while it's being made: whenever 5 MB has built up, that piece is sent.
 * Pieces go one at a time, in order, with retries. If cloud storage isn't set up (or the network is
 * down for long), recording carries on and the local copy on this computer is still complete.
 */
export class CloudUploader {
  constructor({ applicationId, kind, mime, startedAt, byHand, onStatus }) {
    this.meta = { application_id: applicationId, kind, mime, started_at: startedAt, by_hand: byHand };
    this.onStatus = onStatus;
    this.pending = [];
    this.pendingBytes = 0;
    this.nextPart = 1;
    this.uploaded = { parts: 0, bytes: 0 };
    this.state = "starting"; // starting | uploading | off | failed | done
    this.queue = Promise.resolve();
    this.ready = startCloudRecording(this.meta)
      .then((rec) => { this.id = rec.id; this.state = "uploading"; this.report(); })
      .catch((err) => { this.state = err.status === 503 ? "off" : "failed"; this.error = err.message; this.report(); });
  }

  report() {
    this.onStatus?.({ state: this.state, parts: this.uploaded.parts, bytes: this.uploaded.bytes, error: this.error });
  }

  push(blob) {
    if (this.state === "off" || this.state === "failed") return;
    this.pending.push(blob);
    this.pendingBytes += blob.size;
    // ">" not ">=": something is always left for the last piece, which tells Drive the file is complete
    while (this.pendingBytes > PART_SIZE) {
      const all = new Blob(this.pending);
      const part = all.slice(0, PART_SIZE);
      const rest = all.slice(PART_SIZE);
      this.pending = rest.size ? [rest] : [];
      this.pendingBytes = rest.size;
      this.enqueue(part, false);
    }
  }

  enqueue(blob, isLast) {
    const n = this.nextPart++;
    const offset = (n - 1) * PART_SIZE;
    this.queue = this.queue.then(async () => {
      await this.ready;
      if (this.state !== "uploading") return;
      for (let attempt = 1; ; attempt++) {
        try {
          await uploadRecordingPart(this.id, n, blob, isLast, offset, attempt > 1);
          this.uploaded.parts += 1;
          this.uploaded.bytes += blob.size;
          this.report();
          return;
        } catch (err) {
          if (attempt >= 5) {
            this.state = "failed";
            this.error = `Upload stopped: ${err.message}. The recording is still saved on this computer.`;
            this.report();
            return;
          }
          await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt)); // 2s, 4s, 8s, 16s
        }
      }
    });
  }

  /** Send what's left and join the pieces into one file in R2 */
  async finish(durationMs) {
    if (this.pendingBytes > 0) {
      const last = new Blob(this.pending);
      this.pending = [];
      this.pendingBytes = 0;
      this.enqueue(last, true);
    }
    await this.queue;
    await this.ready;
    if (this.state !== "uploading") return;
    try {
      await completeCloudRecording(this.id, durationMs);
      this.state = "done";
    } catch (err) {
      this.state = "failed";
      this.error = `Couldn't finish the upload: ${err.message}. A host can rescue it from the dashboard.`;
    }
    this.report();
  }
}

/** Send a recording kept on this computer to the cloud ("Save to Drive"). onStatus gets { bytes } as it goes. */
export async function uploadLocalRecording(rec, onStatus) {
  const up = new CloudUploader({ applicationId: rec.appId, kind: rec.kind, mime: rec.mime, startedAt: rec.startedAt, byHand: true, onStatus });
  await up.ready;
  if (up.state === "uploading") {
    up.push(await recordingBlob(rec.id));
    await up.finish(rec.durationMs || 0);
  }
  if (up.state !== "done") throw new Error(up.error || "The upload didn't finish. Please try again.");
}

/* ---------------- local storage (IndexedDB) ---------------- */
const DB_NAME = "aphds-recordings";
let dbPromise = null;
function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore("recs", { keyPath: "id" });
      d.createObjectStore("chunks", { keyPath: ["recId", "seq"] });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}
const tx = async (stores, mode, fn) => {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(stores, mode);
    let result;
    Promise.resolve(fn(t)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error("Saving the recording failed (is the disk full?)."));
  });
};
const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export async function listLocalRecordings(appId) {
  const all = await tx(["recs"], "readonly", (t) => reqP(t.objectStore("recs").getAll()));
  return all.filter((r) => !appId || r.appId === appId).sort((a, b) => b.startedAt - a.startedAt);
}

export async function recordingBlob(recId) {
  const meta = await tx(["recs"], "readonly", (t) => reqP(t.objectStore("recs").get(recId)));
  const chunks = await tx(["chunks"], "readonly", (t) =>
    reqP(t.objectStore("chunks").getAll(IDBKeyRange.bound([recId, 0], [recId, Number.MAX_SAFE_INTEGER])))
  );
  return new Blob(chunks.map((c) => c.blob), { type: meta?.mime || "video/webm" });
}

export async function deleteLocalRecording(recId) {
  await tx(["recs", "chunks"], "readwrite", (t) => {
    t.objectStore("recs").delete(recId);
    t.objectStore("chunks").delete(IDBKeyRange.bound([recId, 0], [recId, Number.MAX_SAFE_INTEGER]));
  });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export const extFor = (mime) => (mime?.includes("mp4") ? "mp4" : "webm");
export const fmtBytes = (b) => (b > 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b > 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
export const fmtDuration = (ms) => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};

function pickMime() {
  const options = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4"
  ];
  return options.find((m) => window.MediaRecorder?.isTypeSupported(m)) || "";
}

/* ---------------- drawing the grid ---------------- */
const W = 1280;
const H = 720;
const GAP = 8;

function layout(n, mode) {
  if (mode === "spot") return [[0, 0, W, H]];
  if (mode === "side" && n > 1) {
    const side = 264;
    const h = Math.min(side * 9 / 16, (H - GAP * n) / (n - 1));
    const top = (H - (h * (n - 1) + GAP * (n - 2))) / 2;
    const big = [GAP, GAP, W - side - GAP * 3, H - GAP * 2];
    return [big, ...Array.from({ length: n - 1 }, (_, i) => [W - side - GAP, top + i * (h + GAP), side, h])];
  }
  if (n <= 1) return [[0, 0, W, H]];
  if (n === 2) {
    const w = (W - GAP * 3) / 2;
    const h = w * 9 / 16 > H - GAP * 2 ? H - GAP * 2 : w * 9 / 16;
    const y = (H - h) / 2;
    return [[GAP, y, w, h], [GAP * 2 + w, y, w, h]];
  }
  const cols = n <= 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const w = (W - GAP * (cols + 1)) / cols;
  const h = (H - GAP * (rows + 1)) / rows;
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols);
    const inRow = r === rows - 1 ? n - r * cols : cols; // centre a short last row
    const offset = (W - (inRow * w + (inRow - 1) * GAP)) / 2;
    const c = i % cols;
    return [offset + c * (w + GAP), GAP + r * (h + GAP), w, h];
  });
}

const COLORS = ["#ff5a3c", "#8b5cf6", "#2dd4bf", "#ffc65c", "#ff3d7f"];
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTile(ctx, t, [x, y, w, h], i) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 14);
  ctx.clip();
  ctx.fillStyle = "#16161f";
  ctx.fillRect(x, y, w, h);
  const v = t.video;
  if (t.camOn && v && v.readyState >= 2 && v.videoWidth) {
    // cover-fit (screen shares are fitted whole instead)
    const s = t.screen ? Math.min(w / v.videoWidth, h / v.videoHeight) : Math.max(w / v.videoWidth, h / v.videoHeight);
    const dw = v.videoWidth * s;
    const dh = v.videoHeight * s;
    ctx.drawImage(v, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  } else {
    const r = Math.min(w, h) * 0.18;
    ctx.fillStyle = COLORS[i % COLORS.length];
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2 - 10, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = `700 ${Math.round(r * 0.8)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((t.name || "?").split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase(), x + w / 2, y + h / 2 - 8);
  }
  ctx.restore();
  // speaking outline
  if (t.speaking) {
    ctx.save();
    ctx.strokeStyle = "#ff5a3c";
    ctx.lineWidth = 4;
    roundRect(ctx, x + 2, y + 2, w - 4, h - 4, 13);
    ctx.stroke();
    ctx.restore();
  }
  // name label
  const label = `${t.name}${t.role === "host" ? " · host" : t.role === "guest" ? " · guest" : ""}`;
  ctx.font = "600 20px system-ui, sans-serif";
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  roundRect(ctx, x + 12, y + h - 46, tw + 24, 34, 8);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + 24, y + h - 29);
}

/* worker-driven timer: keeps drawing even if the tab is in the background */
function makeTicker(ms, fn) {
  const src = "let t;onmessage=e=>{clearInterval(t);if(e.data>0)t=setInterval(()=>postMessage(0),e.data)}";
  const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
  const w = new Worker(url);
  w.onmessage = fn;
  w.postMessage(ms);
  return () => { w.postMessage(0); w.terminate(); URL.revokeObjectURL(url); };
}

/* ---------------- recorder ---------------- */
export class CompositeRecorder {
  /**
   * getTiles(): { mode: "grid" | "side" | "spot", tiles: [{ id, name, role, video: HTMLVideoElement, camOn, screen, speaking }] }
   *             (in "side" and "spot" the first tile is the big one)
   * onProgress({ bytes, durationMs }), onError(message)
   */
  constructor({ appId, title, getTiles, kind = "main", onProgress, onError, onCloud }) {
    this.onCloud = onCloud; // cloud upload status (R2)
    this.appId = appId;
    this.title = title;
    this.getTiles = getTiles;
    this.kind = kind; // "main" | "backup"
    this.onProgress = onProgress;
    this.onError = onError;
    this.sources = new Map();
    this.seq = 0;
    this.bytes = 0;
    this.writes = Promise.resolve();
  }

  async start() {
    navigator.storage?.persist?.().catch(() => {});
    this.mime = pickMime();
    if (!window.MediaRecorder) throw new Error("This browser can't record. Please use Chrome or Edge.");

    this.canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
    this.ctx = this.canvas.getContext("2d");
    this.audio = new AudioContext();
    this.dest = this.audio.createMediaStreamDestination();
    // a silent source keeps the audio track alive even if nobody is talking
    const silent = this.audio.createConstantSource();
    const g = this.audio.createGain();
    g.gain.value = 0;
    silent.connect(g).connect(this.dest);
    silent.start();

    this.draw();
    this.stopTicker = makeTicker(1000 / 30, () => this.draw());

    const stream = new MediaStream([...this.canvas.captureStream(30).getVideoTracks(), ...this.dest.stream.getAudioTracks()]);
    this.rec = new MediaRecorder(stream, { mimeType: this.mime || undefined, videoBitsPerSecond: 2_500_000, audioBitsPerSecond: 128_000 });
    this.mime = this.rec.mimeType || this.mime || "video/webm";

    this.id = `${this.appId}-${Date.now()}-${this.kind}`;
    this.startedAt = Date.now();
    await tx(["recs"], "readwrite", (t) => t.objectStore("recs").put({
      id: this.id, appId: this.appId, title: this.title, kind: this.kind, mime: this.mime,
      startedAt: this.startedAt, updatedAt: this.startedAt, bytes: 0, durationMs: 0, finished: false
    }));

    this.uploader = new CloudUploader({
      applicationId: this.appId, kind: this.kind, mime: this.mime, startedAt: this.startedAt,
      onStatus: (s) => this.onCloud?.(s)
    });

    this.rec.ondataavailable = (e) => {
      if (!e.data || !e.data.size) return;
      const seq = this.seq++;
      this.bytes += e.data.size;
      const meta = { bytes: this.bytes, durationMs: Date.now() - this.startedAt, updatedAt: Date.now() };
      // chain writes so pieces are saved in order; each second's piece goes to disk right away
      this.writes = this.writes.then(() =>
        tx(["chunks", "recs"], "readwrite", async (t) => {
          t.objectStore("chunks").put({ recId: this.id, seq, blob: e.data });
          const store = t.objectStore("recs");
          const cur = await reqP(store.get(this.id));
          store.put({ ...cur, ...meta });
        })
      ).catch((err) => this.onError?.(err.message || String(err)));
      this.uploader?.push(e.data); // to the cloud (5 MB pieces)
      this.onProgress?.(meta);
    };
    this.rec.start(1000); // a piece every second
    return this.id;
  }

  /** Keep the audio mix in sync with who is in the call: [{ key, stream }] */
  syncAudio(list) {
    if (!this.audio) return;
    const keep = new Set();
    for (const { key, stream } of list) {
      if (!stream?.getAudioTracks().length) continue;
      const trackId = stream.getAudioTracks()[0].id;
      const k = `${key}:${trackId}`;
      keep.add(k);
      if (!this.sources.has(k)) {
        try {
          const src = this.audio.createMediaStreamSource(stream);
          src.connect(this.dest);
          this.sources.set(k, src);
        } catch { /* stream not ready yet; next sync will retry */ }
      }
    }
    for (const [k, src] of this.sources) {
      if (!keep.has(k)) {
        try { src.disconnect(); } catch { /* gone */ }
        this.sources.delete(k);
      }
    }
  }

  draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.fillStyle = "#0a0a0f";
    ctx.fillRect(0, 0, W, H);
    const { mode, tiles } = this.getTiles();
    const rects = layout(tiles.length || 1, mode);
    rects.forEach((r, i) => tiles[i] && drawTile(ctx, tiles[i], r, i));
    ctx.font = "600 16px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText("The Accidental PhDs", W - 16, H - 10);
  }

  get elapsedMs() {
    return this.startedAt ? Date.now() - this.startedAt : 0;
  }

  /** Stop and return the finished file (everything is already on disk) */
  async stop() {
    if (!this.rec) return null;
    const done = new Promise((res) => { this.rec.onstop = res; });
    if (this.rec.state !== "inactive") this.rec.stop();
    await done;
    this.stopTicker?.();
    await this.writes;
    await this.uploader?.finish(Date.now() - this.startedAt);
    await tx(["recs"], "readwrite", async (t) => {
      const store = t.objectStore("recs");
      const cur = await reqP(store.get(this.id));
      store.put({ ...cur, finished: true, durationMs: Date.now() - this.startedAt, updatedAt: Date.now() });
    });
    for (const src of this.sources.values()) { try { src.disconnect(); } catch { /* gone */ } }
    this.audio?.close().catch(() => {});
    return { id: this.id, blob: await recordingBlob(this.id), mime: this.mime };
  }
}
