'use client';

import { useEffect, useRef } from 'react';

type Tone = 'accent' | 'forest' | 'ink';

interface OpenFolio {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  depth: number;
  angle: number;
  baseAngle: number;
  phase: number;
  breatheSpeed: number;
  tone: Tone;
  hasRibbon: boolean;
  spread: number;
  flutter: number;
  glow: number;
  offsetX: number;
  offsetY: number;
}

interface SpineCluster {
  x: number;
  y: number;
  vx: number;
  vy: number;
  depth: number;
  angle: number;
  baseAngle: number;
  phase: number;
  spines: Array<{ w: number; h: number; tone: Tone; banded: boolean }>;
  tilt: number;
  lift: number;
  glow: number;
}

interface PulseWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

interface Palette {
  accent: [number, number, number];
  forest: [number, number, number];
  ink: [number, number, number];
  paperWash: [number, number, number];
}

const LIGHT_PALETTE: Palette = {
  accent: [39, 64, 89],
  forest: [43, 98, 78],
  ink: [78, 88, 99],
  paperWash: [246, 242, 233],
};

const DARK_PALETTE: Palette = {
  accent: [116, 163, 206],
  forest: [102, 184, 154],
  ink: [170, 178, 188],
  paperWash: [18, 21, 25],
};

function seeded(seed: number): number {
  const n = Math.sin(seed * 127.1 + 31.7) * 43758.5453123;
  return n - Math.floor(n);
}

function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function wrapCoord(val: number, max: number, margin: number): number {
  if (val < -margin) return max + margin;
  if (val > max + margin) return -margin;
  return val;
}

function toneRgb(palette: Palette, tone: Tone): [number, number, number] {
  if (tone === 'accent') return palette.accent;
  if (tone === 'forest') return palette.forest;
  return palette.ink;
}

/** Draw an open-book folio spread with curved pages, spine crease, and optional ribbon bookmark. */
function drawOpenFolio(
  ctx: CanvasRenderingContext2D,
  folio: OpenFolio,
  palette: Palette,
  time: number
) {
  const rgb = toneRgb(palette, folio.tone);
  const w = folio.size;
  const h = folio.size * 0.68;
  const halfW = w / 2;
  const arch = (4.5 + folio.spread * 7.5) * (0.85 + 0.15 * Math.sin(time * 2.2 + folio.phase));
  const wingDrop = 2.5 + folio.spread * 4;

  const baseStroke = folio.tone === 'ink' ? 0.13 : 0.18;
  const strokeAlpha = Math.min(0.82, baseStroke + folio.glow * 0.48) * (0.55 + folio.depth * 0.45);
  const fillAlpha = (0.02 + folio.glow * 0.085) * (0.5 + folio.depth * 0.5);

  ctx.save();
  ctx.translate(folio.x + folio.offsetX, folio.y + folio.offsetY);
  ctx.rotate(folio.angle + folio.flutter);

  // Subtle paper fill across left and right pages
  ctx.beginPath();
  ctx.moveTo(0, -h / 2 + 2);
  ctx.quadraticCurveTo(-halfW * 0.52, -h / 2 - arch, -halfW, -h / 2 + wingDrop);
  ctx.lineTo(-halfW, h / 2 + wingDrop * 0.4);
  ctx.quadraticCurveTo(-halfW * 0.5, h / 2 - arch * 0.55, 0, h / 2);
  ctx.quadraticCurveTo(halfW * 0.5, h / 2 - arch * 0.55, halfW, h / 2 + wingDrop * 0.4);
  ctx.lineTo(halfW, -h / 2 + wingDrop);
  ctx.quadraticCurveTo(halfW * 0.52, -h / 2 - arch, 0, -h / 2 + 2);
  ctx.closePath();

  ctx.fillStyle = rgba(rgb, fillAlpha);
  ctx.fill();
  ctx.strokeStyle = rgba(rgb, strokeAlpha);
  ctx.lineWidth = 1 + folio.glow * 0.45;
  ctx.stroke();

  // Center spine crease
  ctx.beginPath();
  ctx.moveTo(0, -h / 2 + 2);
  ctx.lineTo(0, h / 2);
  ctx.strokeStyle = rgba(rgb, strokeAlpha * 0.85);
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Faint printed folio rules inside pages when illuminated or large
  const ruleAlpha = strokeAlpha * (0.35 + folio.glow * 0.4);
  ctx.strokeStyle = rgba(rgb, ruleAlpha);
  ctx.lineWidth = 0.75;
  for (let row = 0; row < 2; row++) {
    const ry = -h * 0.14 + row * (h * 0.24);
    ctx.beginPath();
    ctx.moveTo(-halfW * 0.72, ry);
    ctx.quadraticCurveTo(-halfW * 0.42, ry - arch * 0.35, -halfW * 0.18, ry);
    ctx.moveTo(halfW * 0.18, ry);
    ctx.quadraticCurveTo(halfW * 0.42, ry - arch * 0.35, halfW * 0.72, ry);
    ctx.stroke();
  }

  // Hanging ribbon bookmark unfurling as the book wakes near the cursor
  if (folio.hasRibbon) {
    const ribbonLen = 7 + folio.glow * 11;
    const sway = Math.sin(time * 2.5 + folio.phase) * (1.2 + folio.glow * 2.4);
    ctx.beginPath();
    ctx.moveTo(-1.5, h / 2);
    ctx.lineTo(-1.5 + sway, h / 2 + ribbonLen);
    ctx.lineTo(0.5 + sway, h / 2 + ribbonLen - 2.2);
    ctx.lineTo(2 + sway * 0.7, h / 2 + ribbonLen);
    ctx.lineTo(2, h / 2);
    ctx.strokeStyle = rgba(palette.accent, Math.min(0.85, strokeAlpha * 1.1 + folio.glow * 0.35));
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.restore();
}

/** Draw a small standing cluster of book spines resting on a short floating shelf line. */
function drawSpineCluster(
  ctx: CanvasRenderingContext2D,
  cluster: SpineCluster,
  palette: Palette
) {
  const totalWidth = cluster.spines.reduce((acc, s) => acc + s.w + 2, -2);
  let cursor = -totalWidth / 2;

  ctx.save();
  ctx.translate(cluster.x, cluster.y - cluster.lift);
  ctx.rotate(cluster.angle + cluster.tilt);

  // Short shelf underline
  const lineAlpha = (0.14 + cluster.glow * 0.45) * (0.6 + cluster.depth * 0.4);
  ctx.beginPath();
  ctx.moveTo(-totalWidth / 2 - 8, 1);
  ctx.lineTo(totalWidth / 2 + 8, 1);
  ctx.strokeStyle = rgba(palette.ink, lineAlpha);
  ctx.lineWidth = 1;
  ctx.stroke();

  cluster.spines.forEach((spine, idx) => {
    const rgb = toneRgb(palette, spine.tone);
    const lean = idx === cluster.spines.length - 1 ? 0.09 + cluster.glow * 0.07 : 0;
    const strokeAlpha = Math.min(
      0.8,
      (spine.tone === 'ink' ? 0.14 : 0.21) + cluster.glow * 0.5
    );
    const fillAlpha = 0.025 + cluster.glow * 0.09;

    ctx.save();
    ctx.translate(cursor + spine.w / 2, 0);
    ctx.rotate(lean);

    ctx.beginPath();
    ctx.roundRect(-spine.w / 2, -spine.h, spine.w, spine.h, 1.5);
    ctx.fillStyle = rgba(rgb, fillAlpha);
    ctx.fill();
    ctx.strokeStyle = rgba(rgb, strokeAlpha);
    ctx.lineWidth = 1 + cluster.glow * 0.35;
    ctx.stroke();

    if (spine.banded) {
      ctx.beginPath();
      ctx.moveTo(-spine.w / 2 + 2, -spine.h + 5);
      ctx.lineTo(spine.w / 2 - 2, -spine.h + 5);
      ctx.moveTo(-spine.w / 2 + 2, -5);
      ctx.lineTo(spine.w / 2 - 2, -5);
      ctx.stroke();
    }

    ctx.restore();
    cursor += spine.w + 2;
  });

  ctx.restore();
}

export function BookshelfMatrixCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let folios: OpenFolio[] = [];
    let clusters: SpineCluster[] = [];
    let pulses: PulseWave[] = [];
    let lastTime = performance.now();

    const pointer = {
      x: -9999,
      y: -9999,
      targetX: -9999,
      targetY: -9999,
      lastX: -9999,
      lastY: -9999,
      vx: 0,
      vy: 0,
      active: false,
      activity: 0,
    };

    const getPalette = (): Palette =>
      document.documentElement.classList.contains('dark') ? DARK_PALETTE : LIGHT_PALETTE;

    const buildScene = () => {
      const area = width * height;
      const folioCount = Math.max(10, Math.min(20, Math.round(area / 62000)));
      const clusterCount = Math.max(4, Math.min(8, Math.round(area / 160000)));
      const tones: Tone[] = ['ink', 'accent', 'forest', 'ink', 'accent'];

      folios = [];
      for (let i = 0; i < folioCount; i++) {
        const s = i * 37.3 + 11;
        const depth = 0.45 + seeded(s + 1) * 0.55;
        // Bias composition gently toward outer & right field so left hero typography stays clean
        const rawX = seeded(s + 2);
        const biasedX = rawX < 0.3 ? rawX * 1.15 : 0.34 + (rawX - 0.3) * 0.94;
        const x = biasedX * width;
        const y = (0.06 + seeded(s + 3) * 0.88) * height;
        const baseAngle = (seeded(s + 4) - 0.5) * 0.48;
        const speedScale = 6 + depth * 9;
        const dirAngle = seeded(s + 5) * Math.PI * 2;

        folios.push({
          x,
          y,
          vx: Math.cos(dirAngle) * speedScale,
          vy: -Math.abs(Math.sin(dirAngle) * speedScale * 0.55) - 2.5,
          size: 32 + seeded(s + 6) * 26 * (0.75 + depth * 0.35),
          depth,
          angle: baseAngle,
          baseAngle,
          phase: seeded(s + 7) * Math.PI * 2,
          breatheSpeed: 0.7 + seeded(s + 8) * 0.8,
          tone: tones[i % tones.length],
          hasRibbon: seeded(s + 9) > 0.45,
          spread: 0,
          flutter: 0,
          glow: 0,
          offsetX: 0,
          offsetY: 0,
        });
      }

      clusters = [];
      for (let c = 0; c < clusterCount; c++) {
        const s = c * 73.7 + 99;
        const depth = 0.55 + seeded(s + 1) * 0.45;
        const x = (0.48 + seeded(s + 2) * 0.48) * width;
        const y = (0.14 + seeded(s + 3) * 0.76) * height;
        const count = 3 + Math.floor(seeded(s + 4) * 3);
        const spines: SpineCluster['spines'] = [];
        for (let k = 0; k < count; k++) {
          const sk = s + k * 13;
          spines.push({
            w: 8 + Math.floor(seeded(sk + 1) * 6),
            h: 24 + Math.floor(seeded(sk + 2) * 18),
            tone: tones[(c + k) % tones.length],
            banded: seeded(sk + 3) > 0.38,
          });
        }
        const baseAngle = (seeded(s + 5) - 0.5) * 0.16;
        clusters.push({
          x,
          y,
          vx: (seeded(s + 6) - 0.5) * 6,
          vy: (seeded(s + 7) - 0.5) * 4,
          depth,
          angle: baseAngle,
          baseAngle,
          phase: seeded(s + 8) * Math.PI * 2,
          spines,
          tilt: 0,
          lift: 0,
          glow: 0,
        });
      }
    };

    const resize = () => {
      const parent = canvas.parentElement;
      width = parent ? parent.clientWidth : window.innerWidth;
      height = parent ? parent.clientHeight : window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      buildScene();
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = e.clientX - rect.left;
      const ny = e.clientY - rect.top;

      if (!pointer.active) {
        pointer.x = nx;
        pointer.y = ny;
        pointer.lastX = nx;
        pointer.lastY = ny;
      }

      const dx = nx - pointer.lastX;
      const dy = ny - pointer.lastY;
      const speed = Math.hypot(dx, dy);

      pointer.targetX = nx;
      pointer.targetY = ny;
      pointer.vx = pointer.vx * 0.65 + dx * 0.35;
      pointer.vy = pointer.vy * 0.65 + dy * 0.35;
      pointer.lastX = nx;
      pointer.lastY = ny;
      pointer.active = true;
      pointer.activity = Math.min(1, pointer.activity + Math.min(0.45, speed / 28));
    };

    const onPointerDown = (e: PointerEvent) => {
      if (reducedMotion) return;
      const rect = canvas.getBoundingClientRect();
      pulses.push({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        radius: 10,
        maxRadius: 240,
        alpha: 0.42,
      });
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onMotionChange = () => {
      reducedMotion = motionQuery.matches;
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);
    motionQuery.addEventListener('change', onMotionChange);

    let rafId = 0;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const timeSec = now / 1000;

      if (pointer.active) {
        pointer.x += (pointer.targetX - pointer.x) * 0.18;
        pointer.y += (pointer.targetY - pointer.y) * 0.18;
      }
      pointer.vx *= 0.91;
      pointer.vy *= 0.91;
      pointer.activity *= 0.96;

      const palette = getPalette();
      ctx.clearRect(0, 0, width, height);

      // Warm reading-lamp radial glow following the pointer
      if (pointer.active) {
        const glowRadius = 220 + pointer.activity * 130;
        const lamp = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          glowRadius
        );
        lamp.addColorStop(0, rgba(palette.accent, 0.08 + pointer.activity * 0.09));
        lamp.addColorStop(0.5, rgba(palette.forest, 0.032 + pointer.activity * 0.035));
        lamp.addColorStop(1, rgba(palette.accent, 0));
        ctx.fillStyle = lamp;
        ctx.fillRect(0, 0, width, height);
      }

      // Layer 1: Archival catalog registration lattice (+)
      const gridStep = 112;
      const influenceRadius = 210 + pointer.activity * 95;
      const driftX = reducedMotion ? 0 : Math.sin(timeSec * 0.18) * 8;
      const driftY = reducedMotion ? 0 : Math.cos(timeSec * 0.15) * 6;

      for (let gx = (gridStep * 0.5) + driftX; gx < width + gridStep; gx += gridStep) {
        for (let gy = (gridStep * 0.5) + driftY; gy < height + gridStep; gy += gridStep) {
          let prox = 0;
          if (pointer.active) {
            const d = Math.hypot(gx - pointer.x, gy - pointer.y);
            if (d < influenceRadius) {
              prox = Math.pow(1 - d / influenceRadius, 1.8);
            }
          }

          const arm = 2.5 + prox * 3.2;
          const alpha = 0.075 + prox * (0.28 + pointer.activity * 0.2);
          ctx.strokeStyle =
            prox > 0.25 ? rgba(palette.accent, alpha) : rgba(palette.ink, alpha);
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(gx - arm, gy);
          ctx.lineTo(gx + arm, gy);
          ctx.moveTo(gx, gy - arm);
          ctx.lineTo(gx, gy + arm);
          ctx.stroke();
        }
      }

      // Subtle architectural shelf sightlines (only 2 calm horizontal folio guidelines)
      const ruleYs = [height * 0.26, height * 0.72];
      for (const ry of ruleYs) {
        const yProx = pointer.active
          ? Math.max(0, 1 - Math.abs(pointer.y - ry) / 140)
          : 0;
        ctx.beginPath();
        ctx.moveTo(0, ry + 0.5);
        ctx.lineTo(width, ry + 0.5);
        ctx.strokeStyle = rgba(
          yProx > 0.1 ? palette.accent : palette.ink,
          0.045 + yProx * (0.11 + pointer.activity * 0.08)
        );
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Update click/tap ripple pulses
      pulses = pulses.filter((p) => {
        p.radius += 260 * dt;
        p.alpha *= 0.94;
        if (p.radius >= p.maxRadius || p.alpha < 0.02) return false;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(palette.accent, p.alpha);
        ctx.lineWidth = 1.1;
        ctx.stroke();
        return true;
      });

      const activeMultiplier = 1 + pointer.activity * 1.45;

      // Layer 2: Standing spine vignette clusters
      for (const cluster of clusters) {
        if (!reducedMotion) {
          cluster.x = wrapCoord(cluster.x + cluster.vx * dt * activeMultiplier, width, 70);
          cluster.y = wrapCoord(cluster.y + cluster.vy * dt * activeMultiplier, height, 60);
          cluster.angle =
            cluster.baseAngle + Math.sin(timeSec * 0.45 + cluster.phase) * 0.035;
        }

        let targetTilt = 0;
        let targetLift = 0;
        let targetGlow = 0;

        if (pointer.active) {
          const dx = cluster.x - pointer.x;
          const dy = cluster.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < influenceRadius) {
            const prox = Math.pow(1 - dist / influenceRadius, 1.6);
            targetTilt = (dx >= 0 ? 1 : -1) * prox * (0.08 + pointer.activity * 0.1);
            targetLift = prox * (7 + pointer.activity * 8);
            targetGlow = prox * (0.6 + pointer.activity * 0.35);
          }
        }

        cluster.tilt += (targetTilt - cluster.tilt) * 0.14;
        cluster.lift += (targetLift - cluster.lift) * 0.14;
        cluster.glow += (targetGlow - cluster.glow) * 0.14;

        drawSpineCluster(ctx, cluster, palette);
      }

      // Layer 3: Floating open-book folios + delicate archival index threads near pointer
      const illuminatedFolios: OpenFolio[] = [];

      for (const folio of folios) {
        if (!reducedMotion) {
          const swayX = Math.sin(timeSec * folio.breatheSpeed + folio.phase) * 4;
          folio.x = wrapCoord(
            folio.x + (folio.vx + swayX * 0.25) * dt * activeMultiplier,
            width,
            64
          );
          folio.y = wrapCoord(folio.y + folio.vy * dt * activeMultiplier, height, 64);
          folio.angle =
            folio.baseAngle + Math.sin(timeSec * 0.55 + folio.phase) * (0.06 + pointer.activity * 0.04);
        }

        let targetSpread = 0.18 + 0.12 * Math.sin(timeSec * folio.breatheSpeed + folio.phase);
        let targetFlutter = 0;
        let targetGlow = 0;
        let targetOffsetX = 0;
        let targetOffsetY = 0;

        if (pointer.active) {
          const dx = folio.x - pointer.x;
          const dy = folio.y - pointer.y;
          const dist = Math.hypot(dx, dy);

          if (dist < influenceRadius && dist > 0.001) {
            const prox = Math.pow(1 - dist / influenceRadius, 1.55);
            const push = prox * (10 + pointer.activity * 18) * folio.depth;
            targetOffsetX = (dx / dist) * push;
            targetOffsetY = (dy / dist) * push;
            targetSpread = 0.25 + prox * (0.75 + pointer.activity * 0.35);
            targetFlutter =
              Math.max(-0.28, Math.min(0.28, pointer.vx * 0.012)) * prox +
              (dx >= 0 ? 1 : -1) * prox * 0.14;
            targetGlow = prox * (0.65 + pointer.activity * 0.35);
            illuminatedFolios.push(folio);
          }
        }

        for (const p of pulses) {
          const dist = Math.hypot(folio.x - p.x, folio.y - p.y);
          if (Math.abs(dist - p.radius) < 42) {
            targetSpread = Math.max(targetSpread, 0.95);
            targetGlow = Math.max(targetGlow, 0.75);
          }
        }

        folio.spread += (targetSpread - folio.spread) * 0.14;
        folio.flutter += (targetFlutter - folio.flutter) * 0.16;
        folio.glow += (targetGlow - folio.glow) * 0.14;
        folio.offsetX += (targetOffsetX - folio.offsetX) * 0.14;
        folio.offsetY += (targetOffsetY - folio.offsetY) * 0.14;

        drawOpenFolio(ctx, folio, palette, timeSec);
      }

      // Connect nearby illuminated folios softly inside the reading-lamp halo
      if (pointer.active && illuminatedFolios.length > 1) {
        ctx.lineWidth = 0.75;
        for (let i = 0; i < illuminatedFolios.length; i++) {
          for (let j = i + 1; j < illuminatedFolios.length; j++) {
            const a = illuminatedFolios[i];
            const b = illuminatedFolios[j];
            const dist = Math.hypot(a.x - b.x, a.y - b.y);
            if (dist < 170) {
              const alpha = (1 - dist / 170) * (0.12 + pointer.activity * 0.12);
              ctx.strokeStyle = rgba(palette.accent, alpha);
              ctx.beginPath();
              ctx.moveTo(a.x + a.offsetX, a.y + a.offsetY);
              ctx.lineTo(b.x + b.offsetX, b.y + b.offsetY);
              ctx.stroke();
            }
          }
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    if (reducedMotion) {
      render(performance.now());
    } else {
      rafId = requestAnimationFrame(render);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('mouseleave', onPointerLeave);
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 60% at 28% 36%, var(--paper-bg) 0%, transparent 62%), radial-gradient(ellipse 90% 80% at 50% 45%, transparent 45%, var(--paper-bg) 100%)',
        }}
      />
    </div>
  );
}
