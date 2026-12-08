'use client';

import { useEffect, useRef } from 'react';

interface SpineBook {
  offsetX: number;
  width: number;
  height: number;
  tone: 'accent' | 'forest' | 'ink';
  hasBand: boolean;
  hasBookmark: boolean;
  tilt: number;
  lift: number;
  glow: number;
}

interface ShelfRow {
  y: number;
  direction: 1 | -1;
  baseSpeed: number;
  scrollX: number;
  totalWidth: number;
  books: SpineBook[];
}

interface Palette {
  shelfLine: string;
  accent: [number, number, number];
  forest: [number, number, number];
  ink: [number, number, number];
}

const LIGHT_PALETTE: Palette = {
  shelfLine: 'rgba(180, 168, 152, 0.25)',
  accent: [140, 74, 47],
  forest: [47, 93, 80],
  ink: [120, 110, 98],
};

const DARK_PALETTE: Palette = {
  shelfLine: 'rgba(96, 88, 78, 0.28)',
  accent: [217, 138, 99],
  forest: [98, 174, 152],
  ink: [152, 144, 134],
};

function seeded(seed: number): number {
  const n = Math.sin(seed * 127.1 + 31.7) * 43758.5453123;
  return n - Math.floor(n);
}

function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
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
    let rows: ShelfRow[] = [];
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

    const buildShelves = () => {
      const ROW_SPACING = 94;
      const rowCount = Math.max(4, Math.ceil(height / ROW_SPACING) + 1);
      const tones: SpineBook['tone'][] = ['ink', 'ink', 'accent', 'forest', 'ink'];
      const targetSpan = Math.max(width + 360, 1400);

      rows = [];
      for (let r = 0; r < rowCount; r++) {
        const books: SpineBook[] = [];
        let cursor = 0;
        let idx = 0;

        while (cursor < targetSpan) {
          const s = r * 100 + idx;
          const bw = 11 + Math.floor(seeded(s + 1) * 11);
          const bh = 36 + Math.floor(seeded(s + 2) * 26);
          const gap = seeded(s + 3) > 0.84 ? 10 + Math.floor(seeded(s + 4) * 14) : 3;
          const tone = tones[Math.floor(seeded(s + 5) * tones.length)];

          books.push({
            offsetX: cursor,
            width: bw,
            height: bh,
            tone,
            hasBand: seeded(s + 6) > 0.35,
            hasBookmark: seeded(s + 7) > 0.82,
            tilt: 0,
            lift: 0,
            glow: 0,
          });

          cursor += bw + gap;
          idx++;
        }

        rows.push({
          y: 78 + r * ROW_SPACING,
          direction: r % 2 === 0 ? 1 : -1,
          baseSpeed: 10 + (r % 3) * 3.5,
          scrollX: seeded(r + 19) * cursor,
          totalWidth: cursor,
          books,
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

      buildShelves();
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
      pointer.vx = pointer.vx * 0.6 + dx * 0.4;
      pointer.lastX = nx;
      pointer.lastY = ny;
      pointer.active = true;
      pointer.activity = Math.min(1, pointer.activity + Math.min(0.45, speed / 34));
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
    document.addEventListener('mouseleave', onPointerLeave);
    motionQuery.addEventListener('change', onMotionChange);

    let rafId = 0;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (pointer.active) {
        pointer.x += (pointer.targetX - pointer.x) * 0.2;
        pointer.y += (pointer.targetY - pointer.y) * 0.2;
      }
      pointer.vx *= 0.9;
      pointer.activity *= 0.95;

      const palette = getPalette();
      ctx.clearRect(0, 0, width, height);

      if (pointer.active) {
        const glowRadius = 210 + pointer.activity * 120;
        const grad = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          glowRadius
        );
        grad.addColorStop(0, rgba(palette.accent, 0.09 + pointer.activity * 0.1));
        grad.addColorStop(0.55, rgba(palette.forest, 0.035 + pointer.activity * 0.03));
        grad.addColorStop(1, rgba(palette.accent, 0));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      const influenceRadius = 185 + pointer.activity * 85;
      const speedBoost = 1 + pointer.activity * 2.6;

      for (const row of rows) {
        if (!reducedMotion) {
          const directionalBoost =
            pointer.active && Math.abs(pointer.y - row.y + 24) < 120
              ? pointer.vx * 1.4
              : 0;
          row.scrollX =
            (row.scrollX +
              (row.direction * row.baseSpeed * speedBoost + directionalBoost) * dt +
              row.totalWidth) %
            row.totalWidth;
        }

        let rowNearCursor = 0;
        if (pointer.active) {
          const dyRow = Math.abs(pointer.y - row.y);
          if (dyRow < influenceRadius) {
            rowNearCursor = 1 - dyRow / influenceRadius;
          }
        }
        ctx.strokeStyle =
          rowNearCursor > 0.1
            ? rgba(palette.accent, 0.14 + rowNearCursor * (0.2 + pointer.activity * 0.2))
            : palette.shelfLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, row.y + 0.5);
        ctx.lineTo(width, row.y + 0.5);
        ctx.stroke();

        for (const book of row.books) {
          let x = (book.offsetX + row.scrollX) % row.totalWidth;
          if (x > row.totalWidth - 40) x -= row.totalWidth;
          if (x < -40 || x > width + 40) continue;

          const cx = x + book.width / 2;
          const cy = row.y - book.height / 2;

          let targetTilt = 0;
          let targetLift = 0;
          let targetGlow = 0;

          if (pointer.active) {
            const dx = cx - pointer.x;
            const dy = cy - pointer.y;
            const dist = Math.hypot(dx, dy);

            if (dist < influenceRadius) {
              const prox = Math.pow(1 - dist / influenceRadius, 1.7);
              const fanSign = dx >= 0 ? 1 : -1;
              targetTilt =
                fanSign * prox * (0.22 + pointer.activity * 0.24) +
                Math.max(-0.18, Math.min(0.18, pointer.vx * 0.01)) * prox;
              targetLift = prox * (8 + pointer.activity * 12);
              targetGlow = prox * (0.65 + pointer.activity * 0.35);
            }
          }

          book.tilt += (targetTilt - book.tilt) * 0.18;
          book.lift += (targetLift - book.lift) * 0.18;
          book.glow += (targetGlow - book.glow) * 0.16;

          const rgb =
            book.tone === 'accent'
              ? palette.accent
              : book.tone === 'forest'
              ? palette.forest
              : palette.ink;

          const scale = 1 + book.glow * 0.08;
          const baseAlpha = book.tone === 'ink' ? 0.14 : 0.2;
          const strokeAlpha = Math.min(0.85, baseAlpha + book.glow * 0.55);
          const fillAlpha = 0.03 + book.glow * 0.11;

          ctx.save();
          ctx.translate(cx, row.y - book.lift);
          ctx.rotate(book.tilt);
          ctx.scale(scale, scale);

          ctx.beginPath();
          ctx.roundRect(-book.width / 2, -book.height, book.width, book.height, 2);
          ctx.fillStyle = rgba(rgb, fillAlpha);
          ctx.fill();
          ctx.strokeStyle = rgba(rgb, strokeAlpha);
          ctx.lineWidth = 1.1 + book.glow * 0.45;
          ctx.stroke();

          if (book.hasBand) {
            ctx.beginPath();
            ctx.moveTo(-book.width / 2 + 2.5, -book.height + 7);
            ctx.lineTo(book.width / 2 - 2.5, -book.height + 7);
            ctx.moveTo(-book.width / 2 + 2.5, -7);
            ctx.lineTo(book.width / 2 - 2.5, -7);
            ctx.stroke();
          }

          if (book.hasBookmark && book.glow > 0.15) {
            ctx.beginPath();
            ctx.moveTo(-1.5, -book.height);
            ctx.lineTo(-1.5, -book.height - 6 * book.glow);
            ctx.lineTo(2, -book.height - 4 * book.glow);
            ctx.lineTo(2, -book.height);
            ctx.strokeStyle = rgba(palette.accent, book.glow * 0.85);
            ctx.stroke();
          }

          ctx.restore();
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
            'radial-gradient(ellipse 80% 70% at 50% 42%, transparent 32%, var(--paper-bg) 100%)',
        }}
      />
    </div>
  );
}
