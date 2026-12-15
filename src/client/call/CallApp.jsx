"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HOSTS, SITE_CONFIG } from "../data/siteData.js";
import { backendConfigured, getCallInfo, getQuestionDoc } from "../admin/backend.js";
import ChatThread from "../chat/ChatThread.jsx";
import { fmtWhen } from "../chat/time.js";
import { fakeStream, getMedia, listDevices, mediaErrorText, stopStream, watchLevel } from "./media.js";
import { openSignal } from "./signal.js";
import useConfirm from "../components/useConfirm.jsx";
import { Mesh } from "./mesh.js";
import { SavedRecordings, fileName } from "./SavedRecordings.jsx";
import {
  CompositeRecorder, downloadBlob, fmtBytes, fmtDuration
} from "./recorder.js";

/* ================================================================
   Recording room: lobby → call → end screen
   Route: /call/<application id>
   ================================================================ */

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const hostPhoto = (name) => HOSTS.find((h) => h.name.split(" ")[0].toLowerCase() === (name || "").split(" ")[0].toLowerCase())?.photo;
const initials = (n) => (n || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

/* ---------------- small UI bits ---------------- */
function Ico({ name }) {
  const P = {
    mic: "M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3",
    micOff: "M3 3l18 18M9 9v3a3 3 0 005.1 2.1M15 9.3V6a3 3 0 00-5.9-.8M5 11a7 7 0 0011.7 5.2M19 11a7 7 0 01-.6 2.8M12 18v3",
    cam: "M15 10l5-3v10l-5-3M3 7h12v10H3z",
    camOff: "M3 3l18 18M15 10l5-3v10l-4-2.4M10.5 7H15v4.5M15 17H3V7h2",
    screen: "M3 5h18v12H3zM8 21h8M12 17v4M12 8v6M9.5 10.5L12 8l2.5 2.5",
    rec: "M12 7a5 5 0 100 10 5 5 0 000-10z",
    stop: "M7 7h10v10H7z",
    list: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
    chat: "M4 5h16v11H8l-4 4z",
    leave: "M10 14.5c3 1.2 6.5 1.2 9.5-.2l1.2-2.6c-5.5-3.3-12.7-3.3-18.2 0l1.2 2.6c1.4.6 3 1 4.6 1.1z",
    users: "M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM21 19v-1a4 4 0 00-3-3.9M15.5 3.1a3.5 3.5 0 010 6.8"
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={P[name]} fill={name === "rec" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function Video({ stream, muted, mirror }) {
  const ref = useRef(null);
  useEffect(() => {
    const v = ref.current;
    if (v && v.srcObject !== stream) v.srcObject = stream || null;
    v?.play?.().catch(() => {});
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted={muted} className={mirror ? "mirror" : ""} />;
}

function Tile({ id, info, stream, isMe, speaking, connection, registerVideo }) {
  const hasVideo = stream?.getVideoTracks().some((t) => t.readyState === "live");
  const camOn = info.cam && hasVideo;
  const photo = info.role === "host" ? hostPhoto(info.name) : null;
  const ref = useRef(null);
  useEffect(() => {
    const v = ref.current;
    if (v && v.srcObject !== stream) v.srcObject = stream || null;
    v?.play?.().catch(() => {});
    registerVideo(id, v);
    return () => registerVideo(id, null);
  }, [stream, id, registerVideo]);
  return (
    <div className={`cr-tile ${speaking ? "speaking" : ""} ${camOn ? "" : "no-cam"} ${isMe ? "me" : ""} ${info.screen ? "screen" : ""}`}>
      <video ref={ref} autoPlay playsInline muted={isMe} className={isMe && !info.screen && !info.test ? "mirror" : ""} style={{ opacity: camOn ? 1 : 0 }} />
      {!camOn && (
        <div className="cr-tile-avatar">
          {photo ? <img src={photo} alt="" /> : <span>{initials(info.name)}</span>}
        </div>
      )}
      <div className="cr-tile-label">
        {!info.mic && <span className="cr-muted" title="Muted"><Ico name="micOff" /></span>}
        <span>{isMe ? `${info.name} (you)` : info.name}</span>
      </div>
      {info.screen && <span className="cr-tile-tag">Sharing screen</span>}
      {!isMe && connection && connection !== "connected" && (
        <span className="cr-tile-tag warn">{connection === "new" || connection === "connecting" ? "Connecting…" : "Reconnecting…"}</span>
      )}
    </div>
  );
}


/* ---------------- lobby ---------------- */
function Lobby({ info, onJoin }) {
  const [stream, setStream] = useState(null);
  const [error, setError] = useState("");
  const [devices, setDevices] = useState({ cams: [], mics: [] });
  const [camId, setCamId] = useState("");
  const [micId, setMicId] = useState("");
  const [useTest, setUseTest] = useState(false);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [level, setLevel] = useState(0);
  const [present, setPresent] = useState({});
  const streamRef = useRef(null);
  // hosts share one account, so each host can say who they are in this call (remembered on this computer)
  const isHost = info.me.role === "host";
  const [myName, setMyName] = useState(() => {
    if (!isHost) return info.me.name;
    try { return localStorage.getItem("aphds-call-name") || ""; } catch { return ""; }
  });
  const shownName = myName.trim() || info.me.name;
  // waiting room: a guest knocks and waits until a host in the call lets them in
  const [waiting, setWaiting] = useState("no"); // no | waiting | denied
  const sigRef = useRef(null);
  const lobbyIdRef = useRef(null);
  const enterRef = useRef(null);

  // start (or restart) the preview
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setError("");
      try {
        const s = useTest ? fakeStream(info.me.name) : await getMedia({ camId, micId });
        if (cancelled) { stopStream(s); return; }
        stopStream(streamRef.current);
        streamRef.current = s;
        setStream(s);
        if (!useTest) setDevices(await listDevices());
      } catch (e) {
        if (!cancelled) { setError(mediaErrorText(e)); setStream(null); }
      }
    })();
    return () => { cancelled = true; };
  }, [camId, micId, useTest, info.me.name]);

  useEffect(() => () => stopStream(streamRef.current), []);
  useEffect(() => watchLevel(stream, setLevel), [stream]);
  useEffect(() => { stream?.getAudioTracks().forEach((t) => (t.enabled = mic)); }, [stream, mic]);
  useEffect(() => { stream?.getVideoTracks().forEach((t) => (t.enabled = cam)); }, [stream, cam]);

  // who is already in the room?
  useEffect(() => {
    let sig;
    let alive = true;
    const id = newId();
    lobbyIdRef.current = id;
    openSignal(info.app.id, id, (m) => {
      if (m.type === "present" && alive) setPresent((p) => ({ ...p, [m.from]: m.info }));
      if (m.type === "admit" && m.guest === id && alive) enterRef.current?.();
      if (m.type === "deny" && m.guest === id && alive) setWaiting("denied");
      if (m.type === "resync" && alive) sig?.send({ type: "who" }); // reconnected: ask again who's here
    }).then((s) => {
      sig = s;
      if (alive) { sigRef.current = s; s.send({ type: "who" }); }
      else s.close();
    }).catch(() => {});
    return () => { alive = false; sig?.close(); if (sigRef.current === sig) sigRef.current = null; };
  }, [info.app.id]);

  const people = Object.values(present);
  const hasCam = stream?.getVideoTracks().length > 0;

  // knock every few seconds while waiting, so a host who joins later still sees the guest
  useEffect(() => {
    if (waiting !== "waiting") return;
    const knock = () => sigRef.current?.send({ type: "knock", info: { name: shownName } });
    knock();
    const t = setInterval(knock, 4000);
    return () => clearInterval(t);
  }, [waiting, shownName]);

  const enter = () => {
    const s = streamRef.current;
    streamRef.current = null; // the room owns it now
    if (isHost) { try { localStorage.setItem("aphds-call-name", myName.trim()); } catch { /* private mode */ } }
    onJoin({ stream: s, mic, cam: cam && hasCam, test: useTest, name: shownName.slice(0, 60) });
  };
  enterRef.current = enter;
  // hosts (and a guest already let in, e.g. after a refresh) go straight in; other guests wait
  const join = () => (isHost || info.admitted ? enter() : setWaiting("waiting"));

  return (
    <div className="cr-lobby">
      <div className="cr-lobby-preview">
        <div className="cr-tile big">
          {stream && hasCam && cam ? <Video stream={stream} muted mirror={!useTest} /> : (
            <div className="cr-tile-avatar">
              {isHost && hostPhoto(shownName) ? <img src={hostPhoto(shownName)} alt="" /> : <span>{initials(shownName)}</span>}
            </div>
          )}
          <div className="cr-tile-label"><span>{shownName}</span></div>
        </div>
        <div className="cr-lobby-controls">
          <button className={`cr-ctl ${mic ? "" : "off"}`} onClick={() => setMic((m) => !m)} aria-label={mic ? "Mute" : "Unmute"}><Ico name={mic ? "mic" : "micOff"} /></button>
          <button className={`cr-ctl ${cam && hasCam ? "" : "off"}`} onClick={() => setCam((c) => !c)} disabled={!hasCam} aria-label={cam ? "Turn camera off" : "Turn camera on"}><Ico name={cam && hasCam ? "cam" : "camOff"} /></button>
          <div className="cr-meter" title="Microphone level"><span style={{ width: `${Math.round((mic ? level : 0) * 100)}%` }} /></div>
        </div>
      </div>

      <div className="cr-lobby-side">
        <p className="eyebrow">Recording room</p>
        <h1>Ready to join?</h1>
        <p className="admin-muted">
          {info.me.role === "host" ? `Recording with ${info.app.name}` : "Recording with the hosts of The Accidental PhDs"}
          {info.app.recording_at ? ` · ${fmtWhen(info.app.recording_at)}` : ""}
        </p>

        <p className="cr-present">
          <Ico name="users" />
          {people.length ? `In the room: ${people.map((p) => p.name).join(", ")}` : "Nobody else is here yet"}
        </p>

        {isHost && (
          <label className="field cr-name">
            <span>Your name in the call</span>
            <input value={myName} maxLength={60} onChange={(e) => setMyName(e.target.value)} placeholder="e.g. Alok" />
            {HOSTS.length > 0 && (
              <div className="cr-name-picks">
                {HOSTS.map((h) => {
                  const first = h.name.split(" ")[0];
                  return (
                    <button type="button" key={h.name} className={`chip ${myName.trim() === first ? "active" : ""}`} onClick={() => setMyName(first)}>
                      {first}
                    </button>
                  );
                })}
              </div>
            )}
          </label>
        )}

        {error && <p className="form-error">{error}</p>}

        {!useTest && devices.mics.length > 0 && (
          <label className="field">
            <span>Microphone</span>
            <select value={micId} onChange={(e) => setMicId(e.target.value)}>
              {devices.mics.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Microphone ${i + 1}`}</option>)}
            </select>
          </label>
        )}
        {!useTest && devices.cams.length > 0 && (
          <label className="field">
            <span>Camera</span>
            <select value={camId} onChange={(e) => setCamId(e.target.value)}>
              {devices.cams.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}
            </select>
          </label>
        )}
        <label className="cr-check">
          <input type="checkbox" checked={useTest} onChange={(e) => setUseTest(e.target.checked)} />
          <span>Use test video instead of my camera (no camera / testing)</span>
        </label>

        {waiting === "waiting" ? (
          <div className="cr-wait">
            <span className="cr-wait-dots" aria-hidden="true"><i /><i /><i /></span>
            <div>
              <strong>Waiting for the hosts to let you in…</strong>
              <p>The hosts can see you're here. Please stay on this page.</p>
            </div>
            <button className="btn btn-ghost btn-xs" onClick={() => setWaiting("no")}>Cancel</button>
          </div>
        ) : (
          <>
            {waiting === "denied" && <p className="form-error">The hosts couldn't let you in right now. Please check your chat with them.</p>}
            <button className="btn btn-primary btn-block" onClick={join} disabled={!stream}>
              {isHost || info.admitted ? "Join now" : waiting === "denied" ? "Ask to join again" : "Ask to join"}
            </button>
          </>
        )}
        <p className="cr-hint">Use Chrome or Edge, wear headphones, and keep this tab open during the recording.</p>
        {!backendConfigured && <p className="admin-demo"><strong>Demo mode:</strong> calls work between tabs of this browser only. Connect Supabase to call other computers.</p>}

        <SavedRecordings appId={info.app.id} info={info} title="Recordings saved on this computer" />
      </div>
    </div>
  );
}

/* ---------------- questions checklist (from the Episode questions document) ---------------- */
function parseQuestions(html) {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out = [];
  doc.body.querySelectorAll("h2, h3, li").forEach((el) => {
    const text = el.textContent.trim();
    if (!text) return;
    out.push(el.tagName === "LI" ? { type: "q", text } : { type: "section", text });
  });
  return out;
}

function QuestionsPanel({ appId, role, asked, onToggle }) {
  const [items, setItems] = useState(null);
  const [final, setFinal] = useState(false);
  useEffect(() => {
    getQuestionDoc(appId).then((d) => {
      setItems(parseQuestions(d?.content_html));
      setFinal(Boolean(d?.host_approved_at && d?.guest_approved_at));
    }).catch(() => setItems([]));
  }, [appId]);
  if (items === null) return <p className="admin-muted cr-panel-pad">Loading questions…</p>;
  if (!items.length) return <p className="admin-muted cr-panel-pad">No questions yet. Write them in the "Episode questions" document.</p>;
  // question numbers, skipping section headings
  const numbers = [];
  items.reduce((n, it, i) => (it.type === "q" ? ((numbers[i] = n + 1), n + 1) : n), 0);
  const firstOpen = items.findIndex((it, i) => it.type === "q" && !asked.includes(i));
  return (
    <div className="cr-questions">
      <p className="cr-q-note">{final ? "✅ Finalised questions" : "Draft questions (not finalised yet)"}{role === "host" ? " · tap to tick off" : ""}</p>
      {items.map((it, i) => {
        if (it.type === "section") return <h4 key={i}>{it.text}</h4>;
        const done = asked.includes(i);
        return (
          <button key={i} className={`cr-q ${done ? "done" : ""} ${i === firstOpen ? "current" : ""}`} onClick={() => role === "host" && onToggle(i)} disabled={role !== "host"}>
            <span className="cr-q-mark">{done ? "✓" : i === firstOpen ? "→" : numbers[i]}</span>
            <span>{it.text}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- the call ---------------- */
function Room({ info, initial, onLeave }) {
  const [myId] = useState(newId);
  const [me, setMe] = useState({ id: myId, name: initial.name || info.me.name, role: info.me.role, mic: initial.mic, cam: initial.cam, screen: false, test: !!initial.test });
  const [localStream, setLocalStream] = useState(initial.stream);
  const [peers, setPeers] = useState([]);
  const [speaking, setSpeaking] = useState({});
  const [panel, setPanel] = useState(window.innerWidth > 900 ? "questions" : null);
  const [rec, setRec] = useState({ on: false, startedAt: 0, by: "" });
  const [recInfo, setRecInfo] = useState(null); // my recorder progress
  const [cloud, setCloud] = useState(null); // upload to cloud storage (R2)
  const [, setTick] = useState(0);
  const [asked, setAsked] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`aphds-asked-${info.app.id}`)) || []; } catch { return []; }
  });
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [knocks, setKnocks] = useState({}); // guests in the waiting room: { lobbyId: { name, at } }
  const [confirmDialog, ask] = useConfirm();

  const meshRef = useRef(null);
  const recorderRef = useRef(null);
  const results = useRef([]);
  const videos = useRef(new Map());
  const cameraTrack = useRef(initial.stream.getVideoTracks()[0] || null);
  const stateRef = useRef({});
  stateRef.current = { me, peers, speaking, rec, asked, localStream };

  const registerVideo = useCallback((id, el) => {
    if (el) videos.current.set(id, el);
    else videos.current.delete(id);
  }, []);

  const flash = (t) => { setNotice(t); setTimeout(() => setNotice(""), 4000); };

  /* ----- recording (every host records in parallel) ----- */
  const getTiles = useCallback(() => {
    const s = stateRef.current;
    const all = [{ id: s.me.id, info: s.me, stream: s.localStream }, ...s.peers];
    return all.map((p) => ({
      id: p.id, name: p.info.name, role: p.info.role, screen: p.info.screen,
      video: videos.current.get(p.id), camOn: p.info.cam && p.stream?.getVideoTracks().some((t) => t.readyState === "live"),
      speaking: !!s.speaking[p.id]
    }));
  }, []);

  const startMyRecorder = useCallback(async (kind) => {
    if (recorderRef.current || stateRef.current.me.role !== "host") return;
    const r = new CompositeRecorder({
      appId: info.app.id,
      title: `Recording with ${info.app.name}`,
      getTiles,
      kind,
      onProgress: (p) => setRecInfo({ ...p, kind }),
      onCloud: (c) => setCloud(c),
      onError: (m) => setError(`Recording problem: ${m}`)
    });
    recorderRef.current = r;
    try {
      await r.start();
      const s = stateRef.current;
      r.syncAudio([{ key: "me", stream: s.localStream }, ...s.peers.map((p) => ({ key: p.id, stream: p.stream }))]);
    } catch (e) {
      recorderRef.current = null;
      setError(e.message);
    }
  }, [info.app.id, info.app.name, getTiles]);

  const stopMyRecorder = useCallback(async () => {
    const r = recorderRef.current;
    if (!r) return;
    recorderRef.current = null;
    try {
      const res = await r.stop();
      if (res) results.current.push({ ...res, startedAt: r.startedAt, kind: r.kind, durationMs: r.elapsedMs });
    } catch (e) {
      setError(`Couldn't finish the recording: ${e.message}. It is still saved on this computer.`);
    }
    setRecInfo(null);
  }, []);

  /* ----- events from others ----- */
  const onEvent = useCallback((m) => {
    const s = stateRef.current;
    switch (m.type) {
      case "joined":
        flash(`${m.info?.name || "Someone"} joined`);
        if (s.rec.on) meshRef.current?.broadcast({ type: "rec", to: m.from, on: true, startedAt: s.rec.startedAt, by: s.rec.by });
        if (s.asked.length) meshRef.current?.broadcast({ type: "q", to: m.from, asked: s.asked });
        break;
      case "left":
        flash(`${m.info?.name || "Someone"} left`);
        break;
      case "who":
        meshRef.current?.broadcast({ type: "present", to: m.from, info: s.me });
        break;
      case "rec":
        setRec({ on: m.on, startedAt: m.startedAt || 0, by: m.by || "" });
        if (m.on) { flash(`🔴 ${m.by || "A host"} started recording`); startMyRecorder("backup"); }
        else { flash("Recording stopped"); stopMyRecorder(); }
        break;
      case "q":
        setAsked(m.asked || []);
        break;
      case "knock":
        if (s.me.role === "host") setKnocks((k) => ({ ...k, [m.from]: { name: m.info?.name || m.sender?.name || "The guest", at: Date.now() } }));
        break;
      case "admit":
      case "deny": // another host answered
        setKnocks((k) => { const n = { ...k }; delete n[m.guest]; return n; });
        break;
      default:
    }
  }, [startMyRecorder, stopMyRecorder]);

  // a guest who stops knocking (closed the page, cancelled) drops off the list
  useEffect(() => {
    if (me.role !== "host") return;
    const t = setInterval(() => setKnocks((k) => {
      const fresh = Object.fromEntries(Object.entries(k).filter(([, v]) => Date.now() - v.at < 12000));
      return Object.keys(fresh).length === Object.keys(k).length ? k : fresh;
    }), 3000);
    return () => clearInterval(t);
  }, [me.role]);

  const answerKnock = (guestId, admit) => {
    meshRef.current?.broadcast({ type: admit ? "admit" : "deny", guest: guestId });
    setKnocks((k) => { const n = { ...k }; delete n[guestId]; return n; });
  };

  /* ----- connect ----- */
  useEffect(() => {
    let mesh;
    let sig;
    let alive = true;
    (async () => {
      try {
        sig = await openSignal(info.app.id, myId, (m) => mesh?.handle(m));
        if (!alive) { sig.close(); return; }
        mesh = new Mesh({ me: stateRef.current.me, signal: sig, localStream: initial.stream, onChange: setPeers, onEvent, iceServers: info.ice_servers });
        meshRef.current = mesh;
        mesh.start();
      } catch (e) {
        setError(e.message);
      }
    })();
    const bye = () => mesh?.close();
    window.addEventListener("pagehide", bye);
    return () => {
      alive = false;
      window.removeEventListener("pagehide", bye);
      mesh?.close();
      sig?.close();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // keep the recorder's audio mix in sync with who's in the call
  useEffect(() => {
    recorderRef.current?.syncAudio([{ key: "me", stream: localStream }, ...peers.map((p) => ({ key: p.id, stream: p.stream }))]);
  }, [peers, localStream]);

  // who is speaking
  useEffect(() => {
    const stops = [];
    const hold = {};
    const watch = (id, stream) => stops.push(watchLevel(stream, (lvl) => {
      const now = Date.now();
      if (lvl > 0.06) hold[id] = now;
      const on = now - (hold[id] || 0) < 600;
      setSpeaking((s) => (s[id] === on ? s : { ...s, [id]: on }));
    }));
    if (me.mic) watch(myId, localStream);
    peers.forEach((p) => p.stream && p.info.mic !== false && watch(p.id, p.stream));
    return () => stops.forEach((f) => f());
  }, [peers.map((p) => `${p.id}:${p.stream?.id}:${p.info.mic}`).join("|"), localStream, me.mic]); // eslint-disable-line react-hooks/exhaustive-deps

  // timer re-render while recording
  useEffect(() => {
    if (!rec.on) return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [rec.on]);

  // don't lose a recording by closing the tab by accident
  useEffect(() => {
    const warn = (e) => { if (recorderRef.current) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  useEffect(() => { localStorage.setItem(`aphds-asked-${info.app.id}`, JSON.stringify(asked)); }, [asked, info.app.id]);

  // if this screen closes for any other reason, finish the recording properly (it's saved either way)
  useEffect(() => () => { recorderRef.current?.stop().catch(() => {}); recorderRef.current = null; }, []);

  /* ----- controls ----- */
  const update = (patch) => {
    setMe((m) => ({ ...m, ...patch }));
    meshRef.current?.updateMe(patch);
  };
  const toggleMic = () => {
    const on = !me.mic;
    localStream.getAudioTracks().forEach((t) => (t.enabled = on));
    update({ mic: on });
  };
  const toggleCam = async () => {
    const on = !me.cam;
    const old = cameraTrack.current;
    // phones often stop the camera (app switch, lock screen, another app took it): start it again
    if (on && !me.test && (!old || old.readyState === "ended")) {
      try {
        const fresh = await getMedia({ videoOnly: true });
        const track = fresh.getVideoTracks()[0];
        if (!track) return flash("No camera available");
        if (old) initial.stream.removeTrack(old);
        initial.stream.addTrack(track);
        cameraTrack.current = track;
        if (!me.screen) {
          await meshRef.current?.replaceVideoTrack(track);
          setLocalStream(new MediaStream(initial.stream.getTracks()));
        }
      } catch (e) {
        return setError(mediaErrorText(e));
      }
    }
    if (!cameraTrack.current) return flash("No camera available");
    cameraTrack.current.enabled = on;
    update({ cam: on });
  };
  const toggleScreen = async () => {
    if (me.screen) return stopScreen();
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError("This browser can't share screens. Please use Chrome or Edge on a computer.");
      return;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false });
      const track = display.getVideoTracks()[0];
      track.onended = () => stopScreen();
      await meshRef.current?.replaceVideoTrack(track);
      setLocalStream(new MediaStream([track, ...initial.stream.getAudioTracks()]));
      update({ screen: true, cam: true });
    } catch (e) {
      if (e.name === "NotAllowedError") {
        setError("Screen sharing didn't start. If you didn't press Cancel, your browser blocked it: allow screen sharing for this site (and on a Mac: System Settings → Privacy → Screen Recording). Note: the preview inside the Claude app can't share screens; use Chrome or Edge.");
      } else {
        setError(`Couldn't share your screen: ${e.message}`);
      }
    }
  };
  const stopScreen = async () => {
    const s = stateRef.current.localStream;
    s.getVideoTracks().forEach((t) => t !== cameraTrack.current && t.stop());
    if (cameraTrack.current) await meshRef.current?.replaceVideoTrack(cameraTrack.current);
    setLocalStream(initial.stream);
    update({ screen: false, cam: !!cameraTrack.current && cameraTrack.current.enabled });
  };

  const toggleRecording = async () => {
    if (me.role !== "host") return;
    if (!rec.on) {
      const state = { on: true, startedAt: Date.now(), by: me.name };
      setRec(state);
      meshRef.current?.broadcast({ type: "rec", ...state });
      flash("🔴 Recording started. Every host's computer is saving a copy as you go.");
      startMyRecorder("main");
    } else {
      const ok = await ask("Every host's copy is saved, and you can download it when you leave the call.", { title: "Stop the recording for everyone?", confirmLabel: "Stop recording", danger: true });
      if (!ok) return;
      setRec({ on: false, startedAt: 0, by: "" });
      meshRef.current?.broadcast({ type: "rec", on: false });
      await stopMyRecorder();
      flash("Recording stopped and saved. You can download it when you leave the call.");
    }
  };

  const toggleAsked = (i) => {
    const next = asked.includes(i) ? asked.filter((x) => x !== i) : [...asked, i];
    setAsked(next);
    meshRef.current?.broadcast({ type: "q", asked: next });
  };

  const leave = async () => {
    if (recorderRef.current) {
      const ok = await ask("Your copy of the recording will stop here. Everything up to now is saved and you can download it on the next screen.", { title: "You're still recording", confirmLabel: "Leave call", danger: true });
      if (!ok) return;
    }
    await stopMyRecorder();
    meshRef.current?.close();
    stopStream(stateRef.current.localStream);
    stopStream(initial.stream);
    onLeave(results.current);
  };

  /* ----- render ----- */
  const all = [{ id: myId, info: me, stream: localStream, isMe: true }, ...peers];
  const count = all.length;
  // re-rendered every second by the recording clock, so reading the time here is intended
  // eslint-disable-next-line react-hooks/purity
  const elapsed = rec.on && rec.startedAt ? Date.now() - rec.startedAt : 0;

  return (
    <div className={`cr-room ${panel ? "with-panel" : ""}`}>
      {confirmDialog}
      <header className="cr-top">
        <div className="cr-top-left">
          {SITE_CONFIG.logo && <img src={SITE_CONFIG.logo} alt="" className="logo-img" />}
          <div>
            <strong>Recording with {info.me.role === "host" ? info.app.name : "The Accidental PhDs"}</strong>
            <span>{info.app.recording_at ? fmtWhen(info.app.recording_at) : "Recording room"}</span>
          </div>
        </div>
        <div className="cr-top-right">
          {rec.on && <span className="cr-rec"><i />Rec {fmtDuration(elapsed)}</span>}
          {recInfo && <span className="cr-saving" title="Saved to this computer as you go">💾 {fmtBytes(recInfo.bytes)} saved{recInfo.kind === "backup" ? " (backup)" : ""}</span>}
          {cloud && (recInfo || cloud.state === "failed") && (
            <span className={`cr-cloud s-${cloud.state}`} title={cloud.error || "Uploaded to cloud storage as you go"}>
              {cloud.state === "uploading" || cloud.state === "done"
                ? `☁ ${cloud.bytes ? fmtBytes(cloud.bytes) : "0 MB"} uploaded`
                : cloud.state === "starting" ? "☁ connecting…"
                : cloud.state === "off" ? "☁ cloud off" : "☁ upload paused"}
            </span>
          )}
          <span className="cr-count"><Ico name="users" />{count}</span>
        </div>
      </header>

      {rec.on && me.role === "guest" && <div className="cr-banner">🔴 This conversation is being recorded by the hosts.</div>}
      {notice && <div className="cr-toast">{notice}</div>}
      {me.role === "host" && Object.entries(knocks).map(([gid, k]) => (
        <div key={gid} className="cr-knock" role="alert">
          <span>🚪 <strong>{k.name}</strong> is in the waiting room</span>
          <div>
            <button className="cx-btn primary" onClick={() => answerKnock(gid, true)}>Admit</button>
            <button className="cx-btn" onClick={() => answerKnock(gid, false)}>Deny</button>
          </div>
        </div>
      ))}
      {error && <div className="cr-error">{error} <button onClick={() => setError("")} aria-label="Dismiss">✕</button></div>}

      <div className="cr-stage">
        <div className={`cr-grid n${Math.min(count, 6)}`}>
          {all.map((p) => (
            <Tile
              key={p.id}
              id={p.id}
              info={p.info}
              stream={p.stream}
              isMe={!!p.isMe}
              speaking={!!speaking[p.id]}
              connection={p.connection}
              registerVideo={registerVideo}
            />
          ))}
          {count === 1 && (
            <div className="cr-waiting">
              <p>Waiting for others to join…</p>
              <span>{info.me.role === "host" ? `${info.app.name} and the other hosts will appear here.` : "The hosts will appear here."}</span>
            </div>
          )}
        </div>

        {panel && (
          <aside className="cr-panel">
            <div className="cr-panel-tabs">
              <button className={panel === "questions" ? "active" : ""} onClick={() => setPanel("questions")}>Questions</button>
              <button className={panel === "chat" ? "active" : ""} onClick={() => setPanel("chat")}>Chat</button>
              <button className="cr-panel-close" onClick={() => setPanel(null)} aria-label="Close panel">✕</button>
            </div>
            <div className="cr-panel-body">
              {panel === "questions" && <QuestionsPanel appId={info.app.id} role={me.role} asked={asked} onToggle={toggleAsked} />}
              {panel === "chat" && (
                <ChatThread
                  appId={info.app.id}
                  role={me.role}
                  title={me.role === "host" ? info.app.name : "The Accidental PhDs hosts"}
                  subtitle="Chat"
                  emptyHint="Messages here are part of your normal chat."
                />
              )}
            </div>
          </aside>
        )}
      </div>

      <footer className="cr-controls">
        <button className={`cr-ctl ${me.mic ? "" : "off"}`} onClick={toggleMic} aria-label={me.mic ? "Mute" : "Unmute"} title={me.mic ? "Mute" : "Unmute"}><Ico name={me.mic ? "mic" : "micOff"} /></button>
        <button className={`cr-ctl ${me.cam ? "" : "off"}`} onClick={toggleCam} aria-label={me.cam ? "Turn camera off" : "Turn camera on"} title="Camera"><Ico name={me.cam ? "cam" : "camOff"} /></button>
        <button className={`cr-ctl ${me.screen ? "on" : ""}`} onClick={toggleScreen} aria-label="Share screen" title="Share screen"><Ico name="screen" /></button>
        {me.role === "host" && (
          <button className={`cr-ctl rec ${rec.on ? "recording" : ""}`} onClick={toggleRecording} aria-label={rec.on ? "Stop recording" : "Start recording"} title={rec.on ? "Stop recording" : "Start recording"}>
            <Ico name={rec.on ? "stop" : "rec"} />
          </button>
        )}
        <button className={`cr-ctl ${panel === "questions" ? "on" : ""}`} onClick={() => setPanel(panel === "questions" ? null : "questions")} aria-label="Questions" title="Questions"><Ico name="list" /></button>
        <button className={`cr-ctl ${panel === "chat" ? "on" : ""}`} onClick={() => setPanel(panel === "chat" ? null : "chat")} aria-label="Chat" title="Chat"><Ico name="chat" /></button>
        <button className="cr-ctl leave" onClick={leave} aria-label="Leave call" title="Leave call"><Ico name="leave" /></button>
      </footer>
    </div>
  );
}

/* ---------------- after the call ---------------- */
function EndScreen({ info, results, onRejoin }) {
  const back = info.me.role === "host" ? "/admin" : "/account";
  return (
    <div className="cr-end">
      <div className="cr-end-card">
        <h1>You left the call</h1>
        {results.length > 0 ? (
          <>
            <p className="admin-muted">Your recording is saved on this computer. Download it now:</p>
            {results.map((r) => (
              <div key={r.id} className="cr-saved-row">
                <div>
                  <strong>{r.kind === "backup" ? "Backup recording" : "Recording"}</strong>
                  <span>{fmtDuration(r.durationMs)} · {fmtBytes(r.blob.size)}</span>
                </div>
                <button className="cx-btn primary" onClick={() => downloadBlob(r.blob, fileName(info, r.startedAt, r.kind, r.mime))}>⬇ Download</button>
              </div>
            ))}
          </>
        ) : (
          <p className="admin-muted">{info.me.role === "host" ? "You didn't record anything on this computer in this call." : "Thanks for joining! The hosts have the recording."}</p>
        )}
        {info.me.role === "host" && <SavedRecordings appId={info.app.id} info={info} title="All recordings of this episode on this computer" />}
        <div className="cr-end-actions">
          <button className="btn btn-ghost" onClick={onRejoin}>Rejoin the call</button>
          <a className="btn btn-primary" href={back}>{info.me.role === "host" ? "Back to admin" : "Back to my profile"}</a>
        </div>
      </div>
    </div>
  );
}

/* ---------------- page ---------------- */
export default function CallApp({ appId }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState("lobby");
  const [joinWith, setJoinWith] = useState(null);
  const [results, setResults] = useState([]);

  useEffect(() => {
    document.title = "Recording room | The Accidental PhDs";
    getCallInfo(appId).then(setInfo).catch((e) => setError(e.message));
    return () => { document.title = "The Accidental PhDs | Podcast"; };
  }, [appId]);

  if (error) {
    const msg = {
      LOGIN: <>Please <a href="/account">log in as the guest</a> or <a href="/admin">as a host</a> first, then open this link again.</>,
      NOT_ALLOWED: "This recording room is only for the hosts and the guest of this episode.",
      NOT_FOUND: "This recording room doesn't exist."
    }[error] || error;
    return <div className="cr-end"><div className="cr-end-card"><h1>Can't open the recording room</h1><p>{msg}</p><Link className="btn btn-ghost" href="/">Back to the website</Link></div></div>;
  }
  if (!info) return <div className="cr-end"><p className="admin-muted">Opening the recording room…</p></div>;

  // once in, a guest stays let in for this visit (rejoining after leaving doesn't mean waiting again)
  if (phase === "lobby") return <Lobby info={info} onJoin={(j) => { setJoinWith(j); setInfo((i) => ({ ...i, admitted: true })); setPhase("room"); }} />;
  if (phase === "room") return <Room info={info} initial={joinWith} onLeave={(r) => { setResults(r); setPhase("ended"); }} />;
  return <EndScreen info={info} results={results} onRejoin={() => setPhase("lobby")} />;
}
