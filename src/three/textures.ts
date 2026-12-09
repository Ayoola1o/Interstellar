import * as THREE from 'three';

function hash2(x: number, y: number, seed: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Tileable horizontally (longitude) 2D fBM using periodic wrapping */
function sphereFbm(u: number, v: number, freq: number, seed: number, octaves = 4): number {
  const ang = u * Math.PI * 2;
  const cx = Math.cos(ang) * freq;
  const cz = Math.sin(ang) * freq;
  const cy = (v - 0.5) * Math.PI * freq;
  let val = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    const n1 = smoothNoise(cx * f + cy * 0.37 * f, cz * f - cy * 0.61 * f, seed + i * 19.3);
    const n2 = smoothNoise(cy * f + 11.3, (cx + cz) * 0.7 * f, seed + i * 31.7 + 7);
    val += amp * (n1 * 0.65 + n2 * 0.35);
    f *= 2.02;
    amp *= 0.5;
  }
  return val;
}

function mixRgb(
  c0: [number, number, number],
  c1: [number, number, number],
  t: number,
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    c0[0] + (c1[0] - c0[0]) * k,
    c0[1] + (c1[1] - c0[1]) * k,
    c0[2] + (c1[2] - c0[2]) * k,
  ];
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export interface PlanetTextures {
  map: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

export function createPlanetTextures(
  id: string,
  maxAnisotropy: number,
): PlanetTextures {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(w, h);
  const bData = bImg.data;

  // Pre-generate craters for Mercury, Mars, and rocky/icy moons
  const craters: Array<{ u: number; v: number; r: number }> = [];
  if (
    id === 'mercury' ||
    id === 'mars' ||
    id === 'ceres' ||
    id === 'pluto' ||
    id === 'moon' ||
    id === 'luna' ||
    id === 'rocky' ||
    id === 'callisto' ||
    id === 'ganymede' ||
    id === 'icy' ||
    id === 'charon' ||
    id === 'iapetus'
  ) {
    const count = id === 'mars' ? 28 : id === 'callisto' ? 68 : id === 'ceres' ? 56 : 48;
    const seedBase =
      id === 'mercury'
        ? 11
        : id === 'mars'
          ? 23
          : id === 'ceres'
            ? 83
            : id === 'pluto'
              ? 97
              : id === 'charon'
                ? 109
                : id === 'callisto'
                  ? 59
                  : id === 'icy'
                    ? 67
                    : 41;
    for (let i = 0; i < count; i++) {
      craters.push({
        u: hash2(i, 1, seedBase),
        v: 0.12 + hash2(i, 2, seedBase) * 0.76,
        r: 0.014 + Math.pow(hash2(i, 3, seedBase), 2) * (id === 'mars' ? 0.045 : 0.062),
      });
    }
  }

  for (let py = 0; py < h; py++) {
    const v = py / (h - 1);
    const lat = (v - 0.5) * Math.PI; // -pi/2 .. pi/2
    const absLat = Math.abs(v - 0.5) * 2; // 0 equator .. 1 pole

    for (let px = 0; px < w; px++) {
      const u = px / w;
      const idx = (py * w + px) * 4;
      let rgb: [number, number, number] = [180, 180, 180];
      let height = 0.5;

      if (
        id === 'mercury' ||
        id === 'moon' ||
        id === 'luna' ||
        id === 'rocky' ||
        id === 'callisto' ||
        id === 'ganymede' ||
        id === 'icy' ||
        id === 'charon' ||
        id === 'iapetus'
      ) {
        const seedA =
          id === 'mercury'
            ? 3
            : id === 'callisto'
              ? 19
              : id === 'ganymede'
                ? 29
                : id === 'charon'
                  ? 43
                  : id === 'icy'
                    ? 37
                    : 9;
        const base = sphereFbm(u, v, 3.8, seedA, 4);
        const fine = sphereFbm(u, v, 11.5, seedA + 14, 3);
        let crDepth = 0;
        let crRim = 0;
        for (let c = 0; c < craters.length; c++) {
          const cr = craters[c];
          let du = Math.abs(u - cr.u);
          if (du > 0.5) du = 1 - du;
          const dv = (v - cr.v) * 0.6;
          const dist = Math.sqrt(du * du + dv * dv) / cr.r;
          if (dist < 1.35) {
            if (dist < 0.82) crDepth = Math.max(crDepth, (1 - dist / 0.82) * 0.75);
            const rim = Math.exp(-Math.pow((dist - 0.92) / 0.16, 2));
            crRim = Math.max(crRim, rim * 0.68);
          }
        }
        const tone = Math.max(0, Math.min(1, base * 0.66 + fine * 0.34 - crDepth * 0.42 + crRim * 0.3));
        if (id === 'callisto') {
          rgb = tone < 0.5 ? mixRgb([44, 40, 38], [96, 88, 78], tone * 2) : mixRgb([96, 88, 78], [182, 174, 162], (tone - 0.5) * 2);
          rgb = mixRgb(rgb, [232, 236, 240], crRim * 0.55);
        } else if (id === 'ganymede') {
          const grooves = Math.sin((u * 26 + v * 18 + base * 4.5) * Math.PI) * 0.5 + 0.5;
          const gTone = Math.max(0, Math.min(1, tone * 0.72 + grooves * 0.28));
          rgb = gTone < 0.5 ? mixRgb([76, 70, 64], [148, 140, 128], gTone * 2) : mixRgb([148, 140, 128], [218, 212, 200], (gTone - 0.5) * 2);
        } else if (id === 'charon') {
          // Pale fractured water-ice crust + Serenity Chasma equatorial canyon + crimson Mordor Macula north polar cap
          rgb = tone < 0.5 ? mixRgb([106, 108, 114], [168, 170, 176], tone * 2) : mixRgb([168, 170, 176], [214, 216, 222], (tone - 0.5) * 2);
          const riftWave = Math.abs(v - (0.49 + Math.sin(u * Math.PI * 4 + base * 1.4) * 0.032));
          const chasma = 1 - smoothstep(0.008, 0.028, riftWave);
          rgb = mixRgb(rgb, [58, 54, 58], chasma * 0.72);
          // Mordor Macula dark rust-crimson north polar tholin cap (v near 0)
          const mordor = smoothstep(0.24, 0.05, v + (base - 0.5) * 0.08);
          rgb = mixRgb(rgb, [118, 52, 42], mordor * 0.88);
          crDepth = Math.max(crDepth, chasma * 0.65);
        } else if (id === 'icy') {
          rgb = tone < 0.5 ? mixRgb([118, 128, 138], [186, 198, 210], tone * 2) : mixRgb([186, 198, 210], [234, 244, 250], (tone - 0.5) * 2);
        } else if (id === 'iapetus') {
          const split = smoothstep(0.28, 0.62, Math.sin(u * Math.PI * 2) * 0.5 + 0.5 + (base - 0.5) * 0.35);
          const darkHemi = mixRgb([36, 28, 24], [78, 62, 52], tone);
          const brightHemi = mixRgb([178, 174, 166], [236, 232, 224], tone);
          rgb = mixRgb(darkHemi, brightHemi, split);
        } else if (id === 'rocky') {
          rgb = tone < 0.5 ? mixRgb([56, 48, 44], [112, 98, 88], tone * 2) : mixRgb([112, 98, 88], [164, 148, 134], (tone - 0.5) * 2);
        } else {
          const dark: [number, number, number] = id === 'mercury' ? [68, 63, 59] : [72, 74, 78];
          const mid: [number, number, number] = id === 'mercury' ? [142, 134, 125] : [148, 150, 154];
          const lit: [number, number, number] = id === 'mercury' ? [208, 198, 186] : [214, 216, 220];
          rgb = tone < 0.5 ? mixRgb(dark, mid, tone * 2) : mixRgb(mid, lit, (tone - 0.5) * 2);
        }
        height = Math.max(0, Math.min(1, 0.55 + fine * 0.22 - crDepth * 0.48 + crRim * 0.35));
      } else if (id === 'io') {
        const sulfur = sphereFbm(u, v, 4.2, 233, 4);
        const caldera = sphereFbm(u, v, 10.4, 251, 3);
        const lavaSpot = smoothstep(0.72, 0.88, caldera);
        rgb =
          sulfur < 0.5
            ? mixRgb([196, 134, 32], [238, 214, 78], sulfur * 2)
            : mixRgb([238, 214, 78], [248, 240, 172], (sulfur - 0.5) * 2);
        rgb = mixRgb(rgb, [168, 56, 24], smoothstep(0.55, 0.78, caldera) * 0.7);
        rgb = mixRgb(rgb, [34, 24, 20], lavaSpot * 0.85);
        height = 0.45 + sulfur * 0.35 - lavaSpot * 0.25;
      } else if (id === 'europa') {
        const ice = sphereFbm(u, v, 3.4, 263, 4);
        const c1 = Math.abs(Math.sin((u * 14 + v * 9 + ice * 2.2) * Math.PI));
        const c2 = Math.abs(Math.sin((u * 11 - v * 13 + ice * 2.6) * Math.PI));
        const crack = Math.max(1 - smoothstep(0.0, 0.09, c1), 1 - smoothstep(0.0, 0.08, c2));
        rgb = mixRgb([204, 214, 224], [244, 246, 250], ice);
        rgb = mixRgb(rgb, [148, 92, 68], crack * 0.78);
        height = 0.62 - crack * 0.35;
      } else if (id === 'titan') {
        const haze = sphereFbm(u, v * 1.8, 2.4, 277, 3);
        const band = Math.sin(v * Math.PI * 5.0) * 0.14;
        const t = Math.max(0, Math.min(1, haze * 0.65 + 0.25 + band));
        rgb = mixRgb([184, 122, 42], [244, 188, 96], t);
        rgb = mixRgb(rgb, [156, 118, 64], smoothstep(0.76, 0.96, absLat) * 0.5);
        height = 0.5;
      } else if (id === 'enceladus') {
        const snow = sphereFbm(u, v, 4.6, 293, 3);
        const stripes = smoothstep(0.72, 0.92, v) * (1 - smoothstep(0.0, 0.14, Math.abs(Math.sin((u * 16 + snow * 1.4) * Math.PI))));
        rgb = mixRgb([214, 232, 244], [248, 252, 255], snow);
        rgb = mixRgb(rgb, [94, 198, 238], stripes * 0.75);
        height = 0.55 + snow * 0.18 - stripes * 0.25;
      } else if (id === 'triton') {
        const cantaloupe = sphereFbm(u, v, 6.2, 311, 4);
        const frost = smoothstep(0.45, 0.85, v + (cantaloupe - 0.5) * 0.25);
        rgb = mixRgb([146, 134, 132], [208, 178, 168], cantaloupe);
        rgb = mixRgb(rgb, [238, 222, 218], frost * 0.65);
        height = 0.45 + cantaloupe * 0.32;
      } else if (id === 'venus') {
        const swirl = sphereFbm(u + Math.sin(lat * 3.5) * 0.08, v, 2.8, 33, 4);
        const chevron = Math.sin((v * 14 + swirl * 2.2) * Math.PI) * 0.5 + 0.5;
        const streak = sphereFbm(u * 1.4, v * 3.2 + swirl * 0.18, 2.2, 47, 3);
        const t = chevron * 0.35 + swirl * 0.42 + streak * 0.23;
        rgb =
          t < 0.5
            ? mixRgb([164, 108, 46], [224, 178, 102], t * 2)
            : mixRgb([224, 178, 102], [250, 228, 174], (t - 0.5) * 2);
        height = 0.45 + t * 0.18;
      } else if (id === 'earth') {
        const cont = sphereFbm(u, v, 2.55, 71, 5);
        const detail = sphereFbm(u, v, 8.2, 89, 3);
        const elev = cont * 0.78 + detail * 0.22;
        const seaLevel = 0.525;
        if (elev < seaLevel) {
          const depth = smoothstep(0.28, seaLevel, elev);
          rgb = mixRgb([12, 42, 98], [28, 102, 174], depth);
          height = 0.2;
        } else {
          const landT = smoothstep(seaLevel, 0.78, elev);
          const aridity = Math.max(0, 1 - Math.abs(absLat - 0.28) * 3.2) * smoothstep(0.42, 0.68, detail);
          let landRgb = mixRgb([34, 108, 52], [116, 134, 68], landT);
          landRgb = mixRgb(landRgb, [186, 160, 108], aridity * 0.78);
          landRgb = mixRgb(landRgb, [156, 148, 140], smoothstep(0.72, 0.88, elev));
          rgb = landRgb;
          height = 0.55 + landT * 0.45;
        }
        // Polar ice caps
        const ice = smoothstep(0.81 - detail * 0.08, 0.92, absLat);
        rgb = mixRgb(rgb, [238, 245, 252], ice);
        if (ice > 0.4) height = Math.max(height, 0.62);
      } else if (id === 'mars') {
        const base = sphereFbm(u, v, 3.1, 103, 5);
        const detail = sphereFbm(u, v, 9.5, 117, 3);
        // Valles Marineris scar near equator
        const duCan = Math.min(Math.abs(u - 0.56), 1 - Math.abs(u - 0.56));
        const dvCan = Math.abs(v - 0.54);
        const canyon = Math.exp(-Math.pow(duCan / 0.095, 2) - Math.pow(dvCan / 0.018, 2));
        // Olympus Mons highland
        const duOly = Math.min(Math.abs(u - 0.36), 1 - Math.abs(u - 0.36));
        const dvOly = Math.abs(v - 0.39);
        const olympus = Math.exp(-Math.pow(duOly / 0.045, 2) - Math.pow(dvOly / 0.045, 2));
        let cr = 0;
        for (let c = 0; c < craters.length; c++) {
          const item = craters[c];
          let du = Math.abs(u - item.u);
          if (du > 0.5) du = 1 - du;
          const dv = (v - item.v) * 0.6;
          const dist = Math.sqrt(du * du + dv * dv) / item.r;
          if (dist < 1.1) cr = Math.max(cr, (1 - dist / 1.1) * 0.45);
        }
        const t = Math.max(0, Math.min(1, base * 0.68 + detail * 0.32 - canyon * 0.35 + olympus * 0.25 - cr * 0.22));
        rgb =
          t < 0.48
            ? mixRgb([92, 42, 26], [194, 88, 48], t / 0.48)
            : mixRgb([194, 88, 48], [234, 152, 98], (t - 0.48) / 0.52);
        const ice = smoothstep(0.86 - detail * 0.05, 0.94, absLat);
        rgb = mixRgb(rgb, [242, 236, 232], ice);
        height = Math.max(0, Math.min(1, 0.48 + detail * 0.28 + olympus * 0.38 - canyon * 0.42 - cr * 0.3));
      } else if (id === 'jupiter') {
        const turb = sphereFbm(u * 1.3, v * 2.2, 3.2, 131, 4) - 0.5;
        const fine = sphereFbm(u * 2.2, v * 4.5, 4.0, 149, 3) - 0.5;
        const bv = v + turb * 0.055 + fine * 0.022;
        const bands =
          Math.sin(bv * Math.PI * 13.5) * 0.55 +
          Math.sin(bv * Math.PI * 27.0 + 1.2) * 0.25 +
          Math.cos(bv * Math.PI * 7.0) * 0.2;
        const t = Math.max(0, Math.min(1, bands * 0.5 + 0.5));
        rgb =
          t < 0.45
            ? mixRgb([138, 76, 46], [208, 158, 114], t / 0.45)
            : mixRgb([208, 158, 114], [244, 230, 206], (t - 0.45) / 0.55);
        // Dark polar toning
        rgb = mixRgb(rgb, [118, 108, 102], smoothstep(0.74, 0.98, absLat) * 0.62);
        // Great Red Spot
        let duSpot = Math.abs(u - 0.55);
        if (duSpot > 0.5) duSpot = 1 - duSpot;
        const dvSpot = v - 0.62;
        const rSpot = Math.sqrt(Math.pow(duSpot / 0.058, 2) + Math.pow(dvSpot / 0.036, 2));
        if (rSpot < 1.25) {
          const spotMask = smoothstep(1.25, 0.3, rSpot);
          const swirlRing = 0.5 + 0.5 * Math.sin(rSpot * 10 + turb * 5);
          const spotCol = mixRgb([186, 68, 42], [232, 128, 86], swirlRing * 0.55);
          rgb = mixRgb(rgb, spotCol, spotMask * 0.92);
        }
        height = 0.5 + bands * 0.08;
      } else if (id === 'saturn') {
        const turb = sphereFbm(u, v * 2.0, 2.4, 163, 3) - 0.5;
        const bv = v + turb * 0.024;
        const bands =
          Math.sin(bv * Math.PI * 16.0) * 0.45 +
          Math.cos(bv * Math.PI * 8.5 + 0.8) * 0.35 +
          Math.sin(bv * Math.PI * 30.0) * 0.2;
        const t = Math.max(0, Math.min(1, bands * 0.48 + 0.52));
        rgb =
          t < 0.5
            ? mixRgb([172, 144, 98], [224, 198, 146], t * 2)
            : mixRgb([224, 198, 146], [246, 232, 194], (t - 0.5) * 2);
        rgb = mixRgb(rgb, [142, 134, 118], smoothstep(0.76, 0.98, absLat) * 0.55);
        // Saturn North Polar Hexagon standing wave jet stream
        if (v < 0.16) {
          const hexAngle = u * Math.PI * 2;
          const hexWave = 0.085 + 0.015 * Math.cos(hexAngle * 6.0);
          const hexEdge = Math.exp(-Math.pow((v - hexWave) / 0.016, 2));
          const hexCore = smoothstep(hexWave + 0.02, 0.01, v);
          rgb = mixRgb(rgb, [92, 128, 148], hexCore * 0.62);
          rgb = mixRgb(rgb, [175, 206, 214], hexEdge * 0.58);
        }
        height = 0.5 + bands * 0.05;
      } else if (id === 'uranus') {
        const soft = sphereFbm(u, v, 2.0, 179, 3);
        const band = Math.sin(v * Math.PI * 6.5) * 0.14 + (soft - 0.5) * 0.16;
        const t = Math.max(0, Math.min(1, 0.52 + band));
        rgb = mixRgb([96, 198, 212], [178, 238, 244], t);
        rgb = mixRgb(rgb, [202, 246, 250], smoothstep(0.65, 0.98, absLat) * 0.45);
        height = 0.5;
      } else if (id === 'neptune') {
        const turb = sphereFbm(u * 1.4, v * 2.4, 2.8, 199, 4) - 0.5;
        const bv = v + turb * 0.04;
        const band = Math.sin(bv * Math.PI * 11.5) * 0.5 + Math.cos(bv * Math.PI * 5.0) * 0.3;
        const t = Math.max(0, Math.min(1, band * 0.48 + 0.5));
        rgb =
          t < 0.5
            ? mixRgb([24, 58, 168], [46, 108, 224], t * 2)
            : mixRgb([46, 108, 224], [96, 162, 246], (t - 0.5) * 2);
        // Great Dark Spot
        let duSpot = Math.abs(u - 0.57);
        if (duSpot > 0.5) duSpot = 1 - duSpot;
        const dvSpot = v - 0.61;
        const rSpot = Math.sqrt(Math.pow(duSpot / 0.052, 2) + Math.pow(dvSpot / 0.032, 2));
        rgb = mixRgb(rgb, [16, 36, 118], smoothstep(1.15, 0.25, rSpot) * 0.78);
        // Bright methane cirrus wisps
        const cirrus = smoothstep(0.67, 0.84, sphereFbm(u * 2.5, v * 6.0, 3.0, 211, 3));
        rgb = mixRgb(rgb, [224, 242, 255], cirrus * 0.58);
        height = 0.5 + band * 0.06;
      } else if (id === 'ceres') {
        const base = sphereFbm(u, v, 3.8, 233, 4);
        const detail = sphereFbm(u, v, 10.5, 241, 3);
        let cr = 0;
        for (let c = 0; c < craters.length; c++) {
          const item = craters[c];
          let du = Math.abs(u - item.u);
          if (du > 0.5) du = 1 - du;
          const dv = (v - item.v) * 0.65;
          const dist = Math.sqrt(du * du + dv * dv) / item.r;
          if (dist < 1.15) cr = Math.max(cr, (1 - dist / 1.15) * 0.55);
        }
        const shade = Math.max(0, Math.min(1, base * 0.65 + detail * 0.35 - cr * 0.28));
        rgb = mixRgb([78, 76, 74], [156, 152, 146], shade);
        // Bright sodium-carbonate salt faculae inside Occator Crater
        let duOcc = Math.abs(u - 0.41);
        if (duOcc > 0.5) duOcc = 1 - duOcc;
        const dvOcc = v - 0.39;
        const rOcc = Math.sqrt(duOcc * duOcc + dvOcc * dvOcc);
        const facula = Math.exp(-Math.pow(rOcc / 0.016, 2));
        rgb = mixRgb(rgb, [248, 250, 255], Math.min(1, facula * 1.15));
        height = Math.max(0, Math.min(1, 0.52 + detail * 0.25 - cr * 0.36 + facula * 0.2));
      } else if (id === 'pluto') {
        const base = sphereFbm(u, v, 3.0, 257, 4);
        const detail = sphereFbm(u, v, 8.5, 271, 3);
        // Warm cream nitrogen plains + dark reddish Cthulhu Macula tholin belt
        const t = Math.max(0, Math.min(1, base * 0.7 + detail * 0.3));
        rgb = mixRgb([124, 72, 54], [218, 194, 168], t);
        // Cthulhu Macula equatorial dark crimson band
        let duCth = Math.abs(u - 0.38);
        if (duCth > 0.5) duCth = 1 - duCth;
        const dvCth = v - 0.56;
        const cth = Math.exp(-Math.pow(duCth / 0.19, 2) - Math.pow(dvCth / 0.11, 2));
        rgb = mixRgb(rgb, [82, 36, 26], cth * 0.85);
        // Sputnik Planitia bright heart-shaped nitrogen glacier basin
        let duHeart = Math.abs(u - 0.56);
        if (duHeart > 0.5) duHeart = 1 - duHeart;
        const dvHeart = v - 0.43;
        const heartLobeA = Math.exp(-Math.pow((duHeart - 0.03) / 0.068, 2) - Math.pow(dvHeart / 0.095, 2));
        const heartLobeB = Math.exp(-Math.pow((duHeart + 0.04) / 0.058, 2) - Math.pow((dvHeart - 0.02) / 0.08, 2));
        const heartMask = Math.min(1, (heartLobeA + heartLobeB) * 0.92);
        rgb = mixRgb(rgb, [244, 236, 224], heartMask);
        // Polar frost sheen
        rgb = mixRgb(rgb, [232, 224, 214], smoothstep(0.78, 0.96, absLat) * 0.48);
        height = Math.max(0, Math.min(1, 0.5 + detail * 0.25 - heartMask * 0.18));
      } else if (id === 'proxima-d' || id === 'trappist-1b' || id === 'kepler-186b') {
        // Tidally heated volcanic basalt & glowing magma fissures
        const base = sphereFbm(u, v, 4.2, 401, 4);
        const crack = Math.abs(sphereFbm(u, v, 9.5, 419, 3) - 0.5);
        const lava = smoothstep(0.085, 0.018, crack) * smoothstep(0.35, 0.72, base);
        rgb = mixRgb([34, 24, 22], [92, 64, 54], base);
        rgb = mixRgb(rgb, [255, 118, 32], lava * 0.95);
        height = Math.max(0, Math.min(1, 0.45 + base * 0.45 - lava * 0.35));
      } else if (id === 'proxima-b') {
        // Tidally locked "eyeball" ocean world: substellar sapphire ocean + twilight emerald continents + nightside cryo-ice
        const cont = sphereFbm(u, v, 3.2, 433, 4);
        const detail = sphereFbm(u, v, 9.2, 449, 3);
        const substellarDist = Math.hypot((u - 0.28) * 1.4, (v - 0.5) * 1.6);
        const iceRing = smoothstep(0.34, 0.58, substellarDist + (cont - 0.5) * 0.22);
        const oceanMask = 1 - smoothstep(0.46, 0.54, cont + substellarDist * 0.25);
        const landRgb = mixRgb([38, 108, 76], [122, 138, 92], detail);
        const seaRgb = mixRgb([12, 54, 116], [28, 128, 168], detail);
        rgb = mixRgb(landRgb, seaRgb, oceanMask);
        rgb = mixRgb(rgb, [218, 236, 248], iceRing * 0.9);
        height = Math.max(0, Math.min(1, 0.42 + (1 - oceanMask) * 0.32 + iceRing * 0.14));
      } else if (id === 'proxima-c' || id === 'kepler-186g') {
        // Banded cryogenic / violet-azure ringed magnetic giant
        const warp = (sphereFbm(u, v, 3.8, 461, 3) - 0.5) * 0.12;
        const bands = Math.sin((v + warp) * Math.PI * 12) * 0.5 + 0.5;
        const swirl = sphereFbm(u, v, 7.2, 479, 3);
        if (id === 'kepler-186g') {
          rgb = mixRgb([72, 42, 128], [168, 112, 224], bands * 0.65 + swirl * 0.35);
          rgb = mixRgb(rgb, [118, 218, 246], smoothstep(0.62, 0.88, swirl) * 0.42);
        } else {
          rgb = mixRgb([44, 88, 142], [134, 198, 232], bands * 0.68 + swirl * 0.32);
        }
        height = 0.5;
      } else if (id === 'trappist-1c' || id === 'kepler-186c' || id === 'kepler-186e') {
        // Arid amber/ochre super-Earth & super-Venus worlds
        const base = sphereFbm(u, v, 3.6, 503, 4);
        const fine = sphereFbm(u, v, 10.0, 521, 3);
        if (id === 'kepler-186c') {
          const streak = Math.sin((v * 8 + base * 2.4) * Math.PI) * 0.5 + 0.5;
          rgb = mixRgb([186, 134, 48], [244, 212, 126], streak * 0.65 + fine * 0.35);
        } else {
          rgb = mixRgb([118, 56, 32], [214, 132, 74], base * 0.72 + fine * 0.28);
        }
        height = Math.max(0, Math.min(1, 0.48 + base * 0.35));
      } else if (id === 'trappist-1d' || id === 'trappist-1e') {
        // Habitable pelagic ocean worlds with deep emerald/sapphire seas and verdant archipelagos
        const cont = sphereFbm(u, v, 3.1, id === 'trappist-1e' ? 547 : 563, 4);
        const detail = sphereFbm(u, v, 9.6, 577, 3);
        const land = smoothstep(0.51, 0.58, cont);
        const seaRgb = mixRgb([10, 48, 98], [24, 124, 152], detail);
        const landRgb = id === 'trappist-1e'
          ? mixRgb([28, 108, 82], [96, 144, 92], detail)
          : mixRgb([76, 112, 84], [148, 156, 118], detail);
        rgb = mixRgb(seaRgb, landRgb, land);
        rgb = mixRgb(rgb, [238, 246, 252], smoothstep(0.76, 0.94, absLat) * 0.85);
        height = Math.max(0, Math.min(1, 0.38 + land * 0.38 + detail * 0.14));
      } else if (id === 'trappist-1f' || id === 'trappist-1g' || id === 'trappist-1h') {
        // Cryogenic glacier-ocean & nitrogen frost exoplanets
        const base = sphereFbm(u, v, 3.6, 601, 4);
        const cracks = Math.abs(sphereFbm(u, v, 11.2, 617, 3) - 0.5);
        const lead = smoothstep(0.09, 0.02, cracks);
        const iceRgb = id === 'trappist-1g'
          ? mixRgb([104, 124, 186], [218, 226, 248], base)
          : mixRgb([142, 178, 212], [236, 246, 255], base);
        rgb = mixRgb(iceRgb, [36, 68, 124], lead * (id === 'trappist-1h' ? 0.35 : 0.72));
        height = Math.max(0, Math.min(1, 0.5 + base * 0.25 - lead * 0.2));
      } else if (id === 'kepler-186f') {
        // Iconic crimson-flora habitable world: sapphire oceans + rich crimson/burgundy photosynthetic continents + white polar caps
        const cont = sphereFbm(u, v, 3.0, 643, 4);
        const detail = sphereFbm(u, v, 9.4, 659, 3);
        const land = smoothstep(0.49, 0.56, cont);
        const seaRgb = mixRgb([12, 46, 108], [26, 114, 166], detail);
        const floraRgb = mixRgb([118, 28, 48], [192, 62, 74], detail);
        rgb = mixRgb(seaRgb, floraRgb, land);
        rgb = mixRgb(rgb, [242, 246, 252], smoothstep(0.78, 0.94, absLat) * 0.9);
        height = Math.max(0, Math.min(1, 0.38 + land * 0.4 + detail * 0.12));
      }

      data[idx] = Math.round(rgb[0]);
      data[idx + 1] = Math.round(rgb[1]);
      data[idx + 2] = Math.round(rgb[2]);
      data[idx + 3] = 255;

      const bh = Math.round(Math.max(0, Math.min(1, height)) * 255);
      bData[idx] = bh;
      bData[idx + 1] = bh;
      bData[idx + 2] = bh;
      bData[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createCloudTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let py = 0; py < h; py++) {
    const v = py / (h - 1);
    for (let px = 0; px < w; px++) {
      const u = px / w;
      const idx = (py * w + px) * 4;
      const warp = sphereFbm(u, v, 2.2, 301, 3) - 0.5;
      const n = sphereFbm(u + warp * 0.14, v + warp * 0.08, 4.4, 317, 4);
      const alpha = smoothstep(0.48, 0.78, n);
      data[idx] = 248;
      data[idx + 1] = 252;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(alpha * 225);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRingTexture(
  style: 'saturn' | 'uranus' | 'jupiter' | 'neptune',
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = 1024;
  const h = 16;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let px = 0; px < w; px++) {
    const r = px / (w - 1); // 0 = inner edge, 1 = outer edge
    let rgb: [number, number, number] = [232, 212, 174];
    let alpha = 0;

    if (style === 'saturn') {
      const fine =
        0.5 +
        0.22 * Math.sin(r * 165) +
        0.16 * Math.sin(r * 380 + 1.4) +
        0.12 * Math.cos(r * 640);
      // C ring (translucent warm inner), B ring (luminous dense), Cassini Division (sharp dark gap), A ring, Encke Gap, F ring
      const cRing = smoothstep(0.02, 0.11, r) * (1 - smoothstep(0.22, 0.27, r)) * (0.34 + fine * 0.14);
      const bRing = smoothstep(0.24, 0.29, r) * (1 - smoothstep(0.565, 0.605, r)) * (0.86 + fine * 0.22);
      const aRing = smoothstep(0.665, 0.70, r) * (1 - smoothstep(0.925, 0.965, r)) * (0.68 + fine * 0.24);
      const encke = 1 - 0.92 * Math.exp(-Math.pow((r - 0.855) / 0.009, 2));
      const keeler = 1 - 0.75 * Math.exp(-Math.pow((r - 0.945) / 0.005, 2));
      const fRing = Math.exp(-Math.pow((r - 0.985) / 0.006, 2)) * 0.65;
      alpha = Math.min(1, (cRing + bRing + aRing * encke * keeler + fRing) * 0.96);

      const warmInner = mixRgb([164, 138, 108], [218, 194, 154], fine);
      const ivoryBright = mixRgb([214, 188, 146], [252, 240, 212], Math.min(1, fine * 0.75 + 0.25));
      const outerIce = mixRgb([196, 178, 148], [238, 224, 196], fine);
      if (r < 0.25) rgb = warmInner;
      else if (r < 0.63) rgb = ivoryBright;
      else rgb = outerIce;
    } else if (style === 'uranus') {
      // Crisp icy aquamarine/silver multi-ringlet bands (6/5/4, Alpha, Beta, Eta, Gamma, Delta, bright Epsilon)
      const innerDust = smoothstep(0.04, 0.12, r) * (1 - smoothstep(0.88, 0.96, r)) * 0.12;
      const r654 = Math.exp(-Math.pow((r - 0.14) / 0.014, 2)) * 0.42;
      const rAlpha = Math.exp(-Math.pow((r - 0.28) / 0.016, 2)) * 0.56;
      const rBeta = Math.exp(-Math.pow((r - 0.39) / 0.014, 2)) * 0.52;
      const rEta = Math.exp(-Math.pow((r - 0.51) / 0.022, 2)) * 0.48;
      const rGamma = Math.exp(-Math.pow((r - 0.63) / 0.013, 2)) * 0.62;
      const rDelta = Math.exp(-Math.pow((r - 0.74) / 0.015, 2)) * 0.66;
      const rEpsilon = Math.exp(-Math.pow((r - 0.89) / 0.028, 2)) * 0.92;
      const fine = 0.5 + 0.5 * Math.sin(r * 240);
      alpha = Math.min(0.95, innerDust + r654 + rAlpha + rBeta + rEta + rGamma + rDelta + rEpsilon);
      rgb = mixRgb([138, 214, 232], [218, 248, 255], Math.min(1, rEpsilon * 0.7 + fine * 0.3));
    } else if (style === 'jupiter') {
      // Subtle warm dusty Halo, Main, and Gossamer rings
      const halo = smoothstep(0.02, 0.18, r) * (1 - smoothstep(0.32, 0.48, r)) * 0.18;
      const main = Math.exp(-Math.pow((r - 0.58) / 0.065, 2)) * 0.34;
      const gossamer = smoothstep(0.62, 0.74, r) * (1 - smoothstep(0.86, 0.98, r)) * 0.16;
      const fine = 0.5 + 0.5 * Math.sin(r * 110);
      alpha = Math.min(0.45, halo + main + gossamer);
      rgb = mixRgb([196, 152, 114], [234, 198, 158], fine * 0.6 + main);
    } else {
      // Neptune: delicate sapphire-white Galle, Le Verrier, Lassell, and Adams rings
      const galle = smoothstep(0.06, 0.14, r) * (1 - smoothstep(0.24, 0.34, r)) * 0.22;
      const leVerrier = Math.exp(-Math.pow((r - 0.48) / 0.018, 2)) * 0.48;
      const lassell = smoothstep(0.50, 0.58, r) * (1 - smoothstep(0.68, 0.78, r)) * 0.18;
      const adams = Math.exp(-Math.pow((r - 0.88) / 0.02, 2)) * 0.62;
      alpha = Math.min(0.75, galle + leVerrier + lassell + adams);
      rgb = mixRgb([118, 172, 246], [210, 234, 255], Math.min(1, adams * 0.8 + leVerrier * 0.5));
    }

    for (let py = 0; py < h; py++) {
      const idx = (py * w + px) * 4;
      data[idx] = Math.round(rgb[0]);
      data[idx + 1] = Math.round(rgb[1]);
      data[idx + 2] = Math.round(rgb[2]);
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,244,218,0.68)');
  grad.addColorStop(0.62, 'rgba(255,180,92,0.18)');
  grad.addColorStop(1, 'rgba(255,140,40,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
