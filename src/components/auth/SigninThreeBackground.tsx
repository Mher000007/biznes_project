"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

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

interface RippleRing {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  phase: number;
}

function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, "rgba(255, 255, 255, 1)");
    grad.addColorStop(0.32, "rgba(255, 255, 255, 0.72)");
    grad.addColorStop(0.7, "rgba(255, 255, 255, 0.16)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createLocationPinGroup(
  bodyMat: THREE.Material,
  coreMat: THREE.Material,
  haloMat: THREE.Material,
  scale = 1
): THREE.Group {
  const group = new THREE.Group();

  // Sculpted inverted teardrop pin silhouette rotated around Y axis
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -1.08),
    new THREE.Vector2(0.08, -0.82),
    new THREE.Vector2(0.26, -0.45),
    new THREE.Vector2(0.49, -0.05),
    new THREE.Vector2(0.62, 0.34),
    new THREE.Vector2(0.58, 0.68),
    new THREE.Vector2(0.38, 0.94),
    new THREE.Vector2(0.14, 1.06),
    new THREE.Vector2(0.0, 1.08),
  ];
  const pinGeom = new THREE.LatheGeometry(pts, 40);
  const pinMesh = new THREE.Mesh(pinGeom, bodyMat);
  group.add(pinMesh);

  // Inner luminous emerald/gold jewel core centered near upper bulb
  const coreGeom = new THREE.SphereGeometry(0.27, 28, 28);
  const coreMesh = new THREE.Mesh(coreGeom, coreMat);
  coreMesh.position.set(0, 0.36, 0.34);
  group.add(coreMesh);

  const backCoreMesh = new THREE.Mesh(coreGeom, coreMat);
  backCoreMesh.position.set(0, 0.36, -0.34);
  group.add(backCoreMesh);

  // Orbiting sleek meridian ring
  const haloGeom = new THREE.TorusGeometry(0.84, 0.013, 16, 64);
  const haloMesh = new THREE.Mesh(haloGeom, haloMat);
  haloMesh.position.y = 0.25;
  haloMesh.rotation.x = Math.PI * 0.38;
  haloMesh.rotation.y = Math.PI * 0.14;
  group.add(haloMesh);

  group.scale.setScalar(scale);
  return group;
}

function createDiningClocheGroup(
  domeMat: THREE.Material,
  metalMat: THREE.Material,
  plateMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  // Elegant sculpted plate base
  const platePts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.06),
    new THREE.Vector2(0.95, -0.06),
    new THREE.Vector2(1.28, 0.02),
    new THREE.Vector2(1.36, 0.06),
    new THREE.Vector2(1.28, 0.08),
    new THREE.Vector2(0.88, 0.01),
    new THREE.Vector2(0.0, 0.01),
  ];
  const plateGeom = new THREE.LatheGeometry(platePts, 48);
  const plateMesh = new THREE.Mesh(plateGeom, plateMat);
  group.add(plateMesh);

  // Glass-emerald culinary cloche dome
  const domePts: THREE.Vector2[] = [
    new THREE.Vector2(1.06, 0.03),
    new THREE.Vector2(1.05, 0.26),
    new THREE.Vector2(0.95, 0.56),
    new THREE.Vector2(0.73, 0.84),
    new THREE.Vector2(0.42, 1.02),
    new THREE.Vector2(0.14, 1.09),
    new THREE.Vector2(0.0, 1.1),
  ];
  const domeGeom = new THREE.LatheGeometry(domePts, 48);
  const domeMesh = new THREE.Mesh(domeGeom, domeMat);
  group.add(domeMesh);

  // Golden handle finial + collar ring
  const collarGeom = new THREE.TorusGeometry(0.16, 0.025, 16, 36);
  const collarMesh = new THREE.Mesh(collarGeom, metalMat);
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.y = 1.11;
  group.add(collarMesh);

  const knobGeom = new THREE.SphereGeometry(0.13, 24, 24);
  const knobMesh = new THREE.Mesh(knobGeom, metalMat);
  knobMesh.position.y = 1.24;
  group.add(knobMesh);

  // Subtle decorative emerald ring above cloche
  const rimGeom = new THREE.TorusGeometry(1.06, 0.022, 16, 64);
  const rimMesh = new THREE.Mesh(rimGeom, metalMat);
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.y = 0.05;
  group.add(rimMesh);

  return group;
}

function createCafeCupGroup(
  cupMat: THREE.Material,
  goldMat: THREE.Material,
  cremaMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  // Saucer
  const saucerPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.34),
    new THREE.Vector2(0.42, -0.34),
    new THREE.Vector2(0.78, -0.24),
    new THREE.Vector2(0.84, -0.2),
    new THREE.Vector2(0.72, -0.22),
    new THREE.Vector2(0.36, -0.3),
    new THREE.Vector2(0.0, -0.3),
  ];
  const saucerMesh = new THREE.Mesh(new THREE.LatheGeometry(saucerPts, 40), cupMat);
  group.add(saucerMesh);

  // Ceramic espresso / cappuccino cup
  const cupPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.29),
    new THREE.Vector2(0.3, -0.29),
    new THREE.Vector2(0.42, -0.14),
    new THREE.Vector2(0.5, 0.14),
    new THREE.Vector2(0.52, 0.34),
    new THREE.Vector2(0.47, 0.35),
    new THREE.Vector2(0.43, 0.12),
    new THREE.Vector2(0.34, -0.21),
    new THREE.Vector2(0.0, -0.23),
  ];
  const cupMesh = new THREE.Mesh(new THREE.LatheGeometry(cupPts, 40), cupMat);
  group.add(cupMesh);

  // Coffee surface disc
  const cremaGeom = new THREE.CircleGeometry(0.45, 36);
  const cremaMesh = new THREE.Mesh(cremaGeom, cremaMat);
  cremaMesh.rotation.x = -Math.PI / 2;
  cremaMesh.position.y = 0.27;
  group.add(cremaMesh);

  // Handle + golden upper rim
  const handleGeom = new THREE.TorusGeometry(0.2, 0.045, 16, 32, Math.PI * 1.25);
  const handleMesh = new THREE.Mesh(handleGeom, goldMat);
  handleMesh.position.set(0.48, 0.04, 0);
  handleMesh.rotation.z = -Math.PI * 0.62;
  group.add(handleMesh);

  const lipGeom = new THREE.TorusGeometry(0.495, 0.016, 12, 48);
  const lipMesh = new THREE.Mesh(lipGeom, goldMat);
  lipMesh.rotation.x = Math.PI / 2;
  lipMesh.position.y = 0.34;
  group.add(lipMesh);

  return group;
}

function createStarMesh(material: THREE.Material, scale = 0.36): THREE.Mesh {
  const shape = new THREE.Shape();
  const points = 5;
  const outer = 1;
  const inner = 0.44;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.07,
    bevelThickness: 0.07,
  });
  geom.center();

  const mesh = new THREE.Mesh(geom, material);
  mesh.scale.setScalar(scale);
  return mesh;
}

function createTreeoCoinGroup(
  goldMat: THREE.Material,
  emeraldMat: THREE.Material,
  scale = 0.42
): THREE.Group {
  const group = new THREE.Group();

  const discGeom = new THREE.CylinderGeometry(1, 1, 0.18, 40);
  const discMesh = new THREE.Mesh(discGeom, goldMat);
  discMesh.rotation.x = Math.PI / 2;
  group.add(discMesh);

  const rimGeom = new THREE.TorusGeometry(0.96, 0.07, 16, 48);
  const rimMesh = new THREE.Mesh(rimGeom, goldMat);
  group.add(rimMesh);

  const centerRingGeom = new THREE.TorusGeometry(0.5, 0.05, 16, 36);
  const frontEmblem = new THREE.Mesh(centerRingGeom, emeraldMat);
  frontEmblem.position.z = 0.095;
  group.add(frontEmblem);

  const backEmblem = new THREE.Mesh(centerRingGeom, emeraldMat);
  backEmblem.position.z = -0.095;
  group.add(backEmblem);

  group.scale.setScalar(scale);
  return group;
}

function createCartographicMapTexture(dark: boolean): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    const gridColor = dark ? "rgba(160, 175, 168, 0.09)" : "rgba(45, 70, 58, 0.08)";
    const streetColor = dark ? "rgba(140, 185, 165, 0.15)" : "rgba(45, 110, 82, 0.13)";
    const avenueColor = dark ? "rgba(76, 168, 130, 0.34)" : "rgba(45, 138, 100, 0.28)";
    const contourColor = dark ? "rgba(212, 162, 76, 0.18)" : "rgba(196, 133, 40, 0.16)";
    const riverFill = dark ? "rgba(63, 178, 130, 0.1)" : "rgba(45, 138, 100, 0.09)";
    const riverStroke = dark ? "rgba(76, 168, 130, 0.26)" : "rgba(45, 138, 100, 0.22)";

    // Coordinate grid hairlines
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

    // Topographic elevation contour loops (organic hillside contours)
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

    // Curved river / gorge ribbon across the map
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

    // Fine city block streets (radiating & intersecting avenues)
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

    // City block grid lines in central district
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

    // Ring Boulevard & main arterial avenues (signature Yerevan-inspired arc)
    ctx.strokeStyle = avenueColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(512, 512, 235, 210, -0.2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(512, 512, 355, 315, -0.2, -0.4, Math.PI * 1.45);
    ctx.stroke();

    // Main cross boulevards
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(90, 550);
    ctx.quadraticCurveTo(512, 480, 935, 535);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(495, 70);
    ctx.quadraticCurveTo(535, 512, 475, 950);
    ctx.stroke();

    // Subtle dashed route path between districts
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = dark ? "rgba(212, 162, 76, 0.36)" : "rgba(196, 133, 40, 0.34)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(270, 390);
    ctx.bezierCurveTo(410, 300, 620, 610, 760, 460);
    ctx.stroke();
    ctx.restore();

    // Crossroads landmark dots
    const landmarks: Array<[number, number, boolean]> = [
      [512, 512, true],
      [270, 390, true],
      [760, 460, true],
      [350, 625, false],
      [660, 330, false],
      [420, 290, false],
      [615, 690, false],
      [205, 530, false],
      [815, 540, false],
    ];
    landmarks.forEach(([lx, ly, isGold]) => {
      ctx.beginPath();
      ctx.arc(lx, ly, isGold ? 6.5 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = isGold
        ? dark
          ? "rgba(212, 162, 76, 0.52)"
          : "rgba(196, 133, 40, 0.48)"
        : dark
        ? "rgba(76, 168, 130, 0.46)"
        : "rgba(45, 138, 100, 0.42)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(lx, ly, isGold ? 13 : 9, 0, Math.PI * 2);
      ctx.strokeStyle = isGold
        ? dark
          ? "rgba(212, 162, 76, 0.25)"
          : "rgba(196, 133, 40, 0.24)"
        : dark
        ? "rgba(76, 168, 130, 0.22)"
        : "rgba(45, 138, 100, 0.2)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });

    // Edge vignette fade so map blends softly into background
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
    // Warm editorial ivory parchment paper (never harsh pure white)
    ctx.fillStyle = "#faf7f0";
    ctx.fillRect(0, 0, w, h);

    // Inner subtle hairline paper frame
    ctx.strokeStyle = "rgba(45, 138, 100, 0.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    // Header badge bar
    ctx.fillStyle = "#2d8a64";
    ctx.beginPath();
    ctx.roundRect(48, 56, 152, 32, 16);
    ctx.fill();

    ctx.fillStyle = "#faf7f0";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText("RESERVATION", 72, 77);

    // Top-right gold confirmed stamp ring
    ctx.strokeStyle = "#c98a2c";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w - 86, 86, 26, 0, Math.PI * 2);
    ctx.stroke();

    // Checkmark inside stamp
    ctx.strokeStyle = "#2d8a64";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(w - 97, 86);
    ctx.lineTo(w - 89, 94);
    ctx.lineTo(w - 75, 78);
    ctx.stroke();

    // Venue / Title lines
    ctx.fillStyle = "#1e2022";
    ctx.beginPath();
    ctx.roundRect(48, 122, 270, 14, 7);
    ctx.fill();

    ctx.fillStyle = "rgba(30, 32, 34, 0.25)";
    ctx.beginPath();
    ctx.roundRect(48, 148, 185, 8, 4);
    ctx.fill();

    // Reservation detail rows (Date, Time, Guests, Table)
    const rowY = [206, 268, 330, 392];
    const rowWidths = [240, 195, 220, 165];
    rowY.forEach((y, idx) => {
      // Hairline divider
      ctx.strokeStyle = "rgba(28, 30, 34, 0.1)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(48, y - 22);
      ctx.lineTo(w - 48, y - 22);
      ctx.stroke();

      // Bullet dot (alternating emerald & gold)
      ctx.fillStyle = idx === 1 ? "#c98a2c" : "#2d8a64";
      ctx.beginPath();
      ctx.arc(58, y + 6, 7, 0, Math.PI * 2);
      ctx.fill();

      // Primary line
      ctx.fillStyle = "rgba(30, 32, 34, 0.72)";
      ctx.beginPath();
      ctx.roundRect(82, y - 2, rowWidths[idx], 10, 5);
      ctx.fill();

      // Right numeric value pill
      ctx.fillStyle = "rgba(45, 138, 100, 0.18)";
      ctx.beginPath();
      ctx.roundRect(w - 134, y - 5, 86, 20, 10);
      ctx.fill();
    });

    // Bottom horizontal divider
    ctx.strokeStyle = "rgba(28, 30, 34, 0.14)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(48, 456);
    ctx.lineTo(w - 48, 456);
    ctx.stroke();
    ctx.setLineDash([]);

    // Handwritten signature / booking notes wave at bottom-left
    ctx.strokeStyle = "#2d8a64";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(54, 545);
    ctx.bezierCurveTo(95, 510, 120, 575, 162, 535);
    ctx.bezierCurveTo(192, 505, 215, 560, 260, 532);
    ctx.stroke();

    // Small QR pass grid at bottom-right
    const qrX = w - 144;
    const qrY = 488;
    ctx.strokeStyle = "rgba(30, 32, 34, 0.2)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(qrX, qrY, 96, 96);
    ctx.fillStyle = "#1e2022";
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

function createReservationSheetGroup(
  boardMat: THREE.Material,
  paperTexture: THREE.Texture,
  metalMat: THREE.Material,
  emeraldMat: THREE.Material,
  underSheetMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  // Backing clipboard/folio with soft rounded silhouette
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
    bevelSegments: 3,
  });
  boardGeom.center();
  const boardMesh = new THREE.Mesh(boardGeom, boardMat);
  group.add(boardMesh);

  // Secondary stacked booking slip slightly rotated beneath top page
  const slipGeom = new THREE.BoxGeometry(1.36, 1.84, 0.016);
  const slipMesh = new THREE.Mesh(slipGeom, underSheetMat);
  slipMesh.position.set(0.035, -0.04, 0.055);
  slipMesh.rotation.z = -0.045;
  group.add(slipMesh);

  // Front crisp reservation sheet with printed booking form texture
  const paperGeom = new THREE.PlaneGeometry(1.36, 1.84);
  const paperMat = new THREE.MeshStandardMaterial({
    map: paperTexture,
    roughness: 0.72,
    metalness: 0.02,
  });
  const paperMesh = new THREE.Mesh(paperGeom, paperMat);
  paperMesh.position.set(0, -0.03, 0.072);
  group.add(paperMesh);

  // Metallic champagne-gold top clipboard clasp
  const clipBaseGeom = new THREE.BoxGeometry(0.54, 0.14, 0.07);
  const clipBase = new THREE.Mesh(clipBaseGeom, metalMat);
  clipBase.position.set(0, 0.94, 0.068);
  group.add(clipBase);

  const clipLoopGeom = new THREE.TorusGeometry(0.11, 0.022, 12, 32, Math.PI);
  const clipLoop = new THREE.Mesh(clipLoopGeom, metalMat);
  clipLoop.position.set(0, 1.02, 0.06);
  group.add(clipLoop);

  // Sleek minimalist pen resting diagonally on the notepad
  const penGroup = new THREE.Group();
  const barrelGeom = new THREE.CylinderGeometry(0.038, 0.038, 1.38, 20);
  const barrelMesh = new THREE.Mesh(barrelGeom, emeraldMat);
  penGroup.add(barrelMesh);

  const tipGeom = new THREE.ConeGeometry(0.038, 0.18, 20);
  const tipMesh = new THREE.Mesh(tipGeom, metalMat);
  tipMesh.position.y = -0.78;
  tipMesh.rotation.x = Math.PI;
  penGroup.add(tipMesh);

  const capRingGeom = new THREE.TorusGeometry(0.042, 0.012, 10, 24);
  const capRing = new THREE.Mesh(capRingGeom, metalMat);
  capRing.rotation.x = Math.PI / 2;
  capRing.position.y = 0.28;
  penGroup.add(capRing);

  penGroup.position.set(0.66, -0.18, 0.15);
  penGroup.rotation.z = -0.26;
  penGroup.rotation.x = 0.08;
  group.add(penGroup);

  return group;
}

/**
 * Interactive Three.js background tailored to Treeo's HoReCa & Armenian map-discovery identity:
 * animated topographic map wave grid, golden verified map pins, culinary cloche & coffee cup,
 * Treeo Coins, 5-star review crystals, and soft ambient bokeh. Adapts seamlessly to dark/light themes.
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
      // Graceful fallback when WebGL is disabled/unavailable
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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const glowTexture = createSoftGlowTexture();
    const lightMapTexture = createCartographicMapTexture(false);
    const darkMapTexture = createCartographicMapTexture(true);
    const sheetPaperTexture = createReservationPaperTexture();

    // ── LIGHTING ──
    const ambientLight = new THREE.AmbientLight(0xffffff, isDarkMode() ? 0.72 : 1.05);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e0, 1.8);
    keyLight.position.set(6, 9, 8);
    scene.add(keyLight);

    const emeraldLight = new THREE.PointLight(0x2d8a64, 8, 28, 1.6);
    emeraldLight.position.set(-5.5, 2.8, 3.5);
    scene.add(emeraldLight);

    const amberLight = new THREE.PointLight(0xd4a24c, 6, 26, 1.6);
    amberLight.position.set(5.5, 3.0, 3.2);
    scene.add(amberLight);

    const rimLight = new THREE.DirectionalLight(0x8abca8, 0.85);
    rimLight.position.set(-5, -3, -6);
    scene.add(rimLight);

    // ── SHARED MATERIALS ──
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: 0xd4a24c,
      emissive: 0x6b4e1e,
      emissiveIntensity: 0.12,
      metalness: 0.65,
      roughness: 0.28,
      clearcoat: 0.5,
      clearcoatRoughness: 0.2,
    });

    const emeraldPinMat = new THREE.MeshPhysicalMaterial({
      color: 0x2d8a64,
      emissive: 0x123e2c,
      emissiveIntensity: 0.15,
      metalness: 0.35,
      roughness: 0.3,
      clearcoat: 0.6,
      clearcoatRoughness: 0.18,
    });

    const glowingEmeraldCoreMat = new THREE.MeshStandardMaterial({
      color: 0x4ca882,
      emissive: 0x2d8a64,
      emissiveIntensity: 0.35,
      metalness: 0.2,
      roughness: 0.25,
    });

    const glowingGoldCoreMat = new THREE.MeshStandardMaterial({
      color: 0xe8d5a8,
      emissive: 0xd4a24c,
      emissiveIntensity: 0.32,
      metalness: 0.25,
      roughness: 0.25,
    });

    const haloMat = new THREE.MeshStandardMaterial({
      color: 0x8cc2ab,
      emissive: 0x2d8a64,
      emissiveIntensity: 0.22,
      metalness: 0.5,
      roughness: 0.28,
    });

    const clocheGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xcfe3d8,
      emissive: 0x1c4a38,
      emissiveIntensity: 0.06,
      metalness: 0.1,
      roughness: 0.12,
      transparent: true,
      opacity: 0.42,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      side: THREE.DoubleSide,
    });

    const porcelainMat = new THREE.MeshPhysicalMaterial({
      color: isDarkMode() ? 0xd9e3dd : 0xfbfaf7,
      metalness: 0.08,
      roughness: 0.28,
      clearcoat: 0.55,
    });

    const cremaMat = new THREE.MeshStandardMaterial({
      color: 0x8b5a2b,
      roughness: 0.65,
      metalness: 0.08,
    });

    const starMat = new THREE.MeshPhysicalMaterial({
      color: 0xd4a24c,
      emissive: 0x7a5920,
      emissiveIntensity: 0.15,
      metalness: 0.6,
      roughness: 0.25,
      clearcoat: 0.6,
    });

    const boardMat = new THREE.MeshPhysicalMaterial({
      color: isDarkMode() ? 0x262c29 : 0x2f3b35,
      metalness: 0.15,
      roughness: 0.55,
      clearcoat: 0.25,
    });

    // ── 1. BREATHING CARTOGRAPHIC MAP PLANE & LANDMARK NODES ──
    const terrainGeom = new THREE.PlaneGeometry(38, 24, 38, 24);
    terrainGeom.rotateX(-Math.PI / 2);
    const terrainBaseY = new Float32Array(terrainGeom.attributes.position.count);
    const posAttr = terrainGeom.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const h = Math.sin(x * 0.22) * Math.cos(z * 0.24) * 0.28 + Math.sin((x + z) * 0.14) * 0.14;
      terrainBaseY[i] = h;
      posAttr.setY(i, h);
    }

    const terrainMat = new THREE.MeshBasicMaterial({
      map: isDarkMode() ? darkMapTexture : lightMapTexture,
      transparent: true,
      opacity: isDarkMode() ? 0.92 : 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const terrainMesh = new THREE.Mesh(terrainGeom, terrainMat);
    terrainMesh.position.set(0, -3.45, -3.2);
    scene.add(terrainMesh);

    // Subtle concentric compass / Ring Boulevard meridian rings resting over the map
    const compassMat = new THREE.MeshBasicMaterial({
      color: isDarkMode() ? 0x4ca882 : 0x2d8a64,
      transparent: true,
      opacity: isDarkMode() ? 0.16 : 0.13,
      side: THREE.DoubleSide,
    });
    const compassRingGeoms: THREE.RingGeometry[] = [];
    [5.8, 8.6].forEach((radius) => {
      const rGeom = new THREE.RingGeometry(radius - 0.025, radius, 96);
      rGeom.rotateX(-Math.PI / 2);
      compassRingGeoms.push(rGeom);
      const cRing = new THREE.Mesh(rGeom, compassMat);
      cRing.position.set(0, -3.32, -3.2);
      scene.add(cRing);
    });

    // Curated cartographic venue nodes scattered naturally along roads & blocks
    const nodeCount = 38;
    const nodeCoords = new Float32Array(nodeCount * 3);
    const nodeColors = new Float32Array(nodeCount * 3);
    const nodeBaseXZ: Array<[number, number]> = [];
    const sageNodeColor = new THREE.Color(0x3fb282);
    const goldNodeColor = new THREE.Color(0xd4a24c);

    for (let i = 0; i < nodeCount; i++) {
      // Cluster naturally along city boulevard & districts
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
      size: 0.22,
      map: glowTexture,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: isDarkMode() ? THREE.AdditiveBlending : THREE.NormalBlending,
      opacity: isDarkMode() ? 0.68 : 0.56,
    });
    const mapNodes = new THREE.Points(mapNodesGeom, mapNodesMat);
    scene.add(mapNodes);

    // ── 2. MAP CONNECTION ROUTE ARCS ──
    const routeArcsMat = new THREE.MeshBasicMaterial({
      color: isDarkMode() ? 0x4ca882 : 0x2d8a64,
      transparent: true,
      opacity: isDarkMode() ? 0.2 : 0.15,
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
      const tubeGeom = new THREE.TubeGeometry(curve, 52, 0.009, 8, false);
      arcGeometries.push(tubeGeom);
      const tube = new THREE.Mesh(tubeGeom, routeArcsMat);
      scene.add(tube);
    });

    // ── 3. SCULPTED FLOATING 3D HORECA & DISCOVERY OBJECTS ──
    const floatingTargets: FloatingTarget[] = [];

    const registerFloat = (
      mesh: THREE.Object3D,
      pos: [number, number, number],
      rot: [number, number, number],
      floatAmp: number,
      floatSpeed: number,
      rotSpeedY: number,
      rotSpeedX = 0,
      phase = 0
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
      });
    };

    // Hero Golden Verified Pin (Right Upper Flank)
    const heroGoldPin = createLocationPinGroup(goldMat, glowingEmeraldCoreMat, haloMat, 1.1);
    registerFloat(heroGoldPin, [4.65, 1.25, -0.95], [0.08, -0.45, -0.06], 0.22, 1.0, 0.32, 0, 0.2);

    // Secondary Emerald Pins
    const leftMapPin = createLocationPinGroup(emeraldPinMat, glowingGoldCoreMat, haloMat, 0.72);
    registerFloat(leftMapPin, [-5.25, 2.05, -2.8], [0.1, 0.4, 0.05], 0.2, 0.9, -0.28, 0, 1.6);

    const farRightPin = createLocationPinGroup(emeraldPinMat, glowingGoldCoreMat, haloMat, 0.62);
    registerFloat(farRightPin, [6.15, 0.25, -3.3], [0.05, -0.3, 0.04], 0.18, 1.05, 0.25, 0, 2.7);

    // Reservation Sheet Notepad + Pen (Right Foreground)
    const reservationSheet = createReservationSheetGroup(
      boardMat,
      sheetPaperTexture,
      goldMat,
      emeraldPinMat,
      porcelainMat
    );
    reservationSheet.position.set(4.15, -1.2, 0.4);
    reservationSheet.rotation.set(0.12, -0.42, 0.07);
    reservationSheet.scale.setScalar(0.92);
    scene.add(reservationSheet);
    floatingTargets.push({
      mesh: reservationSheet,
      basePos: new THREE.Vector3(4.15, -1.2, 0.4),
      baseRot: new THREE.Euler(0.12, -0.42, 0.07),
      floatAmp: 0.16,
      floatSpeed: 0.85,
      rotSpeedY: 0.42,
      rotSpeedX: 0.04,
      phase: 1.1,
      oscillateY: 0.14,
    });

    // Culinary Cloche Dome & Plate (Left Flank)
    const cloche = createDiningClocheGroup(clocheGlassMat, goldMat, porcelainMat);
    registerFloat(cloche, [-4.35, 0.15, -0.65], [0.22, 0.35, -0.08], 0.22, 0.85, 0.22, 0, 0.9);

    // Artisan Espresso Cup & Saucer (Bottom-Left Foreground)
    const cafeCup = createCafeCupGroup(porcelainMat, goldMat, cremaMat);
    registerFloat(cafeCup, [-3.35, -1.75, 0.75], [0.28, -0.45, 0.06], 0.16, 1.25, 0.3, 0, 2.2);

    // Treeo Coins (Floating Rewards)
    const coinRightTop = createTreeoCoinGroup(goldMat, emeraldPinMat, 0.46);
    registerFloat(coinRightTop, [3.15, 2.45, -0.55], [0.25, 0.3, 0.15], 0.18, 1.35, 0.68, 0.12, 0.5);

    const coinLeftMid = createTreeoCoinGroup(goldMat, emeraldPinMat, 0.36);
    registerFloat(coinLeftMid, [-2.55, 2.45, -1.8], [-0.2, 0.5, -0.1], 0.2, 1.1, -0.55, 0.1, 3.1);

    const coinBottomRight = createTreeoCoinGroup(goldMat, emeraldPinMat, 0.32);
    registerFloat(coinBottomRight, [2.35, -2.5, -0.7], [0.2, -0.4, 0.12], 0.14, 1.2, 0.58, 0.08, 4.1);

    // 5-Star Rating Crystals
    const starPositions: Array<{ pos: [number, number, number]; scale: number; phase: number }> = [
      { pos: [5.4, 2.35, -2.4], scale: 0.34, phase: 0.8 },
      { pos: [-5.5, -0.95, -2.2], scale: 0.28, phase: 2.0 },
      { pos: [1.65, 2.75, -3.4], scale: 0.25, phase: 3.4 },
      { pos: [-1.4, -2.55, -2.6], scale: 0.24, phase: 4.5 },
    ];
    starPositions.forEach((sp, idx) => {
      const star = createStarMesh(starMat, sp.scale);
      registerFloat(
        star,
        sp.pos,
        [0.15 * idx, 0.4 * idx, 0],
        0.16,
        1.2 + idx * 0.12,
        idx % 2 === 0 ? 0.45 : -0.42,
        0.1,
        sp.phase
      );
    });

    // Expanding Map Pin Ripple Rings on Terrain Plane
    const ripples: RippleRing[] = [];
    const ringGeom = new THREE.RingGeometry(0.45, 0.52, 48);
    ringGeom.rotateX(-Math.PI / 2);
    const rippleCenters: Array<[number, number, number, number]> = [
      [4.65, -3.1, -0.95, 0.0],
      [-5.25, -3.1, -2.8, 1.4],
      [-4.35, -3.1, -0.65, 2.5],
    ];
    rippleCenters.forEach(([x, y, z, phase]) => {
      const rMat = new THREE.MeshBasicMaterial({
        color: 0x2d8a64,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeom, rMat);
      ring.position.set(x, y, z);
      scene.add(ring);
      ripples.push({ mesh: ring, material: rMat, phase });
    });

    // ── 4. FLOATING AMBIENT LIGHT PARTICLES ──
    const particleCount = 95;
    const pPositions = new Float32Array(particleCount * 3);
    const pColors = new Float32Array(particleCount * 3);
    const pSpeeds = new Float32Array(particleCount);
    const emeraldColor = new THREE.Color(0x4ca882);
    const goldColor = new THREE.Color(0xd4a24c);

    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 20;
      pPositions[i * 3 + 1] = (Math.random() - 0.5) * 12;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 9 - 2;
      pSpeeds[i] = 0.12 + Math.random() * 0.24;

      const c = i % 3 === 0 ? goldColor : emeraldColor;
      pColors[i * 3] = c.r;
      pColors[i * 3 + 1] = c.g;
      pColors[i * 3 + 2] = c.b;
    }

    const particlesGeom = new THREE.BufferGeometry();
    particlesGeom.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    particlesGeom.setAttribute("color", new THREE.BufferAttribute(pColors, 3));

    const particlesMat = new THREE.PointsMaterial({
      size: 0.16,
      map: glowTexture,
      vertexColors: true,
      transparent: true,
      opacity: isDarkMode() ? 0.48 : 0.34,
      depthWrite: false,
      blending: isDarkMode() ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const particleField = new THREE.Points(particlesGeom, particlesMat);
    scene.add(particleField);

    // ── THEME SYNC OBSERVER ──
    const applySceneTheme = () => {
      const dark = isDarkMode();
      scene.fog = new THREE.FogExp2(dark ? 0x111315 : 0xfbfaf7, 0.044);
      ambientLight.intensity = dark ? 0.72 : 1.05;
      boardMat.color.setHex(dark ? 0x262c29 : 0x2f3b35);

      terrainMat.map = dark ? darkMapTexture : lightMapTexture;
      terrainMat.opacity = dark ? 0.92 : 0.88;
      terrainMat.needsUpdate = true;

      compassMat.color.setHex(dark ? 0x4ca882 : 0x2d8a64);
      compassMat.opacity = dark ? 0.16 : 0.13;

      mapNodesMat.opacity = dark ? 0.68 : 0.56;
      mapNodesMat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      mapNodesMat.needsUpdate = true;

      routeArcsMat.color.setHex(dark ? 0x4ca882 : 0x2d8a64);
      routeArcsMat.opacity = dark ? 0.2 : 0.15;

      porcelainMat.color.setHex(dark ? 0xd9e3dd : 0xfbfaf7);
      particlesMat.opacity = dark ? 0.48 : 0.34;
      particlesMat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      particlesMat.needsUpdate = true;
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
      // Pull camera back gently on narrow screens so side pins & dining objects stay framed
      const isNarrow = w < 768;
      camera.fov = isNarrow ? 56 : 46;
      camera.position.z = isNarrow ? 13.8 : 11.4;
      camera.updateProjectionMatrix();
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
      // Smooth damped pointer parallax
      pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * 0.035;
      pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * 0.035;
      camera.position.x = pointerCurrent.x * 0.55;
      camera.position.y = 0.65 + pointerCurrent.y * 0.32;
      camera.lookAt(0, -0.15, -1.2);

      // Animate breathing cartographic map surface & landmark nodes
      if (!reducedMotion) {
        const pos = terrainGeom.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const z = pos.getZ(i);
          const wave = Math.sin(x * 0.24 + elapsed * 0.36) * Math.cos(z * 0.24 + elapsed * 0.28) * 0.13;
          pos.setY(i, terrainBaseY[i] + wave);
        }
        pos.needsUpdate = true;

        const nAttr = mapNodesGeom.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < nodeCount; i++) {
          const [nx, nz] = nodeBaseXZ[i];
          const baseH = Math.sin(nx * 0.22) * Math.cos((nz + 3.2) * 0.24) * 0.28;
          const wave = Math.sin(nx * 0.24 + elapsed * 0.36) * Math.cos((nz + 3.2) * 0.24 + elapsed * 0.28) * 0.13;
          nAttr.setY(i, -3.36 + baseH + wave);
        }
        nAttr.needsUpdate = true;
      }

      // Float & gently rotate sculptural objects
      floatingTargets.forEach((item) => {
        if (reducedMotion) {
          item.mesh.position.copy(item.basePos);
          item.mesh.rotation.copy(item.baseRot);
          return;
        }
        item.mesh.position.y =
          item.basePos.y + Math.sin(elapsed * item.floatSpeed * 0.65 + item.phase) * item.floatAmp;
        item.mesh.rotation.y = item.oscillateY
          ? item.baseRot.y + Math.sin(elapsed * item.rotSpeedY + item.phase) * item.oscillateY
          : item.baseRot.y + elapsed * item.rotSpeedY * 0.6;
        if (item.rotSpeedX !== 0) {
          item.mesh.rotation.x =
            item.baseRot.x + Math.sin(elapsed * 0.45 + item.phase) * item.rotSpeedX;
        }
      });

      // Expand & fade ground map ripple rings
      ripples.forEach((r) => {
        if (reducedMotion) {
          r.mesh.scale.setScalar(1.3);
          r.material.opacity = 0.16;
          return;
        }
        const cycle = ((elapsed * 0.26 + r.phase) % 2.4) / 2.4;
        const scale = 0.65 + cycle * 2.2;
        r.mesh.scale.setScalar(scale);
        r.material.opacity = (1 - cycle) * (isDarkMode() ? 0.28 : 0.2);
      });

      // Upward bokeh drift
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
      ringGeom.dispose();
      terrainGeom.dispose();
      mapNodesGeom.dispose();
      particlesGeom.dispose();
      lightMapTexture.dispose();
      darkMapTexture.dispose();
      sheetPaperTexture.dispose();
      glowTexture.dispose();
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
