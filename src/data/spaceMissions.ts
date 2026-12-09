export interface SatelliteShellInfo {
  id: 'leo' | 'meo' | 'geo' | 'l2';
  code: string;
  name: string;
  altitudeLabel: string;
  orbitalPeriod: string;
  orbitalSpeed: string;
  color: string;
  shellRadiusScale: number;
  summary: string;
  notableCraft: Array<{
    name: string;
    altitude: string;
    role: string;
  }>;
}

export interface DeepSpaceProbeData {
  id: string;
  name: string;
  agency: string;
  launchYear: number;
  status: 'Active' | 'Active · Interstellar' | 'Inactive · Historic';
  distanceAU: string;
  distanceKm: string;
  region: string;
  speedKms: string;
  swatch: string;
  /** 3D position in our scaled solar system scene */
  sceneRadius: number;
  sceneAngle: number;
  sceneElevation: number;
  probeKind: 'interstellar' | 'solar' | 'orbiter' | 'telescope';
  summary: string;
  highlights: string[];
}

export interface HeliosphereZoneData {
  id: string;
  name: string;
  distanceAU: string;
  color: string;
  summary: string;
  metric: string;
}

export type SpaceRegionId = 'inner-heliosphere' | 'heliosheath' | 'interstellar';

export interface DeepSpaceBoundaryMarker {
  id: 'heliopause';
  name: string;
  distanceAU: string;
  swatch: string;
  sceneRadius: number;
  sceneAngle: number;
  sceneElevation: number;
  summary: string;
}

export const DEEP_SPACE_BOUNDARIES = {
  TERMINATION_SHOCK_RADIUS: 7850,
  HELIOPAUSE_RADIUS: 8800,
  INTERSTELLAR_MAX_RADIUS: 12400,
} as const;

export const HELIOPAUSE_MARKER: DeepSpaceBoundaryMarker = {
  id: 'heliopause',
  name: 'Heliopause Boundary',
  distanceAU: '121 AU',
  swatch: '#c084fc',
  sceneRadius: DEEP_SPACE_BOUNDARIES.HELIOPAUSE_RADIUS,
  sceneAngle: 0.72,
  sceneElevation: 12,
  summary:
    'The outer magnetic frontier of the Solar System where solar wind gives way to the interstellar medium. Fly past the Termination Shock (85 AU) and cross this gate into Interstellar Space.',
};

export const EARTH_SATELLITE_SHELLS: SatelliteShellInfo[] = [
  {
    id: 'leo',
    code: 'LEO',
    name: 'Low Earth Orbit',
    altitudeLabel: '160 – 2,000 km',
    orbitalPeriod: '~90 – 127 min',
    orbitalSpeed: '7.8 km/s',
    color: '#38bdf8',
    shellRadiusScale: 1.32,
    summary:
      'Closest active orbital band to Earth. Spacecraft here race around the globe every 90 minutes, ideal for crewed stations, ultra-sharp imaging, and low-latency broadband constellations.',
    notableCraft: [
      { name: 'International Space Station (ISS)', altitude: '408 km', role: 'Crewed microgravity research laboratory since 2000' },
      { name: 'Tiangong Space Station', altitude: '390 km', role: 'Modular orbital science station in 41.5° inclination' },
      { name: 'Hubble Space Telescope', altitude: '540 km', role: '2.4 m optical/UV space observatory above atmospheric blur' },
      { name: 'Starlink & Earth-Obs Swarms', altitude: '540 – 705 km', role: 'Low-latency broadband & Landsat/Sentinel climate imaging' },
    ],
  },
  {
    id: 'meo',
    code: 'MEO',
    name: 'Medium Earth Orbit',
    altitudeLabel: '2,000 – 35,786 km',
    orbitalPeriod: '2 – 24 hours',
    orbitalSpeed: '3.9 km/s',
    color: '#34d399',
    shellRadiusScale: 1.82,
    summary:
      'High-visibility navigation corridor between the inner and outer Van Allen radiation belts. Atomic-clock constellations here broadcast global positioning signals to billions of receivers.',
    notableCraft: [
      { name: 'GPS Constellation (US)', altitude: '20,200 km', role: '31 atomic-clock navigation satellites across 6 orbital planes' },
      { name: 'Galileo (ESA / EU)', altitude: '23,222 km', role: 'High-precision global positioning & search-and-rescue relay' },
      { name: 'GLONASS & BeiDou', altitude: '19,100 – 21,500 km', role: 'Multi-constellation global navigation & timing networks' },
    ],
  },
  {
    id: 'geo',
    code: 'GEO',
    name: 'Geostationary Earth Orbit',
    altitudeLabel: '35,786 km (Equatorial)',
    orbitalPeriod: '23h 56m (Synced)',
    orbitalSpeed: '3.07 km/s',
    color: '#fbbf24',
    shellRadiusScale: 2.38,
    summary:
      'A single ring directly above Earth’s equator where orbital speed matches Earth’s rotation—keeping satellites fixed over one longitude for continuous storm tracking and global broadcast.',
    notableCraft: [
      { name: 'GOES-16 & GOES-18', altitude: '35,786 km', role: 'Real-time hurricane, wildfire, lightning & solar weather watch' },
      { name: 'Himawari-9 & Meteosat', altitude: '35,786 km', role: 'Continuous Asia-Pacific, Europe & Africa weather monitoring' },
      { name: 'Intelsat & ViaSat Fleet', altitude: '35,786 km', role: 'Fixed wide-beam telecommunications & broadcast relays' },
    ],
  },
  {
    id: 'l2',
    code: 'L2',
    name: 'Sun-Earth Lagrange Point 2',
    altitudeLabel: '1,500,000 km (Nightside)',
    orbitalPeriod: '365.25 days (Sun-synced)',
    orbitalSpeed: '29.8 km/s',
    color: '#c084fc',
    shellRadiusScale: 3.05,
    summary:
      'A gravitational balance point 1.5 million km beyond Earth’s night side where deep-space observatories keep Earth, Moon, and Sun behind a single sunshield for ultra-cold infrared astronomy.',
    notableCraft: [
      { name: 'James Webb Space Telescope', altitude: '1.5M km halo orbit', role: '6.5 m gold-coated infrared mirror peering to the first galaxies' },
      { name: 'Gaia & Euclid', altitude: '1.5M km halo orbit', role: '3D mapping of 1.8B Milky Way stars and cosmic dark energy' },
    ],
  },
];

export const DEEP_SPACE_PROBES: DeepSpaceProbeData[] = [
  {
    id: 'parker',
    name: 'Parker Solar Probe',
    agency: 'NASA',
    launchYear: 2018,
    status: 'Active',
    distanceAU: '0.046 AU perihelion',
    distanceKm: '6.9M km from Sun',
    region: 'Solar Corona',
    speedKms: '192 km/s (692,000 km/h)',
    swatch: '#fb923c',
    sceneRadius: 118,
    sceneAngle: 1.9,
    sceneElevation: 12,
    probeKind: 'solar',
    summary:
      'The fastest spacecraft ever built, shielded behind an 11.4 cm carbon-composite heat plate as it dives directly through the Sun’s outer corona to trace the origin of solar wind pulses.',
    highlights: [
      'First spacecraft to fly directly through the solar corona',
      'Measures Alfvénic magnetic switchbacks that accelerate solar wind',
      'Uses seven Venus gravity assists to tighten its perihelion',
    ],
  },
  {
    id: 'jwst',
    name: 'James Webb (JWST)',
    agency: 'NASA / ESA / CSA',
    launchYear: 2021,
    status: 'Active',
    distanceAU: '1.01 AU (Sun-Earth L2)',
    distanceKm: '1.5M km from Earth',
    region: 'Sun-Earth L2 Halo',
    speedKms: '29.8 km/s',
    swatch: '#e879f9',
    sceneRadius: 815,
    sceneAngle: 3.68,
    sceneElevation: 8,
    probeKind: 'telescope',
    summary:
      'Humanity’s flagship infrared observatory orbiting Sun-Earth L2, protected by a five-layer tennis-court-sized Kapton sunshield maintaining instruments below −233 °C.',
    highlights: [
      '18 hexagonal gold-coated beryllium mirror segments spanning 6.5 m',
      'Spectroscopically analyzes exoplanet atmospheres & earliest galaxies',
      'Stationed 4× farther from Earth than the Moon',
    ],
  },
  {
    id: 'psyche',
    name: 'Psyche Orbiter',
    agency: 'NASA',
    launchYear: 2023,
    status: 'Active',
    distanceAU: '2.92 AU',
    distanceKm: '437M km from Sun',
    region: 'Main Asteroid Belt',
    speedKms: '21.4 km/s',
    swatch: '#94a3b8',
    sceneRadius: 1710,
    sceneAngle: 2.35,
    sceneElevation: 18,
    probeKind: 'orbiter',
    summary:
      'Solar-electric ion-propulsion spacecraft cruising through the Main Asteroid Belt toward 16 Psyche—a metal-rich asteroid thought to be the exposed iron-nickel core of a shattered protoplanet.',
    highlights: [
      'Powered by ultra-efficient Hall-effect xenon plasma thrusters',
      'Tested Deep Space Optical Communications (laser telemetry)',
      'Scheduled to enter orbit around 16 Psyche in 2029',
    ],
  },
  {
    id: 'juno',
    name: 'Juno & Europa Clipper',
    agency: 'NASA',
    launchYear: 2011,
    status: 'Active',
    distanceAU: '5.20 AU',
    distanceKm: '778M km from Sun',
    region: 'Jovian System',
    speedKms: '13.1 km/s',
    swatch: '#f59e0b',
    sceneRadius: 2560,
    sceneAngle: 1.32,
    sceneElevation: 28,
    probeKind: 'orbiter',
    summary:
      'Deep-space explorers at Jupiter: Juno loops pole-to-pole beneath the intense radiation belts peering into Jupiter’s metallic hydrogen core, while Europa Clipper heads for icy Europa’s ocean.',
    highlights: [
      'Juno revealed Jupiter’s polar cyclone polygons & deep ammonia roots',
      'Europa Clipper will perform 49 close flybys of Europa’s ice shell',
      'Radiation-hardened titanium vaults protect onboard avionics',
    ],
  },
  {
    id: 'newhorizons',
    name: 'New Horizons',
    agency: 'NASA / JHUAPL',
    launchYear: 2006,
    status: 'Active',
    distanceAU: '66.2 AU',
    distanceKm: '9.9B km from Sun',
    region: 'Outer Kuiper Belt',
    speedKms: '13.6 km/s',
    swatch: '#38bdf8',
    sceneRadius: 7220,
    sceneAngle: 5.55,
    sceneElevation: 42,
    probeKind: 'interstellar',
    summary:
      'Revealed nitrogen glaciers on Pluto and the contact-binary world Arrokoth. Now racing through the outer Kuiper Belt, measuring interstellar dust and solar wind slowdown ahead of the Termination Shock.',
    highlights: [
      'First close-up reconnaissance of Pluto, Charon, and Arrokoth',
      'Currently ~66 AU out—expected to cross the Heliopause in the 2030s',
      'Powered by a Pu-238 radioisotope thermoelectric generator (RTG)',
    ],
  },
  {
    id: 'pioneer10',
    name: 'Pioneer 10',
    agency: 'NASA Ames',
    launchYear: 1972,
    status: 'Inactive · Historic',
    distanceAU: '142.3 AU',
    distanceKm: '21.3B km from Sun',
    region: 'Outer Heliosheath (Tailward)',
    speedKms: '11.8 km/s',
    swatch: '#cbd5e1',
    sceneRadius: 8250,
    sceneAngle: 3.15,
    sceneElevation: -58,
    probeKind: 'interstellar',
    summary:
      'First spacecraft to traverse the Asteroid Belt and fly past Jupiter (1973). Carrying the famous gold-anodized Pioneer Plaque, it drifted silent after its final telemetry pulse in January 2003.',
    highlights: [
      'Carries the iconic gold-anodized interstellar message plaque',
      'Blazed the outer-planet path toward the constellation Taurus',
      'Last faint signal received on January 23, 2003 at 80 AU',
    ],
  },
  {
    id: 'voyager2',
    name: 'Voyager 2',
    agency: 'NASA / JPL',
    launchYear: 1977,
    status: 'Active · Interstellar',
    distanceAU: '144.7 AU',
    distanceKm: '21.6B km from Sun',
    region: 'Interstellar Medium',
    speedKms: '15.3 km/s',
    swatch: '#22d3ee',
    sceneRadius: 9350,
    sceneAngle: 4.95,
    sceneElevation: -96,
    probeKind: 'interstellar',
    summary:
      'The only spacecraft ever to visit all four giant planets—Jupiter, Saturn, Uranus, and Neptune. Crossed the Heliopause on November 5, 2018 at 119 AU into interstellar space.',
    highlights: [
      'Completed the historic 12-year Planetary Grand Tour',
      'Crossed the Termination Shock (84 AU) & Heliopause (119 AU)',
      'Carries the Voyager Golden Record of Earth’s sounds & music',
    ],
  },
  {
    id: 'voyager1',
    name: 'Voyager 1',
    agency: 'NASA / JPL',
    launchYear: 1977,
    status: 'Active · Interstellar',
    distanceAU: '172.6 AU (1 Light-Day!)',
    distanceKm: '25.8B km from Sun',
    region: 'Interstellar Space',
    speedKms: '16.9 km/s',
    swatch: '#facc15',
    sceneRadius: 10150,
    sceneAngle: 0.72,
    sceneElevation: 112,
    probeKind: 'interstellar',
    summary:
      'Humanity’s farthest emissary—officially passing 1 full light-day from Earth in November 2026! Entered interstellar space across the Heliopause on August 25, 2012 at 121 AU and still sends plasma readings home.',
    highlights: [
      'Farthest human-made object: radio signals take >24 hours one-way',
      'Captured the iconic “Pale Blue Dot” portrait of Earth from 6B km',
      'Detects interstellar plasma density waves pushed by solar pulses',
    ],
  },
];

export const HELIOSPHERE_ZONES: HeliosphereZoneData[] = [
  {
    id: 'solar-wind',
    name: 'Supersonic Solar Wind & Pulse Waves',
    distanceAU: '0.05 – 85 AU',
    color: '#38bdf8',
    metric: '400 – 750 km/s plasma',
    summary:
      'Continuous streams of magnetized charged particles and coronal mass ejection pulses spiral outward from the Sun, sweeping past every planet in a rotating Parker Spiral.',
  },
  {
    id: 'termination-shock',
    name: 'Termination Shock',
    distanceAU: '84 – 94 AU',
    color: '#60a5fa',
    metric: 'Supersonic → Subsonic',
    summary:
      'The vast inner shockwave where supersonic solar wind abruptly slams against the incoming pressure of the local interstellar cloud, heating up and dropping below the speed of sound.',
  },
  {
    id: 'heliosheath',
    name: 'Heliosheath',
    distanceAU: '94 – 120 AU',
    color: '#818cf8',
    metric: 'Turbulent magnetic foam',
    summary:
      'A compressed, turbulent cushion of slowed solar plasma sandwiched between the Termination Shock and the Heliopause, where solar pulses pile up into pressure waves.',
  },
  {
    id: 'heliopause',
    name: 'Heliopause Boundary',
    distanceAU: '119 – 121 AU',
    color: '#a855f7',
    metric: 'Shields ~70% cosmic rays',
    summary:
      'The true edge of our Sun’s magnetic bubble where solar wind pressure finally balances interstellar space. Crossed only by Voyager 1 (2012) and Voyager 2 (2018).',
  },
];
