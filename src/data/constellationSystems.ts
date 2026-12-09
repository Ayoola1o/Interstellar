import * as THREE from 'three';
import { CONSTELLATIONS, ConstellationData, ConstellationRegion, ConstellationStar } from './constellations';
import type { MoonData, PlanetData, SurfaceBiome } from './solarSystem';
import type { StarSpectralPalette, StarSystemDefinition } from './starSystems';
import type { WorldEnvironmentProfile } from './upgrades';

export interface ConstellationStarCatalogEntry {
  /** Playable system ID (maps to flagship ID if handcrafted, otherwise `star:<constellation>:<slug>`) */
  systemId: string;
  starName: string;
  constellationId: string;
  constellationName: string;
  region: ConstellationRegion;
  raHours: number;
  decDeg: number;
  mag: number;
  color: string;
  distanceLyNumeric: number;
  distanceLy: string;
  spectralType: string;
  habitableWorldsCount: number;
  planetCount: number;
  isFlagship: boolean;
}

/** Exact flagship star-name mapping so iconic stars resolve to their handcrafted flagship systems */
const FLAGSHIP_STAR_MAP: Record<string, string> = {
  'orion:betelgeuse': 'betelgeuse',
  'canis-major:sirius': 'sirius',
  'centaurus:alpha-centauri': 'proxima',
  'lyra:vega': 'vega',
  'scorpius:antares': 'antares',
};

/** Authentic distances (light-years) for famous bright constellation stars */
const KNOWN_STAR_DISTANCES_LY: Record<string, number> = {
  rigel: 863,
  bellatrix: 250,
  alnitak: 736,
  alnilam: 1340,
  mintaka: 690,
  saiph: 650,
  sirius: 8.6,
  mirzam: 499,
  adhara: 431,
  wezen: 1600,
  'alpha-centauri': 4.24,
  hadar: 392,
  menkent: 59,
  acrux: 321,
  gacrux: 89,
  mimosa: 280,
  canopus: 310,
  miaplacidus: 113,
  achernar: 139,
  dubhe: 123,
  merak: 79.7,
  phecda: 83.2,
  megrez: 80.5,
  alioth: 82.6,
  mizar: 82.9,
  alkaid: 103.9,
  polaris: 433,
  kochab: 130.9,
  caph: 54.7,
  schedar: 228,
  ruchbah: 99.4,
  deneb: 1410,
  sadr: 1520,
  gienah: 72.7,
  albireo: 430,
  vega: 25.0,
  sheliak: 960,
  sulafat: 620,
  altair: 16.7,
  tarazed: 395,
  alshain: 44.7,
  markab: 133,
  scheat: 196,
  algenib: 390,
  alpheratz: 97,
  enif: 690,
  mirach: 197,
  almach: 355,
  mirfak: 510,
  algol: 90,
  capella: 42.9,
  menkalinan: 81.1,
  elnath: 134,
  eltanin: 154,
  rastaban: 380,
  thuban: 303,
  arcturus: 36.7,
  izar: 203,
  muphrid: 37.2,
  hamal: 65.8,
  sheratan: 59.6,
  aldebaran: 65.3,
  'alcyone-pleiades': 444,
  castor: 50.9,
  pollux: 33.8,
  alhena: 109,
  altarf: 290,
  regulus: 79.3,
  algieba: 130,
  denebola: 35.9,
  zosma: 58.4,
  spica: 250,
  porrima: 38.1,
  vindemiatrix: 109,
  zubeneschamali: 185,
  zubenelgenubi: 75.8,
  antares: 550,
  shaula: 570,
  sargas: 272,
  dschubba: 444,
  'kaus-australis': 143,
  nunki: 228,
  ascella: 89.1,
  'deneb-algedi': 38.7,
  dabih: 328,
  sadalsuud: 540,
  sadalmelik: 520,
  skat: 160,
  alrescha: 139,
  'kullat-nunu': 294,
};

function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Deterministic fast string hash -> unsigned 32-bit seed */
function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic Mulberry32 PRNG */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function classifySpectralFromHex(hex: string, mag: number): {
  spectralType: string;
  tempK: number;
  starRadius: number;
  palette: StarSpectralPalette;
} {
  const c = new THREE.Color(hex);
  const r = c.r;
  const g = c.g;
  const b = c.b;
  const isGiant = mag < 1.2;

  // Blue / Blue-white O/B/A class
  if (b > r + 0.12) {
    const isHotBlue = b - r > 0.25;
    return {
      spectralType: isHotBlue
        ? isGiant
          ? 'B2Ia Blue Supergiant'
          : 'B5V Blue-White Star'
        : isGiant
          ? 'A2Ia Sapphire Giant'
          : 'A1V Blue-White Star',
      tempK: isHotBlue ? 16800 : 9400,
      starRadius: isGiant ? 36 : 30,
      palette: {
        deepHex: '#0b2559',
        midHex: isHotBlue ? '#2563eb' : '#3b82f6',
        hotHex: isHotBlue ? '#93c5fd' : '#bae6fd',
        coreHex: '#f8fafc',
        coronaHex: '#60a5fa',
        lightHex: '#dceeff',
        lightIntensity: 4.5,
        flareColorHex: '#38bdf8',
      },
    };
  }

  // White / Yellow-White F/G class
  if (r > 0.85 && g > 0.82 && b > 0.62) {
    return {
      spectralType: isGiant ? 'F7Ib Yellow Supergiant' : 'F5V Yellow-White Dwarf',
      tempK: 6600,
      starRadius: isGiant ? 34 : 28,
      palette: {
        deepHex: '#5c2606',
        midHex: '#e87a1a',
        hotHex: '#fde08d',
        coreHex: '#fffef5',
        coronaHex: '#fbbf24',
        lightHex: '#fff6e0',
        lightIntensity: 4.4,
        flareColorHex: '#f59e0b',
      },
    };
  }

  // Warm Gold / Orange K-class
  if (g > 0.6) {
    return {
      spectralType: isGiant ? 'K2III Orange Giant' : 'K4V Amber Dwarf',
      tempK: 4450,
      starRadius: isGiant ? 35 : 26,
      palette: {
        deepHex: '#521404',
        midHex: '#ea580c',
        hotHex: '#fbbf24',
        coreHex: '#ffedd5',
        coronaHex: '#f97316',
        lightHex: '#ffe4c4',
        lightIntensity: 4.2,
        flareColorHex: '#fb923c',
      },
    };
  }

  // Crimson / Red M-class
  return {
    spectralType: isGiant ? 'M1Ia Crimson Supergiant' : 'M3V Red Dwarf',
    tempK: 3350,
    starRadius: isGiant ? 40 : 22,
    palette: {
      deepHex: '#4a060b',
      midHex: '#dc2626',
      hotHex: '#fb7185',
      coreHex: '#ffe4e6',
      coronaHex: '#ef4444',
      lightHex: '#ffd1c2',
      lightIntensity: 4.1,
      flareColorHex: '#ff4d36',
    },
  };
}

function parseConstellationBaseDistance(distanceLy: string): number {
  const m = distanceLy.match(/[\d.]+/);
  return m ? parseFloat(m[0]) : 180;
}

function deriveStarDistanceLy(constellation: ConstellationData, star: ConstellationStar): number {
  const slug = slugify(star.name);
  if (KNOWN_STAR_DISTANCES_LY[slug] !== undefined) {
    // Clamp extreme supergiants to <= 1250 ly so Heavy Starliner Mk.3–Mk.4 can reach every single star!
    return Math.min(1180, KNOWN_STAR_DISTANCES_LY[slug]);
  }
  const base = parseConstellationBaseDistance(constellation.distanceLy);
  const rng = mulberry32(hashString(`dist:${constellation.id}:${slug}`));
  const spread = 0.55 + rng() * 0.95;
  const val = Math.max(14, Math.min(920, base * spread));
  return Math.round(val * 10) / 10;
}

function formatLy(ly: number): string {
  return ly < 100 ? `${ly.toFixed(1)} ly` : `${Math.round(ly)} ly`;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const WORLD_ADJECTIVES = [
  'Aurelia',
  'Borealis',
  'Cinder',
  'Vesper',
  'Solstice',
  'Thalassa',
  'Hyperion',
  'Kestrel',
  'Meridian',
  'Opal',
  'Zephyr',
  'Elysia',
  'Vanguard',
  'Cygnus',
  'Halcyon',
  'Sable',
];

const MOON_TEXTURE_KINDS: MoonData['textureKind'][] = [
  'luna',
  'rocky',
  'europa',
  'enceladus',
  'ganymede',
  'titan',
  'triton',
  'callisto',
];

/** Build flat catalog of every single star across all 28 constellations */
function buildConstellationStarCatalog(): ConstellationStarCatalogEntry[] {
  const entries: ConstellationStarCatalogEntry[] = [];
  for (const c of CONSTELLATIONS) {
    for (const s of c.stars) {
      const starSlug = slugify(s.name);
      const flagshipKey = `${c.id}:${starSlug}`;
      const flagshipId = FLAGSHIP_STAR_MAP[flagshipKey];
      const systemId = flagshipId ?? `star:${c.id}:${starSlug}`;
      const dist = deriveStarDistanceLy(c, s);
      const spec = classifySpectralFromHex(s.color, s.mag);
      const rng = mulberry32(hashString(`meta:${systemId}`));
      const planetCount = 3 + Math.floor(rng() * 4); // 3..6 planets
      const hasHabitable = rng() > 0.36;
      const habitableWorldsCount = hasHabitable ? (rng() > 0.8 ? 2 : 1) : 0;

      entries.push({
        systemId,
        starName: s.name,
        constellationId: c.id,
        constellationName: c.name,
        region: c.region,
        raHours: s.raHours,
        decDeg: s.decDeg,
        mag: s.mag,
        color: s.color,
        distanceLyNumeric: dist,
        distanceLy: formatLy(dist),
        spectralType: spec.spectralType,
        habitableWorldsCount,
        planetCount,
        isFlagship: Boolean(flagshipId),
      });
    }
  }
  return entries;
}

export const CONSTELLATION_STAR_CATALOG: ConstellationStarCatalogEntry[] =
  buildConstellationStarCatalog();

const CATALOG_BY_SYSTEM_ID = new Map<string, ConstellationStarCatalogEntry>();
for (const entry of CONSTELLATION_STAR_CATALOG) {
  if (!CATALOG_BY_SYSTEM_ID.has(entry.systemId)) {
    CATALOG_BY_SYSTEM_ID.set(entry.systemId, entry);
  }
}

export function getConstellationStars(constellationId: string): ConstellationStarCatalogEntry[] {
  return CONSTELLATION_STAR_CATALOG.filter((e) => e.constellationId === constellationId);
}

const PROCEDURAL_SYSTEM_CACHE = new Map<string, StarSystemDefinition>();
const PROCEDURAL_ENV_CACHE = new Map<string, WorldEnvironmentProfile>();

export function getProceduralWorldEnvironmentProfile(
  bodyId: string,
): WorldEnvironmentProfile | undefined {
  return PROCEDURAL_ENV_CACHE.get(bodyId);
}

/**
 * Deterministically builds a complete, explorable 3D StarSystemDefinition for any
 * individual star in any of the 28 constellations (cached by systemId).
 */
export function buildProceduralConstellationSystem(
  systemId: string,
): StarSystemDefinition | undefined {
  const cached = PROCEDURAL_SYSTEM_CACHE.get(systemId);
  if (cached) return cached;

  const entry = CATALOG_BY_SYSTEM_ID.get(systemId);
  if (!entry) return undefined;

  const rng = mulberry32(hashString(`sys:${systemId}`));
  const spec = classifySpectralFromHex(entry.color, entry.mag);
  const baseSlug = slugify(entry.starName);
  const starBodyId = `${baseSlug}-star`;

  const bodies: PlanetData[] = [
    {
      id: starBodyId,
      name: entry.starName,
      subtitle: `${spec.spectralType} in ${entry.constellationName}`,
      category: spec.spectralType,
      swatch: entry.color,
      orbitRadius: 0,
      radius: spec.starRadius,
      orbitSpeed: 0,
      rotationSpeed: 0.06 + rng() * 0.08,
      axialTiltDeg: 2 + rng() * 10,
      initialAngle: 0,
      distanceAU: '0.00 AU',
      atmosphericDensity: 1.0,
      surfaceBiome: 'volcanic',
      summary: `${entry.starName} anchors its sector of ${entry.constellationName} at ${entry.distanceLy} from Sol—a luminous ${spec.spectralType.toLowerCase()} radiating at ${spec.tempK.toLocaleString()} K across ${entry.planetCount} charted worlds.`,
      stats: [
        ['Constellation', entry.constellationName],
        ['Distance', `${entry.distanceLy}`],
        ['Spectral Class', spec.spectralType],
        ['Surface Temp', `${spec.tempK.toLocaleString()} K`],
        ['Apparent Mag', entry.mag.toFixed(2)],
      ],
      pins: [
        {
          id: '01',
          title: 'Active Photospheric Convection',
          region: 'Equatorial Corona',
          metric: `${spec.tempK.toLocaleString()} K Plasma`,
          desc: `Turbulent magnetic convection cells boiling across ${entry.starName}'s luminous surface.`,
          lat: 12,
          lon: 24,
        },
      ],
    },
  ];

  PROCEDURAL_ENV_CACHE.set(starBodyId, {
    id: starBodyId,
    landingEligibility: 'orbital-only',
    landingNote: 'Stellar photosphere — orbital stand-off study only.',
    gravityG: 24.0,
    meanTempC: spec.tempK - 273,
    dayTempC: spec.tempK - 273,
    nightTempC: spec.tempK - 273,
    radiationLevel: 'Extreme',
    radiationFactor: 1.0,
    thermalFactor: 1.0,
    breathable: false,
    diameterKm: Math.round(spec.starRadius * 42000),
    orbitAU: 0,
    habitabilityScore: 0,
  });

  const planetCount = entry.planetCount;
  const habitableIndex =
    entry.habitableWorldsCount > 0 ? Math.min(planetCount - 1, Math.max(1, Math.floor(planetCount * 0.42))) : -1;
  const secondHabitableIndex =
    entry.habitableWorldsCount > 1 && habitableIndex + 1 < planetCount - 1 ? habitableIndex + 1 : -1;

  let currentOrbit = 290 + Math.round(rng() * 80);
  let defaultSpawnPlanetId = '';

  for (let i = 0; i < planetCount; i++) {
    const isHabitable = i === habitableIndex || i === secondHabitableIndex;
    const isInner = i === 0 && !isHabitable;
    const isGasGiant = !isHabitable && i >= planetCount - 2 && rng() > 0.28;
    const isIceWorld = !isHabitable && !isInner && !isGasGiant && i >= Math.floor(planetCount / 2);

    const roman = ROMAN[i] ?? `${i + 1}`;
    const adj = WORLD_ADJECTIVES[(hashString(`${systemId}:${i}`) + i * 3) % WORLD_ADJECTIVES.length];
    const planetId = `${systemId.replace(/:/g, '-')}-p${i + 1}`;
    const planetName = isHabitable ? `${entry.starName} ${roman} (${adj})` : `${entry.starName} ${roman}`;

    if (isHabitable && !defaultSpawnPlanetId) {
      defaultSpawnPlanetId = planetId;
    }

    const orbitRadius = currentOrbit;
    currentOrbit += Math.round((isGasGiant ? 520 : 340) + rng() * 260 + i * 85);

    const auNumeric = Math.max(0.18, Math.round((orbitRadius / 560) * (1 + i * 0.45) * 100) / 100);
    const orbitSpeed = Math.max(0.008, 0.056 / Math.pow(orbitRadius / 280, 0.72));
    const orbitDirection: 1 | -1 = rng() < 0.22 ? -1 : 1;

    let biome: SurfaceBiome = 'barren';
    let category = 'Rocky Exoplanet';
    let swatch = '#94a3b8';
    let radius = 3.8 + rng() * 2.2;
    let atmoColor = '#93c5fd';
    let atmoIntensity = 0.32;
    let atmoDensity = 0.16;
    let landable = true;
    let hasClouds = false;
    let magneticFieldStrength = 0.15 + rng() * 0.25;
    let meanTempC = -60;
    let gravityG = 0.72 + rng() * 0.52;
    let habitabilityScore = 24;

    if (isHabitable) {
      biome = 'terran';
      category = 'Habitable Exoplanet';
      swatch = rng() > 0.5 ? '#38bdf8' : '#10b981';
      radius = 5.4 + rng() * 1.4;
      atmoColor = rng() > 0.5 ? '#38bdf8' : '#34d399';
      atmoIntensity = 0.78;
      atmoDensity = 0.74;
      hasClouds = true;
      magneticFieldStrength = 0.65 + rng() * 0.2;
      meanTempC = 8 + Math.round(rng() * 14);
      gravityG = 0.88 + rng() * 0.26;
      habitabilityScore = 82 + Math.round(rng() * 14);
    } else if (isInner) {
      biome = rng() > 0.45 ? 'volcanic' : 'desert';
      category = biome === 'volcanic' ? 'Volcanic Inner World' : 'Scorched Desert World';
      swatch = biome === 'volcanic' ? '#f97316' : '#d97706';
      radius = 3.4 + rng() * 1.6;
      atmoColor = '#fb923c';
      atmoIntensity = 0.36;
      atmoDensity = 0.22;
      meanTempC = 175 + Math.round(rng() * 140);
      habitabilityScore = 14;
    } else if (isGasGiant) {
      biome = 'icy';
      category = rng() > 0.45 ? 'Ringed Gas Giant' : 'Magnetic Ice Giant';
      const giantPalettes = ['#a855f7', '#3b82f6', '#eab308', '#ec4899', '#06b6d4'];
      swatch = giantPalettes[Math.floor(rng() * giantPalettes.length)];
      radius = 11.5 + rng() * 4.5;
      atmoColor = swatch;
      atmoIntensity = 0.72;
      atmoDensity = 1.0;
      landable = false;
      magneticFieldStrength = 0.84 + rng() * 0.14;
      meanTempC = -145 - Math.round(rng() * 65);
      gravityG = 1.65 + rng() * 1.05;
      habitabilityScore = 4;
    } else if (isIceWorld) {
      biome = 'icy';
      category = 'Cryogenic Ice World';
      swatch = '#bae6fd';
      radius = 3.6 + rng() * 1.8;
      atmoColor = '#7dd3fc';
      atmoIntensity = 0.42;
      atmoDensity = 0.28;
      meanTempC = -170 - Math.round(rng() * 55);
      gravityG = 0.35 + rng() * 0.42;
      habitabilityScore = 30;
    } else {
      biome = 'desert';
      category = 'Canyon Super-Earth';
      swatch = '#ea580c';
      radius = 4.6 + rng() * 1.4;
      atmoColor = '#fbbf24';
      atmoIntensity = 0.48;
      atmoDensity = 0.36;
      meanTempC = -18 + Math.round(rng() * 48);
      habitabilityScore = 48;
    }

    const hasAurora = magneticFieldStrength > 0.62;
    const hasRings = isGasGiant ? rng() > 0.25 : rng() > 0.84;
    const ringStyleChoices: Array<'saturn' | 'uranus' | 'jupiter' | 'neptune'> = [
      'saturn',
      'uranus',
      'neptune',
      'jupiter',
    ];

    // Optional moons (1-2 for larger or habitable planets)
    const moons: MoonData[] = [];
    const moonCount = isGasGiant ? 2 : isHabitable || rng() > 0.6 ? 1 : 0;
    for (let m = 0; m < moonCount; m++) {
      const mId = `${planetId}-m${m + 1}`;
      const texKind = MOON_TEXTURE_KINDS[(hashString(mId) + m) % MOON_TEXTURE_KINDS.length];
      const moonRadius = Math.max(1.15, Math.min(2.1, radius * (0.14 + rng() * 0.08)));
      const moonOrbit = Math.round(radius * (hasRings ? 3.2 + m * 1.3 : 2.6 + m * 1.25) + 12);
      moons.push({
        id: mId,
        name: `${entry.starName} ${roman}-${m === 0 ? 'a' : 'b'}`,
        subtitle: `Natural satellite of ${planetName}`,
        summary: `A solid ${texKind === 'europa' || texKind === 'enceladus' ? 'water-ice' : 'silicate-regolith'} moon orbiting ${planetName} inside the ${entry.constellationName} sector.`,
        radius: moonRadius,
        orbitRadius: moonOrbit,
        orbitSpeed: 0.22 + rng() * 0.16,
        orbitDirection: rng() < 0.2 ? -1 : 1,
        inclinationDeg: 1.5 + rng() * 6,
        initialAngle: rng() * Math.PI * 2,
        textureKind: texKind,
        inEquatorialPlane: hasRings,
        atmosphericDensity: texKind === 'titan' ? 0.62 : 0.02,
        surfaceBiome: texKind === 'europa' || texKind === 'enceladus' || texKind === 'triton' ? 'icy' : 'barren',
        stats: [
          ['Host Planet', planetName],
          ['Gravity', `${(0.08 + rng() * 0.14).toFixed(2)} g`],
          ['Composition', texKind === 'europa' || texKind === 'enceladus' ? 'Cryogenic Ice Crust' : 'Cratered Silicates'],
        ],
        pins: [
          {
            id: '01',
            title: 'Highland Overlook',
            region: 'Nearside Equatorial Ridge',
            metric: 'Landable Surface',
            desc: `Commanding horizon view looking directly back at ${planetName} and ${entry.starName}.`,
            lat: 10,
            lon: 24,
          },
        ],
      });
    }

    const planet: PlanetData = {
      id: planetId,
      name: planetName,
      subtitle: `${category} orbiting ${entry.starName}`,
      category,
      swatch,
      orbitRadius,
      radius,
      orbitSpeed,
      orbitDirection,
      rotationSpeed: 0.12 + rng() * 0.28,
      axialTiltDeg: Math.round((2 + rng() * 26) * 10) / 10,
      initialAngle: rng() * Math.PI * 2,
      eccentricity: Math.round((0.02 + rng() * 0.11) * 1000) / 1000,
      orbitalInclinationDeg: Math.round((0.8 + rng() * 6.5) * 10) / 10,
      ascendingNodeDeg: Math.round(rng() * 360),
      argumentOfPeriapsisDeg: Math.round(rng() * 360),
      distanceAU: `${auNumeric.toFixed(2)} AU`,
      atmosphereColor: atmoColor,
      atmosphereIntensity: atmoIntensity,
      atmosphericDensity: atmoDensity,
      surfaceBiome: biome,
      landable,
      hasClouds,
      magneticFieldStrength,
      ...(hasAurora
        ? {
            aurora: {
              primaryColor: isHabitable ? '#22c55e' : '#38bdf8',
              secondaryColor: isGasGiant ? '#e879f9' : '#38bdf8',
              intensity: isGasGiant ? 1.55 : 1.25,
            },
          }
        : {}),
      ...(isGasGiant || isHabitable
        ? {
            cyclonicStorms: {
              style: isHabitable ? 'terran-cyclones' : rng() > 0.5 ? 'great-red-spot' : 'dark-vortex',
              primaryColor: isHabitable ? '#f8fafc' : swatch,
              secondaryColor: '#e2e8f0',
              intensity: isGasGiant ? 0.78 : 0.52,
              speed: 0.5 + rng() * 0.25,
              latitudeDeg: Math.round(18 + rng() * 14),
            },
          }
        : {}),
      ...(magneticFieldStrength > 0.7
        ? {
            radiationBelt: {
              name: `${planetName.toUpperCase()} MAGNETOSPHERE`,
              innerScale: 1.48,
              outerScale: isGasGiant ? 2.5 : 2.25,
              color: atmoColor,
              intensity: isGasGiant ? 0.88 : 0.68,
            },
          }
        : {}),
      ...(hasRings
        ? {
            rings: {
              innerScale: 1.38,
              outerScale: 2.35,
              style: ringStyleChoices[Math.floor(rng() * ringStyleChoices.length)],
            },
          }
        : {}),
      ...(moons.length > 0 ? { moons } : {}),
      summary: isHabitable
        ? `A temperate world inside ${entry.starName}'s habitable zone in ${entry.constellationName}, shielded by an active geomagnetic dipole and luminous polar aurorae.`
        : isGasGiant
          ? `A towering ${category.toLowerCase()} shepherding outer orbits in the ${entry.starName} system with fierce cyclonic storms and trapped radiation belts.`
          : `A ${category.toLowerCase()} charting ${orbitDirection === -1 ? 'a retrograde' : 'an elliptical'} trajectory around ${entry.starName} in ${entry.constellationName}.`,
      stats: [
        ['Distance', `${auNumeric.toFixed(2)} AU`],
        ['Mean Temp', `${meanTempC} °C`],
        ['Gravity', `${gravityG.toFixed(2)} g`],
        ['Orbit Sense', orbitDirection === -1 ? 'Retrograde Clockwise' : 'Prograde Counterclockwise'],
        ['Status', landable ? 'Crew-Landable World' : 'Orbital Survey Giant'],
      ],
      pins: [
        {
          id: '01',
          title: isHabitable ? 'Coastal Aurora Basin' : isGasGiant ? 'Equatorial Super-Vortex' : 'Prime Survey Ridge',
          region: isHabitable ? 'Temperate Sea Shelf' : 'Equatorial Belt',
          metric: `${meanTempC} °C · ${gravityG.toFixed(2)} g`,
          desc: `Key scientific survey zone charted during your ${entry.constellationName} expedition.`,
          lat: isHabitable ? 24 : 12,
          lon: 30,
        },
      ],
    };

    bodies.push(planet);

    PROCEDURAL_ENV_CACHE.set(planetId, {
      id: planetId,
      landingEligibility: landable ? 'crew-landable' : 'orbital-only',
      landingNote: landable
        ? `Solid ${biome} terrain suitable for crewed EVA landing and specimen collection.`
        : 'Deep gaseous atmosphere with no solid crust — conduct orbital surveys or land on its moons.',
      gravityG: Math.round(gravityG * 100) / 100,
      meanTempC,
      dayTempC: meanTempC + (isGasGiant ? 3 : 22),
      nightTempC: meanTempC - (isGasGiant ? 3 : 28),
      radiationLevel:
        magneticFieldStrength > 0.85 ? 'High' : isInner ? 'High' : isHabitable ? 'Minimal' : 'Low',
      radiationFactor: magneticFieldStrength > 0.85 ? 0.72 : isInner ? 0.65 : isHabitable ? 0.08 : 0.24,
      thermalFactor: isInner ? 0.72 : isIceWorld ? 0.56 : isHabitable ? 0.08 : 0.34,
      breathable: isHabitable,
      diameterKm: Math.round(radius * 2100),
      orbitAU: auNumeric,
      habitabilityScore,
    });
  }

  if (!defaultSpawnPlanetId && bodies.length > 1) {
    defaultSpawnPlanetId = bodies[1].id;
  }

  const maxOrbitRadius = Math.max(1600, currentOrbit + 280);
  const hasAsteroidBelt = rng() > 0.35;

  const generated: StarSystemDefinition = {
    id: systemId,
    name: `${entry.starName} System`,
    constellation: entry.constellationName,
    constellationId: entry.constellationId,
    distanceLy: entry.distanceLy,
    distanceLyNumeric: entry.distanceLyNumeric,
    skyDirection: { raHours: entry.raHours, decDeg: entry.decDeg },
    spectralType: spec.spectralType,
    starSummary: `${entry.starName} (${entry.constellationName}) — ${spec.spectralType} at ${entry.distanceLy} hosting ${planetCount} charted worlds${entry.habitableWorldsCount > 0 ? ` including ${entry.habitableWorldsCount} habitable zone ${entry.habitableWorldsCount === 1 ? 'planet' : 'planets'}` : ''}.`,
    swatch: entry.color,
    habitableWorldsCount: entry.habitableWorldsCount,
    maxOrbitRadius,
    defaultSpawnPlanetId,
    hasHeliosphere: false,
    hasAsteroidBelt,
    asteroidInnerRadius: hasAsteroidBelt ? Math.round(maxOrbitRadius * 0.44) : undefined,
    asteroidOuterRadius: hasAsteroidBelt ? Math.round(maxOrbitRadius * 0.54) : undefined,
    hasKuiperBelt: false,
    hasComet: false,
    starPalette: spec.palette,
    bodies,
  };

  PROCEDURAL_SYSTEM_CACHE.set(systemId, generated);
  return generated;
}
