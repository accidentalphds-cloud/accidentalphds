import { useEffect, useRef } from "react";

/*
  Full-page animated science background (one <canvas>, fixed behind all content):
   - molecule / neural network of drifting particles (connects to the mouse)
   - atoms with orbiting electrons
   - rotating DNA double helixes down the sides
   - floating formulas and symbols
  Everything moves with a gentle parallax as you scroll.
  Visitors with "reduce motion" switched on get a single still frame.
*/

const COLORS = ["255,90,60", "255,61,127", "139,92,246", "45,212,191", "255,198,92"];
const SYMBOLS = [
  "E = mc²", "∫ f(x) dx", "Σ", "π", "ψ", "λ", "Δ", "∇·E", "H₂O", "CO₂", "∞", "ħ",
  "α", "β", "dN/dt", "p < 0.05", "√2", "∂/∂t", "e⁻", "C₆H₁₂O₆", "F = ma", "ΔG", "R²", "n!"
];

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const wrap = (v, max, pad = 0) => ((((v + pad) % (max + 2 * pad)) + (max + 2 * pad)) % (max + 2 * pad)) - pad;

export default function ScienceBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let w = 0, h = 0, t = 0, raf = 0, resizeTimer = 0;
    let nodes = [], atoms = [], helices = [], symbols = [];
    let scrollY = window.scrollY;
    const mouse = { x: -9999, y: -9999 };

    const newSymbol = (anywhere) => ({
      text: pick(SYMBOLS),
      x: rand(0, w),
      y: anywhere ? rand(0, h) : h + 40,
      vy: rand(-0.12, -0.35),
      size: rand(13, 26),
      alpha: rand(0.1, 0.24),
      c: pick(COLORS),
      drift: rand(0, Math.PI * 2)
    });

    const init = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const small = w < 760;
      nodes = Array.from({ length: Math.round(Math.min(90, (w * h) / 17000)) }, () => ({
        x: rand(0, w), y: rand(0, h), vx: rand(-0.25, 0.25), vy: rand(-0.25, 0.25), r: rand(1.2, 2.6), c: pick(COLORS)
      }));
      atoms = Array.from({ length: small ? 2 : 4 }, () => ({
        x: rand(0.08, 0.92) * w, y: rand(0, h), size: rand(small ? 22 : 30, small ? 36 : 56),
        speed: rand(0.6, 1.2), c: pick(COLORS), vx: rand(-0.12, 0.12), vy: rand(-0.1, 0.1),
        rot: rand(0, Math.PI), spin: rand(-0.002, 0.002)
      }));
      helices = (small ? [w * 0.92] : [w * 0.05, w * 0.95]).map((x, i) => ({
        x, amp: small ? 16 : 26, speed: rand(0.7, 1), offset: i * 400
      }));
      symbols = Array.from({ length: small ? 10 : 22 }, () => newSymbol(true));
    };

    const drawNetwork = () => {
      const shift = scrollY * 0.15;
      const pts = nodes.map((n) => ({ x: n.x, y: wrap(n.y - shift, h), n }));
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 130) {
            ctx.strokeStyle = `rgba(${a.n.c},${(1 - d / 130) * 0.26})`;
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
        const dm = Math.hypot(a.x - mouse.x, a.y - mouse.y);
        if (dm < 170) {
          ctx.strokeStyle = `rgba(${a.n.c},${(1 - dm / 170) * 0.45})`;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
        }
        ctx.fillStyle = `rgba(${a.n.c},0.75)`;
        ctx.beginPath(); ctx.arc(a.x, a.y, a.n.r, 0, Math.PI * 2); ctx.fill();
      }
    };

    const drawAtom = (a) => {
      const x = a.x, y = wrap(a.y - scrollY * 0.3, h, 80);
      ctx.save();
      ctx.translate(x, y);
      // nucleus glow
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, a.size * 0.35);
      g.addColorStop(0, `rgba(${a.c},0.55)`);
      g.addColorStop(1, `rgba(${a.c},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, a.size * 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(${a.c},0.7)`;
      ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
      // three orbits, each with an electron
      for (let k = 0; k < 3; k++) {
        ctx.save();
        ctx.rotate(a.rot + (k * Math.PI) / 3);
        ctx.strokeStyle = `rgba(${a.c},0.32)`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(0, 0, a.size, a.size * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
        const ang = t * 0.03 * a.speed + k * 2.1;
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.beginPath(); ctx.arc(a.size * Math.cos(ang), a.size * 0.36 * Math.sin(ang), 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    };

    const drawHelix = (hx) => {
      const step = 14;
      for (let y = -20, i = 0; y < h + 20; y += step, i++) {
        const phase = (y + hx.offset) * 0.022 + t * 0.02 * hx.speed + scrollY * 0.004;
        const x1 = hx.x + hx.amp * Math.sin(phase);
        const x2 = hx.x + hx.amp * Math.sin(phase + Math.PI);
        const d1 = (Math.cos(phase) + 1) / 2; // 0 (back) .. 1 (front)
        const d2 = 1 - d1;
        if (i % 2 === 0) {
          ctx.strokeStyle = "rgba(255,255,255,0.1)";
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
        }
        ctx.fillStyle = `rgba(${COLORS[0]},${0.12 + d1 * 0.4})`;
        ctx.beginPath(); ctx.arc(x1, y, 1.6 + d1 * 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(${COLORS[2]},${0.12 + d2 * 0.4})`;
        ctx.beginPath(); ctx.arc(x2, y, 1.6 + d2 * 1.8, 0, Math.PI * 2); ctx.fill();
      }
    };

    const drawSymbols = () => {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const s of symbols) {
        ctx.font = `500 ${s.size}px "Space Grotesk", system-ui, sans-serif`;
        ctx.fillStyle = `rgba(${s.c},${s.alpha})`;
        const x = s.x + Math.sin(t * 0.01 + s.drift) * 12;
        ctx.fillText(s.text, x, wrap(s.y - scrollY * 0.25, h, 40));
      }
    };

    const update = () => {
      for (const n of nodes) {
        n.x += n.vx; n.y += n.vy;
        if (n.x < 0 || n.x > w) n.vx *= -1;
        if (n.y < 0) n.y += h;
        if (n.y > h) n.y -= h;
      }
      for (const a of atoms) {
        a.x += a.vx; a.y += a.vy; a.rot += a.spin;
        if (a.x < 40 || a.x > w - 40) a.vx *= -1;
      }
      symbols.forEach((s, i) => {
        s.y += s.vy;
        if (s.y < -40) symbols[i] = newSymbol(false);
      });
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      helices.forEach(drawHelix);
      drawNetwork();
      atoms.forEach(drawAtom);
      drawSymbols();
    };

    const loop = () => {
      t++;
      update();
      draw();
      raf = requestAnimationFrame(loop);
    };

    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { init(); if (reduceMotion) draw(); }, 150);
    };
    const onScroll = () => { scrollY = window.scrollY; };
    const onMove = (e) => { mouse.x = e.clientX; mouse.y = e.clientY; };
    const onLeave = () => { mouse.x = mouse.y = -9999; };

    init();
    if (reduceMotion) draw();
    else raf = requestAnimationFrame(loop);
    // Redraw once web fonts are ready so the formulas use Space Grotesk
    document.fonts?.ready.then(() => reduceMotion && draw());

    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return <canvas ref={canvasRef} className="science-bg" aria-hidden="true" />;
}
