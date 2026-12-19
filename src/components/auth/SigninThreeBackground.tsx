"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

interface FloatingTarget {
  mesh: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  floatAmp: number;
  floatSpeed: number;
  rotSpeedY: number;
  rotSpeedX: number;
  phase: number;
  oscillateY?: number;
}

// ─── PROCEDURAL PBR TEXTURES ─────────────────────────────────────────────────

function createBrushedMetalRoughnessTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "rgb(218, 218, 218)";
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      const shade = 192 + Math.floor(Math.random() * 58);
      ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.55)`;
      ctx.fillRect(0, y, size, 1);
    }
    for (let i = 0; i < 180; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const len = 24 + Math.random() * 90;
      const v = 180 + Math.floor(Math.random() * 70);
      ctx.strokeStyle = `rgba(${v}, ${v}, ${v}, 0.35)`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo((x + len) % size, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function createCoinReliefBumpTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, size, size);

    // Outer raised rim & milled inner track
    ctx.strokeStyle = "#d8d8d8";
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(cx, cy, 232, 0, Math.PI * 2);
    ctx.stroke();

    // Fine radial reeding ticks along inner border
    ctx.strokeStyle = "#b8b8b8";
    ctx.lineWidth = 2;
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 198, cy + Math.sin(a) * 198);
      ctx.lineTo(cx + Math.cos(a) * 214, cy + Math.sin(a) * 214);
      ctx.stroke();
    }

    // Fine engraved rings
    ctx.strokeStyle = "#c8c8c8";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 186, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "#5a5a5a";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 134, 0, Math.PI * 2);
    ctx.stroke();

    // Central embossed hospitality wreath / geometric crown
    ctx.strokeStyle = "#dedede";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 - Math.PI / 2;
      const rx = cx + Math.cos(a) * 52;
      const ry = cy + Math.sin(a) * 52;
      ctx.beginPath();
      ctx.ellipse(rx, ry, 24, 10, a, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = "#e6e6e6";
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createCremaTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, size * 0.05, cx, cy, size / 2);
    grad.addColorStop(0, "#bd8249");
    grad.addColorStop(0.58, "#945b2c");
    grad.addColorStop(0.88, "#5c3315");
    grad.addColorStop(1, "#3b1f0b");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle micro-bubbles in crema
    for (let i = 0; i < 480; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 0.5 + Math.random() * 1.6;
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(228, 192, 146, ${0.06 + Math.random() * 0.08})`
          : `rgba(62, 34, 12, ${0.05 + Math.random() * 0.09})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft steamed-milk rosetta heart pour
    ctx.save();
    ctx.translate(cx, cy + 4);
    for (let layer = 0; layer < 4; layer++) {
      const scale = 1 - layer * 0.2;
      const yOff = -layer * 14;
      ctx.fillStyle = `rgba(244, 232, 214, ${0.28 + layer * 0.14})`;
      ctx.beginPath();
      ctx.moveTo(0, 26 * scale + yOff);
      ctx.bezierCurveTo(
        -46 * scale,
        -12 * scale + yOff,
        -30 * scale,
        -44 * scale + yOff,
        0,
        -20 * scale + yOff
      );
      ctx.bezierCurveTo(
        30 * scale,
        -44 * scale + yOff,
        46 * scale,
        -12 * scale + yOff,
        0,
        26 * scale + yOff
      );
      ctx.fill();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createWoodGrainTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d");

  if (cCtx && bCtx) {
    cCtx.fillStyle = "#705136";
    cCtx.fillRect(0, 0, w, h);

    bCtx.fillStyle = "#888888";
    bCtx.fillRect(0, 0, w, h);

    for (let i = 0; i < 110; i++) {
      const baseX = (i / 110) * w + (Math.random() - 0.5) * 4;
      const amp = 2 + Math.random() * 6;
      const freq = 0.008 + Math.random() * 0.012;
      const phase = Math.random() * Math.PI * 2;
      const isDark = i % 2 === 0;
      const lw = 0.8 + Math.random() * 2.1;

      cCtx.strokeStyle = isDark
        ? `rgba(42, 27, 15, ${0.12 + Math.random() * 0.16})`
        : `rgba(164, 128, 92, ${0.08 + Math.random() * 0.12})`;
      cCtx.lineWidth = lw;

      bCtx.strokeStyle = isDark
        ? `rgba(40, 40, 40, ${0.18 + Math.random() * 0.2})`
        : `rgba(215, 215, 215, ${0.12 + Math.random() * 0.14})`;
      bCtx.lineWidth = lw;

      for (const ctx of [cCtx, bCtx]) {
        ctx.beginPath();
        for (let y = 0; y <= h; y += 8) {
          const x = baseX + Math.sin(y * freq + phase) * amp;
          if (y === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(0.6, 0.45);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(0.6, 0.45);
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

function createPaperGrainBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = 120 + Math.floor(Math.random() * 34);
      d[i] = n;
      d[i + 1] = n;
      d[i + 2] = n;
      d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

function createCartographicMapTexture(dark: boolean): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    const gridColor = dark ? "rgba(160, 175, 168, 0.08)" : "rgba(45, 70, 58, 0.07)";
    const streetColor = dark ? "rgba(140, 185, 165, 0.14)" : "rgba(45, 110, 82, 0.12)";
    const avenueColor = dark ? "rgba(76, 168, 130, 0.30)" : "rgba(45, 138, 100, 0.25)";
    const contourColor = dark ? "rgba(212, 162, 76, 0.16)" : "rgba(182, 128, 42, 0.15)";
    const riverFill = dark ? "rgba(63, 178, 130, 0.08)" : "rgba(45, 138, 100, 0.08)";
    const riverStroke = dark ? "rgba(76, 168, 130, 0.22)" : "rgba(45, 138, 100, 0.19)";

    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    const step = 64;
    for (let x = 0; x <= size; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    for (let y = 0; y <= size; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }

    // Organic hillside contour loops
    ctx.strokeStyle = contourColor;
    ctx.lineWidth = 1.2;
    const drawContour = (cx: number, cy: number, rx: number, ry: number, tilt: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tilt);
      ctx.beginPath();
      for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.12) {
        const wobble = 1 + 0.08 * Math.sin(a * 3) + 0.05 * Math.cos(a * 2);
        const px = Math.cos(a) * rx * wobble;
        const py = Math.sin(a) * ry * wobble;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    };
    [1.0, 0.72, 0.46].forEach((m) => drawContour(240, 290, 210 * m, 150 * m, -0.35));
    [1.0, 0.7, 0.44].forEach((m) => drawContour(790, 680, 230 * m, 165 * m, 0.25));

    // Curved river / gorge ribbon
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 720);
    ctx.bezierCurveTo(260, 620, 420, 410, 680, 380);
    ctx.bezierCurveTo(850, 360, 940, 220, 1024, 150);
    ctx.lineWidth = 34;
    ctx.strokeStyle = riverFill;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = riverStroke;
    ctx.stroke();
    ctx.restore();

    // Radial and block street lines
    ctx.strokeStyle = streetColor;
    ctx.lineWidth = 1.5;
    const radialAngleSteps = [0.22, 0.58, 1.05, 1.55, 2.15, 2.75];
    radialAngleSteps.forEach((ang, idx) => {
      ctx.beginPath();
      ctx.moveTo(512 + Math.cos(ang) * 70, 512 + Math.sin(ang) * 70);
      ctx.quadraticCurveTo(
        512 + Math.cos(ang + 0.14) * 280,
        512 + Math.sin(ang + 0.14) * 280,
        512 + Math.cos(ang + (idx % 2 === 0 ? 0.05 : -0.06)) * 540,
        512 + Math.sin(ang + (idx % 2 === 0 ? 0.05 : -0.06)) * 540
      );
      ctx.stroke();
    });

    for (let k = -3; k <= 3; k++) {
      ctx.beginPath();
      ctx.moveTo(220, 512 + k * 56);
      ctx.lineTo(800, 512 + k * 52 + 24);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(512 + k * 64, 210);
      ctx.lineTo(512 + k * 58 - 18, 810);
      ctx.stroke();
    }

    // Ring Boulevard avenues
    ctx.strokeStyle = avenueColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(512, 512, 235, 210, -0.2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(512, 512, 355, 315, -0.2, -0.4, Math.PI * 1.45);
    ctx.stroke();

    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(90, 550);
    ctx.quadraticCurveTo(512, 480, 935, 535);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(495, 70);
    ctx.quadraticCurveTo(535, 512, 475, 950);
    ctx.stroke();

    // Dashed route line
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = dark ? "rgba(212, 162, 76, 0.34)" : "rgba(182, 128, 42, 0.32)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(270, 390);
    ctx.bezierCurveTo(410, 300, 620, 610, 760, 460);
    ctx.stroke();
    ctx.restore();

    // Edge vignette mask
    ctx.globalCompositeOperation = "destination-out";
    const maskGrad = ctx.createRadialGradient(512, 512, 190, 512, 512, 508);
    maskGrad.addColorStop(0, "rgba(0,0,0,0)");
    maskGrad.addColorStop(0.75, "rgba(0,0,0,0.35)");
    maskGrad.addColorStop(1, "rgba(0,0,0,1)");
    ctx.fillStyle = maskGrad;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = "source-over";
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createReservationPaperTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 680;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#f7f3ea";
    ctx.fillRect(0, 0, w, h);

    // Delicate cotton paper speckle
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle =
        i % 2 === 0 ? "rgba(120, 102, 78, 0.035)" : "rgba(255, 255, 255, 0.05)";
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }

    // Inner double-line hospitality menu border
    ctx.strokeStyle = "rgba(45, 110, 82, 0.22)";
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, w - 48, h - 48);
    ctx.strokeStyle = "rgba(182, 134, 62, 0.16)";
    ctx.lineWidth = 1;
    ctx.strokeRect(30, 30, w - 60, h - 60);

    // Header badge
    ctx.fillStyle = "#2b6e52";
    ctx.beginPath();
    ctx.roundRect(48, 56, 152, 30, 15);
    ctx.fill();

    ctx.fillStyle = "#f7f3ea";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText("RESERVATION", 73, 76);

    // Top-right embossed brass stamp ring
    ctx.strokeStyle = "#b5853b";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(w - 86, 86, 25, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "#2b6e52";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(w - 97, 86);
    ctx.lineTo(w - 89, 94);
    ctx.lineTo(w - 75, 78);
    ctx.stroke();

    // Title placeholder typography lines
    ctx.fillStyle = "#202224";
    ctx.beginPath();
    ctx.roundRect(48, 122, 268, 13, 6.5);
    ctx.fill();

    ctx.fillStyle = "rgba(32, 34, 36, 0.24)";
    ctx.beginPath();
    ctx.roundRect(48, 148, 185, 7, 3.5);
    ctx.fill();

    const rowY = [206, 268, 330, 392];
    const rowWidths = [240, 195, 220, 165];
    rowY.forEach((y, idx) => {
      ctx.strokeStyle = "rgba(28, 30, 34, 0.1)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(48, y - 22);
      ctx.lineTo(w - 48, y - 22);
      ctx.stroke();

      ctx.fillStyle = idx === 1 ? "#b5853b" : "#2b6e52";
      ctx.beginPath();
      ctx.arc(58, y + 6, 6.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(32, 34, 36, 0.72)";
      ctx.beginPath();
      ctx.roundRect(82, y - 2, rowWidths[idx], 9, 4.5);
      ctx.fill();

      ctx.fillStyle = "rgba(43, 110, 82, 0.15)";
      ctx.beginPath();
      ctx.roundRect(w - 134, y - 5, 86, 20, 10);
      ctx.fill();
    });

    ctx.strokeStyle = "rgba(28, 30, 34, 0.14)";
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(48, 456);
    ctx.lineTo(w - 48, 456);
    ctx.stroke();
    ctx.setLineDash([]);

    // Fountain-pen signature stroke
    ctx.strokeStyle = "#2b6e52";
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(54, 545);
    ctx.bezierCurveTo(95, 510, 120, 575, 162, 535);
    ctx.bezierCurveTo(192, 505, 215, 560, 260, 532);
    ctx.stroke();

    // Small reservation QR pass
    const qrX = w - 144;
    const qrY = 488;
    ctx.strokeStyle = "rgba(32, 34, 36, 0.2)";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(qrX, qrY, 96, 96);
    ctx.fillStyle = "#202224";
    const cells = [
      [0, 0], [1, 0], [3, 0], [4, 0],
      [0, 1], [2, 1], [4, 1],
      [1, 2], [2, 2], [3, 2],
      [0, 3], [2, 3], [4, 3],
      [0, 4], [1, 4], [3, 4], [4, 4],
    ];
    cells.forEach(([cx, cy]) => {
      ctx.fillRect(qrX + 12 + cx * 15, qrY + 12 + cy * 15, 11, 11);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ─── SCULPTED 3D HERO OBJECTS ────────────────────────────────────────────────

function createWineLabelTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 360;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Warm cream cotton wine label stock
    ctx.fillStyle = "#f4ede0";
    ctx.fillRect(0, 0, w, h);

    // Subtle paper grain fibers
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle =
        i % 2 === 0 ? "rgba(110, 92, 68, 0.035)" : "rgba(255, 255, 255, 0.05)";
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }

    // Double fine brass/charcoal hospitality border
    ctx.strokeStyle = "rgba(166, 130, 77, 0.55)";
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    ctx.strokeStyle = "rgba(44, 107, 82, 0.35)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(28, 28, w - 56, h - 56);

    // Minimalist crest medallion at top center
    ctx.strokeStyle = "#9c7840";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(w / 2, 82, 24, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#2c6b52";
    ctx.beginPath();
    ctx.arc(w / 2, 82, 8, 0, Math.PI * 2);
    ctx.fill();

    // Label editorial typography
    ctx.fillStyle = "#222426";
    ctx.textAlign = "center";
    ctx.font = "600 32px Georgia, serif";
    ctx.fillText("RESERVE", w / 2, 162);

    // Divider rule
    ctx.strokeStyle = "rgba(166, 130, 77, 0.6)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 90, 184);
    ctx.lineTo(w / 2 + 90, 184);
    ctx.stroke();

    ctx.fillStyle = "#5b564e";
    ctx.font = "500 15px Georgia, serif";
    ctx.fillText("GRAND CELLAR SELECTION", w / 2, 214);

    ctx.fillStyle = "#2c6b52";
    ctx.font = "600 14px sans-serif";
    ctx.fillText("TREEO TABLE", w / 2, 278);

    // Micro vintage footer lines
    ctx.fillStyle = "rgba(34, 36, 38, 0.45)";
    ctx.fillRect(w / 2 - 54, 298, 108, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createCorkTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  if (cCtx && bCtx) {
    cCtx.fillStyle = "#b88f60";
    cCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#969696";
    bCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 650; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const rx = 1 + Math.random() * 4.5;
      const ry = 0.8 + Math.random() * 2.4;
      const rot = Math.random() * Math.PI;
      const darkPore = i % 3 !== 0;

      cCtx.fillStyle = darkPore
        ? `rgba(104, 70, 38, ${0.18 + Math.random() * 0.25})`
        : `rgba(214, 180, 138, ${0.16 + Math.random() * 0.2})`;
      cCtx.beginPath();
      cCtx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
      cCtx.fill();

      bCtx.fillStyle = darkPore
        ? `rgba(38, 38, 38, ${0.25 + Math.random() * 0.3})`
        : `rgba(210, 210, 210, ${0.12 + Math.random() * 0.15})`;
      bCtx.beginPath();
      bCtx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Fine-dining reserve wine bottle with brushed brass capsule, textured parchment label & natural cork.
 */
function createWineBottleGroup(
  glassMat: THREE.Material,
  foilBrassMat: THREE.Material,
  labelTexture: THREE.Texture,
  paperBumpTexture: THREE.Texture,
  corkMat: THREE.Material,
  scale = 1
): THREE.Group {
  const group = new THREE.Group();

  // Classic Bordeaux reserve silhouette with punt base, smooth shoulder, tall neck & pouring lip
  const bottlePts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -1.03),
    new THREE.Vector2(0.16, -1.05),
    new THREE.Vector2(0.32, -1.16),
    new THREE.Vector2(0.365, -1.14),
    new THREE.Vector2(0.372, -1.06),
    new THREE.Vector2(0.372, 0.18),
    new THREE.Vector2(0.362, 0.30),
    new THREE.Vector2(0.31, 0.42),
    new THREE.Vector2(0.20, 0.51),
    new THREE.Vector2(0.138, 0.59),
    new THREE.Vector2(0.132, 0.88),
    new THREE.Vector2(0.15, 0.90),
    new THREE.Vector2(0.152, 0.955),
    new THREE.Vector2(0.125, 0.97),
    new THREE.Vector2(0.0, 0.97),
  ];
  const bottleMesh = new THREE.Mesh(
    new THREE.LatheGeometry(bottlePts, 112),
    glassMat
  );
  group.add(bottleMesh);

  // Brushed champagne-brass foil neck capsule
  const foilPts: THREE.Vector2[] = [
    new THREE.Vector2(0.135, 0.64),
    new THREE.Vector2(0.136, 0.88),
    new THREE.Vector2(0.154, 0.90),
    new THREE.Vector2(0.156, 0.958),
    new THREE.Vector2(0.126, 0.975),
    new THREE.Vector2(0.0, 0.975),
  ];
  const foilMesh = new THREE.Mesh(
    new THREE.LatheGeometry(foilPts, 88),
    foilBrassMat
  );
  group.add(foilMesh);

  // Fine capsule trim collar band
  const collarRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.136, 0.009, 18, 64),
    foilBrassMat
  );
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.y = 0.642;
  group.add(collarRing);

  // Textured wrap-around cotton wine label hugging front cylinder wall cleanly
  const labelGeom = new THREE.CylinderGeometry(
    0.375,
    0.375,
    0.78,
    64,
    1,
    true,
    -Math.PI * 0.42,
    Math.PI * 0.84
  );
  const labelMat = new THREE.MeshStandardMaterial({
    map: labelTexture,
    bumpMap: paperBumpTexture,
    bumpScale: 0.007,
    roughness: 0.86,
    metalness: 0.01,
  });
  const labelMesh = new THREE.Mesh(labelGeom, labelMat);
  labelMesh.position.y = -0.38;
  group.add(labelMesh);

  // Uncorked natural oak stopper floating quietly beside shoulder
  const corkPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.15),
    new THREE.Vector2(0.092, -0.15),
    new THREE.Vector2(0.104, -0.125),
    new THREE.Vector2(0.106, 0.125),
    new THREE.Vector2(0.092, 0.15),
    new THREE.Vector2(0.0, 0.15),
  ];
  const corkMesh = new THREE.Mesh(new THREE.LatheGeometry(corkPts, 48), corkMat);
  corkMesh.position.set(0.49, 0.72, 0.14);
  corkMesh.rotation.set(0.28, 0.22, -0.46);
  group.add(corkMesh);

  group.scale.setScalar(scale);
  return group;
}

/**
 * Fine-dining glass cloche dome over a porcelain charger plate with a plated gourmet dish inside.
 */
function createDiningClocheGroup(
  domeMat: THREE.Material,
  metalMat: THREE.Material,
  plateMat: THREE.Material,
  garnishMat: THREE.Material,
  herbMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  // Contoured porcelain charger plate with raised gallery rim
  const platePts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.06),
    new THREE.Vector2(0.95, -0.06),
    new THREE.Vector2(1.28, 0.02),
    new THREE.Vector2(1.36, 0.065),
    new THREE.Vector2(1.30, 0.085),
    new THREE.Vector2(0.90, 0.015),
    new THREE.Vector2(0.0, 0.005),
  ];
  const plateGeom = new THREE.LatheGeometry(platePts, 96);
  const plateMesh = new THREE.Mesh(plateGeom, plateMat);
  group.add(plateMesh);

  // Subtle brass hairline ring around plate well
  const plateGoldRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.90, 0.009, 16, 96),
    metalMat
  );
  plateGoldRing.rotation.x = Math.PI / 2;
  plateGoldRing.position.y = 0.018;
  group.add(plateGoldRing);

  // Plated gourmet entremet visible inside the glass dome
  const dishPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.01),
    new THREE.Vector2(0.42, 0.01),
    new THREE.Vector2(0.44, 0.06),
    new THREE.Vector2(0.39, 0.18),
    new THREE.Vector2(0.27, 0.27),
    new THREE.Vector2(0.11, 0.30),
    new THREE.Vector2(0.0, 0.31),
  ];
  const dishMesh = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 64), garnishMat);
  group.add(dishMesh);

  // Delicate culinary glaze sauce ring + twin micro herb leaves on top
  const sauceRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.022, 14, 64),
    herbMat
  );
  sauceRing.rotation.x = Math.PI / 2;
  sauceRing.scale.set(1, 1, 0.45);
  sauceRing.position.y = 0.02;
  group.add(sauceRing);

  const herbLeafGeom = new THREE.SphereGeometry(0.07, 20, 16);
  for (let i = 0; i < 2; i++) {
    const leaf = new THREE.Mesh(herbLeafGeom, herbMat);
    leaf.scale.set(0.45, 0.18, 1.15);
    leaf.position.set(i === 0 ? -0.05 : 0.06, 0.33, i === 0 ? 0.03 : -0.03);
    leaf.rotation.set(0.25, i === 0 ? 0.6 : -0.9, i === 0 ? 0.3 : -0.2);
    group.add(leaf);
  }

  // Optical glass cloche dome
  const domePts: THREE.Vector2[] = [
    new THREE.Vector2(1.06, 0.03),
    new THREE.Vector2(1.05, 0.26),
    new THREE.Vector2(0.95, 0.56),
    new THREE.Vector2(0.73, 0.84),
    new THREE.Vector2(0.42, 1.02),
    new THREE.Vector2(0.14, 1.085),
    new THREE.Vector2(0.0, 1.095),
  ];
  const domeMesh = new THREE.Mesh(new THREE.LatheGeometry(domePts, 96), domeMat);
  group.add(domeMesh);

  // Stepped turned brass finial handle (collar + waist + domed pommel)
  const finialPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 1.08),
    new THREE.Vector2(0.16, 1.08),
    new THREE.Vector2(0.17, 1.11),
    new THREE.Vector2(0.075, 1.13),
    new THREE.Vector2(0.065, 1.17),
    new THREE.Vector2(0.135, 1.22),
    new THREE.Vector2(0.13, 1.27),
    new THREE.Vector2(0.06, 1.31),
    new THREE.Vector2(0.0, 1.32),
  ];
  const finialMesh = new THREE.Mesh(new THREE.LatheGeometry(finialPts, 72), metalMat);
  group.add(finialMesh);

  const rimMesh = new THREE.Mesh(
    new THREE.TorusGeometry(1.06, 0.022, 24, 128),
    metalMat
  );
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.y = 0.045;
  group.add(rimMesh);

  return group;
}

/**
 * Hand-blown Burgundy crystal wine glass holding deep garnet wine with concave meniscus.
 */
function createWineGlassGroup(
  crystalMat: THREE.Material,
  wineMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  // Outer crystal goblet profile (foot -> stem -> tulip bowl -> rolled lip -> inner wall)
  const glassPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -1.04),
    new THREE.Vector2(0.42, -1.04),
    new THREE.Vector2(0.43, -1.02),
    new THREE.Vector2(0.35, -1.00),
    new THREE.Vector2(0.07, -0.95),
    new THREE.Vector2(0.036, -0.84),
    new THREE.Vector2(0.032, -0.34),
    new THREE.Vector2(0.065, -0.22),
    new THREE.Vector2(0.24, -0.14),
    new THREE.Vector2(0.48, 0.02),
    new THREE.Vector2(0.57, 0.22),
    new THREE.Vector2(0.54, 0.45),
    new THREE.Vector2(0.45, 0.68),
    new THREE.Vector2(0.435, 0.69),
    new THREE.Vector2(0.425, 0.67),
    new THREE.Vector2(0.515, 0.44),
    new THREE.Vector2(0.54, 0.22),
    new THREE.Vector2(0.455, 0.03),
    new THREE.Vector2(0.22, -0.12),
    new THREE.Vector2(0.0, -0.16),
  ];
  const glassMesh = new THREE.Mesh(new THREE.LatheGeometry(glassPts, 112), crystalMat);
  glassMesh.renderOrder = 2;
  group.add(glassMesh);

  // Burgundy wine liquid inside lower bowl with subtle concave edge meniscus
  const winePts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.14),
    new THREE.Vector2(0.21, -0.11),
    new THREE.Vector2(0.44, 0.03),
    new THREE.Vector2(0.525, 0.19),
    new THREE.Vector2(0.48, 0.175),
    new THREE.Vector2(0.25, 0.165),
    new THREE.Vector2(0.0, 0.162),
  ];
  const wineMesh = new THREE.Mesh(new THREE.LatheGeometry(winePts, 80), wineMat);
  group.add(wineMesh);

  return group;
}

/**
 * Ceramic espresso cup with ergonomic CatmullRom C-handle, rosetta crema, and brass spoon.
 */
function createCafeCupGroup(
  cupMat: THREE.Material,
  goldMat: THREE.Material,
  cremaMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  // Contoured saucer with sunken cup well
  const saucerPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.34),
    new THREE.Vector2(0.42, -0.34),
    new THREE.Vector2(0.78, -0.24),
    new THREE.Vector2(0.84, -0.20),
    new THREE.Vector2(0.72, -0.22),
    new THREE.Vector2(0.36, -0.305),
    new THREE.Vector2(0.0, -0.305),
  ];
  const saucerMesh = new THREE.Mesh(new THREE.LatheGeometry(saucerPts, 96), cupMat);
  group.add(saucerMesh);

  // Ceramic espresso / cappuccino cup
  const cupPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.295),
    new THREE.Vector2(0.30, -0.295),
    new THREE.Vector2(0.42, -0.14),
    new THREE.Vector2(0.50, 0.14),
    new THREE.Vector2(0.52, 0.34),
    new THREE.Vector2(0.47, 0.35),
    new THREE.Vector2(0.43, 0.12),
    new THREE.Vector2(0.34, -0.21),
    new THREE.Vector2(0.0, -0.23),
  ];
  const cupMesh = new THREE.Mesh(new THREE.LatheGeometry(cupPts, 96), cupMat);
  group.add(cupMesh);

  // Coffee surface disc with latte art crema
  const cremaMesh = new THREE.Mesh(new THREE.CircleGeometry(0.45, 72), cremaMat);
  cremaMesh.rotation.x = -Math.PI / 2;
  cremaMesh.position.y = 0.27;
  group.add(cremaMesh);

  // Ergonomic ceramic/brass C-handle using CatmullRomCurve3
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.46, 0.22, 0),
    new THREE.Vector3(0.68, 0.24, 0),
    new THREE.Vector3(0.74, 0.08, 0),
    new THREE.Vector3(0.64, -0.09, 0),
    new THREE.Vector3(0.41, -0.13, 0),
  ]);
  const handleMesh = new THREE.Mesh(
    new THREE.TubeGeometry(handleCurve, 48, 0.036, 20, false),
    cupMat
  );
  group.add(handleMesh);

  // Delicate champagne brass cup rim
  const lipMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.495, 0.015, 24, 96),
    goldMat
  );
  lipMesh.rotation.x = Math.PI / 2;
  lipMesh.position.y = 0.345;
  group.add(lipMesh);

  // Miniature brushed-brass demitasse spoon resting on saucer rim
  const spoonGroup = new THREE.Group();
  const bowlGeom = new THREE.SphereGeometry(0.075, 28, 18);
  const spoonBowl = new THREE.Mesh(bowlGeom, goldMat);
  spoonBowl.scale.set(1.25, 0.26, 0.82);
  spoonBowl.position.set(-0.22, 0, 0);
  spoonGroup.add(spoonBowl);

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, -0.005, 0),
    new THREE.Vector3(0.04, 0.012, 0),
    new THREE.Vector3(0.28, 0.025, 0),
  ]);
  const spoonHandle = new THREE.Mesh(
    new THREE.TubeGeometry(stemCurve, 24, 0.012, 12, false),
    goldMat
  );
  spoonGroup.add(spoonHandle);

  spoonGroup.position.set(0.36, -0.225, 0.44);
  spoonGroup.rotation.set(-0.08, -0.58, 0.08);
  group.add(spoonGroup);

  return group;
}

/**
 * Custom GLSL curling steam wisps rising gently above the hot espresso cup.
 */
function createCoffeeSteamGroup(initialColorHex: number, initialOpacity: number): {
  group: THREE.Group;
  uniforms: {
    uTime: { value: number };
    uOpacity: { value: number };
    uColor: { value: THREE.Color };
  };
} {
  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: initialOpacity },
    uColor: { value: new THREE.Color(initialColorHex) },
  };

  const vertexShader = /* glsl */ `
    uniform float uTime;
    attribute float aOffset;
    varying vec2 vUv;
    varying float vOffset;

    void main() {
      vUv = uv;
      vOffset = aOffset;
      vec3 pos = position;
      float rise = uv.y;
      float curlX = sin(rise * 4.5 - uTime * 1.15 + aOffset * 6.283) * 0.085 * rise;
      float curlZ = cos(rise * 3.4 - uTime * 0.9 + aOffset * 4.0) * 0.055 * rise;
      pos.x += curlX;
      pos.z += curlZ;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform float uTime;
    uniform float uOpacity;
    uniform vec3 uColor;
    varying vec2 vUv;
    varying float vOffset;

    void main() {
      float horiz = exp(-pow((vUv.x - 0.5) * 3.4, 2.0));
      float vert = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
      float wisp = 0.55 + 0.45 * sin(vUv.y * 8.0 - uTime * 1.4 + vOffset * 5.0 + vUv.x * 4.0);
      float alpha = horiz * vert * wisp * uOpacity;
      if (alpha < 0.004) discard;
      gl_FragColor = vec4(uColor, alpha);
    }
  `;

  const group = new THREE.Group();
  const configs = [
    { angle: 0.15, x: -0.06, z: 0.02, offset: 0.0 },
    { angle: 1.25, x: 0.06, z: -0.04, offset: 0.37 },
    { angle: 2.35, x: 0.01, z: 0.06, offset: 0.71 },
  ];

  configs.forEach((cfg) => {
    const geom = new THREE.PlaneGeometry(0.48, 1.25, 10, 22);
    const count = geom.attributes.position.count;
    const offsets = new Float32Array(count).fill(cfg.offset);
    geom.setAttribute("aOffset", new THREE.BufferAttribute(offsets, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const plane = new THREE.Mesh(geom, mat);
    plane.position.set(cfg.x, 0.92, cfg.z);
    plane.rotation.y = cfg.angle;
    group.add(plane);
  });

  return { group, uniforms };
}

/**
 * Bistro beeswax taper candle in turned brass holder with organic GLSL flame.
 */
function createCandleHolderGroup(
  brassMat: THREE.Material,
  agedBrassMat: THREE.Material,
  waxMat: THREE.Material
): {
  group: THREE.Group;
  flameUniforms: { uTime: { value: number } };
  flameLight: THREE.PointLight;
} {
  const group = new THREE.Group();

  // Turned brass saucer base + baluster stem + drip collar
  const holderPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.55),
    new THREE.Vector2(0.40, -0.55),
    new THREE.Vector2(0.43, -0.51),
    new THREE.Vector2(0.38, -0.49),
    new THREE.Vector2(0.14, -0.48),
    new THREE.Vector2(0.065, -0.42),
    new THREE.Vector2(0.055, -0.22),
    new THREE.Vector2(0.095, -0.14),
    new THREE.Vector2(0.055, -0.06),
    new THREE.Vector2(0.22, 0.01),
    new THREE.Vector2(0.24, 0.045),
    new THREE.Vector2(0.14, 0.05),
    new THREE.Vector2(0.135, 0.01),
    new THREE.Vector2(0.0, 0.01),
  ];
  const holderMesh = new THREE.Mesh(new THREE.LatheGeometry(holderPts, 80), brassMat);
  group.add(holderMesh);

  // Brass finger ring handle
  const ringHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.13, 0.018, 18, 56),
    agedBrassMat
  );
  ringHandle.position.set(0.36, -0.37, 0);
  ringHandle.rotation.z = 0.2;
  group.add(ringHandle);

  // Beeswax taper cylinder with natural softly cupped melted top rim
  const waxPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.02),
    new THREE.Vector2(0.115, 0.02),
    new THREE.Vector2(0.112, 0.42),
    new THREE.Vector2(0.108, 0.78),
    new THREE.Vector2(0.095, 0.83),
    new THREE.Vector2(0.055, 0.805),
    new THREE.Vector2(0.0, 0.795),
  ];
  const waxMesh = new THREE.Mesh(new THREE.LatheGeometry(waxPts, 64), waxMat);
  group.add(waxMesh);

  // Braided cotton wick
  const wickMat = new THREE.MeshStandardMaterial({
    color: 0x1d1916,
    roughness: 0.95,
  });
  const wickMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.01, 0.065, 10),
    wickMat
  );
  wickMesh.position.y = 0.825;
  group.add(wickMesh);

  // Living teardrop candle flame via ShaderMaterial
  const flameUniforms = { uTime: { value: 0 } };
  const flameGeom = new THREE.SphereGeometry(0.048, 28, 28);
  flameGeom.translate(0, 0.032, 0);

  const flameMat = new THREE.ShaderMaterial({
    uniforms: flameUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying float vH;
      varying vec3 vNormalDir;
      void main() {
        vec3 p = position;
        vH = clamp((p.y + 0.02) / 0.095, 0.0, 1.0);
        // Taper top into delicate candle teardrop
        p.xz *= mix(1.0, 0.14, pow(vH, 1.4));
        p.y *= 2.05;
        // Organic micro-draft sway
        float sway = sin(uTime * 5.2) * 0.012 + cos(uTime * 8.7) * 0.006;
        p.x += sway * vH * vH;
        vNormalDir = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vH;
      varying vec3 vNormalDir;
      void main() {
        vec3 bottomBlue = vec3(0.45, 0.62, 0.95);
        vec3 coreCream = vec3(1.0, 0.95, 0.78);
        vec3 tipAmber = vec3(0.96, 0.56, 0.18);
        vec3 col = mix(bottomBlue, coreCream, smoothstep(0.0, 0.25, vH));
        col = mix(col, tipAmber, smoothstep(0.42, 1.0, vH));
        float rimFade = smoothstep(0.0, 0.55, abs(vNormalDir.z) + 0.35);
        float tipFade = smoothstep(1.0, 0.62, vH);
        gl_FragColor = vec4(col, 0.92 * rimFade * mix(0.65, 1.0, tipFade));
      }
    `,
    transparent: true,
    depthWrite: false,
  });

  const flameMesh = new THREE.Mesh(flameGeom, flameMat);
  flameMesh.position.y = 0.85;
  flameMesh.castShadow = false;
  flameMesh.receiveShadow = false;
  group.add(flameMesh);

  const flameLight = new THREE.PointLight(0xffb464, 1.4, 5.5, 2.0);
  flameLight.position.set(0, 0.96, 0);
  group.add(flameLight);

  return { group, flameUniforms, flameLight };
}

/**
 * Minted Treeo brass coin with procedural relief bump texture.
 */
function createTreeoCoinGroup(
  faceMat: THREE.Material,
  edgeGoldMat: THREE.Material,
  bezelMat: THREE.Material,
  scale = 0.42
): THREE.Group {
  const group = new THREE.Group();

  const discGeom = new THREE.CylinderGeometry(1, 1, 0.16, 96);
  const discMesh = new THREE.Mesh(discGeom, [edgeGoldMat, faceMat, faceMat]);
  discMesh.rotation.x = Math.PI / 2;
  group.add(discMesh);

  const rimGeom = new THREE.TorusGeometry(0.96, 0.065, 24, 96);
  const rimMesh = new THREE.Mesh(rimGeom, edgeGoldMat);
  group.add(rimMesh);

  const centerRingGeom = new THREE.TorusGeometry(0.56, 0.036, 20, 72);
  const frontEmblem = new THREE.Mesh(centerRingGeom, bezelMat);
  frontEmblem.position.z = 0.086;
  group.add(frontEmblem);

  const backEmblem = new THREE.Mesh(centerRingGeom, bezelMat);
  backEmblem.position.z = -0.086;
  group.add(backEmblem);

  group.scale.setScalar(scale);
  return group;
}

/**
 * Sculpted Mediterranean / Armenian olive sprig symbolizing hospitality & natural fresh cuisine.
 */
function createOliveSprigGroup(
  stemMat: THREE.Material,
  leafMat: THREE.Material,
  oliveMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  // Gently curving botanical twig
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, -0.45, -0.05),
    new THREE.Vector3(-0.34, -0.15, 0.06),
    new THREE.Vector3(0.08, 0.14, 0.02),
    new THREE.Vector3(0.48, 0.42, -0.04),
    new THREE.Vector3(0.76, 0.64, -0.08),
  ]);
  const stemMesh = new THREE.Mesh(
    new THREE.TubeGeometry(stemCurve, 44, 0.024, 14, false),
    stemMat
  );
  group.add(stemMesh);

  // Leaf geometry with slender natural silhouette
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.11, 0.08, 0.11, 0.34, 0, 0.48);
  leafShape.bezierCurveTo(-0.11, 0.34, -0.11, 0.08, 0, 0);

  const leafGeom = new THREE.ExtrudeGeometry(leafShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 20,
  });

  const leafNodes: Array<{ t: number; side: number; yaw: number; pitch: number; scale: number }> = [
    { t: 0.18, side: 1, yaw: 0.55, pitch: 0.32, scale: 0.92 },
    { t: 0.28, side: -1, yaw: -0.65, pitch: 0.18, scale: 0.96 },
    { t: 0.44, side: 1, yaw: 0.48, pitch: -0.24, scale: 1.05 },
    { t: 0.55, side: -1, yaw: -0.58, pitch: 0.26, scale: 1.02 },
    { t: 0.68, side: 1, yaw: 0.42, pitch: 0.20, scale: 0.95 },
    { t: 0.78, side: -1, yaw: -0.52, pitch: -0.18, scale: 0.88 },
    { t: 0.90, side: 1, yaw: 0.30, pitch: 0.12, scale: 0.78 },
    { t: 0.98, side: 0, yaw: 0.0, pitch: 0.08, scale: 0.76 },
  ];

  leafNodes.forEach((n) => {
    const pt = stemCurve.getPoint(n.t);
    const tangent = stemCurve.getTangent(n.t);
    const leaf = new THREE.Mesh(leafGeom, leafMat);
    leaf.position.copy(pt);
    const baseAngle = Math.atan2(-tangent.x, tangent.y);
    leaf.rotation.set(n.pitch, n.side * 0.35, baseAngle + n.yaw);
    leaf.scale.setScalar(n.scale);
    group.add(leaf);
  });

  // Twin smooth olives nestled near mid-branch
  const oliveGeom = new THREE.SphereGeometry(0.078, 28, 22);
  [
    { t: 0.38, offset: new THREE.Vector3(0.07, -0.05, 0.07), rotZ: -0.4 },
    { t: 0.62, offset: new THREE.Vector3(-0.06, 0.05, 0.08), rotZ: 0.35 },
  ].forEach((ol) => {
    const pt = stemCurve.getPoint(ol.t);
    const olive = new THREE.Mesh(oliveGeom, oliveMat);
    olive.scale.set(0.84, 1.24, 0.84);
    olive.position.copy(pt).add(ol.offset);
    olive.rotation.z = ol.rotZ;
    group.add(olive);
  });

  return group;
}

/**
 * Walnut wood reservation clipboard folio with brass clasp, corner pins, and fountain pen.
 */
function createReservationSheetGroup(
  boardMat: THREE.Material,
  paperTexture: THREE.Texture,
  paperBumpTexture: THREE.Texture,
  metalMat: THREE.Material,
  emeraldMat: THREE.Material,
  underSheetMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  const bw = 1.62;
  const bh = 2.18;
  const r = 0.14;
  const boardShape = new THREE.Shape();
  boardShape.moveTo(-bw / 2 + r, -bh / 2);
  boardShape.lineTo(bw / 2 - r, -bh / 2);
  boardShape.quadraticCurveTo(bw / 2, -bh / 2, bw / 2, -bh / 2 + r);
  boardShape.lineTo(bw / 2, bh / 2 - r);
  boardShape.quadraticCurveTo(bw / 2, bh / 2, bw / 2 - r, bh / 2);
  boardShape.lineTo(-bw / 2 + r, bh / 2);
  boardShape.quadraticCurveTo(-bw / 2, bh / 2, -bw / 2, bh / 2 - r);
  boardShape.lineTo(-bw / 2, -bh / 2 + r);
  boardShape.quadraticCurveTo(-bw / 2, -bh / 2, -bw / 2 + r, -bh / 2);

  const boardGeom = new THREE.ExtrudeGeometry(boardShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 4,
  });
  boardGeom.center();
  const boardMesh = new THREE.Mesh(boardGeom, boardMat);
  group.add(boardMesh);

  // Subtle brass corner rivets on bottom corners of folio
  const rivetGeom = new THREE.CylinderGeometry(0.025, 0.025, 0.02, 20);
  [-0.68, 0.68].forEach((rx) => {
    const rivet = new THREE.Mesh(rivetGeom, metalMat);
    rivet.rotation.x = Math.PI / 2;
    rivet.position.set(rx, -0.96, 0.048);
    group.add(rivet);
  });

  // Secondary stacked booking slip slightly rotated beneath top page
  const slipGeom = new THREE.BoxGeometry(1.36, 1.84, 0.016);
  const slipMesh = new THREE.Mesh(slipGeom, underSheetMat);
  slipMesh.position.set(0.035, -0.04, 0.055);
  slipMesh.rotation.z = -0.045;
  group.add(slipMesh);

  // Front crisp reservation sheet with cotton paper grain bump
  const paperGeom = new THREE.PlaneGeometry(1.36, 1.84);
  const paperMat = new THREE.MeshStandardMaterial({
    map: paperTexture,
    bumpMap: paperBumpTexture,
    bumpScale: 0.008,
    roughness: 0.82,
    metalness: 0.01,
  });
  const paperMesh = new THREE.Mesh(paperGeom, paperMat);
  paperMesh.position.set(0, -0.03, 0.072);
  group.add(paperMesh);

  // Metallic champagne-brass top clipboard clasp
  const clipBase = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.07), metalMat);
  clipBase.position.set(0, 0.94, 0.068);
  group.add(clipBase);

  const clipLoop = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.022, 24, 72, Math.PI),
    metalMat
  );
  clipLoop.position.set(0, 1.02, 0.06);
  group.add(clipLoop);

  // Detailed tapered fountain pen resting diagonally on the notepad
  const penGroup = new THREE.Group();
  const penPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.68),
    new THREE.Vector2(0.03, -0.58),
    new THREE.Vector2(0.042, -0.10),
    new THREE.Vector2(0.043, 0.35),
    new THREE.Vector2(0.038, 0.68),
    new THREE.Vector2(0.0, 0.70),
  ];
  const barrelMesh = new THREE.Mesh(new THREE.LatheGeometry(penPts, 32), emeraldMat);
  penGroup.add(barrelMesh);

  const tipMesh = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.17, 28), metalMat);
  tipMesh.position.y = -0.76;
  tipMesh.rotation.x = Math.PI;
  penGroup.add(tipMesh);

  const gripCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.037, 0.01, 18, 48),
    metalMat
  );
  gripCollar.rotation.x = Math.PI / 2;
  gripCollar.position.y = -0.56;
  penGroup.add(gripCollar);

  const capRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.044, 0.011, 18, 48),
    metalMat
  );
  capRing.rotation.x = Math.PI / 2;
  capRing.position.y = 0.28;
  penGroup.add(capRing);

  const pocketClip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.34, 0.025), metalMat);
  pocketClip.position.set(0.046, 0.45, 0);
  penGroup.add(pocketClip);

  penGroup.position.set(0.66, -0.18, 0.15);
  penGroup.rotation.z = -0.26;
  penGroup.rotation.x = 0.08;
  group.add(penGroup);

  return group;
}

/**
 * Interactive Three.js hospitality & Armenian map-discovery backdrop tailored to Treeo.
 */
export default function SigninThreeBackground() {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    const isDarkMode = () => document.documentElement.classList.contains("dark");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      46,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      100
    );
    camera.position.set(0, 0.65, 11.4);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);

    // ── ENVIRONMENT MAP ──
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    scene.environment = envRT.texture;
    scene.environmentIntensity = isDarkMode() ? 0.55 : 0.85;

    // ── PROCEDURAL TEXTURES ──
    const lightMapTexture = createCartographicMapTexture(false);
    const darkMapTexture = createCartographicMapTexture(true);
    const sheetPaperTexture = createReservationPaperTexture();
    const paperBumpTexture = createPaperGrainBumpTexture();
    const wineLabelTexture = createWineLabelTexture();
    const { map: corkTexture, bumpMap: corkBumpTexture } = createCorkTextures();
    const cremaTexture = createCremaTexture();
    const { map: woodTexture, bumpMap: woodBumpTexture } = createWoodGrainTextures();
    const brushedMetalTexture = createBrushedMetalRoughnessTexture();
    const coinBumpTexture = createCoinReliefBumpTexture();

    // ── STUDIO LIGHTING RIG ──
    const hemiLight = new THREE.HemisphereLight(
      0xfdf8ef,
      0x3a3328,
      isDarkMode() ? 0.36 : 0.56
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(
      0xfff1dc,
      isDarkMode() ? 1.65 : 2.25
    );
    keyLight.position.set(5, 8, 6);
    keyLight.target.position.set(0, -1, -1.5);
    scene.add(keyLight.target);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 40;
    keyLight.shadow.radius = 6;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdfe8f2, 0.45);
    fillLight.position.set(-6, 3, 5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.38);
    rimLight.position.set(-5, -3, -6);
    scene.add(rimLight);

    // ── PHYSICAL PBR MATERIALS ──
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: 0xc9a46a,
      metalness: 1,
      roughness: 0.34,
      roughnessMap: brushedMetalTexture,
      bumpMap: brushedMetalTexture,
      bumpScale: 0.004,
    });

    const agedGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0xa6824d,
      metalness: 1,
      roughness: 0.46,
      roughnessMap: brushedMetalTexture,
    });

    const coinFaceMat = new THREE.MeshPhysicalMaterial({
      color: 0xc9a46a,
      metalness: 1,
      roughness: 0.34,
      bumpMap: coinBumpTexture,
      bumpScale: 0.026,
      roughnessMap: brushedMetalTexture,
    });

    const emeraldEnamelMat = new THREE.MeshPhysicalMaterial({
      color: 0x2c6b52,
      metalness: 0,
      roughness: 0.36,
      clearcoat: 0.35,
      clearcoatRoughness: 0.24,
    });

    const wineBottleGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x162b1e,
      metalness: 0.02,
      roughness: 0.1,
      ior: 1.52,
      reflectivity: 0.92,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.35,
    });

    const corkMat = new THREE.MeshStandardMaterial({
      map: corkTexture,
      bumpMap: corkBumpTexture,
      bumpScale: 0.018,
      roughness: 0.88,
      metalness: 0,
    });

    const clocheGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f7f5,
      metalness: 0,
      roughness: 0.05,
      ior: 1.5,
      reflectivity: 0.92,
      transparent: true,
      opacity: 0.26,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.35,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const wineCrystalMat = new THREE.MeshPhysicalMaterial({
      color: 0xf6f8f7,
      metalness: 0,
      roughness: 0.04,
      ior: 1.52,
      reflectivity: 0.95,
      transparent: true,
      opacity: 0.24,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.5,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const burgundyWineMat = new THREE.MeshPhysicalMaterial({
      color: 0x5c0d1c,
      metalness: 0,
      roughness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: 0.88,
      envMapIntensity: 1.1,
    });

    const porcelainMat = new THREE.MeshPhysicalMaterial({
      color: isDarkMode() ? 0xe6e2da : 0xf7f4ee,
      metalness: 0,
      roughness: 0.22,
      clearcoat: 0.8,
      clearcoatRoughness: 0.12,
    });

    const gourmetGlazeMat = new THREE.MeshPhysicalMaterial({
      color: 0x6b3a1a,
      metalness: 0,
      roughness: 0.16,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    });

    const cremaMat = new THREE.MeshStandardMaterial({
      map: cremaTexture,
      roughness: 0.48,
      metalness: 0,
    });

    const boardMat = new THREE.MeshPhysicalMaterial({
      map: woodTexture,
      bumpMap: woodBumpTexture,
      bumpScale: 0.014,
      color: isDarkMode() ? 0xbdb3a8 : 0xffffff,
      metalness: 0,
      roughness: 0.62,
      clearcoat: 0.15,
    });

    const beeswaxMat = new THREE.MeshPhysicalMaterial({
      color: 0xf1e8d6,
      metalness: 0,
      roughness: 0.68,
      clearcoat: 0.12,
      clearcoatRoughness: 0.55,
    });

    const oliveBarkMat = new THREE.MeshStandardMaterial({
      color: 0x5e4c38,
      roughness: 0.88,
      metalness: 0,
    });

    const oliveLeafMat = new THREE.MeshPhysicalMaterial({
      color: 0x4c6e54,
      metalness: 0,
      roughness: 0.46,
      clearcoat: 0.22,
      clearcoatRoughness: 0.35,
    });

    const oliveFruitMat = new THREE.MeshPhysicalMaterial({
      color: 0x262b1f,
      metalness: 0,
      roughness: 0.28,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
    });

    // ── 1. ARCHITECTURAL TOPOGRAPHIC MAP PLANE & SHADOW CATCHER ──
    const terrainGeom = new THREE.PlaneGeometry(38, 24, 52, 34);
    terrainGeom.rotateX(-Math.PI / 2);
    const terrainBaseY = new Float32Array(terrainGeom.attributes.position.count);
    const posAttr = terrainGeom.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const h =
        Math.sin(x * 0.22) * Math.cos(z * 0.24) * 0.28 +
        Math.sin((x + z) * 0.14) * 0.14;
      terrainBaseY[i] = h;
      posAttr.setY(i, h);
    }
    terrainGeom.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: isDarkMode() ? darkMapTexture : lightMapTexture,
      bumpMap: paperBumpTexture,
      bumpScale: 0.012,
      roughness: 0.92,
      metalness: 0.02,
      transparent: true,
      opacity: isDarkMode() ? 0.92 : 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const terrainMesh = new THREE.Mesh(terrainGeom, terrainMat);
    terrainMesh.position.set(0, -3.45, -3.2);
    scene.add(terrainMesh);

    const shadowCatcherMat = new THREE.ShadowMaterial({
      opacity: isDarkMode() ? 0.35 : 0.14,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const shadowCatcher = new THREE.Mesh(terrainGeom, shadowCatcherMat);
    shadowCatcher.position.copy(terrainMesh.position);
    shadowCatcher.receiveShadow = true;
    shadowCatcher.renderOrder = 1;
    scene.add(shadowCatcher);

    // Subtle concentric compass / Ring Boulevard meridian rings resting over the map
    const compassMat = new THREE.MeshBasicMaterial({
      color: isDarkMode() ? 0x4ca882 : 0x2d8a64,
      transparent: true,
      opacity: isDarkMode() ? 0.14 : 0.11,
      side: THREE.DoubleSide,
    });
    const compassRingGeoms: THREE.RingGeometry[] = [];
    [5.8, 8.6].forEach((radius) => {
      const rGeom = new THREE.RingGeometry(radius - 0.02, radius, 112);
      rGeom.rotateX(-Math.PI / 2);
      compassRingGeoms.push(rGeom);
      const cRing = new THREE.Mesh(rGeom, compassMat);
      cRing.position.set(0, -3.32, -3.2);
      scene.add(cRing);
    });

    // Subtle cartographic district points
    const nodeCount = 34;
    const nodeCoords = new Float32Array(nodeCount * 3);
    const nodeColors = new Float32Array(nodeCount * 3);
    const nodeBaseXZ: Array<[number, number]> = [];
    const sageNodeColor = new THREE.Color(0x3a9470);
    const goldNodeColor = new THREE.Color(0xc49752);

    for (let i = 0; i < nodeCount; i++) {
      const angle = (i / nodeCount) * Math.PI * 2 + (i % 3) * 0.18;
      const dist = 2.6 + ((i * 7) % 11) * 0.95;
      const x = Math.cos(angle) * dist * 1.45;
      const z = Math.sin(angle) * dist * 0.85 - 3.2;
      const y = -3.38 + Math.sin(x * 0.22) * Math.cos((z + 3.2) * 0.24) * 0.28;
      nodeBaseXZ.push([x, z]);
      nodeCoords[i * 3] = x;
      nodeCoords[i * 3 + 1] = y;
      nodeCoords[i * 3 + 2] = z;

      const c = i % 4 === 0 ? goldNodeColor : sageNodeColor;
      nodeColors[i * 3] = c.r;
      nodeColors[i * 3 + 1] = c.g;
      nodeColors[i * 3 + 2] = c.b;
    }

    const mapNodesGeom = new THREE.BufferGeometry();
    mapNodesGeom.setAttribute("position", new THREE.BufferAttribute(nodeCoords, 3));
    mapNodesGeom.setAttribute("color", new THREE.BufferAttribute(nodeColors, 3));

    const mapNodesMat = new THREE.PointsMaterial({
      size: 0.1,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      opacity: isDarkMode() ? 0.42 : 0.32,
    });
    const mapNodes = new THREE.Points(mapNodesGeom, mapNodesMat);
    scene.add(mapNodes);

    // Subtle map connection curve
    const routeArcsMat = new THREE.MeshBasicMaterial({
      color: isDarkMode() ? 0x4ca882 : 0x2d8a64,
      transparent: true,
      opacity: isDarkMode() ? 0.16 : 0.12,
    });

    const routeCurves = [
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-4.8, -1.6, -1.5),
        new THREE.Vector3(0.1, 1.5, -4.4),
        new THREE.Vector3(4.5, -1.1, -1.4)
      ),
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-5.8, -2.1, -4.2),
        new THREE.Vector3(-1.2, 0.2, -5.8),
        new THREE.Vector3(5.6, -1.9, -4.6)
      ),
    ];
    const arcGeometries: THREE.TubeGeometry[] = [];
    routeCurves.forEach((curve) => {
      const tubeGeom = new THREE.TubeGeometry(curve, 52, 0.008, 8, false);
      arcGeometries.push(tubeGeom);
      const tube = new THREE.Mesh(tubeGeom, routeArcsMat);
      scene.add(tube);
    });

    // ── 2. HOSPITALITY & MAP-DISCOVERY HERO TABLEAU ──
    const floatingTargets: FloatingTarget[] = [];

    const registerFloat = (
      mesh: THREE.Object3D,
      pos: [number, number, number],
      rot: [number, number, number],
      floatAmp: number,
      floatSpeed: number,
      rotSpeedY: number,
      rotSpeedX = 0,
      phase = 0,
      oscillateY = 0.28
    ) => {
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.rotation.set(rot[0], rot[1], rot[2]);
      scene.add(mesh);
      floatingTargets.push({
        mesh,
        basePos: new THREE.Vector3(...pos),
        baseRot: new THREE.Euler(...rot),
        floatAmp,
        floatSpeed,
        rotSpeedY,
        rotSpeedX,
        phase,
        oscillateY,
      });
    };

    // Sommelier Reserve Wine Bottle & Natural Cork (Right Upper Flank)
    const wineBottle = createWineBottleGroup(
      wineBottleGlassMat,
      goldMat,
      wineLabelTexture,
      paperBumpTexture,
      corkMat,
      1.04
    );
    registerFloat(wineBottle, [4.58, 1.32, -0.92], [0.08, -0.34, -0.14], 0.16, 0.8, 0.24, 0.02, 0.2, 0.24);

    // Reservation Folio Notepad & Pen (Right Foreground)
    const reservationSheet = createReservationSheetGroup(
      boardMat,
      sheetPaperTexture,
      paperBumpTexture,
      goldMat,
      emeraldEnamelMat,
      porcelainMat
    );
    registerFloat(reservationSheet, [4.15, -1.25, 0.38], [0.12, -0.42, 0.06], 0.15, 0.8, 0.4, 0.04, 1.1, 0.14);

    // Bistro Beeswax Candle in Turned Brass Holder (Right Outer Flank)
    const {
      group: candleHolder,
      flameUniforms,
      flameLight,
    } = createCandleHolderGroup(goldMat, agedGoldMat, beeswaxMat);
    flameLight.intensity = isDarkMode() ? 1.85 : 0.9;
    registerFloat(candleHolder, [5.78, 0.15, -2.05], [0.06, -0.25, 0.02], 0.12, 0.72, 0.18, 0, 2.3, 0.12);

    // Culinary Cloche Dome over Plated Dish (Left Mid Flank)
    const cloche = createDiningClocheGroup(
      clocheGlassMat,
      goldMat,
      porcelainMat,
      gourmetGlazeMat,
      emeraldEnamelMat
    );
    registerFloat(cloche, [-4.38, -0.05, -0.75], [0.24, 0.35, -0.06], 0.18, 0.78, 0.24, 0, 0.9, 0.24);

    // Crystal Wine Glass with Burgundy Wine (Top-Left Flank)
    const wineGlass = createWineGlassGroup(wineCrystalMat, burgundyWineMat);
    registerFloat(wineGlass, [-5.05, 1.98, -1.75], [0.14, 0.2, -0.07], 0.16, 0.75, 0.26, 0.03, 1.7, 0.22);

    // Artisan Espresso Cup, Latte Art, Brass Spoon & Curling GLSL Steam (Bottom-Left Foreground)
    const cafeCup = createCafeCupGroup(porcelainMat, goldMat, cremaMat);
    const { group: coffeeSteam, uniforms: steamUniforms } = createCoffeeSteamGroup(
      isDarkMode() ? 0xf5efe6 : 0xcbc2b4,
      isDarkMode() ? 0.22 : 0.26
    );
    cafeCup.add(coffeeSteam);
    registerFloat(cafeCup, [-3.35, -1.78, 0.75], [0.28, -0.45, 0.05], 0.14, 1.0, 0.28, 0, 2.2, 0.2);

    // Organic Botanical Olive Sprig (Upper-Left Inner Accent)
    const oliveSprig = createOliveSprigGroup(oliveBarkMat, oliveLeafMat, oliveFruitMat);
    registerFloat(oliveSprig, [-2.75, 2.48, -1.85], [0.18, 0.38, -0.14], 0.16, 0.88, 0.3, 0.05, 3.0, 0.24);

    // Minted Treeo Collector Coins (Right Upper & Bottom)
    const coinMain = createTreeoCoinGroup(coinFaceMat, goldMat, agedGoldMat, 0.45);
    registerFloat(coinMain, [3.2, 2.48, -0.6], [0.22, 0.3, 0.12], 0.16, 1.1, 0.48, 0.08, 0.5, 0.34);

    const coinCompanion = createTreeoCoinGroup(coinFaceMat, goldMat, agedGoldMat, 0.32);
    registerFloat(coinCompanion, [2.35, -2.5, -0.75], [0.18, -0.35, 0.1], 0.12, 1.0, 0.44, 0.06, 4.1, 0.32);

    // Enable soft real shadows on solid sculpted objects (clear glass shells & shader wisps stay light-passing)
    floatingTargets.forEach((t) => {
      t.mesh.traverse((o) => {
        if (o instanceof THREE.Mesh && !(o.material instanceof THREE.ShaderMaterial)) {
          const isClearGlass =
            o.material === clocheGlassMat || o.material === wineCrystalMat;
          o.castShadow = !isClearGlass;
          o.receiveShadow = true;
        }
      });
    });

    // ── 3. SOFT ATMOSPHERIC DUST MOTES (Custom Depth-Attenuated Shader) ──
    const particleCount = 65;
    const pPositions = new Float32Array(particleCount * 3);
    const pPhases = new Float32Array(particleCount);
    const pScales = new Float32Array(particleCount);
    const pSpeeds = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 20;
      pPositions[i * 3 + 1] = (Math.random() - 0.5) * 12;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 9 - 2;
      pPhases[i] = Math.random() * Math.PI * 2;
      pScales[i] = 0.65 + Math.random() * 0.7;
      pSpeeds[i] = 0.09 + Math.random() * 0.18;
    }

    const particlesGeom = new THREE.BufferGeometry();
    particlesGeom.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    particlesGeom.setAttribute("aPhase", new THREE.BufferAttribute(pPhases, 1));
    particlesGeom.setAttribute("aScale", new THREE.BufferAttribute(pScales, 1));

    const dustUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uColor: { value: new THREE.Color(isDarkMode() ? 0xf6ead6 : 0xb8a07c) },
      uOpacity: { value: isDarkMode() ? 0.34 : 0.24 },
    };

    const particlesMat = new THREE.ShaderMaterial({
      uniforms: dustUniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uPixelRatio;
        attribute float aPhase;
        attribute float aScale;
        varying float vTwinkle;
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vTwinkle = 0.55 + 0.45 * sin(uTime * 1.1 + aPhase);
          gl_PointSize = (28.0 * aScale * uPixelRatio) * (1.0 / max(-mvPosition.z, 1.0));
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vTwinkle;
        void main() {
          float dist = length(gl_PointCoord - vec2(0.5));
          float soft = smoothstep(0.5, 0.05, dist);
          float alpha = soft * soft * uOpacity * vTwinkle;
          if (alpha < 0.005) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
    });

    const particleField = new THREE.Points(particlesGeom, particlesMat);
    scene.add(particleField);

    // ── THEME SYNC OBSERVER ──
    const applySceneTheme = () => {
      const dark = isDarkMode();
      scene.fog = new THREE.FogExp2(dark ? 0x111315 : 0xfbfaf7, 0.044);
      hemiLight.intensity = dark ? 0.36 : 0.56;
      keyLight.intensity = dark ? 1.65 : 2.25;
      scene.environmentIntensity = dark ? 0.55 : 0.85;
      shadowCatcherMat.opacity = dark ? 0.35 : 0.14;
      boardMat.color.setHex(dark ? 0xbdb3a8 : 0xffffff);

      terrainMat.map = dark ? darkMapTexture : lightMapTexture;
      terrainMat.opacity = dark ? 0.92 : 0.88;
      terrainMat.needsUpdate = true;

      compassMat.color.setHex(dark ? 0x4ca882 : 0x2d8a64);
      compassMat.opacity = dark ? 0.14 : 0.11;

      mapNodesMat.opacity = dark ? 0.42 : 0.32;
      routeArcsMat.color.setHex(dark ? 0x4ca882 : 0x2d8a64);
      routeArcsMat.opacity = dark ? 0.16 : 0.12;

      porcelainMat.color.setHex(dark ? 0xe6e2da : 0xf7f4ee);

      dustUniforms.uColor.value.setHex(dark ? 0xf6ead6 : 0xb8a07c);
      dustUniforms.uOpacity.value = dark ? 0.34 : 0.24;

      steamUniforms.uColor.value.setHex(dark ? 0xf5efe6 : 0xcbc2b4);
      steamUniforms.uOpacity.value = dark ? 0.22 : 0.26;

      flameLight.intensity = dark ? 1.85 : 0.9;
    };

    applySceneTheme();
    const themeObserver = new MutationObserver(applySceneTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    // ── RESPONSIVE CAMERA & POINTER PARALLAX ──
    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };

    const updateSize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      const isNarrow = w < 768;
      camera.fov = isNarrow ? 56 : 46;
      camera.position.z = isNarrow ? 13.8 : 11.4;
      camera.updateProjectionMatrix();
      const pr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(pr);
      dustUniforms.uPixelRatio.value = pr;
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);
    updateSize();

    const handlePointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = -(e.clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
      pointerTarget.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerTarget.y = THREE.MathUtils.clamp(ny, -1, 1);
    };
    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    // ── ANIMATION LOOP ──
    const timer = new THREE.Timer();
    timer.connect(document);
    let rafId = 0;

    const renderFrame = (elapsed: number, delta: number) => {
      pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * 0.035;
      pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * 0.035;
      camera.position.x = pointerCurrent.x * 0.55;
      camera.position.y = 0.65 + pointerCurrent.y * 0.32;
      camera.lookAt(0, -0.15, -1.2);

      steamUniforms.uTime.value = elapsed;
      flameUniforms.uTime.value = elapsed;
      dustUniforms.uTime.value = elapsed;

      if (!reducedMotion) {
        const baseCandle = isDarkMode() ? 1.85 : 0.9;
        flameLight.intensity =
          baseCandle * (0.94 + 0.06 * Math.sin(elapsed * 6.8) * Math.cos(elapsed * 11.3));

        const pos = terrainGeom.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const z = pos.getZ(i);
          const wave =
            Math.sin(x * 0.24 + elapsed * 0.36) *
            Math.cos(z * 0.24 + elapsed * 0.28) *
            0.08;
          pos.setY(i, terrainBaseY[i] + wave);
        }
        pos.needsUpdate = true;

        const nAttr = mapNodesGeom.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < nodeCount; i++) {
          const [nx, nz] = nodeBaseXZ[i];
          const baseH = Math.sin(nx * 0.22) * Math.cos((nz + 3.2) * 0.24) * 0.28;
          const wave =
            Math.sin(nx * 0.24 + elapsed * 0.36) *
            Math.cos((nz + 3.2) * 0.24 + elapsed * 0.28) *
            0.08;
          nAttr.setY(i, -3.36 + baseH + wave);
        }
        nAttr.needsUpdate = true;
      }

      // Gently float & sway sculptural objects
      floatingTargets.forEach((item) => {
        if (reducedMotion) {
          item.mesh.position.copy(item.basePos);
          item.mesh.rotation.copy(item.baseRot);
          return;
        }
        item.mesh.position.y =
          item.basePos.y +
          Math.sin(elapsed * item.floatSpeed * 0.5 + item.phase) * item.floatAmp * 0.6;
        item.mesh.rotation.y =
          item.baseRot.y +
          Math.sin(elapsed * item.rotSpeedY * 0.5 + item.phase) *
            (item.oscillateY ?? 0.35);
        if (item.rotSpeedX !== 0) {
          item.mesh.rotation.x =
            item.baseRot.x + Math.sin(elapsed * 0.45 + item.phase) * item.rotSpeedX * 0.7;
        }
      });

      // Slow ambient dust drift
      if (!reducedMotion) {
        const pAttr = particlesGeom.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < particleCount; i++) {
          let y = pAttr.getY(i) + pSpeeds[i] * delta;
          if (y > 6.5) y = -6.5;
          pAttr.setY(i, y);
        }
        pAttr.needsUpdate = true;
      }

      renderer.render(scene, camera);
    };

    const animate = (timestamp?: number) => {
      timer.update(timestamp);
      const delta = Math.min(timer.getDelta(), 0.05);
      const elapsed = timer.getElapsed();
      renderFrame(elapsed, delta);
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    if (reducedMotion) {
      renderFrame(0, 0);
    } else {
      rafId = window.requestAnimationFrame(animate);
    }

    // ── FULL DISPOSAL CLEANUP ──
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      timer.dispose();
      window.removeEventListener("pointermove", handlePointerMove);
      resizeObserver.disconnect();
      themeObserver.disconnect();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      arcGeometries.forEach((g) => g.dispose());
      compassRingGeoms.forEach((g) => g.dispose());
      terrainGeom.dispose();
      mapNodesGeom.dispose();
      particlesGeom.dispose();
      lightMapTexture.dispose();
      darkMapTexture.dispose();
      sheetPaperTexture.dispose();
      paperBumpTexture.dispose();
      wineLabelTexture.dispose();
      corkTexture.dispose();
      corkBumpTexture.dispose();
      cremaTexture.dispose();
      woodTexture.dispose();
      woodBumpTexture.dispose();
      brushedMetalTexture.dispose();
      coinBumpTexture.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 z-0 pointer-events-none overflow-hidden bg-gradient-to-br from-[#fbfaf7] via-[#f6f4ee] to-[#f1efe8] dark:from-[#111315] dark:via-[#14171a] dark:to-[#101214] transition-colors duration-700"
    >
      {/* Subtle Ambient Radial Glow Behind 3D Canvas */}
      <div
        className="absolute inset-0 opacity-75 dark:opacity-65"
        style={{
          background:
            "radial-gradient(circle at 22% 28%, rgba(45, 138, 100, 0.08) 0%, transparent 48%), radial-gradient(circle at 78% 30%, rgba(212, 162, 76, 0.07) 0%, transparent 45%), radial-gradient(circle at 50% 82%, rgba(45, 138, 100, 0.06) 0%, transparent 52%)",
        }}
      />
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}
