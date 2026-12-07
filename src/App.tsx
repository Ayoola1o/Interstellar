import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Footprints,
  HelpCircle,
  Navigation,
  Orbit,
  Radio,
  Rocket,
  Satellite,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SOLAR_BODIES, MoonData, PlanetData, SurfaceBiome } from './data/solarSystem';
import { DEEP_SPACE_PROBES, EARTH_SATELLITE_SHELLS } from './data/spaceMissions';
import {
  FlightInputState,
  SolarExplorerEngine,
  TelemetrySnapshot,
} from './three/solarScene';
import { MissionsAtlas } from './components/MissionsAtlas';

const BIOME_LABELS: Record<SurfaceBiome, string> = {
  barren: 'Barren Regolith',
  desert: 'Aeolian Desert',
  volcanic: 'Volcanic Basalt',
  icy: 'Cryogenic Ice',
  terran: 'Terran Biosphere',
};

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  flightMode: 'free',
  cameraMode: 'chase',
  speedKms: 0,
  throttlePct: 0,
  boosting: false,
  autopilotTargetId: null,
  autopilotTargetName: null,
  autopilotProgress: 0,
  orbitPlanetId: null,
  orbitMoonId: null,
  orbitMoonHostId: null,
  inspectProbeId: null,
  nearbyPlanetId: 'earth',
  nearbyMoonId: null,
  nearbyMoonName: null,
  nearestBodyName: 'Earth',
  nearestDistanceLabel: '26,400 km',
  spaceRegion: 'inner-heliosphere',
  heliocentricAU: 1.0,
  heliopauseCrossed: false,
  regionBanner: null,
  visitedIds: ['earth'],
  markers: [],
  pins: [],
  moons: [],
  probes: [],
  heliopauseMarker: null,
  surface: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SolarExplorerEngine | null>(null);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [orbitsOn, setOrbitsOn] = useState(true);
  const [satellitesOn, setSatellitesOn] = useState(true);
  const [heliosphereOn, setHeliosphereOn] = useState(true);
  const [audioOn, setAudioOn] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [atlasInitialTab, setAtlasInitialTab] = useState<'earth' | 'probes' | 'heliosphere'>('earth');
  const [highlightedShell, setHighlightedShell] = useState<'leo' | 'meo' | 'geo' | 'l2' | null>(null);
  const [selectedPinIdx, setSelectedPinIdx] = useState(0);
  const [surfaceLogCollapsed, setSurfaceLogCollapsed] = useState(false);

  // Mount Three.js engine once inside isolated ref container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new SolarExplorerEngine(mount, (snap) => {
      setTelemetry(snap);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Reset active pin index whenever entering a different planet or moon orbit
  useEffect(() => {
    setSelectedPinIdx(0);
  }, [telemetry.orbitPlanetId, telemetry.orbitMoonId]);

  // Global keyboard shortcut for Dock Collapse ('H') and Help ('?')
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === '?' || e.code === 'Slash') {
        setShowHelp((prev) => !prev);
      } else if (e.code === 'Escape') {
        if (showHelp) setShowHelp(false);
        else if (atlasOpen) setAtlasOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showHelp, atlasOpen]);

  const orbitPlanet: PlanetData | null = useMemo(() => {
    if (!telemetry.orbitPlanetId) return null;
    return SOLAR_BODIES.find((b) => b.id === telemetry.orbitPlanetId) ?? null;
  }, [telemetry.orbitPlanetId]);

  const orbitMoonContext: { moon: MoonData; host: PlanetData } | null = useMemo(() => {
    if (!telemetry.orbitMoonId || !telemetry.orbitMoonHostId) return null;
    const host = SOLAR_BODIES.find((b) => b.id === telemetry.orbitMoonHostId);
    const moon = host?.moons?.find((m) => m.id === telemetry.orbitMoonId);
    return host && moon ? { moon, host } : null;
  }, [telemetry.orbitMoonId, telemetry.orbitMoonHostId]);

  const inspectProbe = useMemo(() => {
    if (!telemetry.inspectProbeId) return null;
    return DEEP_SPACE_PROBES.find((p) => p.id === telemetry.inspectProbeId) ?? null;
  }, [telemetry.inspectProbeId]);

  const nearbyPlanet: PlanetData | null = useMemo(() => {
    if (!telemetry.nearbyPlanetId) return null;
    return SOLAR_BODIES.find((b) => b.id === telemetry.nearbyPlanetId) ?? null;
  }, [telemetry.nearbyPlanetId]);

  const activePin = orbitPlanet
    ? orbitPlanet.pins[Math.min(selectedPinIdx, orbitPlanet.pins.length - 1)]
    : orbitMoonContext
      ? orbitMoonContext.moon.pins[Math.min(selectedPinIdx, orbitMoonContext.moon.pins.length - 1)]
      : null;

  const handleFlyTo = (planetId: string) => {
    setAtlasOpen(false);
    engineRef.current?.flyToPlanet(planetId);
  };

  const handleFlyToMoon = (moonId: string) => {
    setAtlasOpen(false);
    engineRef.current?.flyToMoon(moonId);
  };

  const handleFlyToProbe = (probeId: string) => {
    setAtlasOpen(false);
    engineRef.current?.flyToProbe(probeId);
  };

  const handleSelectPin = (idx: number) => {
    const pins = orbitPlanet?.pins ?? orbitMoonContext?.moon.pins;
    if (!pins || !pins[idx]) return;
    setSelectedPinIdx(idx);
    if (telemetry.flightMode === 'surface') {
      engineRef.current?.teleportSurfaceSite(idx);
    } else {
      engineRef.current?.playPinChime();
      engineRef.current?.focusSurfacePin(pins[idx].lat, pins[idx].lon);
    }
  };

  const handleToggleOrbits = () => {
    const next = !orbitsOn;
    setOrbitsOn(next);
    engineRef.current?.setOrbitsVisible(next);
  };

  const handleToggleSatellites = () => {
    const next = !satellitesOn;
    setSatellitesOn(next);
    engineRef.current?.setSatellitesVisible(next);
  };

  const handleToggleHeliosphere = () => {
    const next = !heliosphereOn;
    setHeliosphereOn(next);
    engineRef.current?.setHeliosphereVisible(next);
  };

  const handleTriggerPulse = () => {
    setHeliosphereOn(true);
    engineRef.current?.triggerHeliospherePulse();
  };

  const handleSelectShell = (shellId: 'leo' | 'meo' | 'geo' | 'l2' | null) => {
    const next = highlightedShell === shellId ? null : shellId;
    setHighlightedShell(next);
    engineRef.current?.highlightEarthShell(next);
  };

  const openAtlas = (tab: 'earth' | 'probes' | 'heliosphere') => {
    setAtlasInitialTab(tab);
    setAtlasOpen(true);
  };

  const handleToggleAudio = () => {
    if (!engineRef.current) return;
    setAudioOn(engineRef.current.toggleAudio());
  };

  const handleToggleCamera = () => {
    engineRef.current?.toggleCameraMode();
  };

  const bindVirtualButton = (key: keyof FlightInputState) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      engineRef.current?.setVirtualInput(key, true);
    },
    onPointerUp: () => engineRef.current?.setVirtualInput(key, false),
    onPointerLeave: () => engineRef.current?.setVirtualInput(key, false),
    onPointerCancel: () => engineRef.current?.setVirtualInput(key, false),
  });

  const surfaceTargetName =
    telemetry.surface?.targetName ?? orbitMoonContext?.moon.name ?? orbitPlanet?.name ?? 'Surface';
  const surfacePins = orbitMoonContext?.moon.pins ?? orbitPlanet?.pins ?? [];

  const flightStatusLabel =
    telemetry.flightMode === 'surface' && telemetry.surface
      ? telemetry.surface.phase === 'descending'
        ? `Powered Descent → ${surfaceTargetName}`
        : telemetry.surface.phase === 'launching'
          ? `Orbital Ascent · ${surfaceTargetName}`
          : `Surface EVA · ${surfaceTargetName}`
      : telemetry.flightMode === 'moon-orbit' && orbitMoonContext
        ? `Moon Orbit · ${orbitMoonContext.moon.name}`
        : telemetry.flightMode === 'probe-inspect' && inspectProbe
          ? `Inspecting ${inspectProbe.name}`
          : telemetry.flightMode === 'autopilot' && telemetry.autopilotTargetName
            ? `Warp Autopilot → ${telemetry.autopilotTargetName}`
            : telemetry.flightMode === 'orbit' && orbitPlanet
              ? `Orbiting ${orbitPlanet.name}`
              : telemetry.spaceRegion === 'interstellar'
                ? 'Interstellar Space (>121 AU)'
                : telemetry.spaceRegion === 'heliosheath'
                  ? 'Heliosheath (85–121 AU)'
                  : telemetry.boosting
                    ? 'Hyper-Boost Active'
                    : 'Manual Flight';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#03060d] text-slate-100">
      {/* Isolated WebGL Viewport Container */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 z-0 cursor-grab active:cursor-grabbing"
        aria-label="3D Solar System Space Shuttle Viewport"
      />

      {/* Cockpit Flight-Deck Canopy Overlay (First-Person Mode in Space) */}
      {telemetry.cameraMode === 'cockpit' && telemetry.flightMode !== 'surface' && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden" aria-hidden="true">
          <svg className="w-full h-full" viewBox="0 0 1440 900" preserveAspectRatio="none">
            <path
              d="M0 0 L240 120 L240 780 L0 900 M1440 0 L1200 120 L1200 780 L1440 900"
              fill="none"
              stroke="rgba(148, 184, 220, 0.24)"
              strokeWidth="2"
            />
            <path
              d="M240 120 L1200 120"
              fill="none"
              stroke="rgba(148, 184, 220, 0.16)"
              strokeWidth="1.5"
            />
            <circle cx="720" cy="450" r="28" fill="none" stroke="rgba(56, 189, 248, 0.42)" strokeWidth="1.2" />
            <path
              d="M680 450 L705 450 M735 450 L760 450 M720 412 L720 432 M720 468 L720 488"
              stroke="rgba(56, 189, 248, 0.55)"
              strokeWidth="1.4"
            />
          </svg>
        </div>
      )}

      {/* 3D Projected Planet & Deep Space Probe Waypoint Markers (Free Flight / Autopilot) */}
      {(telemetry.flightMode === 'free' || telemetry.flightMode === 'autopilot') && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {telemetry.markers.map((m) =>
            m.visible ? (
              <button
                key={m.id}
                type="button"
                onClick={() => handleFlyTo(m.id)}
                style={{
                  transform: `translate3d(${m.x}px, ${m.y}px, 0) translate(-50%, -100%)`,
                }}
                className="pointer-events-auto absolute top-0 left-0 group flex flex-col items-center focus-visible:outline-2 focus-visible:outline-cyan-400"
                title={`Engage autopilot to ${m.name}`}
              >
                <span className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#060b14]/82 border border-white/15 group-hover:border-cyan-400/70 transition-colors text-[11px] leading-tight whitespace-nowrap">
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: m.swatch }}
                  />
                  <span className="font-display font-semibold tracking-wide text-white">
                    {m.name}
                  </span>
                  <span className="font-mono-tabular text-slate-400">{m.distanceLabel}</span>
                </span>
                <span className="w-px h-3 bg-white/30 group-hover:bg-cyan-400/80 transition-colors" />
              </button>
            ) : null,
          )}

          {/* Deep Space Human Probes (Voyager 1/2, Pioneer 10, New Horizons, JWST, Parker, Juno, Psyche) */}
          {telemetry.probes.map((pr) =>
            pr.visible ? (
              <button
                key={`probe-${pr.id}`}
                type="button"
                onClick={() => handleFlyToProbe(pr.id)}
                style={{
                  transform: `translate3d(${pr.x}px, ${pr.y}px, 0) translate(-50%, -100%)`,
                }}
                className="pointer-events-auto absolute top-0 left-0 group flex flex-col items-center focus-visible:outline-2 focus-visible:outline-cyan-400"
                title={`Visit ${pr.name} (${pr.distanceLabel})`}
              >
                <span className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#060b14]/80 border border-cyan-400/25 group-hover:border-cyan-300 transition-colors text-[10.5px] leading-tight whitespace-nowrap">
                  <span
                    className="w-1.5 h-1.5 rotate-45 shrink-0"
                    style={{ backgroundColor: pr.swatch }}
                  />
                  <span className="font-mono-tabular font-medium text-cyan-200">{pr.name}</span>
                </span>
                <span className="w-px h-2.5 bg-cyan-400/40" />
              </button>
            ) : null,
          )}

          {/* Deep Space Heliopause Boundary Marker Gate (121 AU) */}
          {telemetry.heliopauseMarker && telemetry.heliopauseMarker.visible && (
            <button
              type="button"
              onClick={() => {
                if (telemetry.heliopauseMarker?.crossed) {
                  engineRef.current?.flyToHeliopause();
                } else {
                  engineRef.current?.flyToHeliopause();
                }
              }}
              style={{
                transform: `translate3d(${telemetry.heliopauseMarker.x}px, ${telemetry.heliopauseMarker.y}px, 0) translate(-50%, -100%)`,
              }}
              className="pointer-events-auto absolute top-0 left-0 group flex flex-col items-center focus-visible:outline-2 focus-visible:outline-purple-400"
              title="Fly to the Heliopause boundary gate (121 AU) and cross into Interstellar Space"
            >
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0d081c]/90 border border-purple-400/65 group-hover:border-purple-300 transition-colors text-[11px] leading-tight whitespace-nowrap shadow-lg">
                <span
                  className="w-2 h-2 rotate-45 shrink-0"
                  style={{ backgroundColor: telemetry.heliopauseMarker.swatch }}
                />
                <span className="font-display font-semibold tracking-wide text-purple-200">
                  {telemetry.heliopauseMarker.name}
                </span>
                <span className="font-mono-tabular text-cyan-300">
                  {telemetry.heliopauseMarker.distanceAU}
                </span>
                <span className="font-mono-tabular text-slate-400">
                  · {telemetry.heliopauseMarker.distanceLabel}
                </span>
              </span>
              <span className="w-px h-4 bg-purple-400/70" />
            </button>
          )}
        </div>
      )}

      {/* 3D Projected Surface Landmark Pins & Clickable Orbiting Moon Labels (Planet or Moon Orbit) */}
      {(telemetry.flightMode === 'orbit' || telemetry.flightMode === 'moon-orbit') &&
        (orbitPlanet || orbitMoonContext) && (
          <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
            {telemetry.pins.map((pin) => {
              if (!pin.visible) return null;
              const isSelected = pin.index === selectedPinIdx;
              const ownerId = orbitPlanet?.id ?? orbitMoonContext?.moon.id ?? 'body';
              return (
                <button
                  key={`${ownerId}-${pin.id}`}
                  type="button"
                  onClick={() => handleSelectPin(pin.index)}
                  style={{
                    transform: `translate3d(${pin.x}px, ${pin.y}px, 0) translate(-50%, -50%)`,
                  }}
                  aria-pressed={isSelected}
                  aria-label={`Inspect ${pin.title}`}
                  className="pointer-events-auto absolute top-0 left-0 w-11 h-11 flex items-center justify-center group focus-visible:outline-2 focus-visible:outline-cyan-400 rounded-full"
                >
                  <span
                    className={`flex items-center justify-center w-7 h-7 rounded-full border font-mono-tabular text-[11px] font-semibold transition-transform duration-150 ${
                      isSelected
                        ? 'bg-cyan-400 text-slate-950 border-white scale-110 shadow-[0_0_0_4px_rgba(34,211,238,0.28)]'
                        : 'bg-[#060d1b]/90 text-white border-white/70 group-hover:border-cyan-400 group-hover:scale-105'
                    }`}
                  >
                    {pin.id}
                  </span>
                  {isSelected && (
                    <span className="hidden md:inline-block absolute left-10 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded bg-[#060d1b]/92 border border-cyan-400/45 text-[11.5px] font-medium text-white whitespace-nowrap shadow-lg pointer-events-none">
                      {pin.title}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Clickable Orbiting Moon Labels -> Enter Moon Orbit */}
            {telemetry.flightMode === 'orbit' &&
              orbitPlanet &&
              telemetry.moons.map((m) =>
                m.visible ? (
                  <button
                    key={`moon-${orbitPlanet.id}-${m.id}`}
                    type="button"
                    onClick={() => handleFlyToMoon(m.id)}
                    style={{
                      transform: `translate3d(${m.x}px, ${m.y}px, 0) translate(-50%, -100%)`,
                    }}
                    title={`Fly to ${m.name} orbit and land`}
                    className="pointer-events-auto absolute top-0 left-0 group flex flex-col items-center focus-visible:outline-2 focus-visible:outline-cyan-400"
                  >
                    <span className="px-2 py-0.5 rounded bg-[#060b14]/86 border border-white/20 group-hover:border-cyan-400 group-hover:text-cyan-200 transition-colors text-[10.5px] font-mono-tabular tracking-wide text-slate-100 whitespace-nowrap">
                      {m.name} · Orbit
                    </span>
                    <span className="w-px h-2.5 bg-white/35 group-hover:bg-cyan-400" />
                  </button>
                ) : null,
              )}
          </div>
        )}

      {/* 3D Projected Lunar Surface Site Beacons (Moon Surface Exploration Mode) */}
      {telemetry.flightMode === 'surface' && telemetry.surface && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {telemetry.surface.beacons.map((b) =>
            b.visible ? (
              <button
                key={`beacon-${b.id}`}
                type="button"
                onClick={() => handleSelectPin(b.index)}
                style={{
                  transform: `translate3d(${b.x}px, ${b.y}px, 0) translate(-50%, -100%)`,
                }}
                className="pointer-events-auto absolute top-0 left-0 group flex flex-col items-center"
              >
                <span
                  className={`px-2 py-0.5 rounded border text-[11px] font-mono-tabular whitespace-nowrap transition-colors ${
                    b.index === selectedPinIdx
                      ? 'bg-cyan-400 text-slate-950 border-white font-semibold'
                      : 'bg-[#060b14]/86 text-cyan-200 border-cyan-400/45 group-hover:border-cyan-300'
                  }`}
                >
                  {b.id} · {b.title} ({b.distanceMeters}m)
                </span>
                <span className="w-px h-4 bg-cyan-400/60" />
              </button>
            ) : null,
          )}
        </div>
      )}

      {/* Top Navigation & Flight Telemetry Header */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-20 px-4 pt-3.5 sm:px-6 sm:pt-4 flex items-start justify-between gap-4">
        {/* Left: Mission Title & Live Telemetry */}
        <div className="pointer-events-auto flex flex-col gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#060b14]/88 border border-white/12">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-sm sm:text-base tracking-wider text-white whitespace-nowrap">
              SOLAR SHUTTLE
            </span>
            <span className="text-white/25" aria-hidden="true">/</span>
            <span className="text-xs font-medium text-cyan-300 whitespace-nowrap">
              {flightStatusLabel}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-400 font-mono-tabular">
            {telemetry.flightMode === 'surface' && telemetry.surface ? (
              <>
                <span>
                  POS <strong className="text-slate-100 font-medium">{telemetry.surface.xMeters}m, {telemetry.surface.zMeters}m</strong>
                </span>
                <span className="text-white/20" aria-hidden="true">·</span>
                <span>
                  ALT <strong className="text-slate-100 font-medium">{telemetry.surface.altitudeMeters}m</strong>
                </span>
                <span className="hidden sm:inline text-white/20" aria-hidden="true">·</span>
                <span className="hidden sm:inline">
                  ATMO <strong className="text-cyan-300 font-medium">{Math.round(telemetry.surface.atmosphericDensity * 100)}%</strong>
                </span>
                <span className="hidden md:inline text-white/20" aria-hidden="true">·</span>
                <span className="hidden md:inline">
                  HDG <strong className="text-slate-100 font-medium">{telemetry.surface.headingDeg}°</strong>
                </span>
              </>
            ) : (
              <>
                <span>
                  VEL <strong className="text-slate-100 font-medium">{telemetry.speedKms.toLocaleString()}</strong> km/s
                </span>
                <span className="text-white/20" aria-hidden="true">·</span>
                <span>
                  SUN <strong className="text-slate-100 font-medium">{telemetry.heliocentricAU.toFixed(1)} AU</strong>
                </span>
                <span className="text-white/20" aria-hidden="true">·</span>
                <span>
                  NEAR <strong className="text-slate-100 font-medium">{telemetry.nearestBodyName}</strong> ({telemetry.nearestDistanceLabel})
                </span>
                {telemetry.spaceRegion !== 'inner-heliosphere' && (
                  <>
                    <span className="text-white/20" aria-hidden="true">·</span>
                    <span
                      className={
                        telemetry.spaceRegion === 'interstellar'
                          ? 'text-purple-300 font-semibold'
                          : 'text-sky-300 font-semibold'
                      }
                    >
                      {telemetry.spaceRegion === 'interstellar' ? 'INTERSTELLAR' : 'HELIOSHEATH'}
                    </span>
                  </>
                )}
                <span className="hidden lg:inline text-white/20" aria-hidden="true">·</span>
                <span className="hidden lg:inline">
                  VISITED <strong className="text-cyan-300 font-medium">{telemetry.visitedIds.length}/{SOLAR_BODIES.length}</strong>
                </span>
              </>
            )}
          </div>
        </div>

        {/* Right: Clean Single-Row Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#060b14]/88 border border-white/12">
          {telemetry.flightMode !== 'surface' && (
            <>
              <button
                type="button"
                onClick={handleToggleCamera}
                className="min-h-9 px-2.5 rounded flex items-center gap-1.5 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap"
                title="Switch Camera View (C)"
              >
                <Camera className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="hidden lg:inline">
                  {telemetry.cameraMode === 'chase' ? 'Chase' : 'Cockpit'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleOrbits}
                aria-pressed={orbitsOn}
                className={`min-h-9 px-2.5 rounded flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  orbitsOn ? 'text-cyan-300 bg-cyan-400/10' : 'text-slate-400 hover:text-white hover:bg-white/10'
                }`}
                title="Toggle Orbital Paths"
              >
                <Orbit className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline">Orbits</span>
              </button>

              <button
                type="button"
                onClick={handleTriggerPulse}
                className={`min-h-9 px-2.5 rounded flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  heliosphereOn ? 'text-purple-300 bg-purple-500/14 hover:bg-purple-500/24' : 'text-slate-400 hover:text-white hover:bg-white/10'
                }`}
                title="Trigger Heliosphere Solar Wind Pulse"
              >
                <Radio className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">Heliosphere Pulse</span>
              </button>

              <button
                type="button"
                onClick={() => setAtlasOpen((prev) => !prev)}
                aria-pressed={atlasOpen}
                className={`min-h-9 px-2.5 rounded flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  atlasOpen ? 'text-slate-950 bg-cyan-400 font-semibold' : 'text-cyan-200 bg-cyan-400/10 hover:bg-cyan-400/20'
                }`}
                title="Earth Satellites (LEO/MEO/GEO), Deep Space Probes & Heliosphere"
              >
                <Satellite className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Satellites &amp; Probes</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleToggleAudio}
            aria-pressed={audioOn}
            className={`min-h-9 px-2.5 rounded flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              audioOn ? 'text-cyan-300 bg-cyan-400/10' : 'text-slate-400 hover:text-white hover:bg-white/10'
            }`}
            title="Toggle Shuttle Audio"
          >
            {audioOn ? <Volume2 className="w-3.5 h-3.5 shrink-0" /> : <VolumeX className="w-3.5 h-3.5 shrink-0" />}
            <span className="hidden xl:inline">{audioOn ? 'Audio On' : 'Audio'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHelp((prev) => !prev)}
            aria-pressed={showHelp}
            className="min-h-9 px-2 rounded flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap"
            title="Flight & Surface Controls (?)"
          >
            <HelpCircle className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </header>

      {/* Space Boundary Crossing Banner (Termination Shock / Heliopause / Interstellar Space) */}
      {telemetry.regionBanner && telemetry.flightMode !== 'surface' && (
        <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-lg bg-[#100920]/94 border border-purple-400/60 shadow-2xl flex items-center gap-2.5 whitespace-nowrap">
          <Sparkles className="w-4 h-4 text-purple-300 shrink-0" />
          <span className="font-display font-semibold text-xs sm:text-sm tracking-wide text-purple-100">
            {telemetry.regionBanner}
          </span>
          <span className="font-mono-tabular text-xs text-cyan-300">
            {telemetry.heliocentricAU.toFixed(1)} AU
          </span>
        </div>
      )}

      {/* Autopilot Warp Progress Strip */}
      {telemetry.flightMode === 'autopilot' && telemetry.autopilotTargetName && (
        <div
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-20 w-[min(360px,88vw)] px-4 py-2.5 rounded-lg bg-[#060b14]/90 border border-cyan-400/35 ${
            telemetry.regionBanner ? 'top-36' : 'top-24'
          }`}
        >
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-display font-semibold tracking-wide text-cyan-300">
              TRANSIT TO {telemetry.autopilotTargetName.toUpperCase()}
            </span>
            <span className="font-mono-tabular text-slate-300">
              {Math.round(telemetry.autopilotProgress * 100)}%
            </span>
          </div>
          <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full bg-cyan-400 transition-[width] duration-75"
              style={{ width: `${Math.round(telemetry.autopilotProgress * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Orbital Visit Inspection Panel (Desktop: Left side beside right-docked planet; Mobile: Lower sheet below top planet) */}
      {telemetry.flightMode === 'orbit' && orbitPlanet && (
        <aside
          aria-label={`${orbitPlanet.name} orbital telemetry`}
          className="fixed z-20 left-3 right-3 bottom-24 max-h-[46vh] overflow-y-auto md:left-6 md:right-auto md:top-24 md:bottom-28 md:max-h-none md:w-[410px] rounded-xl bg-[#060b14]/92 border border-white/14 p-5 flex flex-col gap-4 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11.5px] font-mono-tabular text-cyan-300">
                {orbitPlanet.category} · {orbitPlanet.distanceAU}
              </div>
              <h1 className="mt-1 font-display font-bold text-2xl sm:text-3xl tracking-wide text-white leading-none">
                {orbitPlanet.name}
              </h1>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {orbitPlanet.landable && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.landOnActivePlanet()}
                  className="min-h-10 px-3 rounded-lg bg-cyan-400 text-slate-950 font-semibold text-xs hover:bg-cyan-300 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                  title="Initiate powered descent to planetary surface (L)"
                >
                  <Footprints className="w-3.5 h-3.5" />
                  <span>Land</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.departOrbit()}
                className={`min-h-10 px-3 rounded-lg font-semibold text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  orbitPlanet.landable
                    ? 'bg-white/10 hover:bg-white/18 text-white border border-white/15'
                    : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                }`}
              >
                <Rocket className="w-3.5 h-3.5" />
                <span>Depart</span>
              </button>
            </div>
          </div>

          {orbitPlanet.landable && (
            <div className="px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2 text-[11.5px] font-mono-tabular">
              <span className="text-slate-300">
                Biome: <strong className="text-white font-semibold">{BIOME_LABELS[orbitPlanet.surfaceBiome]}</strong>
              </span>
              <span className="text-cyan-300">
                Atmo {Math.round(orbitPlanet.atmosphericDensity * 100)}%
              </span>
            </div>
          )}

          <p className="text-[13.5px] leading-relaxed text-slate-300">
            {orbitPlanet.summary}
          </p>

          {/* Active Surface Pin Readout */}
          {activePin && (
            <div className="pt-3.5 border-t border-white/12 flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11.5px] font-mono-tabular">
                <span className="text-cyan-300">
                  Pin {activePin.id} · {activePin.region}
                </span>
                <span className="text-white font-medium">{activePin.metric}</span>
              </div>
              <h2 className="font-display font-semibold text-base text-white">
                {activePin.title}
              </h2>
              <p className="text-[13px] leading-relaxed text-slate-300">
                {activePin.desc}
              </p>
              <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5" role="group" aria-label="Surface landmarks">
                  {orbitPlanet.pins.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPin(idx)}
                      aria-pressed={idx === selectedPinIdx}
                      className={`min-w-9 min-h-9 px-2.5 rounded text-xs font-mono-tabular font-semibold border transition-colors ${
                        idx === selectedPinIdx
                          ? 'bg-cyan-400 text-slate-950 border-cyan-400'
                          : 'bg-transparent text-slate-300 border-white/15 hover:border-cyan-400/60 hover:text-white'
                      }`}
                    >
                      {p.id}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-400">
                  Drag planet to rotate · Tap pins
                </span>
              </div>
            </div>
          )}

          {/* Planetary Telemetry Grid */}
          <dl className="pt-3.5 border-t border-white/12 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
            {orbitPlanet.stats.map(([label, val]) => (
              <div key={label}>
                <dt className="text-[11px] text-slate-400">{label}</dt>
                <dd className="mt-0.5 text-[13px] font-semibold font-mono-tabular text-white">
                  {val}
                </dd>
              </div>
            ))}
          </dl>

          {/* Major Orbiting Moons — Click any moon to enter Moon Orbit & Land */}
          {orbitPlanet.moons && orbitPlanet.moons.length > 0 && (
            <div className="pt-3 border-t border-white/12 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">
                  Orbit &amp; Land on Moons
                </span>
                <span className="text-[10.5px] font-mono-tabular text-cyan-300">
                  {orbitPlanet.moons.length} {orbitPlanet.moons.length === 1 ? 'moon' : 'moons'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {orbitPlanet.moons.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleFlyToMoon(m.id)}
                    className="min-h-8 px-2.5 rounded border border-cyan-400/35 bg-cyan-400/10 hover:bg-cyan-400 hover:text-slate-950 text-xs font-medium text-cyan-200 transition-colors flex items-center gap-1.5"
                  >
                    <Orbit className="w-3 h-3 shrink-0" />
                    <span>{m.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Earth Satellite Orbital Bands Quick Inspector (LEO / MEO / GEO / L2) */}
          {orbitPlanet.id === 'earth' && (
            <div className="pt-3 border-t border-white/12 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  Earth Satellite Shells (LEO · MEO · GEO · L2)
                </span>
                <button
                  type="button"
                  onClick={() => openAtlas('earth')}
                  className="text-[11px] font-mono-tabular text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
                >
                  Full Satellite Data
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {EARTH_SATELLITE_SHELLS.map((sh) => {
                  const active = highlightedShell === sh.id;
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => handleSelectShell(sh.id)}
                      className={`min-h-8 rounded border text-[11px] font-mono-tabular font-semibold transition-colors flex items-center justify-center gap-1 ${
                        active
                          ? 'bg-white/15 border-cyan-400 text-white'
                          : 'bg-white/[0.03] border-white/12 text-slate-300 hover:border-white/30'
                      }`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: sh.color }}
                      />
                      <span>{sh.code}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      )}

      {/* Moon Orbit Inspection Panel (Enter Moon Orbit + Land on Surface CTA) */}
      {telemetry.flightMode === 'moon-orbit' && orbitMoonContext && (
        <aside
          aria-label={`${orbitMoonContext.moon.name} lunar orbit telemetry`}
          className="fixed z-20 left-3 right-3 bottom-24 max-h-[48vh] overflow-y-auto md:left-6 md:right-auto md:top-24 md:bottom-28 md:max-h-none md:w-[420px] rounded-xl bg-[#060b14]/92 border border-white/14 p-5 flex flex-col gap-4 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11.5px] font-mono-tabular text-cyan-300">
                Moon of {orbitMoonContext.host.name} · {orbitMoonContext.moon.subtitle}
              </div>
              <h1 className="mt-1 font-display font-bold text-2xl sm:text-3xl tracking-wide text-white leading-none">
                {orbitMoonContext.moon.name}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.landOnActiveMoon()}
              className="min-h-10 px-3.5 rounded-lg bg-cyan-400 text-slate-950 font-semibold text-xs hover:bg-cyan-300 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Footprints className="w-3.5 h-3.5" />
              <span>Land on Surface</span>
            </button>
          </div>

          <p className="text-[13.5px] leading-relaxed text-slate-300">
            {orbitMoonContext.moon.summary}
          </p>

          {/* Researched Landing & Geological Pins */}
          {activePin && (
            <div className="pt-3.5 border-t border-white/12 flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11.5px] font-mono-tabular">
                <span className="text-cyan-300">
                  Site {activePin.id} · {activePin.region}
                </span>
                <span className="text-white font-medium">{activePin.metric}</span>
              </div>
              <h2 className="font-display font-semibold text-base text-white">
                {activePin.title}
              </h2>
              <p className="text-[13px] leading-relaxed text-slate-300">
                {activePin.desc}
              </p>
              <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5" role="group" aria-label="Lunar landing sites">
                  {orbitMoonContext.moon.pins.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPin(idx)}
                      aria-pressed={idx === selectedPinIdx}
                      className={`min-w-9 min-h-9 px-2.5 rounded text-xs font-mono-tabular font-semibold border transition-colors ${
                        idx === selectedPinIdx
                          ? 'bg-cyan-400 text-slate-950 border-cyan-400'
                          : 'bg-transparent text-slate-300 border-white/15 hover:border-cyan-400/60 hover:text-white'
                      }`}
                    >
                      {p.id}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-400">
                  Press F or click Land to touch down
                </span>
              </div>
            </div>
          )}

          {/* Moon Telemetry Stats */}
          <dl className="pt-3.5 border-t border-white/12 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
            {orbitMoonContext.moon.stats.map(([label, val]) => (
              <div key={label}>
                <dt className="text-[11px] text-slate-400">{label}</dt>
                <dd className="mt-0.5 text-[13px] font-semibold font-mono-tabular text-white">
                  {val}
                </dd>
              </div>
            ))}
          </dl>

          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleFlyTo(orbitMoonContext.host.id)}
              className="min-h-9 px-3 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-medium text-slate-200 flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to {orbitMoonContext.host.name}</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.departOrbit()}
              className="min-h-9 px-3 rounded-lg border border-white/15 hover:bg-white/10 text-xs font-medium text-slate-300"
            >
              Free Flight
            </button>
          </div>
        </aside>
      )}

      {/* 3D Planet & Moon Surface Exploration HUD (Powered Descent / EVA Walk & Jump / Orbital Ascent) */}
      {telemetry.flightMode === 'surface' && telemetry.surface && (orbitMoonContext || orbitPlanet) && (
        <>
          {/* Powered Descent / Orbital Ascent Live Progress Strip */}
          {telemetry.surface.phase !== 'exploring' && (
            <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-20 w-[min(390px,90vw)] px-4 py-2.5 rounded-lg bg-[#060b14]/92 border border-cyan-400/40 shadow-2xl">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-display font-semibold tracking-wide text-cyan-300">
                  {telemetry.surface.phase === 'descending'
                    ? `POWERED DESCENT · ${surfaceTargetName.toUpperCase()}`
                    : `ORBITAL ASCENT · ${surfaceTargetName.toUpperCase()}`}
                </span>
                <span className="font-mono-tabular text-slate-200">
                  ALT {telemetry.surface.altitudeMeters}m
                </span>
              </div>
              <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-[width] duration-75"
                  style={{ width: `${Math.round(telemetry.surface.phaseProgress * 100)}%` }}
                />
              </div>
            </div>
          )}

          <aside
            aria-label={`${surfaceTargetName} surface exploration log`}
            className="fixed z-20 left-3 bottom-20 sm:left-6 sm:bottom-22 w-[min(400px,calc(100vw-24px))] rounded-xl bg-[#060b14]/90 border border-white/15 shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-white/10">
              <div>
                <div className="text-[10.5px] font-mono-tabular text-cyan-300">
                  {telemetry.surface.isPlanetLanding
                    ? `PLANETARY EVA · ${BIOME_LABELS[telemetry.surface.biome].toUpperCase()} · ATMO ${Math.round(telemetry.surface.atmosphericDensity * 100)}%`
                    : `SURFACE EVA · ${orbitMoonContext?.host.name.toUpperCase() ?? 'HOST'} IN SKY · ATMO ${Math.round(telemetry.surface.atmosphericDensity * 100)}%`}
                </div>
                <div className="font-display font-bold text-lg text-white leading-tight">
                  {surfaceTargetName} Surface
                </div>
                {telemetry.surface.biomeNote && (
                  <div className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                    {telemetry.surface.biomeNote}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={telemetry.surface.phase === 'launching'}
                  onClick={() => engineRef.current?.launchFromSurface()}
                  className="min-h-9 px-3 rounded-lg bg-cyan-400 text-slate-950 font-semibold text-xs hover:bg-cyan-300 disabled:opacity-55 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  <span>
                    {telemetry.surface.phase === 'launching' ? 'Ascending...' : 'Launch [F]'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSurfaceLogCollapsed((prev) => !prev)}
                  className="min-w-8 min-h-8 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
                  aria-label="Toggle field log"
                >
                  {surfaceLogCollapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {!surfaceLogCollapsed && activePin && (
              <div className="p-4 space-y-2.5">
                <div className="flex items-baseline justify-between gap-2 text-[11px] font-mono-tabular">
                  <span className="text-cyan-300">
                    Site {activePin.id} · {activePin.region}
                  </span>
                  <span className="text-slate-200">{activePin.metric}</span>
                </div>
                <div className="font-display font-semibold text-sm text-white">
                  {activePin.title}
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{activePin.desc}</p>
                <div className="pt-1 flex items-center gap-1.5 flex-wrap">
                  {surfacePins.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={telemetry.surface?.phase === 'launching'}
                      onClick={() => handleSelectPin(idx)}
                      className={`min-h-8 px-2.5 rounded text-[11px] font-mono-tabular font-semibold border transition-colors disabled:opacity-45 ${
                        idx === selectedPinIdx
                          ? 'bg-cyan-400 text-slate-950 border-cyan-400'
                          : 'bg-white/[0.03] text-slate-300 border-white/15 hover:border-cyan-400/60'
                      }`}
                    >
                      Go to {p.id}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>

          {/* Compact Surface EVA Controls Bar */}
          <div className="fixed left-1/2 -translate-x-1/2 bottom-3 z-20 px-3 py-2 rounded-xl bg-[#060b14]/90 border border-white/14 flex items-center gap-2 shadow-xl">
            <button
              type="button"
              {...bindVirtualButton('yawLeft')}
              className="min-h-9 px-2.5 rounded bg-white/6 hover:bg-white/14 active:bg-cyan-400 active:text-slate-950 border border-white/10 text-xs font-mono-tabular"
            >
              A
            </button>
            <button
              type="button"
              {...bindVirtualButton('forward')}
              className="min-h-9 px-3 rounded bg-white/6 hover:bg-white/14 active:bg-cyan-400 active:text-slate-950 border border-white/10 text-xs font-medium"
            >
              Walk
            </button>
            <button
              type="button"
              {...bindVirtualButton('yawRight')}
              className="min-h-9 px-2.5 rounded bg-white/6 hover:bg-white/14 active:bg-cyan-400 active:text-slate-950 border border-white/10 text-xs font-mono-tabular"
            >
              D
            </button>
            <button
              type="button"
              {...bindVirtualButton('brake')}
              className="min-h-9 px-3 rounded bg-cyan-400/15 hover:bg-cyan-400/25 active:bg-cyan-400 active:text-slate-950 border border-cyan-400/40 text-xs font-semibold text-cyan-200 whitespace-nowrap"
            >
              EVA Jump
            </button>
            <span className="hidden md:inline pl-2 text-[11px] font-mono-tabular text-slate-400 whitespace-nowrap">
              WASD Walk · Space Jump · Drag Look Around · Shift Sprint
            </span>
          </div>
        </>
      )}

      {/* Deep Space Probe Inspection Panel (Voyager 1/2, Pioneer 10, New Horizons, JWST, Parker, etc.) */}
      {telemetry.flightMode === 'probe-inspect' && inspectProbe && (
        <aside
          aria-label={`${inspectProbe.name} spacecraft telemetry`}
          className="fixed z-20 left-3 right-3 bottom-24 max-h-[48vh] overflow-y-auto md:left-6 md:right-auto md:top-24 md:bottom-28 md:max-h-none md:w-[410px] rounded-xl bg-[#060b14]/92 border border-white/14 p-5 flex flex-col gap-4 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11.5px] font-mono-tabular text-cyan-300">
                {inspectProbe.agency} · Launched {inspectProbe.launchYear} · {inspectProbe.status}
              </div>
              <h1 className="mt-1 font-display font-bold text-2xl sm:text-3xl tracking-wide text-white leading-none">
                {inspectProbe.name}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.departOrbit()}
              className="min-h-10 px-3.5 rounded-lg bg-cyan-400 text-slate-950 font-semibold text-xs hover:bg-cyan-300 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>Depart</span>
            </button>
          </div>

          <p className="text-[13.5px] leading-relaxed text-slate-300">
            {inspectProbe.summary}
          </p>

          <dl className="pt-3 border-t border-white/12 grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-slate-400">Heliocentric Distance</dt>
              <dd className="mt-0.5 font-mono-tabular font-semibold text-white">
                {inspectProbe.distanceAU}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Range</dt>
              <dd className="mt-0.5 font-mono-tabular font-semibold text-white">
                {inspectProbe.distanceKm}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Space Region</dt>
              <dd className="mt-0.5 font-mono-tabular font-semibold text-cyan-200">
                {inspectProbe.region}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Cruise Velocity</dt>
              <dd className="mt-0.5 font-mono-tabular font-semibold text-white">
                {inspectProbe.speedKms}
              </dd>
            </div>
          </dl>

          <div className="pt-3 border-t border-white/12 space-y-1.5">
            <div className="text-[11px] font-mono-tabular text-slate-400 uppercase tracking-wider">
              Mission Milestones
            </div>
            <ul className="space-y-1.5 text-[12.5px] text-slate-300 leading-relaxed">
              {inspectProbe.highlights.map((h) => (
                <li key={h} className="flex items-start gap-2">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      )}

      {/* Satellites (LEO/MEO/GEO), Deep Space Probes & Heliosphere Atlas Drawer */}
      {atlasOpen && telemetry.flightMode !== 'surface' && (
        <MissionsAtlas
          initialTab={atlasInitialTab}
          satellitesVisible={satellitesOn}
          heliosphereVisible={heliosphereOn}
          highlightedShell={highlightedShell}
          onClose={() => setAtlasOpen(false)}
          onToggleSatellites={handleToggleSatellites}
          onToggleHeliosphere={handleToggleHeliosphere}
          onSelectShell={handleSelectShell}
          onFlyToEarth={() => handleFlyTo('earth')}
          onFlyToProbe={handleFlyToProbe}
          onTriggerPulse={handleTriggerPulse}
          onFlyToHeliosphere={() => {
            setAtlasOpen(false);
            engineRef.current?.flyToHeliosphereOverview();
          }}
          onFlyToHeliopause={() => {
            setAtlasOpen(false);
            engineRef.current?.flyToHeliopause();
          }}
          onFlyToInterstellar={() => {
            setAtlasOpen(false);
            engineRef.current?.flyToInterstellarSpace();
          }}
        />
      )}

      {/* Nearby Moon or Planet Approach Action (Manual Flight Proximity) */}
      {telemetry.flightMode === 'free' &&
        ((telemetry.nearbyMoonId && telemetry.nearbyMoonName) || nearbyPlanet) && (
          <div
            className={`fixed left-1/2 -translate-x-1/2 z-20 transition-all duration-200 ${
              dockCollapsed ? 'bottom-16' : 'bottom-36 sm:bottom-32'
            }`}
          >
            {telemetry.nearbyMoonId && telemetry.nearbyMoonName ? (
              <button
                type="button"
                onClick={() => engineRef.current?.enterMoonOrbit(telemetry.nearbyMoonId!)}
                className="min-h-10 px-4 py-2 rounded-lg bg-cyan-400 text-slate-950 font-semibold text-xs sm:text-sm hover:bg-cyan-300 transition-colors flex items-center gap-2 shadow-xl whitespace-nowrap"
              >
                <Orbit className="w-4 h-4 shrink-0" />
                <span>Enter {telemetry.nearbyMoonName} Orbit</span>
                <span className="hidden sm:inline font-mono-tabular text-[11px] opacity-75">[F]</span>
              </button>
            ) : nearbyPlanet ? (
              <button
                type="button"
                onClick={() => engineRef.current?.enterOrbit(nearbyPlanet.id)}
                className="min-h-10 px-4 py-2 rounded-lg bg-cyan-400 text-slate-950 font-semibold text-xs sm:text-sm hover:bg-cyan-300 transition-colors flex items-center gap-2 shadow-xl whitespace-nowrap"
              >
                <Compass className="w-4 h-4 shrink-0" />
                <span>Enter {nearbyPlanet.name} Orbit</span>
                <span className="hidden sm:inline font-mono-tabular text-[11px] opacity-75">[F]</span>
              </button>
            ) : null}
          </div>
        )}

      {/* Flight Controls Quick Modal */}
      {showHelp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Space Shuttle Controls"
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/70"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-[#070d18] border border-white/16 p-6 text-left shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/12">
              <h2 className="font-display font-bold text-lg tracking-wide text-white">
                SHUTTLE FLIGHT MANUAL
              </h2>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="min-w-9 min-h-9 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
                aria-label="Close flight manual"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-sm">
              {[
                ['W / S or ↑ / ↓', 'Main engine forward / reverse thrust'],
                ['A / D or ← / →', 'Yaw left / right (auto-banking)'],
                ['Q / E', 'Pitch nose up / down'],
                ['Shift', 'Engage Warp Hyper-Boost'],
                ['Space', 'Inertial stabilizer brake'],
                ['Mouse Drag', 'Steer shuttle / rotate orbit / look on surface'],
                ['Click Planet / Moon', 'Warp to orbit (land on terrestrial planets & moons)'],
                ['L', 'Land on active terrestrial planet or moon surface'],
                ['F / Esc', 'Orbit · Land on Moon · Launch back to orbit'],
                ['Space (Surface)', 'Low-gravity surface EVA jump'],
                ['Heliopause · 121 AU', 'Cross Termination Shock into Interstellar Space'],
                ['C / H', 'Toggle Cockpit camera / Hide bottom dock'],
              ].map(([key, desc]) => (
                <div key={key} className="flex items-center justify-between gap-4 py-1 border-b border-white/6">
                  <span className="font-mono-tabular text-xs font-medium text-cyan-300 whitespace-nowrap">
                    {key}
                  </span>
                  <span className="text-xs text-slate-300 text-right">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Navigation & Flight Dock (hidden while landed on moon surface) */}
      {telemetry.flightMode !== 'surface' && (
      <div
        className={`fixed left-1/2 -translate-x-1/2 z-20 w-[min(980px,95vw)] transition-transform duration-300 ease-out ${
          dockCollapsed ? 'bottom-0 translate-y-[calc(100%-34px)]' : 'bottom-3 sm:bottom-4 translate-y-0'
        }`}
      >
        {/* Collapse / Expand Tab */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((prev) => !prev)}
            className="h-8 px-3.5 rounded-t-lg bg-[#060b14]/90 border border-b-0 border-white/14 text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors"
            title="Toggle Dock (H)"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5 text-cyan-400" />
                <span>Show Navigation Dock</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5 text-cyan-400" />
                <span>Hide Dock</span>
              </>
            )}
          </button>
        </div>

        {/* Dock Body */}
        <div className="rounded-xl bg-[#060b14]/92 border border-white/14 px-3 py-2.5 flex flex-col gap-2 shadow-2xl">
          {/* Row 1: One-Click Warp Destination Strip (Sun -> Neptune) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {SOLAR_BODIES.map((body) => {
              const isCurrent =
                telemetry.orbitPlanetId === body.id || telemetry.autopilotTargetId === body.id;
              const isVisited = telemetry.visitedIds.includes(body.id);
              return (
                <button
                  key={body.id}
                  type="button"
                  onClick={() => handleFlyTo(body.id)}
                  className={`min-h-9 px-3 rounded-lg flex items-center gap-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                    isCurrent
                      ? 'bg-cyan-400/18 text-white border-cyan-400/70'
                      : 'bg-white/[0.03] text-slate-300 border-white/8 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: body.swatch }}
                  />
                  <span>{body.name}</span>
                  {isVisited && (
                    <span className="text-[10px] font-mono-tabular text-cyan-300/80" aria-label="Visited">
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
            <span className="w-px h-5 bg-white/15 shrink-0 mx-0.5" aria-hidden="true" />
            <button
              type="button"
              onClick={() => {
                setAtlasOpen(false);
                engineRef.current?.flyToHeliopause();
              }}
              className={`min-h-9 px-3 rounded-lg flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                telemetry.autopilotTargetId === 'heliopause' || telemetry.spaceRegion === 'heliosheath'
                  ? 'bg-purple-500/25 text-purple-100 border-purple-400/80'
                  : 'bg-purple-500/10 text-purple-200 border-purple-400/35 hover:bg-purple-500/20 hover:text-white'
              }`}
              title="Warp to the Heliopause boundary marker at 121 AU"
            >
              <Sparkles className="w-3.5 h-3.5 text-purple-300 shrink-0" />
              <span>Heliopause · 121 AU</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAtlasOpen(false);
                engineRef.current?.flyToInterstellarSpace();
              }}
              className={`min-h-9 px-3 rounded-lg flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                telemetry.autopilotTargetId === 'interstellar' || telemetry.spaceRegion === 'interstellar'
                  ? 'bg-cyan-400/22 text-cyan-100 border-cyan-300/80'
                  : 'bg-white/[0.04] text-slate-300 border-white/12 hover:bg-white/10 hover:text-white'
              }`}
              title="Cross the Heliopause into Interstellar Space (~145 AU)"
            >
              <span>Interstellar</span>
            </button>
          </div>

          {/* Row 2: Direct Manual Flight Controls & Touch Thrusters */}
          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                {...bindVirtualButton('yawLeft')}
                className="min-h-9 px-2.5 rounded bg-white/5 hover:bg-white/12 active:bg-cyan-400 active:text-slate-950 border border-white/10 text-xs font-mono-tabular text-slate-200 transition-colors"
                aria-label="Steer left"
              >
                ←
              </button>
              <button
                type="button"
                {...bindVirtualButton('forward')}
                className="min-h-9 px-3 rounded bg-white/5 hover:bg-white/12 active:bg-cyan-400 active:text-slate-950 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Navigation className="w-3.5 h-3.5 text-cyan-400" />
                <span>Thrust</span>
              </button>
              <button
                type="button"
                {...bindVirtualButton('yawRight')}
                className="min-h-9 px-2.5 rounded bg-white/5 hover:bg-white/12 active:bg-cyan-400 active:text-slate-950 border border-white/10 text-xs font-mono-tabular text-slate-200 transition-colors"
                aria-label="Steer right"
              >
                →
              </button>
              <button
                type="button"
                {...bindVirtualButton('boost')}
                className="min-h-9 px-3 rounded bg-cyan-400/15 hover:bg-cyan-400/25 active:bg-cyan-400 active:text-slate-950 border border-cyan-400/40 text-xs font-semibold text-cyan-200 transition-colors whitespace-nowrap"
              >
                Warp Boost
              </button>
              <button
                type="button"
                {...bindVirtualButton('brake')}
                className="min-h-9 px-2.5 rounded bg-white/5 hover:bg-white/12 active:bg-white/25 border border-white/10 text-xs font-medium text-slate-300 transition-colors whitespace-nowrap"
              >
                Brake
              </button>
            </div>

            <div className="hidden md:flex items-center gap-3 text-[11px] font-mono-tabular text-slate-400 whitespace-nowrap">
              <span>WASD Fly</span>
              <span className="text-white/20">·</span>
              <span>Shift Warp</span>
              <span className="text-white/20">·</span>
              <span>Click Moon to Orbit &amp; Land</span>
            </div>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
