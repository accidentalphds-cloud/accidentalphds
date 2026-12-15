/* Camera / microphone helpers for the recording room */

export const AUDIO_CONSTRAINTS = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

/** Real camera + mic (falls back to mic-only if there's no camera) */
export async function getMedia({ camId, micId, videoOnly = false } = {}) {
  const audio = { ...AUDIO_CONSTRAINTS, ...(micId ? { deviceId: { exact: micId } } : {}) };
  const video = {
    width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 },
    ...(camId ? { deviceId: { exact: camId } } : {})
  };
  if (videoOnly) return navigator.mediaDevices.getUserMedia({ video });
  try {
    return await navigator.mediaDevices.getUserMedia({ audio, video });
  } catch (err) {
    if (err.name === "NotFoundError" || err.name === "OverconstrainedError") {
      return navigator.mediaDevices.getUserMedia({ audio }); // no camera: join with mic only
    }
    throw err;
  }
}

/**
 * Test video: an animated card with the person's name and a silent audio track.
 * Used when someone has no camera/mic, and for testing.
 */
export function fakeStream(name = "Guest") {
  const canvas = Object.assign(document.createElement("canvas"), { width: 640, height: 360 });
  const ctx = canvas.getContext("2d");
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  let t = 0;
  const draw = () => {
    t += 1;
    const g = ctx.createLinearGradient(0, 0, 640, 360);
    g.addColorStop(0, "#1b1b26");
    g.addColorStop(1, "#2a2350");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, 360);
    const r = 70 + Math.sin(t / 8) * 6;
    ctx.fillStyle = "#ff5a3c";
    ctx.beginPath();
    ctx.arc(320, 160, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "700 56px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initials, 320, 162);
    ctx.font = "500 22px system-ui, sans-serif";
    ctx.fillText(`${name} · test video`, 320, 290);
  };
  draw();
  const timer = setInterval(draw, 1000 / 15);
  const video = canvas.captureStream(15);
  const ac = new AudioContext();
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  gain.gain.value = 0; // silent
  const dest = ac.createMediaStreamDestination();
  osc.connect(gain).connect(dest);
  osc.start();
  const stream = new MediaStream([...video.getVideoTracks(), ...dest.stream.getAudioTracks()]);
  let cleaned = false;
  stream.__cleanup = () => {
    if (cleaned) return; // may be called more than once (e.g. leaving the call)
    cleaned = true;
    clearInterval(timer);
    try { osc.stop(); } catch { /* already stopped */ }
    ac.close().catch(() => {});
  };
  return stream;
}

export function stopStream(stream) {
  if (!stream) return;
  stream.getTracks().forEach((t) => t.stop());
  stream.__cleanup?.();
}

export async function listDevices() {
  const all = await navigator.mediaDevices.enumerateDevices();
  return {
    cams: all.filter((d) => d.kind === "videoinput"),
    mics: all.filter((d) => d.kind === "audioinput")
  };
}

/** Friendly message for camera/mic errors */
export function mediaErrorText(err) {
  if (!window.isSecureContext) return "Camera and microphone only work on a secure (https) website.";
  if (err?.name === "NotAllowedError") return "Your browser blocked the camera/microphone. Click the camera icon in the address bar, allow access, then try again.";
  if (err?.name === "NotFoundError") return "No microphone or camera was found. You can still join with test video.";
  if (err?.name === "NotReadableError") return "Your camera or microphone is being used by another app (Zoom, Teams…). Close it and try again.";
  return `Couldn't start your camera/microphone (${err?.message || err}).`;
}

/** Shared AudioContext for level meters / speaking detection */
let sharedCtx = null;
export function audioCtx() {
  if (!sharedCtx || sharedCtx.state === "closed") sharedCtx = new AudioContext();
  if (sharedCtx.state === "suspended") sharedCtx.resume().catch(() => {});
  return sharedCtx;
}

/** Calls onLevel(0..1) about 10 times a second; returns a stop function */
export function watchLevel(stream, onLevel) {
  if (!stream?.getAudioTracks().length) return () => {};
  const ctx = audioCtx();
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 512;
  src.connect(an);
  const buf = new Uint8Array(an.fftSize);
  const t = setInterval(() => {
    an.getByteTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += ((v - 128) / 128) ** 2;
    onLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
  }, 100);
  return () => { clearInterval(t); try { src.disconnect(); } catch { /* already gone */ } };
}
