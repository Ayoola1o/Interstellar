import { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Fuel,
  Globe,
  Lock,
  Navigation,
  Orbit,
  Rocket,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { STAR_SYSTEMS, StarSystemId } from '../../data/starSystems';
import { CONSTELLATIONS, ConstellationRegion } from '../../data/constellations';
import {
  CONSTELLATION_STAR_CATALOG,
  ConstellationStarCatalogEntry,
  getConstellationStars,
} from '../../data/constellationSystems';
import {
  computeInterstellarFuelCost,
  ShipClassId,
} from '../../data/ships';
import type { UpgradeLevels } from '../../data/upgrades';

interface GalaxyJumpModalProps {
  activeSystemId: StarSystemId;
  visitedIds: string[];
  visitedSystemIds: string[];
  jumpRangeLy: number;
  activeShipId: ShipClassId;
  activeShipName: string;
  upgrades: UpgradeLevels;
  fuel: number;
  maxFuel: number;
  onSelectSystem: (systemId: StarSystemId) => void;
  onOrientConstellation: (constellationId: string) => void;
  onGoToSpaceCity: () => void;
  onClose: () => void;
}

type ModalTab = 'systems' | 'constellations';
type SystemFilter = 'all' | 'visited' | 'habitable';
type CatalogScope = 'flagship' | 'all-stars';
type RegionFilter = 'all' | ConstellationRegion;

interface UnifiedSystemRow {
  id: StarSystemId;
  name: string;
  constellation: string;
  constellationId?: string;
  spectralType: string;
  distanceLy: string;
  distanceLyNumeric: number;
  habitableWorldsCount: number;
  planetCount: number;
  visitedBodiesCount: number;
  auroraWorldsCount: number;
  isFlagship: boolean;
  isVisited: boolean;
  summary: string;
  swatch: string;
  starGradient: string;
  planetNames?: string[];
}

const REGION_LABEL: Record<ConstellationRegion, string> = {
  north: 'Northern Sky',
  zodiac: 'Zodiac Belt',
  south: 'Southern & Equatorial',
};

export function GalaxyJumpModal({
  activeSystemId,
  visitedIds,
  visitedSystemIds,
  jumpRangeLy,
  activeShipId,
  activeShipName,
  upgrades,
  fuel,
  maxFuel,
  onSelectSystem,
  onOrientConstellation,
  onGoToSpaceCity,
  onClose,
}: GalaxyJumpModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('systems');
  const [systemFilter, setSystemFilter] = useState<SystemFilter>('all');
  const [catalogScope, setCatalogScope] = useState<CatalogScope>('flagship');
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedConstellations, setExpandedConstellations] = useState<Record<string, boolean>>({});

  const visitedSystemSet = useMemo(() => new Set(visitedSystemIds), [visitedSystemIds]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Build unified system rows for the Star Systems tab (Flagship 8 or full 176+ constellation catalog)
  const unifiedSystems = useMemo<UnifiedSystemRow[]>(() => {
    const flagshipIds = new Set<string>(STAR_SYSTEMS.map((s) => s.id));

    const flagshipRows: UnifiedSystemRow[] = STAR_SYSTEMS.map((sys) => {
      const planets = sys.bodies.filter((b) => b.orbitRadius > 0);
      const visitedBodiesCount = planets.filter((p) => visitedIds.includes(p.id)).length;
      const auroraWorldsCount = planets.filter((p) => Boolean(p.aurora)).length;
      return {
        id: sys.id,
        name: sys.name,
        constellation: sys.constellation,
        constellationId: sys.constellationId,
        spectralType: sys.spectralType,
        distanceLy: sys.distanceLy,
        distanceLyNumeric: sys.distanceLyNumeric,
        habitableWorldsCount: sys.habitableWorldsCount,
        planetCount: planets.length,
        visitedBodiesCount,
        auroraWorldsCount,
        isFlagship: true,
        isVisited: visitedSystemSet.has(sys.id) || visitedBodiesCount > 0,
        summary: sys.starSummary,
        swatch: sys.swatch,
        starGradient: `radial-gradient(circle at 35% 35%, ${sys.starPalette.coreHex}, ${sys.starPalette.hotHex} 45%, ${sys.starPalette.midHex} 78%, ${sys.starPalette.deepHex} 100%)`,
        planetNames: planets.map((p) => p.name),
      };
    });

    const proceduralRows: UnifiedSystemRow[] = [];
    const seenIds = new Set<string>(flagshipIds);

    for (const entry of CONSTELLATION_STAR_CATALOG) {
      if (seenIds.has(entry.systemId)) continue;
      seenIds.add(entry.systemId);
      const isVisited = visitedSystemSet.has(entry.systemId);
      // In 'flagship' scope, still include any procedural constellation star the user has already visited
      if (catalogScope === 'flagship' && !isVisited && !normalizedQuery) continue;
      proceduralRows.push({
        id: entry.systemId,
        name: `${entry.starName} System`,
        constellation: entry.constellationName,
        constellationId: entry.constellationId,
        spectralType: entry.spectralType,
        distanceLy: entry.distanceLy,
        distanceLyNumeric: entry.distanceLyNumeric,
        habitableWorldsCount: entry.habitableWorldsCount,
        planetCount: entry.planetCount,
        visitedBodiesCount: 0,
        auroraWorldsCount: entry.planetCount >= 5 ? 1 : 0,
        isFlagship: false,
        isVisited,
        summary: `${entry.starName} in ${entry.constellationName} · ${entry.planetCount} explorable worlds (${entry.habitableWorldsCount > 0 ? `${entry.habitableWorldsCount} habitable zone` : 'frontier worlds'}).`,
        swatch: entry.color,
        starGradient: `radial-gradient(circle at 35% 35%, #ffffff, ${entry.color} 55%, #0f172a 100%)`,
      });
    }

    const combined = [...flagshipRows, ...proceduralRows];

    const filtered = combined.filter((row) => {
      if (systemFilter === 'visited' && !row.isVisited) return false;
      if (systemFilter === 'habitable' && row.habitableWorldsCount <= 0) return false;
      if (normalizedQuery) {
        const hay = `${row.name} ${row.constellation} ${row.spectralType}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });

    // Sort: active first, then flagship systems by distance, then procedural by distance
    return filtered.sort((a, b) => {
      if (a.id === activeSystemId) return -1;
      if (b.id === activeSystemId) return 1;
      if (a.isFlagship !== b.isFlagship) return a.isFlagship ? -1 : 1;
      return a.distanceLyNumeric - b.distanceLyNumeric;
    });
  }, [activeSystemId, catalogScope, normalizedQuery, systemFilter, visitedIds, visitedSystemSet]);

  const totalUniqueStars = useMemo(() => {
    const ids = new Set<string>(STAR_SYSTEMS.map((s) => s.id));
    for (const e of CONSTELLATION_STAR_CATALOG) ids.add(e.systemId);
    return ids.size;
  }, []);

  const reachableStarCount = useMemo(() => {
    const seen = new Set<string>();
    let count = 0;
    for (const sys of STAR_SYSTEMS) {
      seen.add(sys.id);
      if (sys.id === 'sol' || sys.distanceLyNumeric <= jumpRangeLy) count += 1;
    }
    for (const entry of CONSTELLATION_STAR_CATALOG) {
      if (seen.has(entry.systemId)) continue;
      seen.add(entry.systemId);
      if (entry.distanceLyNumeric <= jumpRangeLy) count += 1;
    }
    return count;
  }, [jumpRangeLy]);

  // Filter constellations & their individual stars cleanly
  const filteredConstellations = useMemo(() => {
    const base =
      regionFilter === 'all'
        ? CONSTELLATIONS
        : CONSTELLATIONS.filter((c) => c.region === regionFilter);

    return base
      .map((c) => {
        const allStars = getConstellationStars(c.id);
        const matchingStars = allStars.filter((st) => {
          const isVisited = visitedSystemSet.has(st.systemId);
          if (systemFilter === 'visited' && !isVisited) return false;
          if (systemFilter === 'habitable' && st.habitableWorldsCount <= 0) return false;
          if (normalizedQuery) {
            const hay = `${c.name} ${c.meaning} ${st.starName} ${st.spectralType}`.toLowerCase();
            if (!hay.includes(normalizedQuery)) return false;
          }
          return true;
        });
        const sortedStars = [...matchingStars].sort((a, b) => a.distanceLyNumeric - b.distanceLyNumeric);
        return { constellation: c, allStars, stars: sortedStars };
      })
      .filter((item) => item.stars.length > 0)
      .sort((a, b) => {
        const aInRange = a.stars.some((s) => s.distanceLyNumeric <= jumpRangeLy);
        const bInRange = b.stars.some((s) => s.distanceLyNumeric <= jumpRangeLy);
        if (aInRange !== bInRange) return aInRange ? -1 : 1;
        return (a.stars[0]?.distanceLyNumeric ?? 9999) - (b.stars[0]?.distanceLyNumeric ?? 9999);
      });
  }, [jumpRangeLy, normalizedQuery, regionFilter, systemFilter, visitedSystemSet]);

  const toggleConstellationExpand = (id: string) => {
    setExpandedConstellations((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderJumpAction = (
    systemId: StarSystemId,
    displayName: string,
    distanceLyNumeric: number,
    compact = false,
  ) => {
    const isActive = systemId === activeSystemId;
    if (isActive) {
      return (
        <div
          className={`${
            compact ? 'min-h-8 px-2.5 text-[11px]' : 'w-full min-h-10 px-4 text-xs'
          } rounded-lg border border-cyan-400/45 bg-cyan-400/12 text-cyan-200 font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap`}
        >
          <Compass className="w-3.5 h-3.5 shrink-0" />
          <span>{compact ? 'Here' : 'Active Star System'}</span>
        </div>
      );
    }

    const isSol = systemId === 'sol';
    const outOfRange = !isSol && distanceLyNumeric > jumpRangeLy;
    const fuelCost = computeInterstellarFuelCost(distanceLyNumeric, activeShipId, upgrades, maxFuel);
    const lowFuel = !isSol && fuel < fuelCost;

    if (outOfRange) {
      return compact ? (
        <button
          type="button"
          onClick={onGoToSpaceCity}
          className="min-h-8 px-2.5 rounded-lg border border-amber-400/35 bg-amber-400/10 hover:bg-amber-400/20 text-amber-200 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap transition-colors"
          title={`Requires ${Math.ceil(distanceLyNumeric)} ly jump range (current: ${jumpRangeLy} ly). Upgrade Warp Coils or buy a larger ship at Aethelgard Space City.`}
        >
          <Lock className="w-3 h-3 shrink-0" />
          <span>{Math.ceil(distanceLyNumeric)} ly</span>
        </button>
      ) : (
        <div className="flex items-center gap-2">
          <div className="flex-1 min-h-10 px-3 rounded-lg border border-amber-400/35 bg-amber-400/10 text-amber-200 text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>Need {Math.ceil(distanceLyNumeric)} ly Range</span>
          </div>
          <button
            type="button"
            onClick={onGoToSpaceCity}
            className="min-h-10 px-3 rounded-lg bg-white/10 hover:bg-white/18 border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
            title="Plot course to Aethelgard Space City to upgrade Warp Coils or buy a new ship"
          >
            <Building2 className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span>Space City</span>
          </button>
        </div>
      );
    }

    if (lowFuel) {
      return compact ? (
        <button
          type="button"
          onClick={onGoToSpaceCity}
          className="min-h-8 px-2.5 rounded-lg border border-amber-400/40 bg-amber-400/10 hover:bg-amber-400/20 text-amber-200 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap transition-colors"
          title={`Requires ${fuelCost} Cryo-Fuel. Refill cheaply at Aethelgard Space City.`}
        >
          <Fuel className="w-3 h-3 shrink-0" />
          <span>Refuel</span>
        </button>
      ) : (
        <div className="flex items-center gap-2">
          <div className="flex-1 min-h-10 px-3 rounded-lg border border-amber-400/35 bg-amber-400/10 text-amber-200 text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap">
            <Fuel className="w-3.5 h-3.5 shrink-0" />
            <span>Need {fuelCost} Fuel</span>
          </div>
          <button
            type="button"
            onClick={onGoToSpaceCity}
            className="min-h-10 px-3 rounded-lg bg-cyan-400/18 hover:bg-cyan-400/28 border border-cyan-400/45 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>Pit Stop</span>
          </button>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={() => onSelectSystem(systemId)}
        className={`${
          compact
            ? 'min-h-8 px-2.5 text-[11px]'
            : 'w-full min-h-10 px-4 text-xs'
        } rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap`}
      >
        <Rocket className="w-3.5 h-3.5 shrink-0" />
        <span>
          {compact
            ? `Warp (-${fuelCost}F)`
            : `Deep-Dive Warp → ${displayName} (-${fuelCost} Fuel)`}
        </span>
      </button>
    );
  };

  const renderStarRow = (st: ConstellationStarCatalogEntry) => {
    const isVisited = visitedSystemSet.has(st.systemId);
    const isCurrent = st.systemId === activeSystemId;
    return (
      <div
        key={`${st.constellationId}-${st.systemId}-${st.starName}`}
        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors ${
          isCurrent
            ? 'bg-cyan-400/12 border-cyan-400/55'
            : 'bg-[#050a14] border-white/8 hover:border-white/20'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
            style={{ backgroundColor: st.color }}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white truncate">
              <span className="truncate">{st.starName}</span>
              {isVisited && (
                <Check className="w-3 h-3 text-emerald-300 shrink-0" aria-label="Visited" />
              )}
            </div>
            <div className="text-[10.5px] font-mono-tabular text-slate-400 truncate">
              {st.distanceLy} · {st.planetCount} worlds
              {st.habitableWorldsCount > 0 ? (
                <span className="text-emerald-300"> · {st.habitableWorldsCount} Habitable</span>
              ) : null}
            </div>
          </div>
        </div>
        <div className="shrink-0">
          {renderJumpAction(st.systemId, st.starName, st.distanceLyNumeric, true)}
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Interstellar Star System and Constellation Navigation"
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-black/75"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[90vh] overflow-hidden rounded-xl bg-[#060b14] border border-white/15 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-white/12 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div>
            <div className="text-xs font-mono-tabular text-cyan-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{activeShipName}</span>
              </span>
              <span className="text-white/25">·</span>
              <span>
                Jump Range <strong className="text-white">{jumpRangeLy.toLocaleString()} ly</strong>
              </span>
              <span className="text-white/25">·</span>
              <span>
                Fuel <strong className="text-white">{Math.round(fuel)}/{maxFuel}</strong>
              </span>
              <span className="text-white/25">·</span>
              <span>
                {reachableStarCount}/{totalUniqueStars} stars in range
              </span>
            </div>
            <h2 className="mt-0.5 font-display font-bold text-xl text-white">
              Galactic &amp; Constellation Star Chart
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#040811] border border-white/10">
              <button
                type="button"
                onClick={() => setActiveTab('systems')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'systems'
                    ? 'bg-cyan-400 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Star Systems ({totalUniqueStars})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('constellations')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'constellations'
                    ? 'bg-cyan-400 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Constellations ({CONSTELLATIONS.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close galactic explorer"
              className="min-w-10 min-h-10 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Bar: All Systems / Visited Only / Habitable Zone + Search + Scope/Region */}
        <div className="px-5 sm:px-6 py-3 border-b border-white/10 bg-[#040811] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {/* Required System Filter Toggles */}
            <div
              role="group"
              aria-label="Filter star systems"
              className="flex items-center gap-1 p-1 rounded-lg bg-[#070d18] border border-white/10"
            >
              {(
                [
                  ['all', 'All Systems'],
                  ['visited', 'Visited Only'],
                  ['habitable', 'Habitable Zone'],
                ] as [SystemFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSystemFilter(key)}
                  aria-pressed={systemFilter === key}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    systemFilter === key
                      ? 'bg-cyan-400 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeTab === 'systems' ? (
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#070d18] border border-white/10">
                <button
                  type="button"
                  onClick={() => setCatalogScope('flagship')}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                    catalogScope === 'flagship'
                      ? 'bg-white/14 text-white font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Flagship ({STAR_SYSTEMS.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogScope('all-stars')}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                    catalogScope === 'all-stars'
                      ? 'bg-white/14 text-white font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  All Constellation Stars ({totalUniqueStars})
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#070d18] border border-white/10">
                {(
                  [
                    ['all', 'All (28)'],
                    ['north', 'Northern'],
                    ['zodiac', 'Zodiac'],
                    ['south', 'Southern'],
                  ] as [RegionFilter, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRegionFilter(key)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                      regionFilter === key
                        ? 'bg-white/14 text-white font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search star or constellation..."
                aria-label="Search star systems or constellations"
                className="w-full h-8 pl-8 pr-3 rounded-lg bg-[#070d18] border border-white/12 focus:border-cyan-400/60 focus:outline-none text-xs text-white placeholder:text-slate-500"
              />
            </div>

            <button
              type="button"
              onClick={onGoToSpaceCity}
              className="h-8 px-2.5 rounded-lg border border-cyan-400/35 bg-cyan-400/10 hover:bg-cyan-400/20 text-cyan-200 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              title="Fly to Aethelgard Space City between Earth and Mars to refuel, repair, or buy a longer-range ship"
            >
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">Space City Shipyard</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1 bg-[#040811]">
          {/* Tab 1: Visitable Star Systems */}
          {activeTab === 'systems' && (
            <div className="p-5 sm:p-6">
              {unifiedSystems.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <p className="text-sm text-slate-300">
                    No star systems match the current filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSystemFilter('all');
                      setSearchQuery('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-cyan-200 font-medium"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {unifiedSystems.map((sys) => {
                    const isActive = sys.id === activeSystemId;
                    return (
                      <div
                        key={sys.id}
                        className={`rounded-xl border p-4 sm:p-5 flex flex-col gap-3 transition-colors ${
                          isActive
                            ? 'bg-[#091424] border-cyan-400/70'
                            : 'bg-[#070d18] border-white/12 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className="w-10 h-10 rounded-full shrink-0 border border-white/25"
                              style={{ background: sys.starGradient }}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <div className="text-[11px] font-mono-tabular text-cyan-300 truncate">
                                {sys.spectralType} · {sys.constellation}
                                {sys.isVisited && (
                                  <span className="text-emerald-300"> · Visited</span>
                                )}
                              </div>
                              <h3 className="font-display font-bold text-lg text-white leading-tight truncate">
                                {sys.name}
                              </h3>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono-tabular text-xs font-semibold text-white">
                              {sys.distanceLy}
                            </div>
                            <div className="text-[10.5px] font-mono-tabular text-slate-400">
                              {sys.isFlagship
                                ? `${sys.visitedBodiesCount}/${sys.planetCount} charted`
                                : `${sys.planetCount} worlds`}
                            </div>
                          </div>
                        </div>

                        <p className="text-xs leading-relaxed text-slate-300">{sys.summary}</p>

                        <dl className="grid grid-cols-3 gap-2 pt-2.5 border-t border-white/10 text-[11px] font-mono-tabular">
                          <div>
                            <dt className="text-slate-400">Worlds</dt>
                            <dd className="text-white font-semibold mt-0.5">
                              {sys.planetCount} Bodies
                            </dd>
                          </div>
                          <div>
                            <dt className="text-slate-400">Habitable</dt>
                            <dd
                              className={`font-semibold mt-0.5 ${
                                sys.habitableWorldsCount > 0 ? 'text-emerald-300' : 'text-slate-400'
                              }`}
                            >
                              {sys.habitableWorldsCount}{' '}
                              {sys.habitableWorldsCount === 1 ? 'Zone' : 'Zones'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-slate-400">Jump Access</dt>
                            <dd
                              className={`font-semibold mt-0.5 ${
                                sys.id === 'sol' || sys.distanceLyNumeric <= jumpRangeLy
                                  ? 'text-cyan-300'
                                  : 'text-amber-300'
                              }`}
                            >
                              {sys.id === 'sol'
                                ? 'Home System'
                                : sys.distanceLyNumeric <= jumpRangeLy
                                  ? 'In Range'
                                  : 'Upgrade Req.'}
                            </dd>
                          </div>
                        </dl>

                        {sys.planetNames && sys.planetNames.length > 0 && (
                          <div className="text-[11px] font-mono-tabular text-slate-400 leading-relaxed">
                            {sys.planetNames.map((pName, idx) => (
                              <span key={pName}>
                                {idx > 0 && <span className="mx-1.5 text-slate-600">·</span>}
                                <span className="text-slate-200">{pName}</span>
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="pt-2 mt-auto">
                          {renderJumpAction(sys.id, sys.name, sys.distanceLyNumeric, false)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: All 28 Constellations & Every Individual Star */}
          {activeTab === 'constellations' && (
            <div className="p-5 sm:p-6 flex flex-col gap-4">
              <div className="text-xs text-slate-300">
                Every star across all {CONSTELLATIONS.length} surrounding constellations generates a full explorable star system with orbiting planets, moons, and landable surfaces. Upgrade Warp Coils or commission a larger ship at Aethelgard Space City to reach distant constellations.
              </div>

              {filteredConstellations.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm text-slate-300">
                    No constellations or stars match the current filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSystemFilter('all');
                      setRegionFilter('all');
                      setSearchQuery('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-cyan-200 font-medium"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {filteredConstellations.map(({ constellation: c, stars }) => {
                    const isExpanded = Boolean(expandedConstellations[c.id]) || normalizedQuery.length > 0;
                    const visibleStars = isExpanded ? stars : stars.slice(0, 3);
                    const hiddenCount = Math.max(0, stars.length - visibleStars.length);
                    const inRangeCount = stars.filter((s) => s.distanceLyNumeric <= jumpRangeLy).length;

                    return (
                      <div
                        key={c.id}
                        className="rounded-xl border border-white/12 bg-[#070d18] p-4 flex flex-col gap-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[11px] font-mono-tabular text-slate-400 truncate">
                              {REGION_LABEL[c.region]} · {c.meaning} · {inRangeCount}/{stars.length} in range
                            </div>
                            <h3 className="font-display font-bold text-base text-white leading-tight truncate mt-0.5">
                              {c.name}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOrientConstellation(c.id)}
                            className="min-h-8 px-2.5 rounded-lg border border-white/15 hover:border-cyan-400/50 text-slate-200 hover:text-white text-xs font-medium transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
                            title={`Point ship toward ${c.name} in the 3D sky`}
                          >
                            <Navigation className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                            <span>Locate</span>
                          </button>
                        </div>

                        <p className="text-xs leading-relaxed text-slate-400">{c.summary}</p>

                        {/* Individual Visitable Stars inside this Constellation */}
                        <div className="flex flex-col gap-1.5">
                          {visibleStars.map(renderStarRow)}
                        </div>

                        {stars.length > 3 && (
                          <button
                            type="button"
                            onClick={() => toggleConstellationExpand(c.id)}
                            className="w-full py-1.5 rounded-lg border border-white/10 hover:border-white/25 bg-white/[0.03] text-[11px] font-mono-tabular text-cyan-300 hover:text-cyan-200 flex items-center justify-center gap-1 transition-colors"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5" />
                                <span>Show fewer stars</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5" />
                                <span>Show {hiddenCount} more stars in {c.name}</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Guidance */}
        <div className="px-5 sm:px-6 py-3 border-t border-white/10 bg-[#060b14] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-slate-400 shrink-0">
          <span className="flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>
              Range-gated Overspeed Deep-Dive Warp · Refuel &amp; upgrade at Aethelgard Space City (Earth–Mars orbit).
            </span>
          </span>
          <span className="flex items-center gap-1.5 font-mono-tabular text-slate-300">
            <Orbit className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>Shortcut: [G]</span>
          </span>
        </div>
      </div>
    </div>
  );
}
