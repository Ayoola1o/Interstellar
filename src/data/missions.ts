export type MissionCategory =
  | 'Exploration'
  | 'Scientific'
  | 'Photography'
  | 'Navigation'
  | 'Deep Space';

export type MissionObjectiveType =
  | 'visit-body'
  | 'land-body'
  | 'scan-body'
  | 'collect-sample'
  | 'drive-rover'
  | 'capture-photo'
  | 'visit-probe'
  | 'cross-heliopause'
  | 'dock-station'
  | 'analyze-sample';

export interface MissionObjective {
  id: string;
  label: string;
  type: MissionObjectiveType;
  targetBodyId?: string; // optional specific planet/moon id
  requiredCount: number;
}

export interface PlayableMission {
  id: string;
  title: string;
  category: MissionCategory;
  briefing: string;
  recommendedDestinationId: string;
  recommendedIsMoon?: boolean;
  rewardXP: number;
  rewardCredits: number;
  badgeTitle: string;
  objectives: MissionObjective[];
}

export const PLAYABLE_MISSIONS: PlayableMission[] = [
  {
    id: 'lunar-pioneer',
    title: 'Lunar Pioneer',
    category: 'Exploration',
    briefing:
      'Enter lunar orbit, touch down on the basaltic plains near Tranquility Base, scan geological formations, and return a core sample to the shuttle.',
    recommendedDestinationId: 'moon',
    recommendedIsMoon: true,
    rewardXP: 240,
    rewardCredits: 180,
    badgeTitle: 'Lunar Explorer',
    objectives: [
      { id: 'lp-land', label: 'Land on the Moon', type: 'land-body', targetBodyId: 'moon', requiredCount: 1 },
      { id: 'lp-scan', label: 'Scan 2 lunar geological sites', type: 'scan-body', targetBodyId: 'moon', requiredCount: 2 },
      { id: 'lp-sample', label: 'Collect 1 lunar rock sample', type: 'collect-sample', targetBodyId: 'moon', requiredCount: 1 },
    ],
  },
  {
    id: 'red-planet-expedition',
    title: 'Red Planet Expedition',
    category: 'Scientific',
    briefing:
      'Chart a course to Mars, land near Jezero Crater or Olympus Mons, deploy the planetary rover across the iron desert, and gather geological evidence of ancient water.',
    recommendedDestinationId: 'mars',
    rewardXP: 380,
    rewardCredits: 280,
    badgeTitle: 'Ares Surveyor',
    objectives: [
      { id: 'rp-land', label: 'Land on Mars', type: 'land-body', targetBodyId: 'mars', requiredCount: 1 },
      { id: 'rp-rover', label: 'Drive the Mars planetary rover', type: 'drive-rover', targetBodyId: 'mars', requiredCount: 1 },
      { id: 'rp-scan', label: 'Scan 3 Martian formations', type: 'scan-body', targetBodyId: 'mars', requiredCount: 3 },
      { id: 'rp-sample', label: 'Collect 2 Martian samples', type: 'collect-sample', targetBodyId: 'mars', requiredCount: 2 },
    ],
  },
  {
    id: 'europa-ocean-survey',
    title: 'Europa Ocean Survey',
    category: 'Scientific',
    briefing:
      'Journey to the Jovian system and touch down on Europa’s fractured ice shell to inspect tidal lineae and collect a salty cryogenic ice core.',
    recommendedDestinationId: 'europa',
    recommendedIsMoon: true,
    rewardXP: 450,
    rewardCredits: 340,
    badgeTitle: 'Cryo Oceanographer',
    objectives: [
      { id: 'eu-land', label: 'Land on Europa', type: 'land-body', targetBodyId: 'europa', requiredCount: 1 },
      { id: 'eu-scan', label: 'Scan 2 icy surface features on Europa', type: 'scan-body', targetBodyId: 'europa', requiredCount: 2 },
      { id: 'eu-sample', label: 'Collect 1 cryogenic ice specimen', type: 'collect-sample', targetBodyId: 'europa', requiredCount: 1 },
    ],
  },
  {
    id: 'saturn-ring-survey',
    title: 'Saturn Ring Survey',
    category: 'Photography',
    briefing:
      'Navigate to Saturn, enter ring-plane orbit, and capture an Exploration Camera photograph of its dazzling icy ring system.',
    recommendedDestinationId: 'saturn',
    rewardXP: 300,
    rewardCredits: 220,
    badgeTitle: 'Cassini Lens',
    objectives: [
      { id: 'sr-orbit', label: 'Visit Saturn orbit', type: 'visit-body', targetBodyId: 'saturn', requiredCount: 1 },
      { id: 'sr-photo', label: 'Capture a photo at Saturn', type: 'capture-photo', targetBodyId: 'saturn', requiredCount: 1 },
    ],
  },
  {
    id: 'titan-methane-recon',
    title: 'Titan Expedition',
    category: 'Exploration',
    briefing:
      'Descend beneath Saturn’s hazy golden moon Titan to survey hydrocarbon plains and analyze collected specimens back in the Research Lab.',
    recommendedDestinationId: 'titan',
    recommendedIsMoon: true,
    rewardXP: 420,
    rewardCredits: 320,
    badgeTitle: 'Huygens Pathfinder',
    objectives: [
      { id: 'ti-land', label: 'Land on Titan', type: 'land-body', targetBodyId: 'titan', requiredCount: 1 },
      { id: 'ti-scan', label: 'Scan 2 hydrocarbon features on Titan', type: 'scan-body', targetBodyId: 'titan', requiredCount: 2 },
      { id: 'ti-lab', label: 'Analyze 1 specimen in the Research Lab', type: 'analyze-sample', requiredCount: 1 },
    ],
  },
  {
    id: 'orbital-resupply',
    title: 'Gateway Station Docking',
    category: 'Navigation',
    briefing:
      'Approach Earth Orbital Gateway Station in Low Earth Orbit to dock, replenish cryo-propellant tanks, and inspect shuttle upgrade readiness.',
    recommendedDestinationId: 'earth',
    rewardXP: 180,
    rewardCredits: 160,
    badgeTitle: 'Orbital Commander',
    objectives: [
      { id: 'gs-dock', label: 'Dock with Earth Orbital Gateway Station', type: 'dock-station', requiredCount: 1 },
    ],
  },
  {
    id: 'deep-space-voyager',
    title: 'Beyond the Heliopause',
    category: 'Deep Space',
    briefing:
      'Inspect one of humanity’s historic deep-space spacecraft and push past the 121 AU Heliopause boundary into interstellar space.',
    recommendedDestinationId: 'heliopause',
    rewardXP: 520,
    rewardCredits: 400,
    badgeTitle: 'Interstellar Pioneer',
    objectives: [
      { id: 'ds-probe', label: 'Inspect a deep-space probe', type: 'visit-probe', requiredCount: 1 },
      { id: 'ds-helio', label: 'Cross the Heliopause (121 AU)', type: 'cross-heliopause', requiredCount: 1 },
    ],
  },
];

export interface ExplorerRank {
  level: number;
  title: string;
  minXP: number;
}

export const EXPLORER_RANKS: ExplorerRank[] = [
  { level: 1, title: 'Flight Cadet', minXP: 0 },
  { level: 2, title: 'Orbital Navigator', minXP: 250 },
  { level: 3, title: 'Planetary Surveyor', minXP: 650 },
  { level: 4, title: 'Deep Space Commander', minXP: 1200 },
  { level: 5, title: 'Interstellar Pioneer', minXP: 2000 },
];

export function getExplorerRank(xp: number): {
  current: ExplorerRank;
  next: ExplorerRank | null;
  progressPct: number;
} {
  let current = EXPLORER_RANKS[0];
  let next: ExplorerRank | null = EXPLORER_RANKS[1] ?? null;
  for (let i = 0; i < EXPLORER_RANKS.length; i++) {
    if (xp >= EXPLORER_RANKS[i].minXP) {
      current = EXPLORER_RANKS[i];
      next = EXPLORER_RANKS[i + 1] ?? null;
    }
  }
  const progressPct = next
    ? Math.min(100, Math.round(((xp - current.minXP) / (next.minXP - current.minXP)) * 100))
    : 100;
  return { current, next, progressPct };
}
