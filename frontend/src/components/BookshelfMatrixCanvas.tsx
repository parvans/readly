'use client';

import { useEffect, useRef } from 'react';

type Tone =
  | 'accent'
  | 'forest'
  | 'brass'
  | 'crimson'
  | 'teal'
  | 'plum'
  | 'terracotta'
  | 'olive'
  | 'ink';
type BandStyle = 'double' | 'crown' | 'label' | 'plain';

interface ShelfSpine {
  baseX: number;
  w: number;
  h: number;
  tone: Tone;
  bandStyle: BandStyle;
  baseLean: number;
  phase: number;
  lift: number;
  tilt: number;
  glow: number;
  pullScale: number;
}

interface ShelfRow {
  baseY: number;
  depth: number;
  phase: number;
  spines: ShelfSpine[];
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
  brass: [number, number, number];
  crimson: [number, number, number];
  teal: [number, number, number];
  plum: [number, number, number];
  terracotta: [number, number, number];
  olive: [number, number, number];
  ink: [number, number, number];
}

const LIGHT_PALETTE: Palette = {
  accent: [39, 64, 89],
  forest: [43, 98, 78],
  brass: [169, 110, 30],
  crimson: [132, 52, 62],
  teal: [36, 98, 110],
  plum: [96, 64, 108],
  terracotta: [166, 82, 52],
  olive: [94, 108, 54],
  ink: [78, 88, 99],
};

const DARK_PALETTE: Palette = {
  accent: [116, 163, 206],
  forest: [102, 184, 154],
  brass: [219, 164, 78],
  crimson: [214, 122, 132],
  teal: [102, 190, 204],
  plum: [182, 146, 198],
  terracotta: [226, 142, 112],
  olive: [168, 188, 116],
  ink: [170, 178, 188],
};

function seeded(seed: number): number {
  const n = Math.sin(seed * 127.1 + 31.7) * 43758.5453123;
  return n - Math.floor(n);
}

function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function toneRgb(palette: Palette, tone: Tone): [number, number, number] {
  return palette[tone];
}

function drawShelfLedge(
  ctx: CanvasRenderingContext2D,
  y: number,
  width: number,
  depth: number,
  rowHighlight: number,
  palette: Palette
) {
  const ledgeAlpha = (0.075 + rowHighlight * 0.14) * (0.65 + depth * 0.35);
  const edgeAlpha = (0.035 + rowHighlight * 0.06) * (0.65 + depth * 0.35);

  // Subtle shelf plank face
  ctx.fillStyle = rgba(rowHighlight > 0.2 ? palette.accent : palette.ink, edgeAlpha);
  ctx.fillRect(-40, y, width + 80, 4);

  // Crisp top shelf surface rule
  ctx.beginPath();
  ctx.moveTo(-40, y + 0.5);
  ctx.lineTo(width + 40, y + 0.5);
  ctx.strokeStyle = rgba(rowHighlight > 0.2 ? palette.brass : palette.ink, ledgeAlpha);
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawSpine(
  ctx: CanvasRenderingContext2D,
  spine: ShelfSpine,
  rowX: number,
  rowY: number,
  depth: number,
  palette: Palette
) {
  const rgb = toneRgb(palette, spine.tone);
  const x = rowX + spine.baseX;
  const y = rowY - spine.lift;
  const depthFade = 0.58 + depth * 0.42;

  const fillAlpha = Math.min(0.4, (0.08 + spine.glow * 0.24) * depthFade);
  const strokeAlpha = Math.min(0.84, (0.2 + spine.glow * 0.48) * depthFade);
  const bandAlpha = Math.min(0.78, (0.22 + spine.glow * 0.42) * depthFade);

  ctx.save();
  // Anchor rotation near the bottom spine heel resting on the shelf ledge
  ctx.translate(x + spine.w * 0.5, y);
  ctx.rotate(spine.baseLean + spine.tilt);
  ctx.scale(spine.pullScale, spine.pullScale);

  const rx = -spine.w * 0.5;
  const ry = -spine.h;

  // Soft cast shadow on neighboring shelf when pulled forward
  if (spine.lift > 1.5) {
    ctx.fillStyle = rgba(palette.ink, Math.min(0.12, spine.lift * 0.0055));
    ctx.beginPath();
    ctx.roundRect(rx + 2, ry + 3, spine.w, spine.h, 2);
    ctx.fill();
  }

  // Spine body
  ctx.fillStyle = rgba(rgb, fillAlpha);
  ctx.strokeStyle = rgba(rgb, strokeAlpha);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(rx, ry, spine.w, spine.h, 2);
  ctx.fill();
  ctx.stroke();

  // Subtle vertical crease along left spine edge
  ctx.beginPath();
  ctx.moveTo(rx + 2.5, ry + 2);
  ctx.lineTo(rx + 2.5, -2);
  ctx.strokeStyle = rgba(palette.ink, strokeAlpha * 0.45);
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // Archival foil bands & spine label plates
  const ornamentRgb = spine.glow > 0.25 ? palette.brass : rgb;
  ctx.strokeStyle = rgba(ornamentRgb, bandAlpha);
  ctx.fillStyle = rgba(ornamentRgb, bandAlpha * 0.65);
  ctx.lineWidth = 1;

  if (spine.bandStyle === 'double') {
    const topBand = ry + 9;
    const botBand = -10;
    ctx.beginPath();
    ctx.moveTo(rx + 2, topBand);
    ctx.lineTo(rx + spine.w - 2, topBand);
    ctx.moveTo(rx + 2, topBand + 3.5);
    ctx.lineTo(rx + spine.w - 2, topBand + 3.5);
    ctx.moveTo(rx + 2, botBand);
    ctx.lineTo(rx + spine.w - 2, botBand);
    ctx.stroke();
  } else if (spine.bandStyle === 'crown') {
    const topBand = ry + 8;
    ctx.beginPath();
    ctx.moveTo(rx + 2, topBand);
    ctx.lineTo(rx + spine.w - 2, topBand);
    ctx.stroke();
  } else if (spine.bandStyle === 'label' && spine.w >= 13 && spine.h >= 48) {
    const plateH = Math.min(16, spine.h * 0.24);
    ctx.beginPath();
    ctx.roundRect(rx + 3, ry + 11, spine.w - 6, plateH, 1.2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Option 1: Interactive Shelf Wall with Pull Out Spines.
 * Horizontal rows of architectural book spines gently shimmer when idle,
 * tilt/lift forward as if pulled out when the cursor glides past,
 * and ripple along shelves on click.
 */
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
    let rows: ShelfRow[] = [];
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
      active: false,
      activity: 0,
    };

    const getPalette = (): Palette =>
      document.documentElement.classList.contains('dark') ? DARK_PALETTE : LIGHT_PALETTE;

    const buildScene = () => {
      const rowSpacing = width < 640 ? 124 : 146;
      const rowCount = Math.max(4, Math.ceil((height + 60) / rowSpacing));
      const tones: Tone[] = [
        'accent',
        'crimson',
        'forest',
        'brass',
        'teal',
        'terracotta',
        'plum',
        'olive',
        'ink',
      ];
      const bandStyles: BandStyle[] = ['double', 'label', 'crown', 'plain', 'double'];

      rows = [];
      for (let r = 0; r < rowCount; r++) {
        const rs = r * 59.1 + 17;
        const baseY = 96 + r * rowSpacing;
        const depth = 0.45 + (r % 3) * 0.25;
        const spines: ShelfSpine[] = [];

        let cursorX = -28 + seeded(rs + 1) * 18;
        let idx = 0;

        while (cursorX < width + 40) {
          const s = rs + idx * 19.7;
          // Leave occasional natural shelf breathing gaps between volume groups
          if (idx > 0 && seeded(s + 9) > 0.84) {
            cursorX += 24 + seeded(s + 10) * 44;
          }

          const w = 11 + Math.floor(seeded(s + 1) * 13);
          const h = 44 + Math.floor(seeded(s + 2) * 40);
          const toneIdx = Math.floor(seeded(s + 3) * tones.length);
          const tone = tones[toneIdx];
          const bandStyle = bandStyles[(r + idx) % bandStyles.length];
          // Occasional end-of-group subtle lean
          const baseLean = seeded(s + 4) > 0.88 ? (seeded(s + 5) - 0.5) * 0.08 : 0;

          spines.push({
            baseX: cursorX,
            w,
            h,
            tone,
            bandStyle,
            baseLean,
            phase: seeded(s + 6) * Math.PI * 2,
            lift: 0,
            tilt: 0,
            glow: 0,
            pullScale: 1,
          });

          cursorX += w + 2.5 + seeded(s + 7) * 2.5;
          idx++;
        }

        rows.push({
          baseY,
          depth,
          phase: seeded(rs + 11) * Math.PI * 2,
          spines,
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
      pointer.lastX = nx;
      pointer.lastY = ny;
      pointer.active = true;
      pointer.activity = Math.min(1, pointer.activity + Math.min(0.45, speed / 26));
    };

    const onPointerDown = (e: PointerEvent) => {
      if (reducedMotion) return;
      const rect = canvas.getBoundingClientRect();
      pulses.push({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        radius: 12,
        maxRadius: 280,
        alpha: 0.4,
      });
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    let rafId = 0;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const timeSec = now / 1000;

      if (pointer.active) {
        pointer.x += (pointer.targetX - pointer.x) * 0.18;
        pointer.y += (pointer.targetY - pointer.y) * 0.18;
      }
      pointer.vx *= 0.9;
      pointer.activity *= 0.955;

      const palette = getPalette();
      ctx.clearRect(0, 0, width, height);

      // Warm study-lamp glow tracking the pointer
      if (pointer.active) {
        const glowRadius = 210 + pointer.activity * 110;
        const lamp = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          glowRadius
        );
        lamp.addColorStop(0, rgba(palette.brass, 0.085 + pointer.activity * 0.075));
        lamp.addColorStop(0.55, rgba(palette.accent, 0.032 + pointer.activity * 0.03));
        lamp.addColorStop(1, rgba(palette.accent, 0));
        ctx.fillStyle = lamp;
        ctx.fillRect(0, 0, width, height);
      }

      // Click/tap shelf ripple pulses
      pulses = pulses.filter((p) => {
        p.radius += 290 * dt;
        p.alpha *= 0.935;
        if (p.radius >= p.maxRadius || p.alpha < 0.02) return false;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(palette.brass, p.alpha * 0.65);
        ctx.lineWidth = 1;
        ctx.stroke();
        return true;
      });

      const normX = pointer.active && width > 0 ? pointer.x / width - 0.5 : 0;
      const normY = pointer.active && height > 0 ? pointer.y / height - 0.5 : 0;
      const influenceRadius = 175 + pointer.activity * 75;

      for (const row of rows) {
        // Gentle idle parallax + depth shift toward pointer
        const idleDriftX = reducedMotion ? 0 : Math.sin(timeSec * 0.25 + row.phase) * 8 * row.depth;
        const parallaxX = -normX * 26 * row.depth + idleDriftX;
        const parallaxY = -normY * 14 * row.depth;
        const rowY = row.baseY + parallaxY;

        const rowProx = pointer.active
          ? Math.max(0, 1 - Math.abs(pointer.y - (rowY - 26)) / 130)
          : 0;

        drawShelfLedge(ctx, rowY, width, row.depth, rowProx, palette);

        for (const spine of row.spines) {
          const spineCenterX = parallaxX + spine.baseX + spine.w * 0.5;
          const spineCenterY = rowY - spine.h * 0.5;

          // Subtle idle reading wave across rows when pointer is quiet
          const ambientWave = reducedMotion
            ? 0
            : Math.max(0, Math.sin(timeSec * 0.85 - spineCenterX * 0.008 + row.phase)) * 0.14;

          let targetLift = ambientWave * 4.5;
          let targetTilt = 0;
          let targetGlow = ambientWave * 0.35;
          let targetScale = 1;

          if (pointer.active) {
            const dx = spineCenterX - pointer.x;
            const dy = spineCenterY - pointer.y;
            const dist = Math.hypot(dx, dy);

            if (dist < influenceRadius) {
              const prox = Math.pow(1 - dist / influenceRadius, 1.55);
              const pullStrength = prox * (1 + pointer.activity * 0.45);
              // Pull book spine upward & slightly forward as cursor glides past
              targetLift = Math.max(targetLift, pullStrength * 16);
              targetScale = 1 + prox * (0.075 + pointer.activity * 0.035);
              // Part spines gently left/right away from the cursor + sweep tilt
              const partDir = Math.abs(dx) < 8 ? 0 : dx > 0 ? 1 : -1;
              const sweepTilt = Math.max(-0.08, Math.min(0.08, pointer.vx * 0.004)) * prox;
              targetTilt = partDir * prox * 0.065 + sweepTilt;
              targetGlow = Math.max(targetGlow, prox * (0.72 + pointer.activity * 0.28));
            }
          }

          for (const p of pulses) {
            const dist = Math.hypot(spineCenterX - p.x, spineCenterY - p.y);
            if (Math.abs(dist - p.radius) < 36) {
              const waveFactor = 1 - Math.abs(dist - p.radius) / 36;
              targetLift = Math.max(targetLift, waveFactor * 15);
              targetScale = Math.max(targetScale, 1 + waveFactor * 0.06);
              targetGlow = Math.max(targetGlow, waveFactor * 0.8);
            }
          }

          spine.lift += (targetLift - spine.lift) * 0.16;
          spine.tilt += (targetTilt - spine.tilt) * 0.16;
          spine.glow += (targetGlow - spine.glow) * 0.15;
          spine.pullScale += (targetScale - spine.pullScale) * 0.16;

          drawSpine(ctx, spine, parallaxX, rowY, row.depth, palette);
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    const onMotionChange = () => {
      reducedMotion = motionQuery.matches;
      cancelAnimationFrame(rafId);
      if (reducedMotion) {
        render(performance.now());
      } else {
        rafId = requestAnimationFrame(render);
      }
    };

    const themeObserver = new MutationObserver(() => {
      if (reducedMotion) {
        render(performance.now());
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);
    motionQuery.addEventListener('change', onMotionChange);

    if (reducedMotion) {
      render(performance.now());
    } else {
      rafId = requestAnimationFrame(render);
    }

    return () => {
      cancelAnimationFrame(rafId);
      themeObserver.disconnect();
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
            'radial-gradient(ellipse 68% 60% at 28% 36%, var(--paper-bg) 0%, transparent 64%), radial-gradient(ellipse 92% 82% at 50% 45%, transparent 45%, var(--paper-bg) 100%)',
        }}
      />
    </div>
  );
}
