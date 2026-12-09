import * as THREE from 'three';
import type { StarSystemId } from './starSystems';

export type ConstellationRegion = 'north' | 'zodiac' | 'south';

export interface ConstellationStar {
  name: string;
  /** Right Ascension in hours (0..24) */
  raHours: number;
  /** Declination in degrees (-90..+90) */
  decDeg: number;
  /** Apparent visual magnitude (lower = brighter) */
  mag: number;
  /** Spectral color hex */
  color: string;
}

export interface ConstellationData {
  id: string;
  name: string;
  meaning: string;
  region: ConstellationRegion;
  brightestStar: string;
  distanceLy: string;
  summary: string;
  /** Optional playable 3D star system located inside this constellation */
  visitableSystemId?: StarSystemId;
  visitableSystemName?: string;
  stars: ConstellationStar[];
  /** Index pairs into `stars` defining the constellation asterism lines */
  edges: [number, number][];
}

/**
 * Converts celestial coordinates (Right Ascension in hours, Declination in degrees)
 * into a 3D unit-sphere or scaled Cartesian point on the surrounding sky dome.
 */
export function raDecToCartesian(
  raHours: number,
  decDeg: number,
  radius: number,
  out = new THREE.Vector3(),
): THREE.Vector3 {
  const raRad = (raHours / 24) * Math.PI * 2;
  const decRad = THREE.MathUtils.degToRad(decDeg);
  const cosDec = Math.cos(decRad);
  out.set(
    radius * cosDec * Math.cos(raRad),
    radius * Math.sin(decRad),
    -radius * cosDec * Math.sin(raRad),
  );
  return out;
}

/**
 * Computes the average celestial centroid vector of a constellation on a sphere of given radius.
 */
export function getConstellationCentroid(
  constellation: ConstellationData,
  radius: number,
  out = new THREE.Vector3(),
): THREE.Vector3 {
  out.set(0, 0, 0);
  const tmp = new THREE.Vector3();
  for (const s of constellation.stars) {
    raDecToCartesian(s.raHours, s.decDeg, 1, tmp);
    out.add(tmp);
  }
  if (out.lengthSq() > 1e-6) {
    out.normalize().multiplyScalar(radius);
  } else {
    out.set(0, 0, -radius);
  }
  return out;
}

/**
 * Complete 360-degree celestial sphere catalog of 28 major Northern, Zodiac, and Southern
 * constellations with authentic J2000 Right Ascension / Declination coordinates, spectral colors,
 * and visitable interstellar star-system links.
 */
export const CONSTELLATIONS: ConstellationData[] = [
  // ===================== ICONIC EQUATORIAL & SOUTHERN =====================
  {
    id: 'orion',
    name: 'Orion',
    meaning: 'The Hunter',
    region: 'south',
    brightestStar: 'Rigel / Betelgeuse',
    distanceLy: '548 ly',
    summary:
      'Anchored by the crimson supergiant Betelgeuse and blazing blue-white Rigel, straddling the celestial equator around the famous three-star Belt.',
    visitableSystemId: 'betelgeuse',
    visitableSystemName: 'Betelgeuse System',
    stars: [
      { name: 'Betelgeuse', raHours: 5.92, decDeg: 7.4, mag: 0.42, color: '#ff7b4a' },
      { name: 'Bellatrix', raHours: 5.42, decDeg: 6.35, mag: 1.64, color: '#a8cbff' },
      { name: 'Meissa', raHours: 5.59, decDeg: 9.93, mag: 3.39, color: '#a2c2ff' },
      { name: 'Alnitak', raHours: 5.68, decDeg: -1.94, mag: 1.77, color: '#9ec5ff' },
      { name: 'Alnilam', raHours: 5.6, decDeg: -1.2, mag: 1.69, color: '#a6ccff' },
      { name: 'Mintaka', raHours: 5.53, decDeg: -0.3, mag: 2.23, color: '#9ec5ff' },
      { name: 'Saiph', raHours: 5.8, decDeg: -9.67, mag: 2.09, color: '#b4d2ff' },
      { name: 'Rigel', raHours: 5.24, decDeg: -8.2, mag: 0.13, color: '#9bc4ff' },
    ],
    edges: [
      [0, 2], [2, 1], [0, 3], [1, 5], [3, 4], [4, 5], [3, 6], [5, 7], [6, 7], [0, 1],
    ],
  },
  {
    id: 'canis-major',
    name: 'Canis Major',
    meaning: 'The Great Dog',
    region: 'south',
    brightestStar: 'Sirius',
    distanceLy: '8.60 ly',
    summary:
      'Home to Sirius—the brightest star in Earth’s night sky—a dazzling A-type blue-white binary just 8.6 light-years from Sol.',
    visitableSystemId: 'sirius',
    visitableSystemName: 'Sirius System',
    stars: [
      { name: 'Sirius', raHours: 6.75, decDeg: -16.72, mag: -1.46, color: '#cce6ff' },
      { name: 'Mirzam', raHours: 6.38, decDeg: -17.96, mag: 1.98, color: '#a4c8ff' },
      { name: 'Muliphein', raHours: 7.06, decDeg: -15.63, mag: 4.11, color: '#b4d2ff' },
      { name: 'Wezen', raHours: 7.14, decDeg: -26.39, mag: 1.83, color: '#fff2cc' },
      { name: 'Adhara', raHours: 6.98, decDeg: -28.97, mag: 1.5, color: '#a2c6ff' },
      { name: 'Aludra', raHours: 7.4, decDeg: -29.3, mag: 2.45, color: '#b0d0ff' },
      { name: 'Furud', raHours: 6.34, decDeg: -30.06, mag: 3.02, color: '#b8d4ff' },
    ],
    edges: [
      [1, 0], [0, 2], [0, 3], [3, 4], [3, 5], [4, 6],
    ],
  },
  {
    id: 'centaurus',
    name: 'Centaurus',
    meaning: 'The Centaur',
    region: 'south',
    brightestStar: 'Alpha / Proxima Centauri',
    distanceLy: '4.24 ly',
    summary:
      'Southern sky giant containing Alpha and Proxima Centauri, the closest neighboring star system to our Sun.',
    visitableSystemId: 'proxima',
    visitableSystemName: 'Proxima Centauri',
    stars: [
      { name: 'Alpha Centauri', raHours: 14.66, decDeg: -60.83, mag: -0.27, color: '#ffe8b6' },
      { name: 'Hadar', raHours: 14.06, decDeg: -60.37, mag: 0.61, color: '#9ec5ff' },
      { name: 'Menkent', raHours: 14.11, decDeg: -36.37, mag: 2.06, color: '#ffd08a' },
      { name: 'Muhlifain', raHours: 12.69, decDeg: -48.96, mag: 2.17, color: '#e6f0ff' },
      { name: 'Epsilon Cen', raHours: 13.66, decDeg: -53.47, mag: 2.3, color: '#a8ccff' },
      { name: 'Zeta Cen', raHours: 13.92, decDeg: -47.29, mag: 2.55, color: '#a8ccff' },
      { name: 'Iota Cen', raHours: 13.34, decDeg: -36.71, mag: 2.75, color: '#e6f2ff' },
    ],
    edges: [
      [0, 1], [1, 4], [4, 5], [5, 2], [2, 6], [6, 3], [3, 4],
    ],
  },
  {
    id: 'crux',
    name: 'Crux',
    meaning: 'The Southern Cross',
    region: 'south',
    brightestStar: 'Acrux',
    distanceLy: '321 ly',
    summary:
      'The iconic celestial compass of the southern hemisphere, pointing directly toward the South Celestial Pole alongside the Coalsack Nebula.',
    stars: [
      { name: 'Acrux', raHours: 12.44, decDeg: -63.1, mag: 0.76, color: '#9ac4ff' },
      { name: 'Gacrux', raHours: 12.52, decDeg: -57.11, mag: 1.64, color: '#ff9666' },
      { name: 'Mimosa', raHours: 12.8, decDeg: -59.69, mag: 1.25, color: '#a2c9ff' },
      { name: 'Imai', raHours: 12.25, decDeg: -58.75, mag: 2.79, color: '#a8ceff' },
    ],
    edges: [
      [0, 1], [2, 3],
    ],
  },
  {
    id: 'carina',
    name: 'Carina',
    meaning: 'The Keel',
    region: 'south',
    brightestStar: 'Canopus',
    distanceLy: '310 ly',
    summary:
      'Features Canopus—the second-brightest star in the sky—and the luminous Eta Carinae star-forming region.',
    stars: [
      { name: 'Canopus', raHours: 6.4, decDeg: -52.7, mag: -0.74, color: '#fff5e0' },
      { name: 'Miaplacidus', raHours: 9.22, decDeg: -69.72, mag: 1.67, color: '#dbeaff' },
      { name: 'Avior', raHours: 8.38, decDeg: -59.51, mag: 1.86, color: '#ffc27a' },
      { name: 'Aspidiske', raHours: 9.28, decDeg: -59.28, mag: 2.21, color: '#fff3d6' },
      { name: 'Theta Car', raHours: 10.72, decDeg: -64.39, mag: 2.74, color: '#9cc2ff' },
    ],
    edges: [
      [0, 2], [2, 3], [3, 1], [1, 4],
    ],
  },
  {
    id: 'eridanus',
    name: 'Eridanus',
    meaning: 'The Celestial River',
    region: 'south',
    brightestStar: 'Achernar',
    distanceLy: '139 ly',
    summary:
      'A sweeping river of stars winding from Orion’s foot all the way to the rapidly spinning blue beacon Achernar.',
    stars: [
      { name: 'Cursa', raHours: 5.13, decDeg: -5.09, mag: 2.78, color: '#e8f1ff' },
      { name: 'Zaurak', raHours: 3.97, decDeg: -13.51, mag: 2.97, color: '#ffaa6b' },
      { name: 'Rana', raHours: 3.72, decDeg: -9.76, mag: 3.52, color: '#ffd999' },
      { name: 'Tau4 Eri', raHours: 3.33, decDeg: -21.76, mag: 3.65, color: '#ffa366' },
      { name: 'Acamar', raHours: 2.97, decDeg: -40.3, mag: 2.88, color: '#dbe9ff' },
      { name: 'Achernar', raHours: 1.63, decDeg: -57.24, mag: 0.46, color: '#9fc8ff' },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5],
    ],
  },

  // ===================== NORTHERN & CIRCUMPOLAR =====================
  {
    id: 'ursa-major',
    name: 'Ursa Major',
    meaning: 'The Great Bear',
    region: 'north',
    brightestStar: 'Alioth',
    distanceLy: '82.6 ly',
    summary:
      'Contains the unmistakable Big Dipper asterism whose pointer stars Dubhe and Merak lead directly to Polaris.',
    stars: [
      { name: 'Dubhe', raHours: 11.06, decDeg: 61.75, mag: 1.79, color: '#ffd088' },
      { name: 'Merak', raHours: 11.03, decDeg: 56.38, mag: 2.37, color: '#e4f0ff' },
      { name: 'Phecda', raHours: 11.9, decDeg: 53.69, mag: 2.44, color: '#e4f0ff' },
      { name: 'Megrez', raHours: 12.26, decDeg: 57.03, mag: 3.32, color: '#e8f2ff' },
      { name: 'Alioth', raHours: 12.9, decDeg: 55.96, mag: 1.76, color: '#e6f2ff' },
      { name: 'Mizar', raHours: 13.4, decDeg: 54.93, mag: 2.23, color: '#e4f0ff' },
      { name: 'Alkaid', raHours: 13.79, decDeg: 49.31, mag: 1.85, color: '#a8ccff' },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6],
    ],
  },
  {
    id: 'ursa-minor',
    name: 'Ursa Minor',
    meaning: 'The Little Bear',
    region: 'north',
    brightestStar: 'Polaris',
    distanceLy: '433 ly',
    summary:
      'Crowned by Polaris, the North Star—a Cepheid yellow supergiant marking Earth’s northern rotational axis.',
    stars: [
      { name: 'Polaris', raHours: 2.53, decDeg: 89.26, mag: 1.98, color: '#fff2cc' },
      { name: 'Yildun', raHours: 17.54, decDeg: 86.59, mag: 4.35, color: '#e4f0ff' },
      { name: 'Epsilon UMi', raHours: 16.77, decDeg: 82.04, mag: 4.21, color: '#ffe0a3' },
      { name: 'Zeta UMi', raHours: 15.73, decDeg: 77.79, mag: 4.29, color: '#e8f2ff' },
      { name: 'Kochab', raHours: 14.85, decDeg: 74.16, mag: 2.07, color: '#ffbe70' },
      { name: 'Pherkad', raHours: 15.35, decDeg: 71.83, mag: 3.0, color: '#e0eeff' },
      { name: 'Eta UMi', raHours: 16.29, decDeg: 75.76, mag: 4.95, color: '#fff3d6' },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3],
    ],
  },
  {
    id: 'cassiopeia',
    name: 'Cassiopeia',
    meaning: 'The Queen',
    region: 'north',
    brightestStar: 'Schedar',
    distanceLy: '228 ly',
    summary:
      'A crisp W-shaped circumpolar beacon set directly against the star-rich band of the Milky Way.',
    stars: [
      { name: 'Caph', raHours: 0.15, decDeg: 59.15, mag: 2.28, color: '#fff4da' },
      { name: 'Schedar', raHours: 0.68, decDeg: 56.54, mag: 2.24, color: '#ffc97d' },
      { name: 'Gamma Cas', raHours: 0.95, decDeg: 60.72, mag: 2.15, color: '#a0c6ff' },
      { name: 'Ruchbah', raHours: 1.43, decDeg: 60.24, mag: 2.68, color: '#e4f0ff' },
      { name: 'Segin', raHours: 1.91, decDeg: 63.67, mag: 3.35, color: '#b4d2ff' },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4],
    ],
  },
  {
    id: 'cygnus',
    name: 'Cygnus',
    meaning: 'The Swan',
    region: 'north',
    brightestStar: 'Deneb',
    distanceLy: '582 ly',
    summary:
      'Soars along the galactic plane of the Milky Way, hosting supergiant Deneb and the Kepler-186 habitable-zone system.',
    visitableSystemId: 'kepler-186',
    visitableSystemName: 'Kepler-186',
    stars: [
      { name: 'Deneb', raHours: 20.69, decDeg: 45.28, mag: 1.25, color: '#e4f1ff' },
      { name: 'Sadr', raHours: 20.37, decDeg: 40.26, mag: 2.23, color: '#fff1cc' },
      { name: 'Gienah', raHours: 20.77, decDeg: 33.97, mag: 2.48, color: '#ffd08a' },
      { name: 'Delta Cyg', raHours: 19.75, decDeg: 45.13, mag: 2.86, color: '#c8e0ff' },
      { name: 'Albireo', raHours: 19.51, decDeg: 27.96, mag: 3.05, color: '#ffcb7a' },
      { name: 'Zeta Cyg', raHours: 21.22, decDeg: 30.23, mag: 3.21, color: '#ffd999' },
      { name: 'Iota Cyg', raHours: 19.5, decDeg: 51.73, mag: 3.76, color: '#e6f2ff' },
    ],
    edges: [
      [0, 1], [1, 4], [3, 1], [1, 2], [2, 5], [3, 6],
    ],
  },
  {
    id: 'lyra',
    name: 'Lyra',
    meaning: 'The Harp',
    region: 'north',
    brightestStar: 'Vega',
    distanceLy: '25.0 ly',
    summary:
      'Anchored by Vega—the fifth-brightest star in the sky—a fast-rotating sapphire-white star encircled by a luminous debris disk.',
    visitableSystemId: 'vega',
    visitableSystemName: 'Vega System',
    stars: [
      { name: 'Vega', raHours: 18.62, decDeg: 38.78, mag: 0.03, color: '#cbe4ff' },
      { name: 'Epsilon Lyr', raHours: 18.74, decDeg: 39.67, mag: 4.67, color: '#e4f0ff' },
      { name: 'Zeta Lyr', raHours: 18.75, decDeg: 37.6, mag: 4.34, color: '#e8f2ff' },
      { name: 'Sheliak', raHours: 18.83, decDeg: 33.36, mag: 3.52, color: '#b8d4ff' },
      { name: 'Sulafat', raHours: 18.98, decDeg: 32.69, mag: 3.25, color: '#c0daff' },
      { name: 'Delta2 Lyr', raHours: 18.91, decDeg: 36.9, mag: 4.22, color: '#ff9c6e' },
    ],
    edges: [
      [0, 1], [0, 2], [1, 2], [2, 3], [3, 4], [4, 5], [5, 2],
    ],
  },
  {
    id: 'aquila',
    name: 'Aquila',
    meaning: 'The Eagle',
    region: 'north',
    brightestStar: 'Altair',
    distanceLy: '16.7 ly',
    summary:
      'Completes the Summer Triangle with Vega and Deneb, led by the nearby fast-spinning star Altair.',
    stars: [
      { name: 'Altair', raHours: 19.85, decDeg: 8.87, mag: 0.76, color: '#eaf3ff' },
      { name: 'Tarazed', raHours: 19.77, decDeg: 10.61, mag: 2.72, color: '#ffbe70' },
      { name: 'Alshain', raHours: 19.92, decDeg: 6.41, mag: 3.71, color: '#ffe1a6' },
      { name: 'Deneb Okab', raHours: 19.09, decDeg: 13.86, mag: 2.99, color: '#e4f0ff' },
      { name: 'Theta Aql', raHours: 20.19, decDeg: -0.82, mag: 3.24, color: '#cde2ff' },
      { name: 'Lambda Aql', raHours: 19.1, decDeg: -4.88, mag: 3.43, color: '#c4dcff' },
      { name: 'Delta Aql', raHours: 19.42, decDeg: 3.11, mag: 3.36, color: '#fff4da' },
    ],
    edges: [
      [1, 0], [0, 2], [1, 3], [0, 6], [6, 5], [2, 4], [6, 4],
    ],
  },
  {
    id: 'pegasus',
    name: 'Pegasus',
    meaning: 'The Winged Horse',
    region: 'north',
    brightestStar: 'Enif',
    distanceLy: '690 ly',
    summary:
      'Defined by the vast Great Square of Pegasus, home to 51 Pegasi—the first sun-like star discovered to host an exoplanet.',
    stars: [
      { name: 'Markab', raHours: 23.08, decDeg: 15.21, mag: 2.49, color: '#d8eaff' },
      { name: 'Scheat', raHours: 23.06, decDeg: 28.08, mag: 2.44, color: '#ff9d6b' },
      { name: 'Algenib', raHours: 0.22, decDeg: 15.18, mag: 2.83, color: '#a8ccff' },
      { name: 'Alpheratz', raHours: 0.14, decDeg: 29.09, mag: 2.07, color: '#c4dcff' },
      { name: 'Enif', raHours: 21.74, decDeg: 9.88, mag: 2.38, color: '#ffbe6e' },
      { name: 'Baham', raHours: 22.17, decDeg: 6.2, mag: 3.53, color: '#e6f1ff' },
      { name: 'Homam', raHours: 22.69, decDeg: 10.83, mag: 3.41, color: '#c8e0ff' },
    ],
    edges: [
      [0, 1], [1, 3], [3, 2], [2, 0], [0, 6], [6, 5], [5, 4],
    ],
  },
  {
    id: 'andromeda',
    name: 'Andromeda',
    meaning: 'The Chained Princess',
    region: 'north',
    brightestStar: 'Alpheratz',
    distanceLy: '97 ly',
    summary:
      'Chains outward from the Great Square of Pegasus and frames the giant Andromeda Galaxy (M31) 2.5 million light-years beyond.',
    stars: [
      { name: 'Alpheratz', raHours: 0.14, decDeg: 29.09, mag: 2.07, color: '#c4dcff' },
      { name: 'Delta And', raHours: 0.66, decDeg: 30.86, mag: 3.27, color: '#ffc67c' },
      { name: 'Mirach', raHours: 1.16, decDeg: 35.62, mag: 2.07, color: '#ff9662' },
      { name: 'Almach', raHours: 2.06, decDeg: 42.33, mag: 2.1, color: '#ffbf70' },
      { name: 'Mu And', raHours: 0.95, decDeg: 38.5, mag: 3.86, color: '#e4f0ff' },
      { name: 'Nu And', raHours: 0.83, decDeg: 41.08, mag: 4.53, color: '#b0d0ff' },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [2, 4], [4, 5],
    ],
  },
  {
    id: 'perseus',
    name: 'Perseus',
    meaning: 'The Hero',
    region: 'north',
    brightestStar: 'Mirfak',
    distanceLy: '510 ly',
    summary:
      'Radiant of the annual Perseid meteor shower and home to the famous eclipsing binary star Algol.',
    stars: [
      { name: 'Mirfak', raHours: 3.41, decDeg: 49.86, mag: 1.79, color: '#fff2cc' },
      { name: 'Algol', raHours: 3.14, decDeg: 40.96, mag: 2.12, color: '#c8e0ff' },
      { name: 'Delta Per', raHours: 3.72, decDeg: 47.79, mag: 3.01, color: '#b4d4ff' },
      { name: 'Epsilon Per', raHours: 3.96, decDeg: 40.01, mag: 2.9, color: '#a0c6ff' },
      { name: 'Zeta Per', raHours: 3.9, decDeg: 31.88, mag: 2.84, color: '#a8ccff' },
      { name: 'Gamma Per', raHours: 3.08, decDeg: 53.51, mag: 2.91, color: '#ffe5a8' },
      { name: 'Eta Per', raHours: 2.84, decDeg: 55.9, mag: 3.77, color: '#ffb86b' },
    ],
    edges: [
      [6, 5], [5, 0], [0, 1], [0, 2], [2, 3], [3, 4],
    ],
  },
  {
    id: 'auriga',
    name: 'Auriga',
    meaning: 'The Charioteer',
    region: 'north',
    brightestStar: 'Capella',
    distanceLy: '42.9 ly',
    summary:
      'A luminous pentagon bordering the winter Milky Way, anchored by the golden quadruple star system Capella.',
    stars: [
      { name: 'Capella', raHours: 5.28, decDeg: 46.0, mag: 0.08, color: '#ffe59e' },
      { name: 'Menkalinan', raHours: 5.99, decDeg: 44.95, mag: 1.9, color: '#e2efff' },
      { name: 'Theta Aur', raHours: 5.99, decDeg: 37.21, mag: 2.65, color: '#d8eaff' },
      { name: 'Elnath', raHours: 5.44, decDeg: 28.61, mag: 1.65, color: '#bdd8ff' },
      { name: 'Hassaleh', raHours: 4.95, decDeg: 33.17, mag: 2.69, color: '#ffbd6e' },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 0],
    ],
  },
  {
    id: 'draco',
    name: 'Draco',
    meaning: 'The Dragon',
    region: 'north',
    brightestStar: 'Eltanin',
    distanceLy: '154 ly',
    summary:
      'Winds between Ursa Major and Ursa Minor around the north ecliptic pole, including Thuban—Earth’s pole star 4,700 years ago.',
    stars: [
      { name: 'Eltanin', raHours: 17.94, decDeg: 51.49, mag: 2.24, color: '#ffae66' },
      { name: 'Rastaban', raHours: 17.51, decDeg: 52.3, mag: 2.79, color: '#ffda99' },
      { name: 'Kuma', raHours: 17.54, decDeg: 55.18, mag: 4.87, color: '#e8f2ff' },
      { name: 'Grumium', raHours: 17.89, decDeg: 56.87, mag: 3.73, color: '#ffc97d' },
      { name: 'Altais', raHours: 19.21, decDeg: 67.66, mag: 3.07, color: '#ffe0a3' },
      { name: 'Athebyne', raHours: 16.4, decDeg: 61.51, mag: 2.73, color: '#ffe2a6' },
      { name: 'Thuban', raHours: 14.07, decDeg: 64.38, mag: 3.67, color: '#e2efff' },
      { name: 'Giausar', raHours: 11.52, decDeg: 69.33, mag: 3.82, color: '#ff9e6b' },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6], [6, 7],
    ],
  },
  {
    id: 'bootes',
    name: 'Boötes',
    meaning: 'The Herdsman',
    region: 'north',
    brightestStar: 'Arcturus',
    distanceLy: '36.7 ly',
    summary:
      'Led by the blazing orange giant Arcturus—the brightest star of the northern celestial hemisphere.',
    stars: [
      { name: 'Arcturus', raHours: 14.26, decDeg: 19.18, mag: -0.05, color: '#ffb86b' },
      { name: 'Izar', raHours: 14.75, decDeg: 27.07, mag: 2.35, color: '#ffcf86' },
      { name: 'Seginus', raHours: 14.53, decDeg: 38.31, mag: 3.04, color: '#e8f2ff' },
      { name: 'Nekkar', raHours: 15.03, decDeg: 40.39, mag: 3.49, color: '#ffe0a3' },
      { name: 'Delta Boo', raHours: 15.26, decDeg: 33.31, mag: 3.46, color: '#ffe0a3' },
      { name: 'Muphrid', raHours: 13.91, decDeg: 18.4, mag: 2.68, color: '#ffebb8' },
      { name: 'Rho Boo', raHours: 14.53, decDeg: 30.37, mag: 3.57, color: '#ffc278' },
    ],
    edges: [
      [0, 5], [0, 1], [1, 4], [4, 3], [3, 2], [2, 6], [6, 0],
    ],
  },

  // ===================== ALL 12 ZODIAC CONSTELLATIONS =====================
  {
    id: 'aries',
    name: 'Aries',
    meaning: 'The Ram',
    region: 'zodiac',
    brightestStar: 'Hamal',
    distanceLy: '65.8 ly',
    summary:
      'Compact zodiac constellation led by the golden-orange giant Hamal, historically marking the vernal equinox.',
    stars: [
      { name: 'Hamal', raHours: 2.12, decDeg: 23.46, mag: 2.01, color: '#ffc278' },
      { name: 'Sheratan', raHours: 1.91, decDeg: 20.81, mag: 2.64, color: '#e6f1ff' },
      { name: 'Mesarthim', raHours: 1.89, decDeg: 19.29, mag: 3.88, color: '#dbeaff' },
      { name: '41 Ari', raHours: 2.83, decDeg: 27.26, mag: 3.61, color: '#bdd8ff' },
    ],
    edges: [
      [2, 1], [1, 0], [0, 3],
    ],
  },
  {
    id: 'taurus',
    name: 'Taurus',
    meaning: 'The Bull',
    region: 'zodiac',
    brightestStar: 'Aldebaran',
    distanceLy: '65.3 ly',
    summary:
      'Framed by the fiery orange eye Aldebaran, the V-shaped Hyades cluster, and the blue jewel box of the Pleiades.',
    stars: [
      { name: 'Aldebaran', raHours: 4.6, decDeg: 16.51, mag: 0.87, color: '#ffa25b' },
      { name: 'Elnath', raHours: 5.44, decDeg: 28.61, mag: 1.65, color: '#bdd8ff' },
      { name: 'Tianguan', raHours: 5.63, decDeg: 21.14, mag: 2.97, color: '#a8ccff' },
      { name: 'Ain', raHours: 4.48, decDeg: 19.18, mag: 3.53, color: '#ffd088' },
      { name: 'Hyadum I', raHours: 4.33, decDeg: 15.63, mag: 3.65, color: '#ffd592' },
      { name: 'Alcyone (Pleiades)', raHours: 3.79, decDeg: 24.11, mag: 2.87, color: '#9ec8ff' },
    ],
    edges: [
      [1, 3], [3, 4], [4, 0], [0, 2], [3, 5],
    ],
  },
  {
    id: 'gemini',
    name: 'Gemini',
    meaning: 'The Twins',
    region: 'zodiac',
    brightestStar: 'Pollux & Castor',
    distanceLy: '33.8 ly',
    summary:
      'Headed by golden Pollux and the six-star system Castor, straddling the northern ecliptic above Orion.',
    stars: [
      { name: 'Castor', raHours: 7.58, decDeg: 31.89, mag: 1.58, color: '#e2efff' },
      { name: 'Pollux', raHours: 7.76, decDeg: 28.03, mag: 1.16, color: '#ffc97d' },
      { name: 'Alhena', raHours: 6.63, decDeg: 16.4, mag: 1.93, color: '#e8f2ff' },
      { name: 'Wasat', raHours: 7.34, decDeg: 21.98, mag: 3.53, color: '#fff2cc' },
      { name: 'Mebsuta', raHours: 6.73, decDeg: 25.13, mag: 3.06, color: '#ffda94' },
      { name: 'Tejat', raHours: 6.38, decDeg: 22.51, mag: 2.87, color: '#ff9662' },
      { name: 'Mekbuda', raHours: 7.07, decDeg: 20.57, mag: 4.01, color: '#ffe5a8' },
    ],
    edges: [
      [0, 1], [0, 4], [4, 5], [1, 3], [3, 6], [6, 2],
    ],
  },
  {
    id: 'cancer',
    name: 'Cancer',
    meaning: 'The Crab',
    region: 'zodiac',
    brightestStar: 'Altarf',
    distanceLy: '290 ly',
    summary:
      'Set between Gemini and Leo, cradling the shimmering Beehive Open Star Cluster (M44).',
    stars: [
      { name: 'Iota Cnc', raHours: 8.78, decDeg: 28.76, mag: 4.03, color: '#ffda96' },
      { name: 'Asellus Borealis', raHours: 8.72, decDeg: 21.47, mag: 4.66, color: '#e6f1ff' },
      { name: 'Asellus Australis', raHours: 8.74, decDeg: 18.15, mag: 3.94, color: '#ffd088' },
      { name: 'Acubens', raHours: 8.97, decDeg: 11.86, mag: 4.26, color: '#e8f2ff' },
      { name: 'Altarf', raHours: 8.28, decDeg: 9.19, mag: 3.53, color: '#ffae66' },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [2, 4],
    ],
  },
  {
    id: 'leo',
    name: 'Leo',
    meaning: 'The Lion',
    region: 'zodiac',
    brightestStar: 'Regulus',
    distanceLy: '79.3 ly',
    summary:
      'Recognizable by its curved Sickle mane and blazing blue-white heart Regulus, stretching eastward to Denebola.',
    stars: [
      { name: 'Regulus', raHours: 10.14, decDeg: 11.97, mag: 1.36, color: '#b4d6ff' },
      { name: 'Eta Leo', raHours: 10.12, decDeg: 16.76, mag: 3.48, color: '#e6f2ff' },
      { name: 'Algieba', raHours: 10.33, decDeg: 19.84, mag: 2.01, color: '#ffcb7a' },
      { name: 'Adhafera', raHours: 10.28, decDeg: 23.42, mag: 3.44, color: '#fff2cc' },
      { name: 'Ras Elased', raHours: 9.76, decDeg: 23.77, mag: 2.97, color: '#ffda94' },
      { name: 'Zosma', raHours: 11.24, decDeg: 20.52, mag: 2.56, color: '#e8f2ff' },
      { name: 'Chertan', raHours: 11.24, decDeg: 15.43, mag: 3.33, color: '#e6f2ff' },
      { name: 'Denebola', raHours: 11.82, decDeg: 14.57, mag: 2.14, color: '#e2efff' },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 7], [7, 6], [6, 0], [5, 6],
    ],
  },
  {
    id: 'virgo',
    name: 'Virgo',
    meaning: 'The Maiden',
    region: 'zodiac',
    brightestStar: 'Spica',
    distanceLy: '250 ly',
    summary:
      'Second-largest constellation in the sky, anchored by the dazzling blue binary Spica and framing the Virgo Galaxy Supercluster.',
    stars: [
      { name: 'Spica', raHours: 13.42, decDeg: -11.16, mag: 0.98, color: '#9ec8ff' },
      { name: 'Porrima', raHours: 12.69, decDeg: -1.45, mag: 2.74, color: '#fff4d8' },
      { name: 'Auva', raHours: 12.93, decDeg: 3.4, mag: 3.39, color: '#ff9c6e' },
      { name: 'Vindemiatrix', raHours: 13.04, decDeg: 10.96, mag: 2.85, color: '#ffe0a0' },
      { name: 'Heze', raHours: 13.58, decDeg: -0.6, mag: 3.38, color: '#e6f2ff' },
      { name: 'Zavijava', raHours: 11.84, decDeg: 1.76, mag: 3.59, color: '#fff3d4' },
      { name: 'Zaniah', raHours: 12.33, decDeg: -0.67, mag: 3.89, color: '#e6f2ff' },
    ],
    edges: [
      [5, 6], [6, 1], [1, 2], [2, 3], [2, 4], [4, 0], [1, 0],
    ],
  },
  {
    id: 'libra',
    name: 'Libra',
    meaning: 'The Scales',
    region: 'zodiac',
    brightestStar: 'Zubeneschamali',
    distanceLy: '185 ly',
    summary:
      'Balanced between Virgo and Scorpius, featuring the emerald-tinted blue-white star Zubeneschamali.',
    stars: [
      { name: 'Zubeneschamali', raHours: 15.28, decDeg: -9.38, mag: 2.61, color: '#b4e0ff' },
      { name: 'Zubenelgenubi', raHours: 14.85, decDeg: -16.04, mag: 2.75, color: '#e4f0ff' },
      { name: 'Zubenelhakrabi', raHours: 15.59, decDeg: -14.79, mag: 3.91, color: '#ffd592' },
      { name: 'Brachium', raHours: 15.07, decDeg: -25.28, mag: 3.25, color: '#ff9662' },
    ],
    edges: [
      [0, 1], [0, 2], [1, 2], [1, 3],
    ],
  },
  {
    id: 'scorpius',
    name: 'Scorpius',
    meaning: 'The Scorpion',
    region: 'zodiac',
    brightestStar: 'Antares',
    distanceLy: '550 ly',
    summary:
      'Sweeps dramatically across the dense galactic core, burning with the colossal crimson supergiant Antares at its heart.',
    visitableSystemId: 'antares',
    visitableSystemName: 'Antares System',
    stars: [
      { name: 'Graffias', raHours: 16.09, decDeg: -19.8, mag: 2.56, color: '#a2c6ff' },
      { name: 'Dschubba', raHours: 16.01, decDeg: -22.62, mag: 2.29, color: '#9ec5ff' },
      { name: 'Fang', raHours: 15.98, decDeg: -26.11, mag: 2.89, color: '#a8ccff' },
      { name: 'Antares', raHours: 16.49, decDeg: -26.43, mag: 1.06, color: '#ff6d42' },
      { name: 'Larawag', raHours: 16.84, decDeg: -34.29, mag: 2.29, color: '#ffbe70' },
      { name: 'Sargas', raHours: 17.62, decDeg: -43.0, mag: 1.86, color: '#fff0c4' },
      { name: 'Shaula', raHours: 17.56, decDeg: -37.1, mag: 1.62, color: '#a4cbff' },
      { name: 'Lesath', raHours: 17.51, decDeg: -37.29, mag: 2.7, color: '#a4cbff' },
    ],
    edges: [
      [0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7],
    ],
  },
  {
    id: 'sagittarius',
    name: 'Sagittarius',
    meaning: 'The Archer',
    region: 'zodiac',
    brightestStar: 'Kaus Australis',
    distanceLy: '143 ly',
    summary:
      'Points straight toward Sagittarius A*—the supermassive black hole at the heart of the Milky Way Galaxy.',
    stars: [
      { name: 'Kaus Australis', raHours: 18.4, decDeg: -34.38, mag: 1.79, color: '#c4deff' },
      { name: 'Nunki', raHours: 18.92, decDeg: -26.3, mag: 2.05, color: '#a8ceff' },
      { name: 'Ascella', raHours: 19.04, decDeg: -29.88, mag: 2.6, color: '#e4f0ff' },
      { name: 'Kaus Media', raHours: 18.35, decDeg: -29.83, mag: 2.72, color: '#ffc278' },
      { name: 'Kaus Borealis', raHours: 18.47, decDeg: -25.42, mag: 2.82, color: '#ffc87d' },
      { name: 'Alnasl', raHours: 18.1, decDeg: -30.42, mag: 2.98, color: '#ffd088' },
      { name: 'Phi Sgr', raHours: 18.76, decDeg: -27.0, mag: 3.17, color: '#c0daff' },
      { name: 'Tau Sgr', raHours: 19.12, decDeg: -27.67, mag: 3.32, color: '#ffc97d' },
    ],
    edges: [
      [5, 3], [3, 4], [4, 6], [6, 1], [1, 7], [7, 2], [2, 0], [0, 5], [0, 3], [6, 2],
    ],
  },
  {
    id: 'capricornus',
    name: 'Capricornus',
    meaning: 'The Sea-Goat',
    region: 'zodiac',
    brightestStar: 'Deneb Algedi',
    distanceLy: '38.7 ly',
    summary:
      'A sleek triangular zodiac asterism sweeping across the southern autumn sky beneath Aquila.',
    stars: [
      { name: 'Algedi', raHours: 20.3, decDeg: -12.51, mag: 3.58, color: '#ffe0a0' },
      { name: 'Dabih', raHours: 20.35, decDeg: -14.78, mag: 3.05, color: '#ffd994' },
      { name: 'Omega Cap', raHours: 20.86, decDeg: -26.92, mag: 4.12, color: '#ff9d6b' },
      { name: 'Zeta Cap', raHours: 21.44, decDeg: -22.41, mag: 3.77, color: '#ffe0a3' },
      { name: 'Nashira', raHours: 21.67, decDeg: -16.66, mag: 3.69, color: '#e8f2ff' },
      { name: 'Deneb Algedi', raHours: 21.78, decDeg: -16.13, mag: 2.85, color: '#e8f2ff' },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
    ],
  },
  {
    id: 'aquarius',
    name: 'Aquarius',
    meaning: 'The Water-Bearer',
    region: 'zodiac',
    brightestStar: 'Sadalsuud',
    distanceLy: '40.7 ly',
    summary:
      'Expansive equatorial zodiac constellation hosting the seven-planet habitable TRAPPIST-1 system and the Helix Nebula.',
    visitableSystemId: 'trappist-1',
    visitableSystemName: 'TRAPPIST-1',
    stars: [
      { name: 'Sadalmelik', raHours: 22.1, decDeg: -0.32, mag: 2.95, color: '#ffe2a6' },
      { name: 'Sadalsuud', raHours: 21.53, decDeg: -5.57, mag: 2.9, color: '#ffe2a6' },
      { name: 'Sadachbia', raHours: 22.36, decDeg: -1.39, mag: 3.86, color: '#e4f0ff' },
      { name: 'Zeta Aqr', raHours: 22.48, decDeg: -0.02, mag: 3.65, color: '#fff3d6' },
      { name: 'Skat', raHours: 22.91, decDeg: -15.82, mag: 3.27, color: '#e6f2ff' },
      { name: 'Ancha', raHours: 22.28, decDeg: -7.78, mag: 4.17, color: '#ffe0a3' },
      { name: 'Albali', raHours: 20.8, decDeg: -9.5, mag: 3.78, color: '#e2efff' },
    ],
    edges: [
      [6, 1], [1, 0], [0, 2], [2, 3], [0, 5], [5, 4],
    ],
  },
  {
    id: 'pisces',
    name: 'Pisces',
    meaning: 'The Fishes',
    region: 'zodiac',
    brightestStar: 'Kullat Nunu',
    distanceLy: '294 ly',
    summary:
      'A graceful V-shaped pair of star ribbons converging at the luminous binary node Alrescha south of Pegasus.',
    stars: [
      { name: 'Alrescha', raHours: 2.03, decDeg: 2.76, mag: 3.82, color: '#e4f0ff' },
      { name: 'Kullat Nunu', raHours: 1.52, decDeg: 15.35, mag: 3.62, color: '#ffe0a3' },
      { name: 'Torcular', raHours: 1.76, decDeg: 9.16, mag: 4.26, color: '#ffd994' },
      { name: 'Gamma Psc', raHours: 23.29, decDeg: 3.28, mag: 3.7, color: '#ffe0a3' },
      { name: 'Omega Psc', raHours: 23.99, decDeg: 6.86, mag: 4.03, color: '#fff4da' },
      { name: 'Iota Psc', raHours: 23.67, decDeg: 5.63, mag: 4.13, color: '#fff3d4' },
      { name: 'Tau Psc', raHours: 1.19, decDeg: 30.09, mag: 4.51, color: '#ffd088' },
    ],
    edges: [
      [3, 5], [5, 4], [4, 0], [0, 2], [2, 1], [1, 6],
    ],
  },
];

export function getConstellationById(id: string): ConstellationData | undefined {
  return CONSTELLATIONS.find((c) => c.id === id);
}
