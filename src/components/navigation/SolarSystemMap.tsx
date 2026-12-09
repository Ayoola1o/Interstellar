import { useEffect, useMemo, useState } from 'react';
import { Compass, Footprints, Globe, Navigation, Orbit, Rocket, Sparkles, X } from 'lucide-react';
import {
  computeSolHeliocentricAU,
  MoonData,
  PlanetData,
  SOL_SCALE_ANCHORS,
} from '../../data/solarSystem';
import { getStarSystemById, StarSystemId } from '../../data/starSystems';
import { getWorldEnvironmentProfile } from '../../data/upgrades';
import {
  CruiseCompression,
  SolarMapSnapshot,
  TravelMode,
} from '../../three/solarScene';

interface SolarSystemMapProps {
  activeSystemId: StarSystemId;
  getMapSnapshot: () => SolarMapSnapshot | null;
  travelMode: TravelMode;
  cruiseCompression: CruiseCompression;
  activeDestinationId: string | null;
  visitedIds: string[];
  onClose: () => void;
  onOpenGalaxyJump: () => void;
  onSelectTravelMode: (mode: TravelMode) => void;
  onSelectCruiseCompression: (mult: CruiseCompression) => void;
  onNavigatePlanet: (planetId: string, mode: TravelMode) => void;
  onNavigateMoon: (moonId: string, mode: TravelMode) => void;
  onNavigateHeliopause: () => void;
  onCancelCourse: () => void;
}

const TRAVEL_MODES: Array<{ id: TravelMode; label: string; desc: string }> = [
  { id: 'manual', label: 'Manual', desc: 'Plots a 3D waypoint vector while you fly manually' },
  { id: 'assisted', label: 'Assisted', desc: 'Autopilot guides a smooth transfer curve to orbit' },
  { id: 'cruise', label: 'Cruise', desc: 'Continuous journey with adjustable time compression' },
  { id: 'warp', label: 'Warp', desc: 'Warp Cruise velocity multiplier across vast interplanetary gaps' },
];

const COMPRESSION_STEPS: CruiseCompression[] = [1, 5, 20, 50];

export function SolarSystemMap({
  activeSystemId,
  getMapSnapshot,
  travelMode,
  cruiseCompression,
  activeDestinationId,
  visitedIds,
  onClose,
  onOpenGalaxyJump,
  onSelectTravelMode,
  onSelectCruiseCompression,
  onNavigatePlanet,
  onNavigateMoon,
  onNavigateHeliopause,
  onCancelCourse,
}: SolarSystemMapProps) {
  const activeSystem = useMemo(() => getStarSystemById(activeSystemId), [activeSystemId]);
  const [snapshot, setSnapshot] = useState<SolarMapSnapshot | null>(() => getMapSnapshot());
  const [selectedPlanetId, setSelectedPlanetId] = useState<string>(activeSystem.defaultSpawnPlanetId);
  const [selectedMoonId, setSelectedMoonId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedPlanetId(activeSystem.defaultSpawnPlanetId);
    setSelectedMoonId(null);
  }, [activeSystem.defaultSpawnPlanetId, activeSystemId]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSnapshot(getMapSnapshot());
    }, 180);
    return () => window.clearInterval(id);
  }, [getMapSnapshot]);

  const selectedPlanet: PlanetData = useMemo(
    () =>
      activeSystem.bodies.find((b) => b.id === selectedPlanetId) ??
      activeSystem.bodies[1] ??
      activeSystem.bodies[0],
    [activeSystem.bodies, selectedPlanetId],
  );

  const selectedMoon: MoonData | null = useMemo(() => {
    if (!selectedMoonId) return null;
    return selectedPlanet.moons?.find((m) => m.id === selectedMoonId) ?? null;
  }, [selectedPlanet, selectedMoonId]);

  const activeTargetId = selectedMoon?.id ?? selectedPlanet.id;
  const activeTargetName = selectedMoon?.name ?? selectedPlanet.name;
  const envProfile = getWorldEnvironmentProfile(activeTargetId);

  // Separate real scientific distances (AU / million km) from expanded non-linear 3D scene scale
  const distanceInfo = useMemo(() => {
    const targetAU = envProfile.orbitAU;
    const shuttleSceneDist = snapshot
      ? Math.hypot(snapshot.shuttleX, snapshot.shuttleZ)
      : SOL_SCALE_ANCHORS.EARTH_RADIUS;
    const approxShuttleAU =
      activeSystemId === 'sol'
        ? computeSolHeliocentricAU(shuttleSceneDist)
        : Math.max(0.01, (shuttleSceneDist / Math.max(240, activeSystem.maxOrbitRadius)) * 1.2);
    const deltaAU = Math.max(0.02, Math.abs(targetAU - approxShuttleAU));
    const millionKm = deltaAU * 149.6;

    const etaLabel =
      travelMode === 'manual'
        ? 'Pilot Controlled'
        : travelMode === 'warp'
          ? `${Math.max(4.2, Math.min(8.2, 4.2 + Math.pow(deltaAU, 0.55) * 0.58)).toFixed(1)}s Warp`
          : travelMode === 'assisted'
            ? `${Math.max(5.5, Math.min(12.0, 5.4 + deltaAU * 0.18)).toFixed(1)}s Guided`
            : `${Math.max(3.2, (7.4 + deltaAU * 0.34) / Math.pow(cruiseCompression, 0.55)).toFixed(1)}s (${cruiseCompression}×)`;

    return {
      au: `${deltaAU.toFixed(2)} AU`,
      km: millionKm >= 1000 ? `${(millionKm / 1000).toFixed(2)}B km` : `${millionKm.toFixed(1)}M km`,
      etaLabel,
    };
  }, [activeSystem.maxOrbitRadius, activeSystemId, envProfile.orbitAU, snapshot, travelMode, cruiseCompression]);

  const mapMaxRadius = Math.max(240, activeSystem.maxOrbitRadius);
  const logK = 14 / mapMaxRadius;
  // Logarithmic radial mapping calibrated to the active star system's non-linear orbital scale
  const mapCoord = (x: number, z: number): { cx: number; cy: number } => {
    const r = Math.hypot(x, z);
    if (r < 0.01) return { cx: 260, cy: 260 };
    const angle = Math.atan2(z, x);
    const norm = Math.min(1, Math.log1p(r * logK) / Math.log1p(mapMaxRadius * logK));
    const pxR = norm * 228;
    return {
      cx: 260 + Math.cos(angle) * pxR,
      cy: 260 + Math.sin(angle) * pxR,
    };
  };

  const shuttlePt = snapshot ? mapCoord(snapshot.shuttleX, snapshot.shuttleZ) : { cx: 330, cy: 260 };
  const selectedBodyPos = snapshot?.bodies.find((b) => b.id === selectedPlanet.id);
  const selectedPt = selectedBodyPos ? mapCoord(selectedBodyPos.x, selectedBodyPos.z) : null;
  const cometPoints = (
    snapshot?.comets ??
    (snapshot?.comet
      ? [{ id: 'halley-1p', name: snapshot.comet.name, x: snapshot.comet.x, z: snapshot.comet.z, solarHeat: 0.7 }]
      : [])
  ).map((c) => ({
    ...c,
    ...mapCoord(c.x, c.z),
  }));
  const kuiperMidSceneR = (SOL_SCALE_ANCHORS.KUIPER_INNER + SOL_SCALE_ANCHORS.KUIPER_OUTER) * 0.5;
  const kuiperPxR = (Math.log1p(kuiperMidSceneR * logK) / Math.log1p(mapMaxRadius * logK)) * 228;

  const eligibilityLabel =
    envProfile.landingEligibility === 'crew-landable'
      ? 'Crewed Surface Landing'
      : envProfile.landingEligibility === 'robotic-probe'
        ? 'Armored Probe Landing'
        : 'Orbital & Atmospheric Study';

  const handleEngageCourse = () => {
    if (selectedMoon) {
      onNavigateMoon(selectedMoon.id, travelMode);
    } else {
      onNavigatePlanet(selectedPlanet.id, travelMode);
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Solar System Navigation Map"
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-black/75"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#060b14] border border-white/15 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/12 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-mono-tabular text-cyan-300">
              {activeSystem.spectralType} · {activeSystem.distanceLy} · Orbital Route Planner
            </div>
            <h2 className="mt-0.5 font-display font-bold text-xl text-white">
              {activeSystem.name} Navigation Map
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenGalaxyJump();
              }}
              className="min-h-10 px-3.5 rounded-lg border border-cyan-400/45 bg-cyan-400/12 hover:bg-cyan-400/22 text-xs font-semibold text-cyan-200 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>Star Systems</span>
            </button>
            {activeDestinationId && (
              <button
                type="button"
                onClick={onCancelCourse}
                className="min-h-10 px-3.5 rounded-lg border border-amber-400/40 bg-amber-400/10 hover:bg-amber-400/20 text-xs font-semibold text-amber-200 whitespace-nowrap"
              >
                Cancel Active Course
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation map"
              className="min-w-10 min-h-10 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main 2-Column Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
          {/* Left: Interactive Orbital SVG Chart */}
          <div className="lg:col-span-7 p-5 flex flex-col items-center justify-center bg-[#040811]">
            <svg
              viewBox="0 0 520 520"
              className="w-full max-w-[460px] h-auto select-none"
              role="img"
              aria-label={`Interactive ${activeSystem.name} Map`}
            >
              {/* Heliopause outer ring (Sol system) */}
              {activeSystem.hasHeliosphere && (
                <>
                  <circle
                    cx="260"
                    cy="260"
                    r="228"
                    fill="none"
                    stroke="rgba(168, 85, 247, 0.35)"
                    strokeDasharray="5 5"
                    strokeWidth="1.2"
                  />
                  <text
                    x="260"
                    y="24"
                    textAnchor="middle"
                    fill="#c084fc"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    HELIOPAUSE · 121 AU
                  </text>
                </>
              )}

              {/* Outer Icy Kuiper Belt Band (Sol system) */}
              {activeSystem.hasKuiperBelt && (
                <circle
                  cx="260"
                  cy="260"
                  r={kuiperPxR}
                  fill="none"
                  stroke="rgba(148, 163, 184, 0.16)"
                  strokeWidth="10"
                  strokeDasharray="2 5"
                />
              )}

              {/* Planetary orbital rings */}
              {activeSystem.bodies.filter((b) => b.orbitRadius > 0).map((b) => {
                const norm = Math.min(1, Math.log1p(b.orbitRadius * logK) / Math.log1p(mapMaxRadius * logK));
                const rPx = norm * 228;
                const isSel = b.id === selectedPlanet.id;
                return (
                  <circle
                    key={`ring-${b.id}`}
                    cx="260"
                    cy="260"
                    r={rPx}
                    fill="none"
                    stroke={isSel ? 'rgba(56, 189, 248, 0.6)' : 'rgba(148, 163, 184, 0.16)'}
                    strokeWidth={isSel ? 1.5 : 1}
                    strokeDasharray={b.id === 'ceres' || b.id === 'pluto' ? '3 3' : undefined}
                  />
                );
              })}

              {/* Plotted Route Trajectory from Shuttle to Selected Destination */}
              {selectedPt && (
                <line
                  x1={shuttlePt.cx}
                  y1={shuttlePt.cy}
                  x2={selectedPt.cx}
                  y2={selectedPt.cy}
                  stroke="#38bdf8"
                  strokeWidth="1.8"
                  strokeDasharray="6 4"
                />
              )}

              {/* Planets on Live Positions */}
              {(snapshot?.bodies ?? []).map((b) => {
                const pt = mapCoord(b.x, b.z);
                const isSel = b.id === selectedPlanet.id;
                const isSun = b.orbitRadius === 0;
                const radius = isSun ? 12 : isSel ? 8 : 5.5;
                const visited = visitedIds.includes(b.id);
                return (
                  <g
                    key={`map-${b.id}`}
                    className="cursor-pointer"
                    onClick={() => {
                      setSelectedPlanetId(b.id);
                      setSelectedMoonId(null);
                    }}
                  >
                    {isSel && (
                      <circle
                        cx={pt.cx}
                        cy={pt.cy}
                        r={radius + 6}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="1.4"
                      />
                    )}
                    <circle cx={pt.cx} cy={pt.cy} r={radius} fill={b.swatch} />
                    <text
                      x={pt.cx + radius + 5}
                      y={pt.cy + 3.5}
                      fill={isSel ? '#ffffff' : visited ? '#cbd5e1' : '#94a3b8'}
                      fontSize={isSel ? '11' : '10'}
                      fontWeight={isSel ? '600' : '400'}
                    >
                      {b.name}
                    </text>
                  </g>
                );
              })}

              {/* Live Active Halley-Style Comets with flaring anti-solar ion & dust tails */}
              {cometPoints.map((c) => {
                const tailFactor = 0.08 + Math.min(1.2, c.solarHeat) * 0.13;
                return (
                  <g key={`comet-${c.id}`}>
                    <line
                      x1={c.cx}
                      y1={c.cy}
                      x2={c.cx + (c.cx - 260) * tailFactor}
                      y2={c.cy + (c.cy - 260) * tailFactor}
                      stroke="#7dd3fc"
                      strokeWidth={1.6 + Math.min(1, c.solarHeat) * 0.8}
                      strokeLinecap="round"
                      opacity={0.45 + Math.min(1, c.solarHeat) * 0.45}
                    />
                    <circle cx={c.cx} cy={c.cy} r="3.2" fill="#e0f2fe" />
                    <text
                      x={c.cx + 7}
                      y={c.cy + 3}
                      fill="#7dd3fc"
                      fontSize="9.2"
                      fontFamily="monospace"
                    >
                      {c.name}
                    </text>
                  </g>
                );
              })}

              {/* Spacecraft Live Position Marker */}
              <g transform={`translate(${shuttlePt.cx}, ${shuttlePt.cy})`}>
                <circle r="9" fill="rgba(56, 189, 248, 0.18)" stroke="#38bdf8" strokeWidth="1.2" />
                <polygon points="0,-5 4,4 -4,4" fill="#38bdf8" />
              </g>
            </svg>

            <div className="mt-3 w-full flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular text-slate-400">
              <span>Blue Triangle: Your Shuttle · Logarithmic Orbital Scale</span>
              {activeSystem.hasHeliosphere ? (
                <button
                  type="button"
                  onClick={() => {
                    onNavigateHeliopause();
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg border border-purple-400/40 bg-purple-500/10 hover:bg-purple-500/20 text-purple-200 font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Plot Heliopause (121 AU)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenGalaxyJump();
                  }}
                  className="px-3 py-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200 font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Jump to Another Star System</span>
                </button>
              )}
            </div>
          </div>

          {/* Right: Destination Briefing, Moons & 4 Travel Modes */}
          <div className="lg:col-span-5 p-5 flex flex-col gap-4">
            <div>
              <div className="text-xs font-mono-tabular text-cyan-300">
                {selectedMoon ? `Moon of ${selectedPlanet.name}` : selectedPlanet.category} ·{' '}
                {selectedPlanet.distanceAU} · {eligibilityLabel}
              </div>
              <h3 className="mt-1 font-display font-bold text-2xl text-white">
                {activeTargetName}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                {selectedMoon ? selectedMoon.summary : selectedPlanet.summary}
              </p>
            </div>

            {/* Scientific Distance & Environmental Readout */}
            <dl className="grid grid-cols-2 gap-3 pt-3 border-t border-white/10 text-xs">
              <div>
                <dt className="text-slate-400">Scientific Distance</dt>
                <dd className="mt-0.5 font-mono-tabular font-semibold text-white">
                  {distanceInfo.au} ({distanceInfo.km})
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Estimated Transit</dt>
                <dd className="mt-0.5 font-mono-tabular font-semibold text-cyan-300">
                  {distanceInfo.etaLabel}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Surface Gravity</dt>
                <dd className="mt-0.5 font-mono-tabular font-semibold text-white">
                  {envProfile.gravityG} g
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Mean Temp · Radiation</dt>
                <dd className="mt-0.5 font-mono-tabular font-semibold text-white">
                  {envProfile.meanTempC} °C · {envProfile.radiationLevel}
                </dd>
              </div>
            </dl>

            <div className="text-xs text-slate-300 bg-white/[0.03] border border-white/10 rounded-lg px-3 py-2 flex items-start gap-2">
              <Footprints className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
              <span>{envProfile.landingNote}</span>
            </div>

            {/* Orbiting Moons Selector */}
            {selectedPlanet.moons && selectedPlanet.moons.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Orbiting Moons of {selectedPlanet.name}</span>
                  {selectedMoon && (
                    <button
                      type="button"
                      onClick={() => setSelectedMoonId(null)}
                      className="text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
                    >
                      Select {selectedPlanet.name}
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedPlanet.moons.map((m) => {
                    const active = selectedMoonId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMoonId(active ? null : m.id)}
                        className={`min-h-8 px-2.5 rounded-md text-xs font-medium border transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                          active
                            ? 'bg-cyan-400 text-slate-950 border-cyan-400 font-semibold'
                            : 'bg-white/[0.04] text-slate-200 border-white/12 hover:border-cyan-400/60'
                        }`}
                      >
                        <Orbit className="w-3 h-3 shrink-0" />
                        <span>{m.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4 Travel Modes Selector */}
            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="text-xs text-slate-400">Travel Mode</div>
              <div className="grid grid-cols-4 gap-1.5">
                {TRAVEL_MODES.map((tm) => {
                  const active = travelMode === tm.id;
                  return (
                    <button
                      key={tm.id}
                      type="button"
                      onClick={() => onSelectTravelMode(tm.id)}
                      className={`min-h-9 px-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-cyan-400 text-slate-950 border-cyan-400'
                          : 'bg-white/[0.04] text-slate-300 border-white/12 hover:border-white/30'
                      }`}
                    >
                      {tm.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11.5px] text-slate-400">
                {TRAVEL_MODES.find((t) => t.id === travelMode)?.desc}
              </p>

              {travelMode === 'cruise' && (
                <div className="pt-1 flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-400">Time Compression</span>
                  <div className="flex items-center gap-1">
                    {COMPRESSION_STEPS.map((mult) => (
                      <button
                        key={mult}
                        type="button"
                        onClick={() => onSelectCruiseCompression(mult)}
                        className={`min-h-8 px-2.5 rounded text-xs font-mono-tabular font-semibold border ${
                          cruiseCompression === mult
                            ? 'bg-cyan-400/20 text-cyan-200 border-cyan-400/70'
                            : 'bg-white/[0.03] text-slate-400 border-white/10 hover:text-white'
                        }`}
                      >
                        {mult}×
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Primary CTA */}
            <div className="pt-2 mt-auto">
              <button
                type="button"
                onClick={handleEngageCourse}
                className="w-full min-h-11 px-4 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                {travelMode === 'manual' ? (
                  <Compass className="w-4 h-4" />
                ) : travelMode === 'warp' ? (
                  <Rocket className="w-4 h-4" />
                ) : (
                  <Navigation className="w-4 h-4" />
                )}
                <span>
                  {travelMode === 'manual'
                    ? `Plot Course to ${activeTargetName}`
                    : `Travel to ${activeTargetName}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
