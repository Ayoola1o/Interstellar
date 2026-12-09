import type { UpgradeLevels } from './upgrades';

export type ShipClassId =
  | 'explorer-shuttle'
  | 'deep-interceptor'
  | 'science-cruiser'
  | 'heavy-starliner';

export interface ShipSpec {
  id: ShipClassId;
  tier: 1 | 2 | 3 | 4;
  name: string;
  classLabel: string;
  tagline: string;
  description: string;
  costCredits: number;
  accentHex: string;
  /** Base interstellar hyper-warp range in light-years at Warp Coils Mk.1 */
  baseJumpRangeLy: number;
  /** Extra light-years added per Warp Coils upgrade level above Mk.1 */
  warpCoilRangeBonusLy: number;
  /** Additional cryo-propellant capacity on top of base tanks */
  fuelCapacityBonus: number;
  /** Additional pressurized sample cargo slots */
  cargoBonus: number;
  /** Manual & boost flight thrust multiplier */
  thrustMultiplier: number;
  /** Interplanetary & interstellar warp cruise speed multiplier */
  warpSpeedMultiplier: number;
  /** Propellant efficiency multiplier (lower = burns less fuel) */
  fuelEfficiencyMultiplier: number;
  /** Additional radiation/thermal hazard mitigation (0..0.5) */
  shieldMitigationBonus: number;
  /** Bonus Research Credit multiplier for scans & discoveries */
  creditYieldMultiplier: number;
  /** Relative 3D visual scale multiplier compared to starter shuttle */
  hullScale: number;
}

export const SHIP_FLEET: ShipSpec[] = [
  {
    id: 'explorer-shuttle',
    tier: 1,
    name: 'Explorer Shuttle',
    classLabel: 'Tier I · Orbital Scout',
    tagline: 'Agile double-delta shuttle built for Sol exploration and nearby stars.',
    description:
      'Proven tri-engine planetary orbiter with retractable tricycle landing gear. Ideal for charting Earth, Mars, the Space City, and nearby neighboring systems like Proxima Centauri, Sirius, Vega, and TRAPPIST-1.',
    costCredits: 0,
    accentHex: '#38bdf8',
    baseJumpRangeLy: 45,
    warpCoilRangeBonusLy: 40,
    fuelCapacityBonus: 0,
    cargoBonus: 0,
    thrustMultiplier: 1.0,
    warpSpeedMultiplier: 1.0,
    fuelEfficiencyMultiplier: 1.0,
    shieldMitigationBonus: 0,
    creditYieldMultiplier: 1.0,
    hullScale: 1.0,
  },
  {
    id: 'deep-interceptor',
    tier: 2,
    name: 'Deep-Range Interceptor',
    classLabel: 'Tier II · Fast Recon Wing',
    tagline: 'Swept-wing twin-nacelle interceptor built for rapid mid-sector jumps.',
    description:
      'Razor-sleek twin-nacelle chassis housing high-impulse plasma drives and upgraded Alcubierre field emitters. Cuts interplanetary cruise times and opens constellations out to 165–345 light-years.',
    costCredits: 360,
    accentHex: '#f59e0b',
    baseJumpRangeLy: 165,
    warpCoilRangeBonusLy: 65,
    fuelCapacityBonus: 55,
    cargoBonus: 2,
    thrustMultiplier: 1.32,
    warpSpeedMultiplier: 1.3,
    fuelEfficiencyMultiplier: 0.88,
    shieldMitigationBonus: 0.14,
    creditYieldMultiplier: 1.12,
    hullScale: 1.08,
  },
  {
    id: 'science-cruiser',
    tier: 3,
    name: 'Science Cruiser',
    classLabel: 'Tier III · Deep-Space Lab Vessel',
    tagline: 'Twin-hulled research cruiser with high-yield scanners and heavy shielding.',
    description:
      'Purpose-built long-endurance expedition cruiser featuring dual dorsal laboratory modules, active magnetospheric radiation baffles, expanded specimen lockers, and deep-constellation jump range.',
    costCredits: 780,
    accentHex: '#34d399',
    baseJumpRangeLy: 380,
    warpCoilRangeBonusLy: 110,
    fuelCapacityBonus: 120,
    cargoBonus: 6,
    thrustMultiplier: 1.16,
    warpSpeedMultiplier: 1.48,
    fuelEfficiencyMultiplier: 0.78,
    shieldMitigationBonus: 0.3,
    creditYieldMultiplier: 1.35,
    hullScale: 1.18,
  },
  {
    id: 'heavy-starliner',
    tier: 4,
    name: 'Heavy Starliner',
    classLabel: 'Tier IV · Interstellar Flagship',
    tagline: 'Tri-ring deep-galaxy starliner capable of reaching every constellation star.',
    description:
      'Pinnacle of orbital shipyard engineering: triple Alcubierre warp rings, massive cryogenic fuel pods, reinforced supergiant flare armor, and galaxy-spanning jump range unlocking Betelgeuse, Antares, Deneb, and beyond.',
    costCredits: 1450,
    accentHex: '#a855f7',
    baseJumpRangeLy: 960,
    warpCoilRangeBonusLy: 220,
    fuelCapacityBonus: 240,
    cargoBonus: 10,
    thrustMultiplier: 1.24,
    warpSpeedMultiplier: 1.75,
    fuelEfficiencyMultiplier: 0.68,
    shieldMitigationBonus: 0.45,
    creditYieldMultiplier: 1.5,
    hullScale: 1.28,
  },
];

export function getShipSpec(id: ShipClassId | string | undefined): ShipSpec {
  return SHIP_FLEET.find((s) => s.id === id) ?? SHIP_FLEET[0];
}

export function computeInterstellarJumpRangeLy(
  shipId: ShipClassId,
  upgrades: UpgradeLevels,
): number {
  const ship = getShipSpec(shipId);
  const warpLevel = Math.max(1, upgrades.warpDrive ?? 1);
  return ship.baseJumpRangeLy + (warpLevel - 1) * ship.warpCoilRangeBonusLy;
}

export function computeInterstellarFuelCost(
  distanceLy: number,
  shipId: ShipClassId,
  upgrades: UpgradeLevels,
  maxFuel: number,
): number {
  if (distanceLy <= 0.1) {
    // Returning home to Sol System is kept inexpensive so explorers can always reach the Space City
    return 10;
  }
  const ship = getShipSpec(shipId);
  const tankLevel = Math.max(1, upgrades.fuelTanks ?? 1);
  const tankEff = Math.max(0.45, 1 - (tankLevel - 1) * 0.14);
  const raw = (12 + Math.sqrt(distanceLy) * 3.1) * ship.fuelEfficiencyMultiplier * tankEff;
  return Math.max(8, Math.min(Math.round(maxFuel * 0.68), Math.round(raw)));
}
