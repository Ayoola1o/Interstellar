export interface SurfacePin {
  id: string;
  title: string;
  region: string;
  metric: string;
  desc: string;
  /** Latitude in degrees (-90..90) */
  lat: number;
  /** Longitude in degrees (-180..180) */
  lon: number;
}

export type SurfaceBiome = 'barren' | 'desert' | 'volcanic' | 'icy' | 'terran';

export interface MoonData {
  id: string;
  name: string;
  subtitle: string;
  summary: string;
  radius: number;
  orbitRadius: number;
  orbitSpeed: number;
  /** Orbital sense around host planet (+1 = counterclockwise prograde, -1 = clockwise retrograde) */
  orbitDirection?: 1 | -1;
  /** Optional slight orbital eccentricity for realistic non-circular moon paths */
  eccentricity?: number;
  inclinationDeg: number;
  initialAngle: number;
  textureKind: 'luna' | 'rocky' | 'io' | 'europa' | 'ganymede' | 'callisto' | 'titan' | 'enceladus' | 'iapetus' | 'icy' | 'triton' | 'charon';
  irregular?: boolean;
  atmosphereColor?: string;
  /** Normalized atmospheric density (0.0 vacuum -> 1.0 dense haze) driving surface shader & sky */
  atmosphericDensity?: number;
  surfaceBiome?: SurfaceBiome;
  /** True for moons orbiting in their host planet's tilted equatorial plane */
  inEquatorialPlane?: boolean;
  stats: [string, string][];
  pins: SurfacePin[];
}

export interface PlanetData {
  id: string;
  name: string;
  subtitle: string;
  category: string;
  swatch: string;
  orbitRadius: number;
  radius: number;
  orbitSpeed: number;
  /** Orbital sense around the central star (+1 = non-clockwise/counterclockwise prograde, -1 = clockwise retrograde) */
  orbitDirection?: 1 | -1;
  rotationSpeed: number;
  axialTiltDeg: number;
  initialAngle: number;
  /** Orbital eccentricity (0 = circular, 0.205 Mercury, 0.249 Pluto) */
  eccentricity?: number;
  /** 3D orbital inclination relative to Earth's ecliptic plane (degrees) */
  orbitalInclinationDeg?: number;
  /** Longitude of ascending node (degrees) orienting the 3D tilted ellipse */
  ascendingNodeDeg?: number;
  /** Argument of periapsis (degrees) rotating each planet's elliptical axis uniquely in its orbital plane */
  argumentOfPeriapsisDeg?: number;
  distanceAU: string;
  summary: string;
  atmosphereColor?: string;
  atmosphereIntensity?: number;
  /** Normalized atmospheric density (0.0 vacuum -> 1.0 crushing Venusian atmosphere) */
  atmosphericDensity: number;
  surfaceBiome: SurfaceBiome;
  landable?: boolean;
  hasClouds?: boolean;
  /** Normalized local dipole magnetic field strength (0 = unmagnetized, 0.55 = Earth, 1.0 = Jupiter) */
  magneticFieldStrength?: number;
  /** Polar aurora oval glow curtains (Earth, Jupiter, Saturn) */
  aurora?: {
    primaryColor: string;
    secondaryColor: string;
    intensity: number;
  };
  /** Iconic persistent atmospheric storm feature */
  stormFeature?: 'great-red-spot' | 'north-hexagon';
  /** Animated large-scale cyclonic storm atmospheric shader layer toggled per planet */
  cyclonicStorms?: {
    style: 'great-red-spot' | 'north-hexagon' | 'dark-vortex' | 'polar-vortex' | 'terran-cyclones';
    primaryColor: string;
    secondaryColor: string;
    intensity: number;
    speed: number;
    latitudeDeg?: number;
  };
  /** Magnetospheric trapped-particle radiation belt torus & particle swarm */
  radiationBelt?: {
    name: string;
    innerScale: number;
    outerScale: number;
    color: string;
    intensity: number;
  };
  rings?: {
    innerScale: number;
    outerScale: number;
    style: 'saturn' | 'uranus' | 'jupiter' | 'neptune';
  };
  moons?: MoonData[];
  stats: [string, string][];
  pins: SurfacePin[];
}

/** Non-linear Sol System distance calibration anchors (scene units) */
export const SOL_SCALE_ANCHORS = {
  EARTH_RADIUS: 760,
  MARS_RADIUS: 1120,
  JUPITER_RADIUS: 2420,
  NEPTUNE_RADIUS: 5980,
  KUIPER_INNER: 6250,
  PLUTO_RADIUS: 6850,
  KUIPER_OUTER: 7450,
  TERMINATION_SHOCK: 7850,
  HELIOPAUSE: 8800,
} as const;

export interface CometOrbitalSpec {
  id: string;
  name: string;
  semiMajorAxis: number;
  eccentricity: number;
  inclinationDeg: number;
  ascendingNodeDeg: number;
  argumentOfPeriapsisDeg: number;
  initialAngleRad: number;
  /** Orbital sense (+1 counterclockwise prograde, -1 clockwise retrograde like 1P/Halley) */
  orbitDirection: 1 | -1;
  orbitalRate: number;
  nucleusScale: number;
  ionColorHex: string;
  ionOuterColorHex: string;
  dustColorHex: string;
  dustOuterColorHex: string;
  /** Scene distance within which sublimation flares strongly into a bright trailing particle tail */
  innerFlareRadius: number;
}

/** Active Halley-style & highly elliptical Solar System comets spawned by SolarExplorerEngine */
export const HALLEY_STYLE_COMET_CATALOG: CometOrbitalSpec[] = [
  {
    id: 'halley-1p',
    name: '1P/Halley',
    semiMajorAxis: 2480,
    eccentricity: 0.78,
    inclinationDeg: 162.3,
    ascendingNodeDeg: 58.0,
    argumentOfPeriapsisDeg: 111.3,
    initialAngleRad: 0.88,
    orbitDirection: -1,
    orbitalRate: 0.014,
    nucleusScale: 1.0,
    ionColorHex: '#a5f3fc',
    ionOuterColorHex: '#2563eb',
    dustColorHex: '#fef3c7',
    dustOuterColorHex: '#d97706',
    innerFlareRadius: 2750,
  },
  {
    id: 'hale-bopp',
    name: 'C/1995 O1 Hale-Bopp',
    semiMajorAxis: 3420,
    eccentricity: 0.84,
    inclinationDeg: 89.4,
    ascendingNodeDeg: 282.5,
    argumentOfPeriapsisDeg: 130.6,
    initialAngleRad: -0.62,
    orbitDirection: 1,
    orbitalRate: 0.011,
    nucleusScale: 1.28,
    ionColorHex: '#bae6fd',
    ionOuterColorHex: '#38bdf8',
    dustColorHex: '#fde68a',
    dustOuterColorHex: '#f59e0b',
    innerFlareRadius: 3100,
  },
  {
    id: 'tempel-tuttle',
    name: '55P/Tempel-Tuttle',
    semiMajorAxis: 1960,
    eccentricity: 0.82,
    inclinationDeg: 162.5,
    ascendingNodeDeg: 235.3,
    argumentOfPeriapsisDeg: 172.5,
    initialAngleRad: 2.18,
    orbitDirection: -1,
    orbitalRate: 0.017,
    nucleusScale: 0.86,
    ionColorHex: '#c4b5fd',
    ionOuterColorHex: '#3b82f6',
    dustColorHex: '#fef9c3',
    dustOuterColorHex: '#ea580c',
    innerFlareRadius: 2450,
  },
];

export interface KuiperBeltRegionConfig {
  /** Inner boundary outside Neptune's orbit (SOL_SCALE_ANCHORS.NEPTUNE_RADIUS = 5980) */
  innerRadius: number;
  /** Outer scattered-disk boundary enclosing Pluto & Charon */
  outerRadius: number;
  /** Vertical half-thickness of the classical and scattered Kuiper torus */
  verticalSpread: number;
  /** Total number of procedurally sculpted icy rock instances */
  icyRockCount: number;
  /** Number of sparkling ice-crystal dust motes suspended in the Kuiper Belt */
  frostDustCount: number;
  /** Deterministic PRNG seed for reproducible procedural icy rock distribution */
  seed: number;
}

export const KUIPER_BELT_REGION_CONFIG: KuiperBeltRegionConfig = {
  innerRadius: SOL_SCALE_ANCHORS.KUIPER_INNER,
  outerRadius: SOL_SCALE_ANCHORS.KUIPER_OUTER,
  verticalSpread: 145,
  icyRockCount: 1680,
  frostDustCount: 950,
  seed: 30501,
};

/** Maps a 3D Sol scene distance back to astronomical units (AU) along our non-linear interplanetary scale */
export function computeSolHeliocentricAU(sceneRadius: number): number {
  const { EARTH_RADIUS, JUPITER_RADIUS, NEPTUNE_RADIUS, PLUTO_RADIUS, TERMINATION_SHOCK, HELIOPAUSE } =
    SOL_SCALE_ANCHORS;
  if (sceneRadius <= EARTH_RADIUS) {
    return (sceneRadius / EARTH_RADIUS) * 1.0;
  }
  if (sceneRadius <= JUPITER_RADIUS) {
    const t = (sceneRadius - EARTH_RADIUS) / (JUPITER_RADIUS - EARTH_RADIUS);
    return 1.0 + Math.pow(t, 1.15) * 4.2;
  }
  if (sceneRadius <= NEPTUNE_RADIUS) {
    const t = (sceneRadius - JUPITER_RADIUS) / (NEPTUNE_RADIUS - JUPITER_RADIUS);
    return 5.2 + Math.pow(t, 1.18) * 24.9;
  }
  if (sceneRadius <= PLUTO_RADIUS) {
    return 30.1 + ((sceneRadius - NEPTUNE_RADIUS) / (PLUTO_RADIUS - NEPTUNE_RADIUS)) * 9.4;
  }
  if (sceneRadius <= TERMINATION_SHOCK) {
    return 39.5 + ((sceneRadius - PLUTO_RADIUS) / (TERMINATION_SHOCK - PLUTO_RADIUS)) * 45.5;
  }
  if (sceneRadius <= HELIOPAUSE) {
    return 85.0 + ((sceneRadius - TERMINATION_SHOCK) / (HELIOPAUSE - TERMINATION_SHOCK)) * 36.0;
  }
  return 121.0 + (sceneRadius - HELIOPAUSE) * 0.036;
}

export const SOLAR_BODIES: PlanetData[] = [
  {
    id: 'sun',
    name: 'The Sun',
    subtitle: 'G-type main-sequence star',
    category: 'Yellow Dwarf Star',
    swatch: '#ffb347',
    orbitRadius: 0,
    radius: 36,
    orbitSpeed: 0,
    rotationSpeed: 0.06,
    axialTiltDeg: 7.25,
    initialAngle: 0,
    distanceAU: '0.00 AU',
    atmosphericDensity: 1.0,
    surfaceBiome: 'volcanic',
    summary:
      'A blazing sphere of hydrogen and helium plasma containing 99.86% of the Solar System’s mass, anchoring every planetary orbit through immense gravity and radiating light across billions of kilometers.',
    stats: [
      ['Diameter', '1,392,700 km'],
      ['Surface Temp', '5,500 °C'],
      ['Core Temp', '15,000,000 °C'],
      ['Rotation', '25.4 Earth days'],
      ['Composition', '73% H · 25% He'],
      ['Age', '4.6 Billion yrs'],
    ],
    pins: [
      {
        id: '01',
        title: 'Photospheric Granules',
        region: 'Convective Surface · 0 km',
        metric: '1,000 km cell width',
        desc: 'Boiling columns of superheated plasma rise from the interior, radiate blinding light into space, and sink back along dark intergranular lanes every 10 minutes.',
        lat: 16,
        lon: -28,
      },
      {
        id: '02',
        title: 'Active Sunspot Group',
        region: 'Equatorial Belt · 18°S',
        metric: '3,500 °C · 0.3 T field',
        desc: 'Twisted magnetic flux tubes suppress rising convection, creating cooler dark umbrae surrounded by glowing filaments capable of launching solar flares.',
        lat: -18,
        lon: 32,
      },
      {
        id: '03',
        title: 'Coronal Magnetic Loops',
        region: 'Upper Corona · 120,000 km',
        metric: '1,500,000 °C plasma',
        desc: 'Towering arches of ionized gas trace intense magnetic lines into the solar atmosphere, accelerating the supersonic solar wind outward past Neptune.',
        lat: 34,
        lon: 48,
      },
    ],
  },
  {
    id: 'mercury',
    name: 'Mercury',
    subtitle: 'Airless cratered world',
    category: 'Terrestrial Planet',
    swatch: '#9c958c',
    orbitRadius: 290,
    radius: 3.2,
    orbitSpeed: 0.048,
    orbitDirection: 1,
    rotationSpeed: 0.06,
    axialTiltDeg: 0.03,
    initialAngle: 0.6,
    eccentricity: 0.205,
    orbitalInclinationDeg: 7.0,
    ascendingNodeDeg: 48,
    argumentOfPeriapsisDeg: 29.1,
    distanceAU: '0.39 AU',
    atmosphericDensity: 0.0,
    surfaceBiome: 'barren',
    landable: true,
    summary:
      'The smallest and innermost planet whips around the Sun every 88 days. Lacking a substantial atmosphere, its ancient silicate crust endures blistering sunlit days and frigid shadowed nights.',
    stats: [
      ['Orbit Distance', '0.39 AU (57.9M km)'],
      ['Diameter', '4,879 km'],
      ['Surface Gravity', '3.70 m/s²'],
      ['Orbital Period', '88.0 days'],
      ['Moons', '0'],
      ['Temp Range', '−180 to 430 °C'],
    ],
    pins: [
      {
        id: '01',
        title: 'Caloris Planitia',
        region: 'Northern Basin · 30°N 170°W',
        metric: '1,550 km wide',
        desc: 'One of the largest impact basins in the Solar System, ringed by 2 km mountains raised by a primordial asteroid strike and flooded with smooth volcanic plains.',
        lat: 28,
        lon: -24,
      },
      {
        id: '02',
        title: 'Discovery Rupes',
        region: 'Southern Highlands · 56°S',
        metric: '650 km scarp · 2 km cliff',
        desc: 'A giant thrust fault formed as Mercury’s oversized iron core cooled and contracted over billions of years, shrinking the entire planet’s radius by ~7 kilometers.',
        lat: -32,
        lon: 22,
      },
      {
        id: '03',
        title: 'Polar Shadowed Craters',
        region: 'North Pole · 88°N',
        metric: '−170 °C permanent shadow',
        desc: 'Because Mercury has virtually zero axial tilt, deep polar crater floors never see sunlight and preserve deposits of water ice right next to the Sun.',
        lat: 72,
        lon: 10,
      },
    ],
  },
  {
    id: 'venus',
    name: 'Venus',
    subtitle: 'Runaway greenhouse giant',
    category: 'Terrestrial Planet',
    swatch: '#e3b268',
    orbitRadius: 510,
    radius: 5.0,
    orbitSpeed: 0.033,
    orbitDirection: 1,
    rotationSpeed: -0.045,
    axialTiltDeg: 177.3,
    initialAngle: 2.1,
    eccentricity: 0.018,
    orbitalInclinationDeg: 3.39,
    ascendingNodeDeg: 76,
    argumentOfPeriapsisDeg: 54.9,
    distanceAU: '0.72 AU',
    atmosphericDensity: 1.0,
    surfaceBiome: 'volcanic',
    landable: true,
    summary:
      'Earth’s near-twin in mass rotates backwards beneath opaque decks of sulfuric acid clouds and a crushing carbon-dioxide atmosphere 92 times denser than sea level on Earth.',
    atmosphereColor: '#f5b85c',
    atmosphereIntensity: 0.85,
    stats: [
      ['Orbit Distance', '0.72 AU (108.2M km)'],
      ['Diameter', '12,104 km'],
      ['Surface Gravity', '8.87 m/s²'],
      ['Orbital Period', '224.7 days'],
      ['Atmosphere', '96.5% CO₂ · H₂SO₄'],
      ['Mean Temp', '464 °C'],
    ],
    pins: [
      {
        id: '01',
        title: 'Sulfuric Cloud Deck',
        region: 'Upper Atmosphere · 48–70 km',
        metric: '76% sunlight reflected',
        desc: 'Thick layers of concentrated sulfuric acid droplets completely conceal the volcanic surface in visible light and make Venus the brightest planet in our sky.',
        lat: 20,
        lon: -16,
      },
      {
        id: '02',
        title: 'Super-Rotating Jet Stream',
        region: 'Equatorial Band · 65 km alt',
        metric: '360 km/h winds',
        desc: 'Although the rocky globe spins only once every 243 Earth days, its upper cloud bands whip completely around the planet in just four days.',
        lat: -8,
        lon: 36,
      },
      {
        id: '03',
        title: 'Maxwell Montes',
        region: 'Ishtar Terra · 65°N',
        metric: '11.0 km peak height',
        desc: 'Radar mapping reveals Venus’s highest mountain massif, rising higher above the planetary mean radius than Everest stands above sea level.',
        lat: 48,
        lon: 12,
      },
    ],
  },
  {
    id: 'earth',
    name: 'Earth',
    subtitle: 'Living ocean biosphere',
    category: 'Terrestrial Planet',
    swatch: '#3b9eff',
    orbitRadius: 760,
    radius: 5.8,
    orbitSpeed: 0.025,
    orbitDirection: 1,
    rotationSpeed: 0.24,
    axialTiltDeg: 23.4,
    initialAngle: 3.6,
    eccentricity: 0.017,
    orbitalInclinationDeg: 0.0,
    ascendingNodeDeg: 0,
    argumentOfPeriapsisDeg: 114.2,
    distanceAU: '1.00 AU',
    atmosphericDensity: 0.62,
    surfaceBiome: 'terran',
    landable: true,
    summary:
      'Our home world orbits in the Sun’s temperate habitable zone, shielded by a nitrogen-oxygen atmosphere, active plate tectonics, liquid oceans, and a protective dipole magnetosphere.',
    atmosphereColor: '#48a8ff',
    atmosphereIntensity: 0.9,
    hasClouds: true,
    magneticFieldStrength: 0.58,
    aurora: {
      primaryColor: '#34f5a8',
      secondaryColor: '#38bdf8',
      intensity: 0.85,
    },
    cyclonicStorms: {
      style: 'terran-cyclones',
      primaryColor: '#f1f5f9',
      secondaryColor: '#bae6fd',
      intensity: 0.52,
      speed: 0.42,
      latitudeDeg: 24,
    },
    radiationBelt: {
      name: 'Van Allen Radiation Belts',
      innerScale: 1.55,
      outerScale: 2.75,
      color: '#38bdf8',
      intensity: 0.42,
    },
    moons: [
      {
        id: 'moon',
        name: 'Moon',
        subtitle: 'Earth’s ancient basaltic companion',
        summary:
          'Tidally locked to Earth at 384,400 km, the Moon preserves a 4.5-billion-year record of early Solar System impacts, dark volcanic maria, and permanently shadowed polar craters trapping water ice.',
        radius: 1.45,
        orbitRadius: 26.5,
        orbitSpeed: 0.28,
        orbitDirection: 1,
        eccentricity: 0.055,
        inclinationDeg: 5.1,
        initialAngle: 0.75,
        textureKind: 'luna',
        stats: [
          ['Distance', '384,400 km'],
          ['Diameter', '3,474 km'],
          ['Surface Gravity', '1.62 m/s² (0.165 g)'],
          ['Orbital Period', '27.32 days'],
          ['Temp Range', '−173 to 127 °C'],
          ['Surface', 'Anorthosite & Basalt'],
        ],
        pins: [
          {
            id: '01',
            title: 'Apollo 11 · Tranquility Base',
            region: 'Mare Tranquillitatis · 0.7°N 23.5°E',
            metric: 'July 20, 1969 · 21.5 kg samples',
            desc: 'Historic smooth basaltic lava plain where Apollo 11 Lunar Module Eagle touched down, marking humanity’s first footsteps on another world.',
            lat: 4,
            lon: 24,
          },
          {
            id: '02',
            title: 'Tycho Crater & Ejecta Rays',
            region: 'Southern Highlands · 43.3°S 11.2°W',
            metric: '85 km wide · 108M yrs young',
            desc: 'A remarkably fresh impact crater with a 2 km central peak and bright rays of pulverized rock stretching over 2,000 km across the lunar nearside.',
            lat: -43,
            lon: -11,
          },
          {
            id: '03',
            title: 'Shackleton Crater Ice Trap',
            region: 'Lunar South Pole · 89.7°S',
            metric: '4.2 km deep · −250 °C floor',
            desc: 'Its sunlit rim is a prime Artemis lunar base site while its permanently shadowed floor traps ancient frozen water ice.',
            lat: -82,
            lon: 0,
          },
          {
            id: '04',
            title: 'Artemis Lunar Station Alpha',
            region: 'Mare Nubium · 18.0°S 18.0°E',
            metric: 'Geodesic Dome · 4 Habitat Wings',
            desc: 'Permanent crewed lunar space station featuring a warm pressurized geodesic dome, four gold-foil habitat modules, a photovoltaic solar farm, deep-space relay tower, and an illuminated cyan hexagonal landing pad.',
            lat: -18,
            lon: 18,
          },
          {
            id: '05',
            title: 'South Pole–Aitken Basin',
            region: 'Lunar Far Side · 53°S 169°W',
            metric: '2,500 km wide · 4.3B yrs old',
            desc: 'One of the largest impact basins in the Solar System, excavating deep lunar mantle rock explored by Chang’e-4 and Chang’e-6.',
            lat: -46,
            lon: -158,
          },
        ],
      },
    ],
    stats: [
      ['Orbit Distance', '1.00 AU (149.6M km)'],
      ['Diameter', '12,742 km'],
      ['Surface Gravity', '9.81 m/s²'],
      ['Orbital Period', '365.25 days'],
      ['Atmosphere', '78% N₂ · 21% O₂'],
      ['Mean Temp', '15 °C'],
    ],
    pins: [
      {
        id: '01',
        title: 'Pacific Deep Ocean Basin',
        region: 'Hydrosphere · 11°N 142°E',
        metric: '71% ocean · 10.9 km deep',
        desc: 'Vast liquid-water oceans absorb solar heat, drive global weather circulation, and plunge nearly 11 kilometers into the Mariana Trench.',
        lat: 12,
        lon: -34,
      },
      {
        id: '02',
        title: 'Continental Tectonic Belt',
        region: 'Lithosphere · Silicate Crust',
        metric: '2–10 cm/yr plate drift',
        desc: 'Moving crustal plates uplift mountain ranges and recycle carbon into the mantle, stabilizing Earth’s climate across geologic eons.',
        lat: 26,
        lon: 28,
      },
      {
        id: '03',
        title: 'Arctic Ice & Aurora Oval',
        region: 'High Latitudes · 78°N',
        metric: '25–65 µT dipole field',
        desc: 'Earth’s molten iron core generates a magnetic shield that deflects solar storms and funnels energetic particles into glowing polar auroras.',
        lat: 64,
        lon: -8,
      },
      {
        id: '04',
        title: 'Lunar Tidal Companion',
        region: 'Orbital System · 384,400 km',
        metric: '27.3 d orbital period',
        desc: 'Earth’s unusually large Moon stabilizes our 23.4° axial tilt, moderating seasonal extremes while driving twice-daily ocean tides.',
        lat: -24,
        lon: 18,
      },
    ],
  },
  {
    id: 'mars',
    name: 'Mars',
    subtitle: 'Rust-iron canyon world',
    category: 'Terrestrial Planet',
    swatch: '#d96b43',
    orbitRadius: 1120,
    radius: 4.2,
    orbitSpeed: 0.019,
    orbitDirection: 1,
    rotationSpeed: 0.22,
    axialTiltDeg: 25.2,
    initialAngle: 5.0,
    eccentricity: 0.093,
    orbitalInclinationDeg: 1.85,
    ascendingNodeDeg: 49,
    argumentOfPeriapsisDeg: 286.5,
    distanceAU: '1.52 AU',
    atmosphericDensity: 0.24,
    surfaceBiome: 'desert',
    landable: true,
    summary:
      'A cold iron-oxide desert bearing ancient river deltas, the 4,000 km Valles Marineris canyon rift, polar ice caps, and Olympus Mons—the tallest volcano known.',
    atmosphereColor: '#e88b5a',
    atmosphereIntensity: 0.55,
    moons: [
      {
        id: 'phobos',
        name: 'Phobos',
        subtitle: 'Doomed inner Martian moon',
        summary:
          'Orbiting just 6,000 km above Mars—faster than Mars rotates—rubble-pile Phobos rises in the west and spirals slowly inward toward eventual tidal breakup.',
        radius: 0.5,
        orbitRadius: 12.5,
        orbitSpeed: 0.68,
        orbitDirection: 1,
        inclinationDeg: 1.4,
        initialAngle: 1.15,
        textureKind: 'rocky',
        irregular: true,
        stats: [
          ['Orbit Altitude', '6,000 km'],
          ['Mean Size', '22.5 km'],
          ['Gravity', '0.0057 m/s²'],
          ['Orbital Period', '7h 39m'],
          ['Mean Temp', '−40 °C'],
          ['Composition', 'Carbonaceous rock'],
        ],
        pins: [
          {
            id: '01',
            title: 'Stickney Crater',
            region: 'Leading Hemisphere · 1°N 49°W',
            metric: '9.4 km diameter',
            desc: 'A colossal impact basin nearly half the width of Phobos itself, radiating parallel tidal stress grooves across the moon’s dusty surface.',
            lat: 6,
            lon: -42,
          },
          {
            id: '02',
            title: 'Phobos Monolith',
            region: 'Stickney Ejecta Rim · 15°N',
            metric: '~85 m tall boulder',
            desc: 'A stark solitary house-sized ejecta block casting a long sharp shadow across the low-gravity regolith.',
            lat: 20,
            lon: 18,
          },
        ],
      },
      {
        id: 'deimos',
        name: 'Deimos',
        subtitle: 'Smooth dust-draped outer moon',
        summary:
          'Mars’s smaller, smoother outer moon is blanketed in fine regolith that softens its crater rims as it slowly drifts away from the Red Planet.',
        radius: 0.36,
        orbitRadius: 18.5,
        orbitSpeed: 0.38,
        orbitDirection: 1,
        inclinationDeg: 2.0,
        initialAngle: 4.05,
        textureKind: 'rocky',
        irregular: true,
        stats: [
          ['Orbit Altitude', '20,069 km'],
          ['Mean Size', '12.4 km'],
          ['Gravity', '0.003 m/s²'],
          ['Orbital Period', '30.3 hours'],
          ['Mean Temp', '−40 °C'],
          ['Albedo', '0.068 (very dark)'],
        ],
        pins: [
          {
            id: '01',
            title: 'Swift & Voltaire Craters',
            region: 'Southern Uplands · 12°N',
            metric: '2.3 km crater rim',
            desc: 'Ancient regolith-filled craters named after literary authors who imagined Martian moons centuries before their 1877 discovery.',
            lat: 14,
            lon: -22,
          },
        ],
      },
    ],
    stats: [
      ['Orbit Distance', '1.52 AU (227.9M km)'],
      ['Diameter', '6,779 km'],
      ['Surface Gravity', '3.72 m/s²'],
      ['Orbital Period', '687 days'],
      ['Moons', '2 (Phobos & Deimos)'],
      ['Mean Temp', '−65 °C'],
    ],
    pins: [
      {
        id: '01',
        title: 'Olympus Mons',
        region: 'Tharsis Rise · 18°N 133°W',
        metric: '21.9 km tall · 600 km wide',
        desc: 'A shield volcano nearly three times Everest’s height, built over hundreds of millions of years above a stationary mantle plume.',
        lat: 20,
        lon: -38,
      },
      {
        id: '02',
        title: 'Valles Marineris',
        region: 'Equatorial Rift · 14°S 59°W',
        metric: '4,000 km long · 7 km deep',
        desc: 'A colossal tectonic canyon system stretching a fifth of the way around Mars, exposing billions of years of layered basaltic crust.',
        lat: -14,
        lon: 20,
      },
      {
        id: '03',
        title: 'Planum Boreum Ice Cap',
        region: 'North Pole · 86°N',
        metric: '3.0 km water-ice depth',
        desc: 'Spiral canyons cut across a permanent dome of layered water ice blanketed each Martian winter by seasonal frozen CO₂ frost.',
        lat: 70,
        lon: 5,
      },
      {
        id: '04',
        title: 'Jezero Crater River Delta',
        region: 'Isidis Planitia Rim · 18.4°N 77.5°E',
        metric: '45 km paleolake · 3.5B yrs',
        desc: 'An ancient fan-shaped river delta rich in clay minerals and carbonates where Perseverance searches for preserved microbial biosignatures.',
        lat: 18,
        lon: 78,
      },
    ],
  },
  {
    id: 'ceres',
    name: 'Ceres',
    subtitle: 'Cryovolcanic asteroid belt dwarf planet',
    category: 'Dwarf Planet',
    swatch: '#9ca3af',
    orbitRadius: 1620,
    radius: 2.3,
    orbitSpeed: 0.014,
    orbitDirection: 1,
    rotationSpeed: 0.34,
    axialTiltDeg: 4.0,
    initialAngle: 2.45,
    eccentricity: 0.076,
    orbitalInclinationDeg: 10.6,
    ascendingNodeDeg: 80,
    argumentOfPeriapsisDeg: 73.6,
    distanceAU: '2.77 AU',
    atmosphericDensity: 0.0,
    surfaceBiome: 'barren',
    landable: true,
    summary:
      'The largest body in the Main Asteroid Belt holds a third of the belt’s mass—an icy-rocky dwarf world hiding subsurface brines that erupt as gleaming white carbonate salt domes inside Occator Crater.',
    stats: [
      ['Orbit Distance', '2.77 AU (414M km)'],
      ['Diameter', '939 km'],
      ['Surface Gravity', '0.28 m/s² (0.029 g)'],
      ['Orbital Period', '4.60 years'],
      ['Inclination', '10.6° to ecliptic'],
      ['Mean Temp', '−105 °C'],
    ],
    pins: [
      {
        id: '01',
        title: 'Occator Crater & Cerealia Facula',
        region: 'Northern Highlands · 19.8°N 239°E',
        metric: '92 km wide · sodium carbonate salts',
        desc: 'Dazzling white brine-salt deposits left behind as salty cryomagma bubbled up from a deep underground reservoir after an impact.',
        lat: 20,
        lon: -32,
      },
      {
        id: '02',
        title: 'Ahuna Mons Ice Volcano',
        region: 'Southern Hemisphere · 10°S',
        metric: '4.0 km tall cryovolcanic dome',
        desc: 'A solitary steep-sided mountain extruded slowly from frozen mud and salt-rich ice over the last 200 million years.',
        lat: -12,
        lon: 42,
      },
    ],
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    subtitle: 'Colossal storm-banded giant',
    category: 'Gas Giant',
    swatch: '#d6a374',
    orbitRadius: 2420,
    radius: 13.5,
    orbitSpeed: 0.0095,
    orbitDirection: 1,
    rotationSpeed: 0.44,
    axialTiltDeg: 3.1,
    initialAngle: 1.15,
    eccentricity: 0.049,
    orbitalInclinationDeg: 1.31,
    ascendingNodeDeg: 100,
    argumentOfPeriapsisDeg: 273.9,
    distanceAU: '5.20 AU',
    atmosphericDensity: 1.0,
    surfaceBiome: 'desert',
    summary:
      'More than twice as massive as all other planets combined, Jupiter spins in under 10 hours—stretching ammonia clouds into fierce counter-flowing jet streams, polar X-ray aurorae, and the centuries-old Great Red Spot.',
    atmosphereColor: '#e5b382',
    atmosphereIntensity: 0.48,
    magneticFieldStrength: 1.0,
    aurora: {
      primaryColor: '#818cf8',
      secondaryColor: '#e879f9',
      intensity: 0.95,
    },
    stormFeature: 'great-red-spot',
    cyclonicStorms: {
      style: 'great-red-spot',
      primaryColor: '#d95b38',
      secondaryColor: '#f6d1a4',
      intensity: 0.88,
      speed: 0.65,
      latitudeDeg: -22,
    },
    radiationBelt: {
      name: 'Jovian Radiation Torus',
      innerScale: 1.48,
      outerScale: 3.05,
      color: '#a855f7',
      intensity: 0.72,
    },
    rings: {
      innerScale: 1.24,
      outerScale: 1.54,
      style: 'jupiter',
    },
    moons: [
      {
        id: 'io',
        name: 'Io',
        subtitle: 'Hyper-volcanic sulfur world',
        summary:
          'Kneaded relentlessly by Jupiter’s immense tidal gravity, Io is the most volcanically active world in the Solar System with over 400 active volcanoes erupting sulfur plumes 300 km high.',
        radius: 1.15,
        orbitRadius: 38.0,
        orbitSpeed: 0.52,
        orbitDirection: 1,
        inclinationDeg: 0.5,
        initialAngle: 0.4,
        textureKind: 'io',
        atmosphericDensity: 0.12,
        surfaceBiome: 'volcanic',
        inEquatorialPlane: true,
        stats: [
          ['Orbit Distance', '421,700 km'],
          ['Diameter', '3,643 km'],
          ['Gravity', '1.80 m/s²'],
          ['Orbital Period', '1.77 days'],
          ['Lava Temp', 'Up to 1,600 °C'],
          ['Active Vents', '400+ volcanoes'],
        ],
        pins: [
          {
            id: '01',
            title: 'Loki Patera Lava Lake',
            region: 'Northern Plains · 13°N 51°E',
            metric: '202 km molten caldera',
            desc: 'The largest volcanic depression on Io—a vast periodically overturning crust of cooling basalt floating over magma.',
            lat: 14,
            lon: 48,
          },
          {
            id: '02',
            title: 'Pele Sulfur Plume',
            region: 'Danube Planum · 18°S',
            metric: '300 km plume height',
            desc: 'A persistent volcanic fissure venting fiery red sulfur frost in a 1,200 km ring across the surrounding plains.',
            lat: -20,
            lon: -36,
          },
        ],
      },
      {
        id: 'europa',
        name: 'Europa',
        subtitle: 'Fractured ocean ice moon',
        summary:
          'Beneath Europa’s smooth, reddish-streaked water-ice shell lies a salty global subsurface ocean holding twice as much liquid water as all of Earth’s oceans combined.',
        radius: 0.98,
        orbitRadius: 48.0,
        orbitSpeed: 0.36,
        orbitDirection: 1,
        inclinationDeg: 0.9,
        initialAngle: 2.1,
        textureKind: 'europa',
        atmosphericDensity: 0.02,
        surfaceBiome: 'icy',
        inEquatorialPlane: true,
        stats: [
          ['Orbit Distance', '671,034 km'],
          ['Diameter', '3,122 km'],
          ['Gravity', '1.31 m/s²'],
          ['Ice Shell', '15 – 25 km thick'],
          ['Ocean Depth', '~100 km salty sea'],
          ['Mean Temp', '−171 °C'],
        ],
        pins: [
          {
            id: '01',
            title: 'Conamara Chaos Terrain',
            region: 'Equatorial Ice · 9°N 87°E',
            metric: 'Jumbled rafted icebergs',
            desc: 'Broken plates of crustal ice that melted, rotated, and refroze above warm upwelling plumes from the subsurface ocean.',
            lat: 10,
            lon: 28,
          },
          {
            id: '02',
            title: 'Tidal Lineae Fissures',
            region: 'Global Crust · Double Ridges',
            metric: '1,000+ km fractures',
            desc: 'Criss-crossing reddish salt and hydrated mineral fractures flexed open and shut each 3.55-day orbit around Jupiter.',
            lat: -24,
            lon: -32,
          },
        ],
      },
      {
        id: 'ganymede',
        name: 'Ganymede',
        subtitle: 'Largest moon in the Solar System',
        summary:
          'Larger than the planet Mercury, Ganymede is the only moon known to generate its own intrinsic dipole magnetic field, creating glowing oxygen auroral ovals near its poles.',
        radius: 1.54,
        orbitRadius: 60.0,
        orbitSpeed: 0.24,
        orbitDirection: 1,
        inclinationDeg: 0.6,
        initialAngle: 3.9,
        textureKind: 'ganymede',
        inEquatorialPlane: true,
        stats: [
          ['Orbit Distance', '1.07M km'],
          ['Diameter', '5,268 km'],
          ['Gravity', '1.43 m/s²'],
          ['Orbital Period', '7.15 days'],
          ['Magnetosphere', 'Active dipole field'],
          ['Mean Temp', '−163 °C'],
        ],
        pins: [
          {
            id: '01',
            title: 'Galileo Regio Dark Plains',
            region: 'Northern Hemisphere · 47°N',
            metric: '4B yr ancient crust',
            desc: 'A vast dark, heavily cratered clay-dusted plateau preserving multi-ring impact furrows from Ganymede’s earliest epoch.',
            lat: 36,
            lon: -20,
          },
          {
            id: '02',
            title: 'Uruk Sulcus Grooved Belt',
            region: 'Equatorial Tectonic Zone',
            metric: 'Bright tectonic ice ridges',
            desc: 'Parallel light-colored tectonic troughs carved when internal heating expanded Ganymede’s icy mantle.',
            lat: -8,
            lon: 32,
          },
        ],
      },
      {
        id: 'callisto',
        name: 'Callisto',
        subtitle: 'Ancient crater-saturated ice giant moon',
        summary:
          'Orbiting outside Jupiter’s harshest radiation belts, dark ancient Callisto carries the oldest, most heavily cratered icy surface in the Solar System.',
        radius: 1.38,
        orbitRadius: 74.0,
        orbitSpeed: 0.16,
        orbitDirection: 1,
        inclinationDeg: 1.2,
        initialAngle: 5.3,
        textureKind: 'callisto',
        inEquatorialPlane: true,
        stats: [
          ['Orbit Distance', '1.88M km'],
          ['Diameter', '4,821 km'],
          ['Gravity', '1.24 m/s²'],
          ['Orbital Period', '16.69 days'],
          ['Surface Age', '~4.5B years'],
          ['Mean Temp', '−139 °C'],
        ],
        pins: [
          {
            id: '01',
            title: 'Valhalla Multi-Ring Basin',
            region: 'Leading Hemisphere · 15°N',
            metric: '3,800 km concentric rings',
            desc: 'A colossal bullseye of bright concentric ice fractures frozen around a giant ancient impact into slushy subsurface layers.',
            lat: 16,
            lon: 22,
          },
        ],
      },
    ],
    stats: [
      ['Orbit Distance', '5.20 AU (778.5M km)'],
      ['Diameter', '139,820 km'],
      ['Surface Gravity', '24.79 m/s²'],
      ['Rotation', '9.9 hours'],
      ['Moons', '95 confirmed'],
      ['Cloud-Top Temp', '−110 °C'],
    ],
    pins: [
      {
        id: '01',
        title: 'Great Red Spot',
        region: 'South Tropical Zone · 22°S',
        metric: '16,350 km wide · 430 km/h',
        desc: 'A towering high-pressure anticyclone wider than Earth, churning crimson-tinted ammonia and ammonium hydrosulfide clouds for over 300 years.',
        lat: -22,
        lon: 18,
      },
      {
        id: '02',
        title: 'Equatorial Jet Belts',
        region: 'Zonal Bands · 10°N–15°S',
        metric: '540 km/h east-west shear',
        desc: 'Alternating bright ammonia zones and warm dark belts are sculpted by rapid 9.9-hour rotation and deep internal convective heat.',
        lat: 12,
        lon: -32,
      },
      {
        id: '03',
        title: 'Polar Cyclone Octagon',
        region: 'North Polar Region · 84°N',
        metric: '8 encircling cyclones',
        desc: 'Spacecraft flybys uncovered geometric clusters of massive blue-tinted storms locked tightly around both Jovian poles.',
        lat: 68,
        lon: -10,
      },
    ],
  },
  {
    id: 'saturn',
    name: 'Saturn',
    subtitle: 'Ringed golden gas giant',
    category: 'Gas Giant',
    swatch: '#e8cf94',
    orbitRadius: 3480,
    radius: 11.2,
    orbitSpeed: 0.0068,
    orbitDirection: 1,
    rotationSpeed: 0.39,
    axialTiltDeg: 26.7,
    initialAngle: 2.85,
    eccentricity: 0.056,
    orbitalInclinationDeg: 2.49,
    ascendingNodeDeg: 113,
    argumentOfPeriapsisDeg: 339.4,
    distanceAU: '9.58 AU',
    atmosphericDensity: 1.0,
    surfaceBiome: 'desert',
    summary:
      'Adorned by the Solar System’s most dazzling ring system—billions of glistening water-ice particles spanning 282,000 kilometers yet often just ten meters thick—and crowned by a six-sided polar jet stream.',
    atmosphereColor: '#edd7a4',
    atmosphereIntensity: 0.44,
    magneticFieldStrength: 0.64,
    aurora: {
      primaryColor: '#60a5fa',
      secondaryColor: '#c084fc',
      intensity: 0.78,
    },
    stormFeature: 'north-hexagon',
    cyclonicStorms: {
      style: 'north-hexagon',
      primaryColor: '#f5d896',
      secondaryColor: '#67b8d6',
      intensity: 0.82,
      speed: 0.56,
      latitudeDeg: 78,
    },
    radiationBelt: {
      name: 'Kronian Radiation Ring',
      innerScale: 1.65,
      outerScale: 2.65,
      color: '#93c5fd',
      intensity: 0.36,
    },
    rings: {
      innerScale: 1.28,
      outerScale: 2.42,
      style: 'saturn',
    },
    moons: [
      {
        id: 'mimas',
        name: 'Mimas',
        subtitle: 'Herschel-cratered Death Star ice moon',
        summary:
          'Orbiting just beyond Saturn’s A Ring, tiny icy Mimas sculpts the 4,800 km Cassini Division through orbital resonance and bears the colossal 130 km Herschel impact basin.',
        radius: 0.54,
        orbitRadius: 41.0,
        orbitSpeed: 0.66,
        orbitDirection: 1,
        inclinationDeg: 1.5,
        initialAngle: 5.2,
        textureKind: 'icy',
        inEquatorialPlane: true,
        stats: [
          ['Orbit Distance', '185,539 km'],
          ['Diameter', '396 km'],
          ['Gravity', '0.064 m/s²'],
          ['Herschel Crater', '130 km wide'],
          ['Orbital Period', '22.6 hours'],
          ['Mean Temp', '−209 °C'],
        ],
        pins: [
          {
            id: '01',
            title: 'Herschel Crater Central Peak',
            region: 'Leading Hemisphere · 3°S',
            metric: '6 km central ice spire',
            desc: 'An impact nearly large enough to shatter Mimas left a 10 km-deep bowl and shock fractures visible on the opposite side of the moon.',
            lat: -3,
            lon: 22,
          },
          {
            id: '02',
            title: 'Cassini Resonance Horizon',
            region: 'Sub-Saturnian Plains · 8°N',
            metric: '2:1 ring resonance',
            desc: 'Standing on Mimas’s sub-Saturnian face places Saturn’s golden rings looming razor-sharp across half the sky.',
            lat: 8,
            lon: -16,
          },
        ],
      },
      {
        id: 'enceladus',
        name: 'Enceladus',
        subtitle: 'Cryovolcanic ocean geyser moon',
        summary:
          'Reflecting nearly 100% of sunlight off fresh snow, tiny Enceladus blasts supersonic jets of salty ocean water and organic molecules straight into Saturn’s E Ring.',
        radius: 0.64,
        orbitRadius: 48.0,
        orbitSpeed: 0.52,
        orbitDirection: 1,
        inclinationDeg: 0.4,
        initialAngle: 0.85,
        textureKind: 'enceladus',
        atmosphericDensity: 0.05,
        surfaceBiome: 'icy',
        inEquatorialPlane: true,
        stats: [
          ['Orbit Distance', '238,000 km'],
          ['Diameter', '504 km'],
          ['Gravity', '0.113 m/s²'],
          ['Albedo', '0.99 (brightest body)'],
          ['Plume Speed', '1,400 km/h jets'],
          ['Mean Temp', '−198 °C'],
        ],
        pins: [
          {
            id: '01',
            title: 'Damascus Tiger Stripes',
            region: 'South Polar Terrain · 80°S',
            metric: '100+ water-ice geysers',
            desc: 'Four warm parallel fractures venting hydrothermal ocean spray rich in silica nanoparticles and molecular hydrogen.',
            lat: -74,
            lon: 12,
          },
          {
            id: '02',
            title: 'Sarandib Planitia Snowfields',
            region: 'Equatorial Plains · 10°N',
            metric: 'Fresh icefall blanket',
            desc: 'Gently rolling snowdrifts accumulated from millions of years of cryo-plume ice crystals falling back to the surface.',
            lat: 16,
            lon: -24,
          },
        ],
      },
      {
        id: 'rhea',
        name: 'Rhea',
        subtitle: 'Bright ice-cliffed Saturnian moon',
        summary:
          'Saturn’s second-largest moon is a heavily cratered ball of dirty water ice scarred by bright tectonic fracture cliffs gleaming across its trailing hemisphere.',
        radius: 0.92,
        orbitRadius: 57.0,
        orbitSpeed: 0.35,
        orbitDirection: 1,
        inclinationDeg: 0.6,
        initialAngle: 2.7,
        textureKind: 'icy',
        inEquatorialPlane: true,
        stats: [
          ['Orbit Distance', '527,108 km'],
          ['Diameter', '1,527 km'],
          ['Gravity', '0.264 m/s²'],
          ['Orbital Period', '4.52 days'],
          ['Mean Temp', '−174 °C'],
          ['Composition', '75% ice · 25% rock'],
        ],
        pins: [
          {
            id: '01',
            title: 'Inktomi Ray Crater',
            region: 'Trailing Ice Plains · 14°S',
            metric: '47 km bright ice ejecta',
            desc: 'A geologically young impact that excavated gleaming pure water-ice rays across Rhea’s darker ancient terrain.',
            lat: -14,
            lon: 30,
          },
        ],
      },
      {
        id: 'titan',
        name: 'Titan',
        subtitle: 'Golden hazy world of methane seas',
        summary:
          'The only moon with a dense nitrogen atmosphere and liquid surface seas, Titan features freezing methane rivers, vast organic sand dunes, and a thick amber photochemical haze.',
        radius: 1.62,
        orbitRadius: 69.0,
        orbitSpeed: 0.22,
        orbitDirection: 1,
        inclinationDeg: 0.5,
        initialAngle: 4.5,
        textureKind: 'titan',
        atmosphereColor: '#f5a94c',
        atmosphericDensity: 0.92,
        surfaceBiome: 'desert',
        inEquatorialPlane: true,
        stats: [
          ['Orbit Distance', '1.22M km'],
          ['Diameter', '5,149 km'],
          ['Surface Pressure', '1.45 bar N₂'],
          ['Gravity', '1.35 m/s²'],
          ['Surface Temp', '−179 °C'],
          ['Surface Lakes', 'Liquid CH₄ & C₂H₆'],
        ],
        pins: [
          {
            id: '01',
            title: 'Huygens Landing Site',
            region: 'Adiri Edge · 10.3°S 167.7°E',
            metric: 'Jan 14, 2005 touchdown',
            desc: 'An icy hydrocarbon plain strewn with rounded water-ice cobbles photographed by ESA’s Huygens lander—the farthest landing ever achieved.',
            lat: -10,
            lon: 24,
          },
          {
            id: '02',
            title: 'Kraken Mare Hydrocarbon Sea',
            region: 'North Polar Basin · 68°N',
            metric: '400,000 km² methane sea',
            desc: 'Titan’s largest liquid methane-ethane ocean, deeper than 160 meters with braided shoreline deltas and calm oily waves.',
            lat: 64,
            lon: -28,
          },
        ],
      },
      {
        id: 'iapetus',
        name: 'Iapetus',
        subtitle: 'Two-tone walnut-ridged moon',
        summary:
          'Split starkly between a soot-dark leading face and snow-bright trailing face, Iapetus is girdled along its equator by a towering 20 km mountain ridge.',
        radius: 0.85,
        orbitRadius: 84.0,
        orbitSpeed: 0.13,
        orbitDirection: 1,
        inclinationDeg: 15.5,
        initialAngle: 1.9,
        textureKind: 'iapetus',
        stats: [
          ['Orbit Distance', '3.56M km'],
          ['Diameter', '1,469 km'],
          ['Equatorial Ridge', '20 km tall'],
          ['Orbital Period', '79.3 days'],
          ['Inclination', '15.5° (ring view)'],
          ['Mean Temp', '−143 °C'],
        ],
        pins: [
          {
            id: '01',
            title: 'Equatorial Mountain Wall',
            region: 'Cassini Regio · 0° Equator',
            metric: '1,300 km long · 20 km high',
            desc: 'A razor-straight mountain range hugging Iapetus’s equator like the seam of a giant walnut shell.',
            lat: 0,
            lon: -18,
          },
        ],
      },
    ],
    stats: [
      ['Orbit Distance', '9.58 AU (1.43B km)'],
      ['Diameter', '116,460 km'],
      ['Ring Span', '282,000 km'],
      ['Rotation', '10.7 hours'],
      ['Moons', '146 confirmed'],
      ['Cloud-Top Temp', '−140 °C'],
    ],
    pins: [
      {
        id: '01',
        title: 'Cassini Division & A/B Rings',
        region: 'Ring Plane · 117,500 km',
        metric: '4,800 km resonance gap',
        desc: 'Orbital resonance with the icy moon Mimas sweeps clean a dramatic dark gap separating the dense bright B Ring from the outer A Ring.',
        lat: -4,
        lon: 56,
      },
      {
        id: '02',
        title: 'North Polar Hexagon',
        region: 'North Pole · 78°N',
        metric: '29,000 km standing wave',
        desc: 'A persistent six-sided jet stream spinning around a central polar vortex, large enough to enclose two Earths side by side.',
        lat: 68,
        lon: -14,
      },
      {
        id: '03',
        title: 'Equatorial Methane Bands',
        region: 'Upper Troposphere · 8°N',
        metric: '1,800 km/h peak winds',
        desc: 'Pale champagne ammonia haze blankets supersonic equatorial winds—the second fastest planetary jet streams in the Solar System.',
        lat: 10,
        lon: -26,
      },
    ],
  },
  {
    id: 'uranus',
    name: 'Uranus',
    subtitle: 'Sideways glacier ice giant',
    category: 'Ice Giant',
    swatch: '#7ee0ea',
    orbitRadius: 4720,
    radius: 8.2,
    orbitSpeed: 0.0046,
    orbitDirection: 1,
    rotationSpeed: -0.28,
    axialTiltDeg: 97.8,
    initialAngle: 4.4,
    eccentricity: 0.046,
    orbitalInclinationDeg: 0.77,
    ascendingNodeDeg: 74,
    argumentOfPeriapsisDeg: 96.9,
    distanceAU: '19.2 AU',
    atmosphericDensity: 1.0,
    surfaceBiome: 'icy',
    summary:
      'Tilted 97.8 degrees onto its side, Uranus rolls around the Sun on its equator, giving each pole 42 years of continuous sunlight followed by 42 years of dark winter.',
    atmosphereColor: '#8be8f2',
    atmosphereIntensity: 0.65,
    magneticFieldStrength: 0.36,
    aurora: {
      primaryColor: '#67e8f9',
      secondaryColor: '#a5b4fc',
      intensity: 0.52,
    },
    cyclonicStorms: {
      style: 'polar-vortex',
      primaryColor: '#67e8f9',
      secondaryColor: '#e0f7ff',
      intensity: 0.72,
      speed: 0.46,
      latitudeDeg: 68,
    },
    radiationBelt: {
      name: 'Uranian Tilted Radiation Belt',
      innerScale: 1.48,
      outerScale: 2.85,
      color: '#67e8f9',
      intensity: 0.58,
    },
    rings: {
      innerScale: 1.36,
      outerScale: 2.02,
      style: 'uranus',
    },
    moons: [
      {
        id: 'miranda',
        name: 'Miranda',
        subtitle: 'Frankenstein cliff moon of Uranus',
        summary:
          'Orbiting vertically inside Uranus’s sideways equatorial plane, small icy Miranda boasts patchwork tectonic coronae and Verona Rupes—the tallest sheer cliff in the Solar System.',
        radius: 0.52,
        orbitRadius: 28.0,
        orbitSpeed: 0.6,
        orbitDirection: 1,
        inclinationDeg: 4.2,
        initialAngle: 0.55,
        textureKind: 'icy',
        inEquatorialPlane: true,
        stats: [
          ['Orbit Distance', '129,390 km'],
          ['Diameter', '472 km'],
          ['Tallest Cliff', '20 km Verona Rupes'],
          ['Orbital Period', '1.41 days'],
          ['Gravity', '0.079 m/s²'],
          ['Mean Temp', '−213 °C'],
        ],
        pins: [
          {
            id: '01',
            title: 'Verona Rupes Ice Cliff',
            region: 'Southern Fault Scarp · 18°S',
            metric: '20 km sheer drop',
            desc: 'A towering ice canyon wall ten times deeper than Earth’s Grand Canyon; a dropped rock takes 12 minutes to reach the floor.',
            lat: -18,
            lon: 24,
          },
        ],
      },
      {
        id: 'ariel',
        name: 'Ariel',
        subtitle: 'Brightest canyon-carved Uranian moon',
        summary:
          'The brightest and most geologically resurfaced moon of Uranus, Ariel is laced with smooth cryovolcanic plains and sweeping fault-bounded rift valleys.',
        radius: 0.78,
        orbitRadius: 34.0,
        orbitSpeed: 0.45,
        orbitDirection: 1,
        inclinationDeg: 0.3,
        initialAngle: 1.75,
        textureKind: 'enceladus',
        inEquatorialPlane: true,
        stats: [
          ['Orbit Distance', '191,020 km'],
          ['Diameter', '1,158 km'],
          ['Gravity', '0.249 m/s²'],
          ['Orbital Period', '2.52 days'],
          ['Mean Temp', '−213 °C'],
          ['Key Feature', 'Kachina Chasmata'],
        ],
        pins: [
          {
            id: '01',
            title: 'Kachina Chasmata Rift',
            region: 'Southern Rift Belt · 33°S',
            metric: '622 km glacial canyon',
            desc: 'Deep parallel graben canyons floored by smooth, recently frozen ammonia-water ice flows.',
            lat: -32,
            lon: 18,
          },
        ],
      },
      {
        id: 'umbriel',
        name: 'Umbriel',
        subtitle: 'Charcoal-dark ancient Uranian moon',
        summary:
          'The darkest of Uranus’s major moons, Umbriel preserves an ancient heavily cratered crust coated in radiation-darkened organic frost, punctuated by a single mysterious bright crater.',
        radius: 0.78,
        orbitRadius: 40.0,
        orbitSpeed: 0.35,
        orbitDirection: 1,
        inclinationDeg: 0.4,
        initialAngle: 3.35,
        textureKind: 'callisto',
        inEquatorialPlane: true,
        stats: [
          ['Orbit Distance', '266,000 km'],
          ['Diameter', '1,169 km'],
          ['Gravity', '0.250 m/s²'],
          ['Orbital Period', '4.14 days'],
          ['Albedo', '0.21 (darkest)'],
          ['Mean Temp', '−198 °C'],
        ],
        pins: [
          {
            id: '01',
            title: 'Wunda Bright-Ring Crater',
            region: 'Equatorial Dark Plains · 7°S',
            metric: '131 km CO₂ frost ring',
            desc: 'A gleaming ring of pure bright carbon-dioxide ice standing out sharply against Umbriel’s soot-dark highlands.',
            lat: -7,
            lon: 26,
          },
        ],
      },
      {
        id: 'titania',
        name: 'Titania',
        subtitle: 'Canyon-cut giant moon of Uranus',
        summary:
          'Uranus’s largest moon is half water ice and half rocky silicate, crisscrossed by 1,500 km fault canyons carved when its freezing interior expanded.',
        radius: 1.0,
        orbitRadius: 47.0,
        orbitSpeed: 0.26,
        orbitDirection: 1,
        inclinationDeg: 0.6,
        initialAngle: 2.45,
        textureKind: 'icy',
        inEquatorialPlane: true,
        stats: [
          ['Orbit Distance', '435,910 km'],
          ['Diameter', '1,577 km'],
          ['Gravity', '0.379 m/s²'],
          ['Orbital Period', '8.71 days'],
          ['Mean Temp', '−203 °C'],
          ['Key Feature', 'Messina Chasmata'],
        ],
        pins: [
          {
            id: '01',
            title: 'Messina Chasmata Rift',
            region: 'Equatorial Rift · 33°S',
            metric: '1,492 km fault canyon',
            desc: 'A sweeping icy rift valley exposing bright frost layers along steep fault scarps across Titania’s face.',
            lat: -28,
            lon: -16,
          },
        ],
      },
      {
        id: 'oberon',
        name: 'Oberon',
        subtitle: 'Outermost ancient ice-rock moon',
        summary:
          'Dark, reddish-tinted Oberon marks the outer frontier of Uranus’s sideways moon system, dotted with craters floored by mysterious dark carbonaceous ice.',
        radius: 0.94,
        orbitRadius: 55.0,
        orbitSpeed: 0.19,
        orbitDirection: 1,
        inclinationDeg: 0.8,
        initialAngle: 4.6,
        textureKind: 'rocky',
        inEquatorialPlane: true,
        stats: [
          ['Orbit Distance', '583,520 km'],
          ['Diameter', '1,523 km'],
          ['Gravity', '0.346 m/s²'],
          ['Orbital Period', '13.46 days'],
          ['Mean Temp', '−198 °C'],
          ['Peak Mountain', '11 km limb spire'],
        ],
        pins: [
          {
            id: '01',
            title: 'Hamlet Dark-Floor Crater',
            region: 'Southern Highlands · 46°S',
            metric: '206 km impact basin',
            desc: 'A broad crater rimmed with bright fresh ice rays surrounding a dark upwelling pool of frozen carbon-rich slush.',
            lat: -36,
            lon: 20,
          },
        ],
      },
    ],
    stats: [
      ['Orbit Distance', '19.2 AU (2.87B km)'],
      ['Diameter', '50,724 km'],
      ['Axial Tilt', '97.8° sideways'],
      ['Orbital Period', '84.0 years'],
      ['Moons', '28 confirmed'],
      ['Cloud-Top Temp', '−195 °C'],
    ],
    pins: [
      {
        id: '01',
        title: 'Methane Cyan Haze',
        region: 'Stratosphere · 2.3% CH₄',
        metric: '−224 °C coldest atmosphere',
        desc: 'Upper-atmosphere methane absorbs red wavelengths of sunlight, reflecting an ethereal pale aquamarine glow across a deep water-ammonia mantle.',
        lat: 18,
        lon: -20,
      },
      {
        id: '02',
        title: 'Epsilon Dark Ring Arc',
        region: 'Equatorial Plane · 51,150 km',
        metric: '13 narrow vertical rings',
        desc: 'Shepherded by tiny moons Cordelia and Ophelia, Uranus’s charcoal-dark boulder rings orbit nearly vertically relative to the ecliptic.',
        lat: -14,
        lon: 48,
      },
      {
        id: '03',
        title: '42-Year Polar Hood',
        region: 'Sunlit Pole · 80°N',
        metric: '84-year seasonal cycle',
        desc: 'Extreme axial tilt causes a bright photochemical aerosol hood to form over whichever pole faces the Sun during its multi-decade summer.',
        lat: 54,
        lon: 18,
      },
    ],
  },
  {
    id: 'neptune',
    name: 'Neptune',
    subtitle: 'Supersonic cobalt ice giant',
    category: 'Ice Giant',
    swatch: '#3a75ff',
    orbitRadius: 5980,
    radius: 8.0,
    orbitSpeed: 0.0034,
    orbitDirection: 1,
    rotationSpeed: 0.29,
    axialTiltDeg: 28.3,
    initialAngle: 0.18,
    eccentricity: 0.014,
    orbitalInclinationDeg: 1.77,
    ascendingNodeDeg: 131,
    argumentOfPeriapsisDeg: 276.3,
    distanceAU: '30.1 AU',
    atmosphericDensity: 1.0,
    surfaceBiome: 'icy',
    summary:
      'Orbiting thirty times farther from the Sun than Earth, deep-azure Neptune radiates over twice the heat it receives, powering 2,100 km/h supersonic winds and bright methane cirrus clouds.',
    atmosphereColor: '#4a85ff',
    atmosphereIntensity: 0.72,
    magneticFieldStrength: 0.34,
    aurora: {
      primaryColor: '#38bdf8',
      secondaryColor: '#818cf8',
      intensity: 0.48,
    },
    cyclonicStorms: {
      style: 'dark-vortex',
      primaryColor: '#1d3c9c',
      secondaryColor: '#e0f2fe',
      intensity: 0.84,
      speed: 0.74,
      latitudeDeg: -20,
    },
    radiationBelt: {
      name: 'Neptunian Magnetospheric Belt',
      innerScale: 1.5,
      outerScale: 2.95,
      color: '#60a5fa',
      intensity: 0.62,
    },
    rings: {
      innerScale: 1.34,
      outerScale: 1.82,
      style: 'neptune',
    },
    moons: [
      {
        id: 'proteus',
        name: 'Proteus',
        subtitle: 'Boxy dark inner moon of Neptune',
        summary:
          'Hovering just outside Neptune’s faint sapphire rings, dark polyhedral Proteus is nearly as big as an irregular moon can grow before gravity pulls it round.',
        radius: 0.48,
        orbitRadius: 25.0,
        orbitSpeed: 0.52,
        orbitDirection: 1,
        inclinationDeg: 0.6,
        initialAngle: 1.4,
        textureKind: 'rocky',
        irregular: true,
        inEquatorialPlane: true,
        stats: [
          ['Orbit Distance', '117,647 km'],
          ['Mean Size', '420 km'],
          ['Gravity', '0.07 m/s²'],
          ['Orbital Period', '26.9 hours'],
          ['Albedo', '0.096 (soot-dark)'],
          ['Mean Temp', '−222 °C'],
        ],
        pins: [
          {
            id: '01',
            title: 'Pharos Impact Crater',
            region: 'Equatorial Face · 2°S',
            metric: '255 km giant bowl',
            desc: 'A massive basin spanning more than half of Proteus’s diameter, nearly shattering the moon when it formed.',
            lat: -2,
            lon: 18,
          },
        ],
      },
      {
        id: 'triton',
        name: 'Triton',
        subtitle: 'Captured retrograde Kuiper Belt moon',
        summary:
          'Orbiting backward around Neptune, freezing nitrogen-frosted Triton is a captured Kuiper Belt dwarf world with active dark nitrogen geysers and wrinkled cantaloupe terrain.',
        radius: 1.22,
        orbitRadius: 37.0,
        orbitSpeed: 0.28,
        orbitDirection: -1,
        inclinationDeg: 23.0,
        initialAngle: 3.7,
        textureKind: 'triton',
        atmosphericDensity: 0.16,
        surfaceBiome: 'icy',
        stats: [
          ['Orbit Distance', '354,759 km'],
          ['Diameter', '2,707 km'],
          ['Orbit Direction', 'Retrograde (backward)'],
          ['Gravity', '0.78 m/s²'],
          ['Surface Temp', '−235 °C (38 K)'],
          ['Geysers', '8 km nitrogen plumes'],
        ],
        pins: [
          {
            id: '01',
            title: 'South Polar Nitrogen Geysers',
            region: 'Uhlanga Regio · 55°S',
            metric: '8 km dark wind streaks',
            desc: 'Subsurface solar heating vaporizes translucent nitrogen ice, shooting dark organic dust plumes 8 km high into thin winds.',
            lat: -52,
            lon: 22,
          },
          {
            id: '02',
            title: 'Bubembe Cantaloupe Terrain',
            region: 'Western Equatorial Belt · 18°N',
            metric: 'Dimpled cryotectonic frost',
            desc: 'Bizarre 30 km dimpled ridges resembling cantaloupe skin, formed by slow overturning diapirs of dense and buoyant ices.',
            lat: 18,
            lon: -28,
          },
        ],
      },
    ],
    stats: [
      ['Orbit Distance', '30.1 AU (4.50B km)'],
      ['Diameter', '49,244 km'],
      ['Peak Winds', '2,100 km/h'],
      ['Orbital Period', '164.8 years'],
      ['Moons', '16 confirmed'],
      ['Cloud-Top Temp', '−200 °C'],
    ],
    pins: [
      {
        id: '01',
        title: 'Dark Vortex Systems',
        region: 'Southern Mid-Latitudes · 20°S',
        metric: '13,000 km storm span',
        desc: 'Enormous anticyclonic dark vortices periodically form and drift through Neptune’s azure clouds, rimmed by bright white companion clouds.',
        lat: -20,
        lon: 24,
      },
      {
        id: '02',
        title: 'Supersonic Methane Cirrus',
        region: 'High Troposphere · 50 km',
        metric: '2,100 km/h jet winds',
        desc: 'Crystalline frozen-methane streaks race faster than the speed of sound above darker cobalt cloud decks, casting distinct shadows below.',
        lat: 22,
        lon: -28,
      },
      {
        id: '03',
        title: 'Internal Heat Engine',
        region: 'Superionic Mantle · Deep Core',
        metric: '2.6× radiated energy',
        desc: 'Despite faint sunlight at 30 AU, intense internal heat drives vigorous atmospheric convection and an off-center, tilted magnetic field.',
        lat: -42,
        lon: -18,
      },
    ],
  },
  {
    id: 'pluto',
    name: 'Pluto',
    subtitle: 'Heart-glacier Kuiper dwarf world',
    category: 'Dwarf Planet',
    swatch: '#d6bfa8',
    orbitRadius: 6850,
    radius: 2.7,
    orbitSpeed: 0.0028,
    orbitDirection: -1,
    rotationSpeed: -0.11,
    axialTiltDeg: 122.5,
    initialAngle: 1.95,
    eccentricity: 0.249,
    orbitalInclinationDeg: 17.16,
    ascendingNodeDeg: 110,
    argumentOfPeriapsisDeg: 113.8,
    distanceAU: '39.5 AU',
    atmosphericDensity: 0.08,
    surfaceBiome: 'icy',
    landable: true,
    atmosphereColor: '#7dd3fc',
    atmosphereIntensity: 0.55,
    summary:
      'Orbiting on a steeply tilted, eccentric retrograde Kuiper Belt trajectory, Pluto forms a binary dance with Charon and showcases vast convecting nitrogen glaciers and towering water-ice mountains.',
    moons: [
      {
        id: 'charon',
        name: 'Charon',
        subtitle: 'Pluto’s mutually locked binary partner',
        summary:
          'Half as wide as Pluto itself, gray water-ice Charon and Pluto keep the same face locked toward each other permanently, crowned by Charon’s rust-red polar Mordor Macula.',
        radius: 1.3,
        orbitRadius: 17.5,
        orbitSpeed: 0.24,
        orbitDirection: -1,
        inclinationDeg: 0.2,
        initialAngle: 0.9,
        textureKind: 'charon',
        inEquatorialPlane: true,
        atmosphericDensity: 0.0,
        surfaceBiome: 'icy',
        stats: [
          ['Separation', '19,591 km'],
          ['Diameter', '1,212 km'],
          ['Gravity', '0.288 m/s²'],
          ['Orbital Period', '6.39 days (locked)'],
          ['North Pole', 'Mordor Macula tholins'],
          ['Mean Temp', '−220 °C'],
        ],
        pins: [
          {
            id: '01',
            title: 'Mordor Macula Polar Cap',
            region: 'North Pole · 72°N',
            metric: '475 km crimson tholin basin',
            desc: 'Escaping methane gas from Pluto freezes onto Charon’s freezing pole and cooks under ultraviolet starlight into dark reddish hydrocarbons.',
            lat: 68,
            lon: 14,
          },
          {
            id: '02',
            title: 'Serenity Chasma Rift',
            region: 'Equatorial Belt · 12°N',
            metric: '1,800 km long · 9 km deep',
            desc: 'A colossal canyon belt torn open across Charon’s equator when its ancient subsurface ocean froze and expanded.',
            lat: 12,
            lon: -24,
          },
        ],
      },
    ],
    stats: [
      ['Orbit Distance', '39.5 AU (29.7–49.3 AU)'],
      ['Diameter', '2,377 km'],
      ['Orbit Tilt', '17.16° · e = 0.249'],
      ['Rotation', '6.39 d (Retrograde)'],
      ['Moons', '5 (Charon binary)'],
      ['Surface Temp', '−229 °C (44 K)'],
    ],
    pins: [
      {
        id: '01',
        title: 'Sputnik Planitia Nitrogen Heart',
        region: 'Tombaugh Regio · 25°N 175°E',
        metric: '1,000 km convecting ice basin',
        desc: 'A dazzling bright heart-shaped sea of slowly overturning solid nitrogen glacier polygons bordered by 3,500 m water-ice peaks.',
        lat: 22,
        lon: 18,
      },
      {
        id: '02',
        title: 'Cthulhu Macula Dark Tholins',
        region: 'Equatorial Belt · 8°S',
        metric: '3,000 km crimson expanse',
        desc: 'Ancient cratered highlands draped in dark reddish-brown organic tholin soot synthesized in Pluto’s tenuous blue nitrogen haze.',
        lat: -10,
        lon: -38,
      },
      {
        id: '03',
        title: 'Wright Mons Cryovolcano',
        region: 'Southern Ice Highlands · 21°S',
        metric: '4 km tall · 150 km wide',
        desc: 'A massive hummocky ice-volcano edifice with a deep central depression formed by repeated eruptions of cold water-ammonia slush.',
        lat: -24,
        lon: 28,
      },
    ],
  },
];

/** Canonical lookup for Sol System dwarf worlds (Ceres, Pluto, and binary partner Charon) */
export const DWARF_WORLD_IDS = ['ceres', 'pluto', 'charon'] as const;

export function getDwarfWorlds(): Array<{
  id: string;
  name: string;
  kind: 'dwarf-planet' | 'binary-dwarf-moon';
  hostPlanetId?: string;
  data: PlanetData | MoonData;
}> {
  const result: Array<{
    id: string;
    name: string;
    kind: 'dwarf-planet' | 'binary-dwarf-moon';
    hostPlanetId?: string;
    data: PlanetData | MoonData;
  }> = [];
  for (const body of SOLAR_BODIES) {
    if (body.id === 'ceres' || body.id === 'pluto') {
      result.push({ id: body.id, name: body.name, kind: 'dwarf-planet', data: body });
      if (body.moons) {
        for (const moon of body.moons) {
          if (moon.id === 'charon') {
            result.push({
              id: moon.id,
              name: moon.name,
              kind: 'binary-dwarf-moon',
              hostPlanetId: body.id,
              data: moon,
            });
          }
        }
      }
    }
  }
  return result;
}

