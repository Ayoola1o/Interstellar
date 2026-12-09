import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Box,
  Building2,
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Compass,
  Eye,
  FastForward,
  Flame,
  FlaskConical,
  Footprints,
  Gauge,
  Globe,
  HelpCircle,
  Layers,
  Map,
  Navigation,
  Orbit,
  Pause,
  Play,
  Radar,
  Radio,
  Rocket,
  Satellite,
  ShieldAlert,
  Sparkles,
  Sun,
  Target,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { SOLAR_BODIES, MoonData, PlanetData, SurfaceBiome } from './data/solarSystem';
import { getStarSystemById, StarSystemId } from './data/starSystems';
import { computeInterstellarFuelCost } from './data/ships';
import { DEEP_SPACE_PROBES, EARTH_SATELLITE_SHELLS } from './data/spaceMissions';
import { getExplorerRank, PLAYABLE_MISSIONS, PlayableMission } from './data/missions';
import {
  CruiseCompression,
  FlightInputState,
  SolarExplorerEngine,
  TelemetrySnapshot,
  TravelMode,
} from './three/solarScene';
import { MissionsAtlas } from './components/MissionsAtlas';
import { SolarSystemMap } from './components/navigation/SolarSystemMap';
import { GalaxyJumpModal } from './components/navigation/GalaxyJumpModal';
import { LunarLandingPadHud } from './components/navigation/LunarLandingPadHud';
import { SpaceHubMinimap } from './components/navigation/SpaceHubMinimap';
import { DockingCorridorHUD } from './components/navigation/DockingCorridorHUD';
import { ShipIntegrityHud } from './components/hud/ShipIntegrityHud';
import { MissionControl } from './components/missions/MissionControl';
import { DiscoveryLab } from './components/discoveries/DiscoveryLab';
import { ShipHangar } from './components/spacecraft/ShipHangar';
import { EvaCharacterUploader } from './components/spacecraft/EvaCharacterUploader';
import lunarStationConceptImg from './assets/images/lunar_space_station_1796660045810.jpg';
import { evaluateObjectiveProgress, useGameProgress } from './game/state/useGameProgress';
import {
  clearCustomCharacterAsset,
  CustomCharacterSummary,
  loadCustomCharacterAsset,
  MAX_GLB_FILE_BYTES,
  saveCustomCharacterAsset,
  StoredCharacterAsset,
  summarizeCharacterAsset,
  updateCustomCharacterTransform,
} from './game/persistence/characterAssetStore';
import { createCustomGlbCharacterRig } from './three/astronaut/glbCharacterAdapter';

const BIOME_LABELS: Record<SurfaceBiome, string> = {
  barren: 'Barren Regolith',
  desert: 'Aeolian Desert',
  volcanic: 'Volcanic Basalt',
  icy: 'Cryogenic Ice',
  terran: 'Terran Biosphere',
};

function formatSolarClock(hours: number): string {
  const norm = ((hours % 24) + 24) % 24;
  const hh = Math.floor(norm);
  const mm = Math.floor((norm - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  flightMode: 'free',
  travelMode: 'warp',
  warpPhase: 'idle',
  cruiseCompression: 5,
  cameraMode: 'chase',
  speedKms: 0,
  warpCruiseMultiplier: 1.0,
  throttlePct: 0,
  boosting: false,
  autopilotTargetId: null,
  autopilotTargetName: null,
  autopilotProgress: 0,
  autopilotRemainingLabel: null,
  etaSeconds: null,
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
  constellations: [],
  constellationsVisible: true,
  constellationLabelsVisible: true,
  markersVisible: true,
  activeAtmoDensity: null,
  activeDefaultAtmoDensity: null,
  surface: null,
  lunarBaseLanding: null,
  solarThermal: {
    active: false,
    severity: 'nominal',
    distanceSolarRadii: 6.5,
    hullTempC: 24,
    heatShieldPct: 100,
    flareBurstActive: false,
    warningText: 'THERMAL NOMINAL',
  },
  radiationBeltName: null,
  radiationBelt: {
    active: false,
    status: 'clear',
    beltName: null,
    planetName: null,
    magneticFieldStrength: 0,
    fluxIntensity: 0,
    doseRateMsvHr: 0,
    distanceRadii: 0,
  },
  interstellarDive: {
    active: false,
    phase: 'idle',
    fromSystemName: 'Sol System',
    toSystemId: null,
    toSystemName: null,
    toConstellation: null,
    progress: 0,
    totalLy: 0,
    remainingLy: 0,
    speedLyPerSec: 0,
    etaSeconds: 0,
  },
  spaceCity: {
    available: false,
    name: 'Aethelgard Orbital Metropolis',
    docked: false,
    distanceUnits: 9999,
    distanceLabel: '—',
    distanceToEntranceUnits: 9999,
    distanceToInteriorUnits: 9999,
    inProximity: false,
    inApproachCorridor: false,
    alignmentScore: 0,
    lateralOffsetX: 0,
    lateralOffsetY: 0,
    driftVelX: 0,
    driftVelY: 0,
    closingSpeed: 0,
    clampReady: false,
    markerX: 0,
    markerY: 0,
    markerVisible: false,
  },
  hullAlert: {
    alertActive: false,
    severity: 'nominal',
    alertType: 'none',
    alertMessage: null,
    impactFlashIntensity: 0,
    shieldPct: 100,
    lastDamageAmount: 0,
  },
  activeSystemId: 'sol',
  activeSystemName: 'Sol System',
  activeSystemDistanceLy: '0.00 ly',
  directedSolarFlareActive: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SolarExplorerEngine | null>(null);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [orbitsOn, setOrbitsOn] = useState(true);
  const [constellationsOn, setConstellationsOn] = useState(true);
  const [constellationLabelsOn, setConstellationLabelsOn] = useState(true);
  const [markersOn, setMarkersOn] = useState(true);
  const [satellitesOn, setSatellitesOn] = useState(true);
  const [heliosphereOn, setHeliosphereOn] = useState(true);
  const [guidesMenuOpen, setGuidesMenuOpen] = useState(false);
  const [audioOn, setAudioOn] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [atlasInitialTab, setAtlasInitialTab] = useState<'earth' | 'probes' | 'heliosphere'>('earth');
  const [navMapOpen, setNavMapOpen] = useState(false);
  const [galaxyOpen, setGalaxyOpen] = useState(false);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [labOpen, setLabOpen] = useState(false);
  const [hangarOpen, setHangarOpen] = useState(false);
  const [hangarServicing, setHangarServicing] = useState(false);
  const [highlightedShell, setHighlightedShell] = useState<'leo' | 'meo' | 'geo' | 'l2' | null>(null);
  const [selectedPinIdx, setSelectedPinIdx] = useState(0);
  const [surfaceLogCollapsed, setSurfaceLogCollapsed] = useState(false);
  const [surfaceAvatarOpen, setSurfaceAvatarOpen] = useState(false);
  const [customCharacter, setCustomCharacter] = useState<CustomCharacterSummary | null>(null);
  const [characterBusy, setCharacterBusy] = useState(false);
  const [characterError, setCharacterError] = useState<string | null>(null);
  const prevSpaceCityDockedRef = useRef(false);

  const progress = useGameProgress();
  const {
    save,
    toasts,
    activeShip,
    performance: shipPerf,
    maxFuel,
    cargoCapacity,
    jumpRangeLy,
    readyMissionCount,
    pushToast,
    recordSystemVisited,
    recordBodyVisited,
    recordBodyLanded,
    recordProbeVisited,
    recordHeliopauseCrossed,
    recordRoverDriven,
    recordDiscovery,
    collectSample,
    analyzeSample,
    addCapturedPhoto,
    setActiveMission,
    claimMissionReward,
    purchaseUpgrade,
    purchaseShip,
    selectShip,
    applyLiveServiceTick,
    serviceAtSpaceCity,
    damageHull,
    consumeFuel,
    dockAndServiceShip,
    toggleSurvivalMode,
    resetProgress,
  } = progress;

  const closeAllDrawers = () => {
    setAtlasOpen(false);
    setNavMapOpen(false);
    setGalaxyOpen(false);
    setMissionsOpen(false);
    setLabOpen(false);
    setHangarOpen(false);
    setShowHelp(false);
    setGuidesMenuOpen(false);
  };

  // Mount Three.js engine once inside isolated ref container & hydrate auto-saved GLB character
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    let active = true;
    const engine = new SolarExplorerEngine(mount, (snap) => {
      setTelemetry(snap);
    });
    engineRef.current = engine;

    void loadCustomCharacterAsset().then((stored) => {
      if (!active || !stored) return;
      setCustomCharacter(summarizeCharacterAsset(stored));
      void engine.setCustomCharacterAsset(stored).catch(() => {
        // Ignore broken persisted binary
      });
    });

    return () => {
      active = false;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleUploadCustomCharacter = async (file: File) => {
    setCharacterError(null);
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.glb') && !lowerName.endsWith('.gltf')) {
      setCharacterError('Please select a valid .glb or self-contained .gltf 3D character file.');
      return;
    }
    if (file.size > MAX_GLB_FILE_BYTES) {
      setCharacterError('File exceeds the 45 MB browser memory limit. Try a compressed .glb model.');
      return;
    }

    setCharacterBusy(true);
    try {
      const buffer = await file.arrayBuffer();
      // Validate mesh geometry & auto-detect embedded animations before saving to IndexedDB
      const testRig = await createCustomGlbCharacterRig(buffer, 0, 1.0);
      const detectedClips = testRig.detectedClips;
      testRig.dispose();

      const asset: StoredCharacterAsset = {
        id: 'active-eva-character',
        fileName: file.name,
        byteSize: file.size,
        buffer,
        yawOffsetDeg: 0,
        scaleMultiplier: 1.0,
        detectedClips,
        savedAt: Date.now(),
      };

      await saveCustomCharacterAsset(asset);
      setCustomCharacter(summarizeCharacterAsset(asset));
      await engineRef.current?.setCustomCharacterAsset(asset);
      pushToast(
        'Custom 3D Character Loaded',
        `${file.name} auto-saved · ${
          detectedClips.allNames.length > 0
            ? `${detectedClips.allNames.length} embedded clip${detectedClips.allNames.length === 1 ? '' : 's'} bound`
            : 'procedural stride active'
        }`,
        'emerald',
      );
    } catch (err) {
      setCharacterError(
        err instanceof Error
          ? err.message
          : 'Failed to parse 3D model. Make sure textures are embedded inside the .glb file.',
      );
    } finally {
      setCharacterBusy(false);
    }
  };

  const handleUpdateCharacterTransform = async (yawOffsetDeg: number, scaleMultiplier: number) => {
    setCharacterError(null);
    engineRef.current?.updateCustomCharacterTransform(yawOffsetDeg, scaleMultiplier);
    const updated = await updateCustomCharacterTransform(yawOffsetDeg, scaleMultiplier);
    if (updated) {
      setCustomCharacter(summarizeCharacterAsset(updated));
    }
  };

  const handleResetDefaultCharacter = async () => {
    setCharacterError(null);
    await clearCustomCharacterAsset();
    engineRef.current?.clearCustomCharacterAsset();
    setCustomCharacter(null);
    pushToast('Default EMU Suit Restored', 'Switched back to built-in procedural astronaut.', 'cyan');
  };

  const handleInitiateLunarPadDescent = () => {
    const earthBody = SOLAR_BODIES.find((b) => b.id === 'earth');
    const moonData = earthBody?.moons?.find((m) => m.id === 'moon');
    const stationIdx = moonData ? moonData.pins.findIndex((p) => p.id === '04') : 0;
    const idx = stationIdx >= 0 ? stationIdx : 0;
    if (telemetry.orbitMoonId === 'moon') {
      handleSelectPin(idx);
      engineRef.current?.landOnActiveMoon(idx);
    } else {
      engineRef.current?.enterMoonOrbit('moon');
      window.setTimeout(() => {
        engineRef.current?.landOnActiveMoon(idx);
      }, 60);
    }
  };

  // Push live ship upgrades, fuel, hull damage callback & survival mode into engine without remounting WebGL
  useEffect(() => {
    engineRef.current?.applyShipConfiguration(
      shipPerf,
      save.survivalMode,
      save.fuel,
      consumeFuel,
      (amount) => damageHull(amount),
    );
  }, [shipPerf, save.survivalMode, save.fuel, consumeFuel, damageHull]);

  // Swap live 3D spacecraft model whenever player commissions or equips another ship tier
  useEffect(() => {
    engineRef.current?.setShipClass(save.activeShipId);
  }, [save.activeShipId]);

  // Record visited star systems into persistent IndexedDB career profile
  useEffect(() => {
    if (telemetry.activeSystemId && !telemetry.interstellarDive.active) {
      recordSystemVisited(telemetry.activeSystemId, telemetry.activeSystemName);
    }
  }, [
    telemetry.activeSystemId,
    telemetry.activeSystemName,
    telemetry.interstellarDive.active,
    recordSystemVisited,
  ]);

  // Auto-open Aethelgard Space City Services & Shipyard when flying into the glowing hangar bay tunnel
  useEffect(() => {
    const dockedNow = telemetry.spaceCity.docked;
    if (dockedNow && !prevSpaceCityDockedRef.current) {
      closeAllDrawers();
      setHangarOpen(true);
      pushToast(
        'Docked · Aethelgard Orbital Metropolis',
        'Hangar Bay 01 clamp locked · Cheap refuel, repair, upgrades & 4-tier shipyard online.',
        'emerald',
      );
    }
    prevSpaceCityDockedRef.current = dockedNow;
  }, [telemetry.spaceCity.docked, pushToast]);

  // Reset active pin index whenever entering a different planet or moon orbit
  useEffect(() => {
    setSelectedPinIdx(0);
  }, [telemetry.orbitPlanetId, telemetry.orbitMoonId]);

  const activeSystem = useMemo(
    () => getStarSystemById(telemetry.activeSystemId),
    [telemetry.activeSystemId],
  );
  const activeBodies = activeSystem.bodies;

  // Auto-record visits, landings, probes, and Heliopause crossings into persistent IndexedDB profile
  useEffect(() => {
    if (telemetry.orbitPlanetId) {
      const p = activeBodies.find((b) => b.id === telemetry.orbitPlanetId);
      if (p) recordBodyVisited(p.id, p.name);
    }
  }, [telemetry.orbitPlanetId, activeBodies, recordBodyVisited]);

  useEffect(() => {
    if (telemetry.orbitMoonId && telemetry.orbitMoonHostId) {
      const host = activeBodies.find((b) => b.id === telemetry.orbitMoonHostId);
      const moon = host?.moons?.find((m) => m.id === telemetry.orbitMoonId);
      if (moon) recordBodyVisited(moon.id, moon.name);
    }
  }, [telemetry.orbitMoonId, telemetry.orbitMoonHostId, activeBodies, recordBodyVisited]);

  useEffect(() => {
    if (telemetry.flightMode === 'surface' && telemetry.surface) {
      recordBodyLanded(telemetry.surface.targetId, telemetry.surface.targetName);
    }
  }, [telemetry.flightMode, telemetry.surface?.targetId, telemetry.surface?.targetName, recordBodyLanded]);

  useEffect(() => {
    if (telemetry.inspectProbeId) {
      const pr = DEEP_SPACE_PROBES.find((p) => p.id === telemetry.inspectProbeId);
      if (pr) recordProbeVisited(pr.id, pr.name);
    }
  }, [telemetry.inspectProbeId, recordProbeVisited]);

  useEffect(() => {
    if (telemetry.heliopauseCrossed) {
      recordHeliopauseCrossed();
    }
  }, [telemetry.heliopauseCrossed, recordHeliopauseCrossed]);

  const orbitPlanet: PlanetData | null = useMemo(() => {
    if (!telemetry.orbitPlanetId) return null;
    return activeBodies.find((b) => b.id === telemetry.orbitPlanetId) ?? null;
  }, [telemetry.orbitPlanetId, activeBodies]);

  const orbitMoonContext: { moon: MoonData; host: PlanetData } | null = useMemo(() => {
    if (!telemetry.orbitMoonId || !telemetry.orbitMoonHostId) return null;
    const host = activeBodies.find((b) => b.id === telemetry.orbitMoonHostId);
    const moon = host?.moons?.find((m) => m.id === telemetry.orbitMoonId);
    return host && moon ? { moon, host } : null;
  }, [telemetry.orbitMoonId, telemetry.orbitMoonHostId, activeBodies]);

  const inspectProbe = useMemo(() => {
    if (!telemetry.inspectProbeId) return null;
    return DEEP_SPACE_PROBES.find((p) => p.id === telemetry.inspectProbeId) ?? null;
  }, [telemetry.inspectProbeId]);

  const nearbyPlanet: PlanetData | null = useMemo(() => {
    if (!telemetry.nearbyPlanetId) return null;
    return activeBodies.find((b) => b.id === telemetry.nearbyPlanetId) ?? null;
  }, [telemetry.nearbyPlanetId, activeBodies]);

  const activePin = orbitPlanet
    ? orbitPlanet.pins[Math.min(selectedPinIdx, orbitPlanet.pins.length - 1)]
    : orbitMoonContext
      ? orbitMoonContext.moon.pins[Math.min(selectedPinIdx, orbitMoonContext.moon.pins.length - 1)]
      : null;

  const activeMission = useMemo(
    () =>
      PLAYABLE_MISSIONS.find((m) => m.id === save.activeMissionId) ?? PLAYABLE_MISSIONS[0],
    [save.activeMissionId],
  );

  const explorerRank = useMemo(() => getExplorerRank(save.xp), [save.xp]);

  const handleSurfaceScan = () => {
    const hit = engineRef.current?.triggerSurfaceScan();
    if (!hit || !telemetry.surface) {
      pushToast('Scanner Pulse Complete', 'Move closer to a glowing outcrop or site beacon to scan.', 'amber');
      return;
    }
    const added = recordDiscovery({
      id: hit.id,
      bodyId: telemetry.surface.targetId,
      bodyName: telemetry.surface.targetName,
      title: hit.title,
      category: hit.category,
      classification: hit.classification,
      summary: hit.summary,
    });
    if (!added) {
      pushToast(`Already Cataloged: ${hit.title}`, 'Specimen still available for collection or lab review.', 'cyan');
    }
  };

  const handleSurfaceCollect = () => {
    const target = engineRef.current?.getSurfaceCollectable();
    if (!target || !telemetry.surface) {
      pushToast('No Specimen Within Reach', 'Walk or drive the rover closer to a beacon or mineral outcrop.', 'amber');
      return;
    }
    const res = collectSample({
      id: `sample-${target.id}`,
      bodyId: telemetry.surface.targetId,
      bodyName: telemetry.surface.targetName,
      name: target.sampleName,
      category: target.category,
      composition: target.sampleComposition,
      massKg: target.sampleMassKg,
      analysisReport: target.analysisReport,
    });
    if (!res.ok && res.reason === 'Already collected') {
      pushToast('Sample Already in Cargo', 'Move to another outcrop or analyze specimens in the Research Lab.', 'cyan');
    }
  };

  const handleCapturePhoto = () => {
    const dataUrl = engineRef.current?.capturePhotoDataUrl();
    if (!dataUrl) return;
    const bodyId =
      telemetry.surface?.targetId ??
      orbitMoonContext?.moon.id ??
      orbitPlanet?.id ??
      inspectProbe?.id ??
      'deep-space';
    const bodyName =
      telemetry.surface?.targetName ??
      orbitMoonContext?.moon.name ??
      orbitPlanet?.name ??
      inspectProbe?.name ??
      'Interstellar Vista';
    const caption =
      telemetry.flightMode === 'surface' && telemetry.surface
        ? `${telemetry.surface.solarPhaseLabel} · ${telemetry.surface.weatherLabel} · ${formatSolarClock(telemetry.surface.solarTimeHours)}`
        : telemetry.flightMode === 'orbit' && orbitPlanet
          ? `${orbitPlanet.category} orbital survey · ${orbitPlanet.distanceAU}`
          : `${telemetry.heliocentricAU.toFixed(1)} AU · ${telemetry.nearestBodyName}`;
    addCapturedPhoto(bodyId, bodyName, caption, dataUrl);
  };

  const handleToggleRover = () => {
    const driving = engineRef.current?.toggleSurfaceRover();
    if (driving && telemetry.surface) {
      recordRoverDriven(telemetry.surface.targetId, telemetry.surface.targetName);
    }
  };

  // Global keyboard shortcuts (Nav Map M, Journal J, EVA Camera V, Rover R, Equipment 1/2/3, Dock H, Help ?)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      } else if (e.code === 'KeyM') {
        setNavMapOpen((prev) => !prev);
      } else if (e.code === 'KeyG') {
        setGalaxyOpen((prev) => !prev);
      } else if (e.code === 'KeyJ') {
        setLabOpen((prev) => !prev);
      } else if (e.code === 'KeyV' && telemetry.flightMode === 'surface') {
        engineRef.current?.toggleSurfaceEvaCamera();
      } else if (e.code === 'KeyR' && telemetry.flightMode === 'surface') {
        handleToggleRover();
      } else if (e.code === 'Digit1' && telemetry.flightMode === 'surface') {
        handleSurfaceScan();
      } else if (e.code === 'Digit2' && telemetry.flightMode === 'surface') {
        handleSurfaceCollect();
      } else if (e.code === 'Digit3') {
        handleCapturePhoto();
      } else if (e.key === '?' || e.code === 'Slash') {
        setShowHelp((prev) => !prev);
      } else if (e.code === 'Escape') {
        closeAllDrawers();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleFlyTo = (planetId: string, modeOverride?: TravelMode) => {
    closeAllDrawers();
    engineRef.current?.flyToPlanet(planetId, modeOverride);
  };

  const handleFlyToMoon = (moonId: string, modeOverride?: TravelMode) => {
    closeAllDrawers();
    engineRef.current?.flyToMoon(moonId, modeOverride);
  };

  const handleFlyToProbe = (probeId: string) => {
    closeAllDrawers();
    engineRef.current?.flyToProbe(probeId);
  };

  const handleSwitchStarSystem = (systemId: StarSystemId) => {
    if (systemId === telemetry.activeSystemId && telemetry.flightMode !== 'surface') {
      closeAllDrawers();
      return;
    }
    const targetSys = getStarSystemById(systemId);
    const isSolReturn = systemId === 'sol';
    if (!isSolReturn && targetSys.distanceLyNumeric > jumpRangeLy) {
      pushToast(
        `${targetSys.name} Out of Warp Range`,
        `Requires ${Math.ceil(targetSys.distanceLyNumeric)} ly (current: ${jumpRangeLy} ly). Upgrade Warp Coils or buy a larger ship at Aethelgard Space City.`,
        'amber',
      );
      return;
    }
    const fuelCost = computeInterstellarFuelCost(
      targetSys.distanceLyNumeric,
      save.activeShipId,
      save.upgrades,
      maxFuel,
    );
    if (!isSolReturn && save.fuel < fuelCost) {
      pushToast(
        'Insufficient Cryo-Propellant',
        `Jump requires ${fuelCost} fuel (${Math.round(save.fuel)} available). Stop by Aethelgard Space City for a cheap pit stop.`,
        'amber',
      );
      return;
    }
    if (!isSolReturn) {
      consumeFuel(fuelCost);
    } else if (save.fuel >= fuelCost) {
      consumeFuel(fuelCost);
    }
    closeAllDrawers();
    engineRef.current?.switchStarSystem(systemId);
  };

  const handleFlyToSpaceCity = () => {
    closeAllDrawers();
    if (telemetry.activeSystemId !== 'sol') {
      engineRef.current?.switchStarSystem('sol');
      pushToast(
        'Returning to Sol System',
        'Aethelgard Space City orbits midway between Earth and Mars — select it once back in Sol.',
        'cyan',
      );
      return;
    }
    engineRef.current?.flyToSpaceCity();
  };

  const handleUndockSpaceCity = () => {
    setHangarOpen(false);
    engineRef.current?.undockFromSpaceCity();
  };

  const handleAnalyzeAllSamples = () => {
    const pending = save.samples.filter((s) => !s.analyzed);
    for (const sample of pending) {
      analyzeSample(sample.id);
    }
  };

  const handleOrientConstellation = (constellationId: string) => {
    closeAllDrawers();
    setConstellationsOn(true);
    engineRef.current?.setConstellationsVisible(true);
    engineRef.current?.orientTowardConstellation(constellationId);
  };

  const handleToggleConstellations = () => {
    const next = !constellationsOn;
    setConstellationsOn(next);
    engineRef.current?.setConstellationsVisible(next);
  };

  const handleToggleConstellationLabels = () => {
    const next = !constellationLabelsOn;
    setConstellationLabelsOn(next);
    engineRef.current?.setConstellationLabelsVisible(next);
  };

  const handleToggleMarkers = () => {
    const next = !markersOn;
    setMarkersOn(next);
    engineRef.current?.setMarkersVisible(next);
  };

  const handleSetAllGuides = (visible: boolean) => {
    setOrbitsOn(visible);
    setConstellationsOn(visible);
    setConstellationLabelsOn(visible);
    setMarkersOn(visible);
    setSatellitesOn(visible);
    setHeliosphereOn(visible);
    engineRef.current?.setOrbitsVisible(visible);
    engineRef.current?.setConstellationsVisible(visible);
    engineRef.current?.setConstellationLabelsVisible(visible);
    engineRef.current?.setMarkersVisible(visible);
    engineRef.current?.setSatellitesVisible(visible);
    engineRef.current?.setHeliosphereVisible(visible);
  };

  const handleLaunchMissionDestination = (mission: PlayableMission) => {
    if (mission.recommendedDestinationId === 'heliopause') {
      engineRef.current?.flyToHeliopause();
    } else if (mission.recommendedIsMoon) {
      engineRef.current?.flyToMoon(mission.recommendedDestinationId);
    } else {
      engineRef.current?.flyToPlanet(mission.recommendedDestinationId);
    }
  };

  const handleDockGateway = () => {
    const nearEarth =
      telemetry.orbitPlanetId === 'earth' || telemetry.nearbyPlanetId === 'earth';
    if (!nearEarth) {
      engineRef.current?.dockAtEarthGateway();
    }
    dockAndServiceShip();
    engineRef.current?.restoreSurfaceSuit();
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
    closeAllDrawers();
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
    telemetry.spaceCity.docked
      ? 'Docked · Aethelgard Space City'
      : telemetry.flightMode === 'surface' && telemetry.surface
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
                      : `${activeShip.name} · Free Flight`;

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

      {/* 3D Projected Surrounding Constellations Sky Labels (Free Flight) */}
      {telemetry.flightMode === 'free' && telemetry.constellationLabelsVisible && telemetry.constellations.length > 0 && (
        <div className="pointer-events-none fixed inset-0 z-[9] overflow-hidden">
          {telemetry.constellations.map((c) => {
            const canVisit = Boolean(c.visitableSystemId && c.visitableSystemId !== telemetry.activeSystemId);
            return (
              <button
                key={`const-${c.id}`}
                type="button"
                onClick={() => {
                  if (canVisit && c.visitableSystemId) {
                    handleSwitchStarSystem(c.visitableSystemId);
                  } else {
                    handleOrientConstellation(c.id);
                  }
                }}
                style={{
                  transform: `translate3d(${c.x}px, ${c.y}px, 0) translate(-50%, -50%)`,
                }}
                className={`pointer-events-auto absolute top-0 left-0 px-1.5 py-0.5 rounded transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  canVisit
                    ? 'bg-[#061220]/78 border border-cyan-400/45 hover:border-cyan-300 text-cyan-200 hover:text-white'
                    : 'text-slate-400/75 hover:text-slate-100 hover:bg-[#060b14]/65'
                }`}
                title={
                  canVisit
                    ? `Deep-Dive Warp to ${c.visitableSystemName} in ${c.name}`
                    : `${c.name} (${c.brightestStar}) — Click to orient ship`
                }
              >
                <span
                  className={`w-1.5 h-1.5 rotate-45 shrink-0 ${
                    canVisit ? 'bg-cyan-300' : 'bg-slate-400/60'
                  }`}
                />
                <span className="font-mono-tabular text-[10px] tracking-[0.12em] uppercase">
                  {c.name}
                </span>
                {canVisit && c.visitableSystemName && (
                  <span className="font-mono-tabular text-[9.5px] text-emerald-300">
                    · VISIT
                  </span>
                )}
              </button>
            );
          })}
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

          {/* Colossal Space City Waypoint Marker (Earth–Mars Orbit) */}
          {telemetry.spaceCity.available &&
            telemetry.spaceCity.markerVisible &&
            !telemetry.spaceCity.docked && (
              <button
                type="button"
                onClick={handleFlyToSpaceCity}
                style={{
                  transform: `translate3d(${telemetry.spaceCity.markerX}px, ${telemetry.spaceCity.markerY}px, 0) translate(-50%, -100%)`,
                }}
                className="pointer-events-auto absolute top-0 left-0 group flex flex-col items-center focus-visible:outline-2 focus-visible:outline-cyan-400"
                title="Fly to Aethelgard Space City (Earth–Mars Orbit) · Fly into glowing central hangar bay to dock"
              >
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#061524]/92 border border-cyan-400/75 group-hover:border-cyan-200 transition-colors text-[11px] leading-tight whitespace-nowrap shadow-lg">
                  <Building2 className="w-3 h-3 text-cyan-300 shrink-0" />
                  <span className="font-display font-semibold tracking-wide text-cyan-100">
                    Aethelgard Space City
                  </span>
                  <span className="font-mono-tabular text-amber-300">
                    {telemetry.spaceCity.distanceLabel}
                  </span>
                </span>
                <span className="w-px h-4 bg-cyan-400/80" />
              </button>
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
        {/* Left: Interstellar Command Identity & Live Telemetry */}
        <div className="pointer-events-auto flex flex-col gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#060b14]/88 border border-white/12">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-sm sm:text-base tracking-wider text-white whitespace-nowrap">
              {telemetry.activeSystemId === 'sol' ? 'INTERSTELLAR' : telemetry.activeSystemName.toUpperCase()}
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
                  SOLAR{' '}
                  <strong className="text-amber-300 font-medium">
                    {formatSolarClock(telemetry.surface.solarTimeHours)}
                  </strong>{' '}
                  ({telemetry.surface.solarPhaseLabel})
                </span>
                <span className="text-white/20" aria-hidden="true">·</span>
                <span>
                  O₂ <strong className={telemetry.surface.suit.oxygenPct < 30 ? 'text-amber-300 font-semibold' : 'text-slate-100 font-medium'}>{telemetry.surface.suit.oxygenPct}%</strong>
                </span>
                <span className="text-white/20" aria-hidden="true">·</span>
                <span>
                  TEMP <strong className="text-slate-100 font-medium">{telemetry.surface.suit.temperatureC}°C</strong>
                </span>
                <span className="hidden sm:inline text-white/20" aria-hidden="true">·</span>
                <span className="hidden sm:inline">
                  WEATHER{' '}
                  <strong className="text-cyan-300 font-medium">
                    {telemetry.surface.weatherLabel}
                  </strong>
                </span>
              </>
            ) : (
              <>
                <span>
                  VEL <strong className="text-slate-100 font-medium">{telemetry.speedKms.toLocaleString()}</strong> km/s
                  {telemetry.warpCruiseMultiplier > 1.25 && (
                    <span className="ml-1.5 text-cyan-300 font-semibold">
                      WARP ×{telemetry.warpCruiseMultiplier.toFixed(1)}
                    </span>
                  )}
                </span>
                <span className="text-white/20" aria-hidden="true">·</span>
                <span>
                  FUEL <strong className={save.fuel / maxFuel < 0.25 ? 'text-amber-300 font-medium' : 'text-slate-100 font-medium'}>{Math.round((save.fuel / maxFuel) * 100)}%</strong>
                </span>
                <span className="text-white/20" aria-hidden="true">·</span>
                <span>
                  NEAR <strong className="text-slate-100 font-medium">{telemetry.nearestBodyName}</strong> ({telemetry.nearestDistanceLabel})
                </span>
                <span className="hidden xl:inline text-white/20" aria-hidden="true">·</span>
                <span className="hidden xl:inline">
                  <strong className="text-cyan-300 font-medium">{explorerRank.current.title}</strong> · {save.credits} CR
                </span>
              </>
            )}
          </div>
        </div>

        {/* Right: Single-Row Command Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#060b14]/88 border border-white/12">
          <button
            type="button"
            onClick={() => {
              closeAllDrawers();
              setGalaxyOpen(true);
            }}
            aria-pressed={galaxyOpen}
            className={`min-h-9 px-2.5 rounded flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              galaxyOpen ? 'text-slate-950 bg-cyan-400 font-semibold' : 'text-purple-200 bg-purple-500/14 hover:bg-purple-500/24'
            }`}
            title="Interstellar Warp Jump to Exoplanet Star Systems (G)"
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Galaxy</span>
          </button>

          <button
            type="button"
            onClick={() => {
              closeAllDrawers();
              setNavMapOpen(true);
            }}
            aria-pressed={navMapOpen}
            className={`min-h-9 px-2.5 rounded flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              navMapOpen ? 'text-slate-950 bg-cyan-400 font-semibold' : 'text-cyan-200 bg-cyan-400/10 hover:bg-cyan-400/20'
            }`}
            title="Star System Navigation Map (M)"
          >
            <Map className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Nav Map</span>
          </button>

          <button
            type="button"
            onClick={() => {
              closeAllDrawers();
              setMissionsOpen(true);
            }}
            aria-pressed={missionsOpen}
            className={`min-h-9 px-2.5 rounded flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              missionsOpen ? 'text-slate-950 bg-cyan-400 font-semibold' : 'text-slate-200 hover:text-white hover:bg-white/10'
            }`}
            title="Mission Control & Objectives"
          >
            <Target className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="hidden md:inline">Missions</span>
            {readyMissionCount > 0 && (
              <span className="font-mono-tabular text-[11px] font-semibold text-emerald-300">
                ({readyMissionCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              closeAllDrawers();
              setLabOpen(true);
            }}
            aria-pressed={labOpen}
            className={`min-h-9 px-2.5 rounded flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              labOpen ? 'text-slate-950 bg-cyan-400 font-semibold' : 'text-slate-200 hover:text-white hover:bg-white/10'
            }`}
            title="Discovery Journal, Specimen Lab & World Comparison (J)"
          >
            <BookOpen className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="hidden md:inline">Lab</span>
          </button>

          <button
            type="button"
            onClick={() => {
              closeAllDrawers();
              setHangarOpen(true);
            }}
            aria-pressed={hangarOpen}
            className={`min-h-9 px-2.5 rounded flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              hangarOpen ? 'text-slate-950 bg-cyan-400 font-semibold' : 'text-slate-200 hover:text-white hover:bg-white/10'
            }`}
            title="Ship Hangar, Upgrades & Gateway Docking"
          >
            <Wrench className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="hidden lg:inline">Hangar</span>
          </button>

          {telemetry.flightMode !== 'surface' && (
            <>
              <button
                type="button"
                onClick={handleCapturePhoto}
                className="min-h-9 px-2.5 rounded flex items-center gap-1.5 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap"
                title="Exploration Camera Snapshot (3)"
              >
                <Camera className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="hidden xl:inline">Photo</span>
              </button>

              <button
                type="button"
                onClick={handleToggleCamera}
                className="min-h-9 px-2.5 rounded flex items-center gap-1.5 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap"
                title="Switch Chase / Cockpit View (C)"
              >
                <Eye className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="hidden xl:inline">
                  {telemetry.cameraMode === 'chase' ? 'Chase' : 'Cockpit'}
                </span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setGuidesMenuOpen((prev) => !prev)}
                  aria-expanded={guidesMenuOpen}
                  className={`min-h-9 px-2.5 rounded flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    guidesMenuOpen
                      ? 'text-slate-950 bg-cyan-400 font-semibold'
                      : orbitsOn || constellationsOn || constellationLabelsOn || markersOn
                        ? 'text-cyan-200 bg-cyan-400/10 hover:bg-cyan-400/20'
                        : 'text-slate-400 hover:text-white hover:bg-white/10'
                  }`}
                  title="Switch Orbit Lines, Constellation Lines, Labels, Markers & Guides On/Off"
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden lg:inline">Guides</span>
                </button>

                {guidesMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Visual Guide and Line Visibility Controls"
                    className="absolute right-0 top-11 z-30 w-64 rounded-xl bg-[#060b14] border border-white/15 shadow-2xl p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
                      <span className="text-[11px] font-mono-tabular uppercase tracking-wider text-cyan-300">
                        Lines &amp; Sky Guides
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const anyOn =
                            orbitsOn ||
                            constellationsOn ||
                            constellationLabelsOn ||
                            markersOn ||
                            satellitesOn ||
                            heliosphereOn;
                          handleSetAllGuides(!anyOn);
                        }}
                        className="text-[11px] font-medium text-amber-300 hover:text-amber-200 underline underline-offset-2 whitespace-nowrap"
                      >
                        {orbitsOn ||
                        constellationsOn ||
                        constellationLabelsOn ||
                        markersOn ||
                        satellitesOn ||
                        heliosphereOn
                          ? 'Hide All'
                          : 'Show All'}
                      </button>
                    </div>

                    {[
                      { label: 'Orbit & Route Lines', on: orbitsOn, toggle: handleToggleOrbits },
                      {
                        label: 'Constellation Lines',
                        on: constellationsOn,
                        toggle: handleToggleConstellations,
                      },
                      {
                        label: 'Constellation Labels',
                        on: constellationLabelsOn,
                        toggle: handleToggleConstellationLabels,
                      },
                      {
                        label: '3D Planet & City Markers',
                        on: markersOn,
                        toggle: handleToggleMarkers,
                      },
                      {
                        label: 'Satellites & Probes',
                        on: satellitesOn,
                        toggle: handleToggleSatellites,
                      },
                      {
                        label: 'Heliosphere Boundary',
                        on: heliosphereOn,
                        toggle: handleToggleHeliosphere,
                      },
                    ].map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={item.on}
                        onClick={item.toggle}
                        className="w-full min-h-8 px-2.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/8 flex items-center justify-between gap-2 text-xs transition-colors"
                      >
                        <span className={item.on ? 'text-white font-medium' : 'text-slate-400'}>
                          {item.label}
                        </span>
                        <span
                          className={`font-mono-tabular text-[10.5px] font-semibold ${
                            item.on ? 'text-cyan-300' : 'text-slate-500'
                          }`}
                        >
                          {item.on ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleTriggerPulse}
                className={`hidden xl:flex min-h-9 px-2 rounded items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  heliosphereOn ? 'text-purple-300 bg-purple-500/14 hover:bg-purple-500/24' : 'text-slate-400 hover:text-white hover:bg-white/10'
                }`}
                title="Trigger Heliosphere Solar Wind Pulse"
              >
                <Radio className="w-3.5 h-3.5 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  closeAllDrawers();
                  setAtlasOpen(true);
                }}
                aria-pressed={atlasOpen}
                className={`min-h-9 px-2.5 rounded flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  atlasOpen ? 'text-slate-950 bg-cyan-400 font-semibold' : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
                title="Earth Satellites (LEO/MEO/GEO), Deep Space Probes & Heliosphere"
              >
                <Satellite className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline">Atlas</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleToggleAudio}
            aria-pressed={audioOn}
            className={`min-h-9 px-2 rounded flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              audioOn ? 'text-cyan-300 bg-cyan-400/10' : 'text-slate-400 hover:text-white hover:bg-white/10'
            }`}
            title="Toggle Shuttle Audio"
          >
            {audioOn ? <Volume2 className="w-3.5 h-3.5 shrink-0" /> : <VolumeX className="w-3.5 h-3.5 shrink-0" />}
          </button>

          <button
            type="button"
            onClick={() => setShowHelp((prev) => !prev)}
            aria-pressed={showHelp}
            className="min-h-9 px-2 rounded flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap"
            title="Flight & EVA Controls (?)"
          >
            <HelpCircle className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </header>

      {/* Live Toast Notifications (Discoveries, Arrivals, Specimens, Mission Rewards) */}
      {toasts.length > 0 && (
        <div className="pointer-events-none fixed top-20 right-4 sm:right-6 z-30 flex flex-col gap-2 w-[min(320px,88vw)]">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-3.5 py-2.5 rounded-lg bg-[#060b14]/94 border shadow-2xl text-xs ${
                t.tone === 'emerald'
                  ? 'border-emerald-400/50'
                  : t.tone === 'amber'
                    ? 'border-amber-400/50'
                    : t.tone === 'purple'
                      ? 'border-purple-400/50'
                      : 'border-cyan-400/50'
              }`}
            >
              <div className="font-display font-semibold text-white">{t.title}</div>
              <div className="mt-0.5 text-[11px] font-mono-tabular text-slate-300">{t.detail}</div>
            </div>
          ))}
        </div>
      )}

      {/* Solar Corona Thermal Proximity Peripheral Glow & Heat-Shield Warning Banner */}
      {telemetry.solarThermal.active && telemetry.flightMode !== 'surface' && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-300"
            style={{
              boxShadow:
                telemetry.solarThermal.severity === 'critical'
                  ? 'inset 0 0 110px rgba(239, 68, 68, 0.42), inset 0 0 36px rgba(251, 146, 60, 0.36)'
                  : 'inset 0 0 80px rgba(245, 158, 11, 0.28)',
            }}
          />
          <div
            role="status"
            aria-live="assertive"
            className={`pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-20 w-[min(450px,92vw)] px-4 py-2.5 rounded-lg bg-[#140806]/95 border shadow-2xl ${
              telemetry.solarThermal.severity === 'critical'
                ? 'border-red-500/80'
                : 'border-amber-400/75'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Flame
                  className={`w-4 h-4 shrink-0 ${
                    telemetry.solarThermal.severity === 'critical'
                      ? 'text-red-400 animate-pulse'
                      : 'text-amber-300'
                  }`}
                />
                <span
                  className={`font-display font-bold tracking-wide truncate ${
                    telemetry.solarThermal.severity === 'critical'
                      ? 'text-red-200'
                      : 'text-amber-200'
                  }`}
                >
                  {telemetry.solarThermal.warningText}
                </span>
              </div>
              <span className="font-mono-tabular text-[11px] font-semibold text-orange-200 shrink-0">
                {telemetry.solarThermal.hullTempC.toLocaleString()} °C · {telemetry.solarThermal.distanceSolarRadii} R☉
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2.5">
              <span className="text-[10.5px] font-mono-tabular uppercase text-slate-300 whitespace-nowrap">
                HEAT SHIELD
              </span>
              <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-150 ${
                    telemetry.solarThermal.heatShieldPct <= 30
                      ? 'bg-red-500'
                      : telemetry.solarThermal.heatShieldPct <= 60
                        ? 'bg-amber-400'
                        : 'bg-orange-400'
                  }`}
                  style={{ width: `${telemetry.solarThermal.heatShieldPct}%` }}
                />
              </div>
              <span className="text-[11px] font-mono-tabular font-semibold text-white w-9 text-right">
                {telemetry.solarThermal.heatShieldPct}%
              </span>
            </div>
          </div>
        </>
      )}

      {/* Magnetospheric Radiation Belt Proximity Warning HUD (Van Allen / Jovian Torus / Outer Giants) */}
      {telemetry.radiationBelt.active && !telemetry.solarThermal.active && telemetry.flightMode !== 'surface' && (() => {
        const rb = telemetry.radiationBelt;
        const isSevere = rb.status === 'severe';
        const isInside = rb.status === 'inside';
        const borderClass = isSevere
          ? 'border-red-500/75 bg-[#1b080d]/94'
          : isInside
            ? 'border-cyan-400/70 bg-[#071422]/94'
            : 'border-amber-400/65 bg-[#161107]/94';
        const accentText = isSevere
          ? 'text-red-300'
          : isInside
            ? 'text-cyan-300'
            : 'text-amber-300';
        const barFill = isSevere
          ? 'bg-red-500'
          : isInside
            ? 'bg-cyan-400'
            : 'bg-amber-400';
        const statusHeadline = isSevere
          ? 'CRITICAL · SEVERE IONIZING FLUX'
          : isInside
            ? 'WARNING · INSIDE RADIATION BELT'
            : 'CAUTION · RADIATION BELT PROXIMITY';
        const doseLabel =
          rb.doseRateMsvHr >= 1000
            ? `${(rb.doseRateMsvHr / 1000).toFixed(1)} Sv/h`
            : `${Math.max(1, Math.round(rb.doseRateMsvHr))} mSv/h`;
        const fluxPct = Math.min(100, Math.max(4, Math.round(rb.fluxIntensity * 100)));

        return (
          <div
            role="alert"
            aria-live="polite"
            className={`pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-20 w-[min(430px,92vw)] px-3.5 py-2.5 rounded-lg border shadow-2xl ${borderClass}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert className={`w-4 h-4 shrink-0 ${accentText}`} />
                <span className={`font-mono-tabular text-[11px] font-bold tracking-wider uppercase truncate ${accentText}`}>
                  {statusHeadline}
                </span>
              </div>
              <span className="font-mono-tabular text-[11px] font-semibold text-white shrink-0">
                {doseLabel}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-200">
              <span className="truncate font-medium">
                {rb.beltName ?? `${rb.planetName ?? 'Planetary'} Magnetosphere`}
              </span>
              <span className="font-mono-tabular text-slate-300 shrink-0">
                {rb.distanceRadii.toFixed(1)} R · B {(rb.magneticFieldStrength * 100).toFixed(0)}%
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-[10px] font-mono-tabular uppercase tracking-wider text-slate-400 shrink-0">
                Flux
              </span>
              <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-150 ${barFill}`}
                  style={{ width: `${fluxPct}%` }}
                />
              </div>
              <span className="text-[10px] font-mono-tabular font-semibold text-slate-200 w-8 text-right">
                {fluxPct}%
              </span>
            </div>
          </div>
        );
      })()}

      {/* Overspeed Deep-Dive Interstellar Hyper-Warp Flight Readout */}
      {telemetry.interstellarDive.active && telemetry.interstellarDive.toSystemName && (() => {
        const dive = telemetry.interstellarDive;
        const stageLabel =
          dive.phase === 'aligning'
            ? 'COURSE LOCK · DEEP-DIVE IGNITION'
            : dive.phase === 'deep-dive'
              ? 'OVERSPEED INTERSTELLAR DEEP DIVE'
              : dive.phase === 'system-entry'
                ? 'SOLAR SPACE ENTRY PLUNGE'
                : 'HYPER-BRAKE · ORBITAL CAPTURE';
        const barColor =
          dive.phase === 'aligning'
            ? 'bg-indigo-400'
            : dive.phase === 'deep-dive'
              ? 'bg-cyan-400'
              : dive.phase === 'system-entry'
                ? 'bg-sky-300'
                : 'bg-emerald-400';

        return (
          <div
            role="status"
            aria-live="polite"
            className="fixed top-24 left-1/2 -translate-x-1/2 z-20 w-[min(490px,94vw)] px-4 py-3 rounded-xl bg-[#050a14]/94 border border-cyan-400/55 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Rocket className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span className="font-mono-tabular text-[11px] font-bold tracking-wider text-cyan-300 uppercase truncate">
                  {stageLabel}
                </span>
              </div>
              <span className="font-mono-tabular text-[11px] text-slate-300 shrink-0">
                ETA {dive.etaSeconds.toFixed(1)}s
              </span>
            </div>

            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <div className="font-display font-bold text-sm sm:text-base text-white truncate">
                {dive.fromSystemName} → {dive.toSystemName}
              </div>
              {dive.toConstellation && (
                <span className="font-mono-tabular text-[11px] text-cyan-200 shrink-0">
                  {dive.toConstellation}
                </span>
              )}
            </div>

            <div className="mt-1 flex items-center justify-between gap-3 text-[11px] font-mono-tabular text-slate-300">
              <span>REM {dive.remainingLy.toFixed(2)} ly / {dive.totalLy.toFixed(1)} ly</span>
              <span className="text-cyan-300 font-semibold">
                {dive.speedLyPerSec.toFixed(2)} ly/s OVERSPEED
              </span>
            </div>

            <div className="mt-2 w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className={`h-full transition-[width] duration-75 ${barColor}`}
                style={{ width: `${Math.round(dive.progress * 100)}%` }}
              />
            </div>
          </div>
        );
      })()}

      {/* Persistent Space City Docking Corridor Target-Alignment, Drift Vector & Clamp Readiness HUD */}
      {telemetry.spaceCity.available &&
        (telemetry.spaceCity.inApproachCorridor || telemetry.spaceCity.inProximity) &&
        !telemetry.spaceCity.docked &&
        !telemetry.interstellarDive.active &&
        (telemetry.flightMode === 'free' ||
          (telemetry.flightMode === 'autopilot' &&
            telemetry.autopilotTargetId === 'space-city')) && (
          <DockingCorridorHUD
            spaceCity={telemetry.spaceCity}
            autopilotToSpaceCity={
              telemetry.flightMode === 'autopilot' &&
              telemetry.autopilotTargetId === 'space-city'
            }
            onAlignCorridor={handleFlyToSpaceCity}
            onCancelAutopilot={() => engineRef.current?.cancelAutopilot()}
          />
        )}

      {/* Space Boundary Crossing Banner (Termination Shock / Heliopause / Interstellar Space) */}
      {telemetry.regionBanner && !telemetry.interstellarDive.active && telemetry.flightMode !== 'surface' && (
        <div
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-lg bg-[#100920]/94 border border-purple-400/60 shadow-2xl flex items-center gap-2.5 whitespace-nowrap ${
            telemetry.solarThermal.active || telemetry.radiationBelt.active ? 'top-40' : 'top-24'
          }`}
        >
          <Sparkles className="w-4 h-4 text-purple-300 shrink-0" />
          <span className="font-display font-semibold text-xs sm:text-sm tracking-wide text-purple-100">
            {telemetry.regionBanner}
          </span>
          <span className="font-mono-tabular text-xs text-cyan-300">
            {telemetry.heliocentricAU.toFixed(1)} AU
          </span>
        </div>
      )}

      {/* Autopilot / Full Warp Travel Corridor Readout with Phase & Cancel */}
      {telemetry.flightMode === 'autopilot' &&
        telemetry.autopilotTargetName &&
        !(
          telemetry.autopilotTargetId === 'space-city' &&
          telemetry.spaceCity.available &&
          (telemetry.spaceCity.inApproachCorridor || telemetry.spaceCity.inProximity)
        ) && (() => {
        const isWarp = telemetry.travelMode === 'warp';
        const phaseLabel = isWarp
          ? telemetry.warpPhase === 'spooling'
            ? 'WARP SPOOL-UP'
            : telemetry.warpPhase === 'decelerating'
              ? 'ORBITAL CAPTURE'
              : 'WARP CORRIDOR'
          : telemetry.travelMode === 'cruise'
            ? `CRUISE ${telemetry.cruiseCompression}×`
            : 'ASSISTED TRANSIT';
        const barColor =
          isWarp && telemetry.warpPhase === 'spooling'
            ? 'bg-indigo-400'
            : isWarp && telemetry.warpPhase === 'decelerating'
              ? 'bg-emerald-400'
              : 'bg-cyan-400';
        const topOffsetClass =
          telemetry.solarThermal.active || telemetry.radiationBelt.active
            ? telemetry.regionBanner
              ? 'top-52'
              : 'top-40'
            : telemetry.regionBanner
              ? 'top-36'
              : 'top-24';

        return (
          <div
            className={`fixed left-1/2 -translate-x-1/2 z-20 w-[min(450px,92vw)] px-4 py-2.5 rounded-lg bg-[#060b14]/94 border border-cyan-400/45 shadow-2xl ${topOffsetClass}`}
          >
            <div className="flex items-center justify-between gap-2 text-xs mb-1">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono-tabular text-[10.5px] font-bold tracking-wider uppercase px-1.5 py-0.5 rounded bg-cyan-400/15 text-cyan-300 border border-cyan-400/30 shrink-0">
                  {phaseLabel}
                </span>
                <span className="font-display font-semibold tracking-wide text-white truncate">
                  → {telemetry.autopilotTargetName.toUpperCase()}
                </span>
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.cancelAutopilot()}
                className="text-[11px] font-medium text-amber-300 hover:text-amber-200 underline underline-offset-2 shrink-0"
              >
                Cancel
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-slate-300 mb-1.5">
              <span>
                {telemetry.autopilotRemainingLabel
                  ? `REM ${telemetry.autopilotRemainingLabel}`
                  : `${Math.round(telemetry.autopilotProgress * 100)}% COMPLETE`}
              </span>
              <div className="flex items-center gap-3 shrink-0">
                {telemetry.warpCruiseMultiplier > 1.2 && (
                  <span className="text-cyan-300 font-semibold">
                    {telemetry.warpCruiseMultiplier.toFixed(1)}× WARP
                  </span>
                )}
                <span>
                  {telemetry.etaSeconds !== null
                    ? `ETA ${telemetry.etaSeconds.toFixed(1)}s`
                    : `${Math.round(telemetry.autopilotProgress * 100)}%`}
                </span>
              </div>
            </div>
            <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className={`h-full transition-[width] duration-75 ${barColor}`}
                style={{ width: `${Math.round(telemetry.autopilotProgress * 100)}%` }}
              />
            </div>
          </div>
        );
      })()}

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
              {orbitPlanet.id === 'earth' && (
                <button
                  type="button"
                  onClick={handleDockGateway}
                  className="min-h-10 px-3 rounded-lg bg-emerald-400/18 hover:bg-emerald-400/28 border border-emerald-400/45 text-emerald-200 font-semibold text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap"
                  title="Dock at Earth Orbital Gateway Station to refuel & repair"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>Dock Gateway</span>
                </button>
              )}
              {orbitPlanet.landable && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.landOnActivePlanet(selectedPinIdx)}
                  className="min-h-10 px-3 rounded-lg bg-cyan-400 text-slate-950 font-semibold text-xs hover:bg-cyan-300 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                  title="Initiate powered descent to selected landing site (L)"
                >
                  <Footprints className="w-3.5 h-3.5" />
                  <span>
                    {orbitPlanet.id === 'venus'
                      ? `Probe Land ${activePin?.id ?? ''}`
                      : `Land Site ${activePin?.id ?? ''}`}
                  </span>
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

          {orbitPlanet.orbitRadius > 0 && telemetry.activeAtmoDensity !== null && (
            <div className="px-3 py-2.5 rounded-lg bg-white/[0.04] border border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
                <span className="text-slate-300">
                  Surface Shader:{' '}
                  <strong className="text-white font-semibold">
                    {telemetry.activeDefaultAtmoDensity !== null &&
                    Math.abs(telemetry.activeAtmoDensity - telemetry.activeDefaultAtmoDensity) > 0.08
                      ? telemetry.activeAtmoDensity < 0.14
                        ? 'Cryogenic Ice'
                        : telemetry.activeAtmoDensity < 0.42
                          ? 'Aeolian Desert'
                          : telemetry.activeAtmoDensity < 0.75
                            ? 'Terran Biosphere'
                            : 'Volcanic Greenhouse'
                      : BIOME_LABELS[orbitPlanet.surfaceBiome]}
                  </strong>
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-cyan-300">
                    Atmo {Math.round(telemetry.activeAtmoDensity * 100)}%
                  </span>
                  {telemetry.activeDefaultAtmoDensity !== null &&
                    Math.abs(telemetry.activeAtmoDensity - telemetry.activeDefaultAtmoDensity) > 0.01 && (
                      <button
                        type="button"
                        onClick={() => engineRef.current?.resetActiveAtmosphericDensity()}
                        className="text-[10.5px] text-slate-400 hover:text-white underline underline-offset-2"
                      >
                        Reset
                      </button>
                    )}
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                aria-label={`Adjust ${orbitPlanet.name} atmospheric density`}
                value={Math.round(telemetry.activeAtmoDensity * 100)}
                onChange={(e) =>
                  engineRef.current?.setActiveAtmosphericDensity(Number(e.target.value) / 100)
                }
                className="w-full h-1.5 accent-cyan-400 bg-white/12 rounded-lg cursor-pointer"
              />
              <div className="flex items-center justify-between text-[10px] font-mono-tabular text-slate-400">
                <span>0% Icy/Vacuum</span>
                <span>25% Desert</span>
                <span>60% Terran</span>
                <span>100% Volcanic</span>
              </div>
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
              onClick={() => engineRef.current?.landOnActiveMoon(selectedPinIdx)}
              className="min-h-10 px-3.5 rounded-lg bg-cyan-400 text-slate-950 font-semibold text-xs hover:bg-cyan-300 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Footprints className="w-3.5 h-3.5" />
              <span>Land Site {activePin?.id ?? ''}</span>
            </button>
          </div>

          <p className="text-[13.5px] leading-relaxed text-slate-300">
            {orbitMoonContext.moon.summary}
          </p>

          {/* Artemis Lunar Space Station Concept Blueprint & Quick Landing Card */}
          {orbitMoonContext.moon.id === 'moon' && (
            <div className="rounded-lg border border-cyan-400/25 bg-[#09111f] overflow-hidden">
              <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                <img
                  src={lunarStationConceptImg}
                  alt="Artemis Lunar Station Alpha architectural concept on the Moon"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10.5px] font-mono-tabular uppercase tracking-wider text-cyan-300">
                    Lunar Surface Outpost · Site 04
                  </div>
                  <div className="text-xs font-display font-semibold text-white truncate">
                    Artemis Lunar Station Alpha
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const stationIdx = orbitMoonContext.moon.pins.findIndex((p) => p.id === '04');
                    const idx = stationIdx >= 0 ? stationIdx : 0;
                    handleSelectPin(idx);
                    engineRef.current?.landOnActiveMoon(idx);
                  }}
                  className="px-2.5 py-1.5 rounded bg-cyan-400/18 hover:bg-cyan-400/28 border border-cyan-400/40 text-cyan-200 text-[11px] font-medium whitespace-nowrap transition-colors"
                >
                  Land at Station
                </button>
              </div>
            </div>
          )}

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
      {telemetry.flightMode === 'surface' && telemetry.surface && (orbitMoonContext || orbitPlanet) && (() => {
        const solarAngle = ((telemetry.surface.solarTimeHours - 6) / 24) * Math.PI * 2;
        const sinElev = Math.sin(solarAngle);
        const cosAz = Math.cos(solarAngle);
        const nightShadowAmt = Math.max(0, Math.min(1, (-sinElev + 0.12) / 0.65));
        const twilightAmt = Math.exp(-Math.pow((sinElev - 0.04) / 0.17, 2));
        const sunSidePct = Math.round(50 + cosAz * 38);
        return (
        <>
          {/* Dynamic Local-Solar-Time Shadow & Twilight Atmosphere Overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[5] transition-opacity duration-300"
            style={{
              background:
                nightShadowAmt > 0.08
                  ? `radial-gradient(circle at ${sunSidePct}% 22%, rgba(8, 14, 30, ${(nightShadowAmt * 0.14).toFixed(3)}) 0%, rgba(3, 6, 16, ${(nightShadowAmt * 0.46).toFixed(3)}) 100%)`
                  : twilightAmt > 0.08
                    ? `linear-gradient(${cosAz >= 0 ? '255deg' : '105deg'}, rgba(245, 118, 42, ${(twilightAmt * 0.16 * (0.35 + telemetry.surface.atmosphericDensity * 0.65)).toFixed(3)}) 0%, rgba(6, 10, 22, ${(twilightAmt * 0.28).toFixed(3)}) 100%)`
                    : 'none',
            }}
          />

          {/* Realistic Planetary Entry Physics & Gravity Descent Telemetry (hidden when 5 km Lunar Pad HUD is active) */}
          {telemetry.surface.phase === 'descending' &&
            !telemetry.lunarBaseLanding?.active &&
            telemetry.surface.entry && (
              <div
                aria-label={`${surfaceTargetName} planetary entry telemetry`}
                className={`fixed top-20 sm:top-24 left-1/2 -translate-x-1/2 z-20 w-[min(460px,93vw)] px-4 py-3 rounded-xl bg-[#060b14]/94 border shadow-2xl transition-colors duration-300 ${
                  telemetry.surface.entry.plasmaActive
                    ? 'border-amber-400/65'
                    : telemetry.surface.phaseProgress > 0.8
                      ? 'border-emerald-400/60'
                      : 'border-cyan-400/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular tracking-wider uppercase">
                      {telemetry.surface.entry.plasmaActive ? (
                        <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      ) : (
                        <Gauge className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      )}
                      <span
                        className={
                          telemetry.surface.entry.plasmaActive
                            ? 'text-amber-300 font-semibold truncate'
                            : telemetry.surface.phaseProgress > 0.8
                              ? 'text-emerald-300 font-semibold truncate'
                              : 'text-cyan-300 font-semibold truncate'
                        }
                      >
                        {telemetry.surface.entry.stageLabel}
                      </span>
                    </div>
                    <div className="font-display font-semibold text-sm text-white leading-tight truncate mt-0.5">
                      {surfaceTargetName} Entry · T-{telemetry.surface.entry.etaSeconds.toFixed(1)}s
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.skipSurfaceDescent()}
                    className="min-h-8 px-2.5 rounded-lg border border-white/15 bg-white/[0.05] hover:bg-cyan-400/20 hover:border-cyan-400/50 text-[11px] font-medium text-slate-200 hover:text-cyan-100 flex items-center gap-1 transition-colors shrink-0"
                    title="Fast-forward directly to surface touchdown"
                  >
                    <FastForward className="w-3 h-3" />
                    <span>Land</span>
                  </button>
                </div>

                {/* Live Gravity, G-Load, Altitude & Hull Thermal Grid */}
                <div className="grid grid-cols-4 gap-2 text-[11px] font-mono-tabular mb-2.5">
                  <div className="rounded-lg bg-white/[0.03] border border-white/8 px-2 py-1.5">
                    <div className="text-[9px] text-slate-400 uppercase">Altitude</div>
                    <div className="text-white font-semibold">
                      {telemetry.surface.entry.altitudeKm >= 1
                        ? `${telemetry.surface.entry.altitudeKm.toFixed(1)} km`
                        : `${Math.round(telemetry.surface.entry.altitudeKm * 1000)} m`}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/[0.03] border border-white/8 px-2 py-1.5">
                    <div className="text-[9px] text-slate-400 uppercase">Sink</div>
                    <div className="text-white font-semibold">
                      {telemetry.surface.entry.verticalSpeedMps.toFixed(1)} m/s
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/[0.03] border border-white/8 px-2 py-1.5">
                    <div className="text-[9px] text-slate-400 uppercase">
                      Load ({telemetry.surface.entry.gravityPullG}G)
                    </div>
                    <div
                      className={`font-semibold ${
                        telemetry.surface.entry.gLoadFelt >= 3.0
                          ? 'text-amber-300'
                          : 'text-cyan-200'
                      }`}
                    >
                      {telemetry.surface.entry.gLoadFelt.toFixed(2)} G
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/[0.03] border border-white/8 px-2 py-1.5">
                    <div className="text-[9px] text-slate-400 uppercase">Hull Temp</div>
                    <div
                      className={`font-semibold ${
                        telemetry.surface.entry.plasmaActive
                          ? 'text-amber-300'
                          : 'text-slate-100'
                      }`}
                    >
                      {telemetry.surface.entry.hullTempC}°C
                    </div>
                  </div>
                </div>

                {/* Descent & Atmospheric Drag Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-mono-tabular text-slate-400">
                    <span>
                      {telemetry.surface.entry.atmoDragPct > 4
                        ? `ATMO DRAG ${telemetry.surface.entry.atmoDragPct}% · SHOCK SHIELD ACTIVE`
                        : `GRAVITY PULL ${telemetry.surface.entry.gravityPullG}G · RETRO-THRUSTERS`}
                    </span>
                    <span className="text-slate-200">
                      {Math.round(telemetry.surface.phaseProgress * 100)}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-[width] duration-100 ${
                        telemetry.surface.entry.plasmaActive
                          ? 'bg-gradient-to-r from-amber-500 to-orange-300'
                          : telemetry.surface.phaseProgress > 0.8
                            ? 'bg-gradient-to-r from-cyan-400 to-emerald-400'
                            : 'bg-cyan-400'
                      }`}
                      style={{ width: `${Math.round(telemetry.surface.phaseProgress * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

          {/* Orbital Ascent Live Progress Strip */}
          {telemetry.surface.phase === 'launching' && (
            <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-20 w-[min(390px,90vw)] px-4 py-2.5 rounded-lg bg-[#060b14]/92 border border-cyan-400/40 shadow-2xl">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-display font-semibold tracking-wide text-cyan-300">
                  ORBITAL ASCENT · {surfaceTargetName.toUpperCase()}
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
            className="fixed z-20 left-3 bottom-20 sm:left-6 sm:bottom-22 w-[min(410px,calc(100vw-24px))] rounded-xl bg-[#060b14]/90 border border-white/15 shadow-2xl overflow-hidden"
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

            {!surfaceLogCollapsed && (
              <div className="p-4 space-y-3 max-h-[52vh] overflow-y-auto">
                {/* Astronaut Suit Environmental Survival Telemetry */}
                <div className="pb-2.5 border-b border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                    <span className="text-slate-300 font-semibold">
                      {telemetry.surface.suit.armoredProbeMode
                        ? 'Armored Probe Telemetry'
                        : 'Astronaut Suit Telemetry'}
                    </span>
                    <span
                      className={
                        !save.survivalMode
                          ? 'text-slate-400'
                          : telemetry.surface.nearShuttleOrRover
                            ? 'text-emerald-300'
                            : 'text-cyan-300'
                      }
                    >
                      {!save.survivalMode
                        ? 'Safe Exploration Mode'
                        : telemetry.surface.nearShuttleOrRover
                          ? 'Recharging near Craft'
                          : `${telemetry.surface.suit.gravityG}g · Rad ${telemetry.surface.suit.radiationLevel}`}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] font-mono-tabular">
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-400">O₂</span>
                        <span className="text-white">{telemetry.surface.suit.oxygenPct}%</span>
                      </div>
                      <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full ${telemetry.surface.suit.oxygenPct < 30 ? 'bg-amber-400' : 'bg-cyan-400'}`}
                          style={{ width: `${telemetry.surface.suit.oxygenPct}%` }}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-400">BAT</span>
                        <span className="text-white">{telemetry.surface.suit.batteryPct}%</span>
                      </div>
                      <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-emerald-400"
                          style={{ width: `${telemetry.surface.suit.batteryPct}%` }}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-400">SUIT</span>
                        <span className="text-white">{telemetry.surface.suit.integrityPct}%</span>
                      </div>
                      <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full ${telemetry.surface.suit.integrityPct < 45 ? 'bg-amber-400' : 'bg-sky-400'}`}
                          style={{ width: `${telemetry.surface.suit.integrityPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Nearby Scannable Geological Outcrop / Sample Lock */}
                {telemetry.surface.nearbyScannable && (
                  <div className="pb-2.5 border-b border-white/10 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-mono-tabular text-cyan-300">
                        {telemetry.surface.nearbyScannable.inScanRange
                          ? `Scanner Lock · ${telemetry.surface.nearbyScannable.distanceMeters}m`
                          : `Nearest Target · ${telemetry.surface.nearbyScannable.distanceMeters}m`}
                      </div>
                      <div className="font-medium text-white truncate">
                        {telemetry.surface.nearbyScannable.title}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleSurfaceScan}
                        className="min-h-8 px-2.5 rounded bg-cyan-400/18 hover:bg-cyan-400/28 border border-cyan-400/50 text-cyan-200 font-semibold text-[11px] whitespace-nowrap"
                      >
                        Scan [1]
                      </button>
                      <button
                        type="button"
                        onClick={handleSurfaceCollect}
                        className="min-h-8 px-2.5 rounded bg-emerald-400/16 hover:bg-emerald-400/26 border border-emerald-400/45 text-emerald-200 font-semibold text-[11px] whitespace-nowrap"
                      >
                        Collect [2]
                      </button>
                    </div>
                  </div>
                )}

                {/* Day/Night Cycle Simulation & Dynamic Shadow Scrubber */}
                <div className="pb-2.5 border-b border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
                    <span className="flex items-center gap-1.5 text-slate-200">
                      <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>
                        {formatSolarClock(telemetry.surface.solarTimeHours)} ·{' '}
                        <strong className="text-white font-semibold">
                          {telemetry.surface.solarPhaseLabel}
                        </strong>
                      </span>
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400">
                        {telemetry.surface.sunDistanceAU} AU · {telemetry.surface.solarIrradiancePct}% Flux
                      </span>
                      <button
                        type="button"
                        onClick={() => engineRef.current?.toggleSurfaceDayCycle()}
                        className="w-6 h-6 rounded bg-white/8 hover:bg-white/16 text-slate-200 flex items-center justify-center"
                        title={telemetry.surface.dayCyclePaused ? 'Resume Day/Night cycle' : 'Pause Day/Night cycle'}
                        aria-label={telemetry.surface.dayCyclePaused ? 'Resume Day/Night cycle' : 'Pause Day/Night cycle'}
                      >
                        {telemetry.surface.dayCyclePaused ? (
                          <Play className="w-3 h-3" />
                        ) : (
                          <Pause className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={0.1}
                    aria-label="Adjust local solar time"
                    value={telemetry.surface.solarTimeHours}
                    onChange={(e) =>
                      engineRef.current?.setSurfaceSolarTime(Number(e.target.value))
                    }
                    className="w-full h-1.5 accent-amber-400 bg-white/12 rounded-lg cursor-pointer"
                  />
                </div>

                {/* Live Atmospheric Density & Weather Particle Intensity Control */}
                <div className="pb-2.5 border-b border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
                    <span className="flex items-center gap-1.5 text-slate-300">
                      <CloudRain className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span>
                        <strong className="text-white font-semibold">
                          {telemetry.surface.weatherLabel}
                        </strong>
                        {telemetry.surface.weatherIntensityPct > 0 && (
                          <span className="text-slate-400"> ({telemetry.surface.weatherIntensityPct}%)</span>
                        )}
                      </span>
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-cyan-300">
                        Atmo {Math.round(telemetry.surface.atmosphericDensity * 100)}%
                      </span>
                      {telemetry.activeDefaultAtmoDensity !== null &&
                        Math.abs(
                          telemetry.surface.atmosphericDensity - telemetry.activeDefaultAtmoDensity,
                        ) > 0.01 && (
                          <button
                            type="button"
                            onClick={() => engineRef.current?.resetActiveAtmosphericDensity()}
                            className="text-[10.5px] text-slate-400 hover:text-white underline underline-offset-2"
                          >
                            Reset
                          </button>
                        )}
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    aria-label="Adjust surface atmospheric density and weather intensity"
                    value={Math.round(telemetry.surface.atmosphericDensity * 100)}
                    onChange={(e) =>
                      engineRef.current?.setActiveAtmosphericDensity(Number(e.target.value) / 100)
                    }
                    className="w-full h-1.5 accent-cyan-400 bg-white/12 rounded-lg cursor-pointer"
                  />
                </div>

                {activePin && (
                  <div className="space-y-2">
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
              </div>
            )}
          </aside>

          {/* Surface EVA Equipment & Movement Dock */}
          <div className="fixed left-1/2 -translate-x-1/2 bottom-3 z-20 px-3 py-2 rounded-xl bg-[#060b14]/92 border border-white/14 flex items-center gap-1.5 shadow-xl max-w-[96vw] overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={handleSurfaceScan}
              className={`min-h-9 px-3 rounded border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                telemetry.surface.scanActive
                  ? 'bg-cyan-400 text-slate-950 border-cyan-400'
                  : 'bg-cyan-400/14 hover:bg-cyan-400/24 text-cyan-200 border-cyan-400/40'
              }`}
              title="Activate Planet Scanner (1)"
            >
              <Radar className="w-3.5 h-3.5 shrink-0" />
              <span>Scan [1]</span>
            </button>
            <button
              type="button"
              onClick={handleSurfaceCollect}
              className="min-h-9 px-3 rounded bg-emerald-400/14 hover:bg-emerald-400/24 border border-emerald-400/40 text-xs font-semibold text-emerald-200 flex items-center gap-1.5 whitespace-nowrap"
              title="Collect Geological or Ice Sample (2)"
            >
              <FlaskConical className="w-3.5 h-3.5 shrink-0" />
              <span>Sample [2]</span>
            </button>
            <button
              type="button"
              onClick={handleCapturePhoto}
              className="min-h-9 px-2.5 rounded bg-white/6 hover:bg-white/14 border border-white/12 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap"
              title="Capture Exploration Camera Photo (3)"
            >
              <Camera className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="hidden sm:inline">Photo [3]</span>
            </button>
            <button
              type="button"
              onClick={handleToggleRover}
              className={`min-h-9 px-3 rounded border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                telemetry.surface.drivingRover
                  ? 'bg-amber-400 text-slate-950 border-amber-400'
                  : 'bg-white/6 hover:bg-white/14 text-slate-100 border-white/14'
              }`}
              title="Board or Exit 6-Wheel Planetary Rover (R)"
            >
              <Car className="w-3.5 h-3.5 shrink-0" />
              <span>{telemetry.surface.drivingRover ? 'Exit Rover [R]' : 'Rover [R]'}</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleSurfaceEvaCamera()}
              className="min-h-9 px-2.5 rounded bg-white/6 hover:bg-white/14 border border-white/12 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap"
              title="Toggle 3rd-Person Astronaut / 1st-Person Visor Camera (V)"
            >
              <Eye className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="hidden sm:inline">
                {telemetry.surface.evaCameraMode === 'third-person' ? '3rd Person [V]' : '1st Person [V]'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSurfaceAvatarOpen((v) => !v)}
              aria-expanded={surfaceAvatarOpen}
              className={`min-h-9 px-2.5 rounded border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                surfaceAvatarOpen || customCharacter
                  ? 'bg-cyan-400/16 border-cyan-400/50 text-cyan-200'
                  : 'bg-white/6 hover:bg-white/14 border-white/12 text-slate-200'
              }`}
              title="Upload or customize your .GLB 3D EVA character model"
            >
              <Box className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              <span className="hidden sm:inline">
                {customCharacter ? 'Custom .GLB' : '3D Model'}
              </span>
            </button>
            <span className="w-px h-5 bg-white/12 shrink-0" aria-hidden="true" />
            <button
              type="button"
              {...bindVirtualButton('forward')}
              className="min-h-9 px-2.5 rounded bg-white/6 hover:bg-white/14 active:bg-cyan-400 active:text-slate-950 border border-white/10 text-xs font-medium whitespace-nowrap"
            >
              {telemetry.surface.drivingRover ? 'Drive' : 'Walk'}
            </button>
            {!telemetry.surface.drivingRover && (
              <button
                type="button"
                {...bindVirtualButton('brake')}
                className="min-h-9 px-2.5 rounded bg-white/6 hover:bg-white/14 active:bg-cyan-400 active:text-slate-950 border border-white/10 text-xs font-medium whitespace-nowrap"
              >
                Jump
              </button>
            )}
          </div>

          {/* Surface Custom GLB 3D Character Quick Drawer */}
          {surfaceAvatarOpen && (
            <div className="fixed left-1/2 -translate-x-1/2 bottom-16 z-30 w-[min(94vw,460px)] shadow-2xl">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSurfaceAvatarOpen(false)}
                  aria-label="Close custom character uploader"
                  className="absolute top-2.5 right-2.5 z-10 w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <EvaCharacterUploader
                  compact
                  character={customCharacter}
                  busy={characterBusy}
                  error={characterError}
                  onUploadFile={handleUploadCustomCharacter}
                  onUpdateTransform={handleUpdateCharacterTransform}
                  onResetDefault={handleResetDefaultCharacter}
                />
              </div>
            </div>
          )}
        </>
        );
      })()}

      {/* Specialized 5 km Lunar Base Landing Pad Alignment & Descent Velocity HUD */}
      {telemetry.lunarBaseLanding?.active && (
        <LunarLandingPadHud
          hud={telemetry.lunarBaseLanding}
          etaSeconds={telemetry.surface?.entry?.etaSeconds ?? null}
          gravityPullG={telemetry.surface?.entry?.gravityPullG ?? null}
          gLoadFelt={telemetry.surface?.entry?.gLoadFelt ?? null}
          onInitiatePadDescent={
            telemetry.lunarBaseLanding.source === 'orbit-approach'
              ? handleInitiateLunarPadDescent
              : undefined
          }
          onSkipDescent={
            telemetry.lunarBaseLanding.source === 'surface-descent'
              ? () => engineRef.current?.skipSurfaceDescent()
              : undefined
          }
        />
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

      {/* Interactive Star System Navigation Map */}
      {navMapOpen && (
        <SolarSystemMap
          activeSystemId={telemetry.activeSystemId}
          getMapSnapshot={() => engineRef.current?.getSolarMapSnapshot() ?? null}
          travelMode={telemetry.travelMode}
          cruiseCompression={telemetry.cruiseCompression}
          activeDestinationId={telemetry.autopilotTargetId}
          visitedIds={save.visitedBodyIds}
          onClose={() => setNavMapOpen(false)}
          onOpenGalaxyJump={() => setGalaxyOpen(true)}
          onSelectTravelMode={(m) => engineRef.current?.setTravelMode(m)}
          onSelectCruiseCompression={(c) => engineRef.current?.setCruiseCompression(c)}
          onNavigatePlanet={handleFlyTo}
          onNavigateMoon={handleFlyToMoon}
          onNavigateHeliopause={() => engineRef.current?.flyToHeliopause()}
          onCancelCourse={() => engineRef.current?.cancelAutopilot()}
        />
      )}

      {/* Interstellar Exoplanet Star System & Constellation Jump Modal */}
      {galaxyOpen && (
        <GalaxyJumpModal
          activeSystemId={telemetry.activeSystemId}
          visitedIds={save.visitedBodyIds}
          visitedSystemIds={save.visitedSystemIds}
          jumpRangeLy={jumpRangeLy}
          activeShipId={save.activeShipId}
          activeShipName={activeShip.name}
          upgrades={save.upgrades}
          fuel={save.fuel}
          maxFuel={maxFuel}
          onSelectSystem={handleSwitchStarSystem}
          onOrientConstellation={handleOrientConstellation}
          onGoToSpaceCity={() => {
            setGalaxyOpen(false);
            setHangarOpen(true);
          }}
          onClose={() => setGalaxyOpen(false)}
        />
      )}

      {/* Playable Mission Control & Progression */}
      {missionsOpen && (
        <MissionControl
          save={save}
          onClose={() => setMissionsOpen(false)}
          onSetActiveMission={setActiveMission}
          onClaimReward={claimMissionReward}
          onLaunchToDestination={handleLaunchMissionDestination}
        />
      )}

      {/* Scientific Discovery Journal, Specimen Research Lab & World Comparison */}
      {labOpen && (
        <DiscoveryLab
          save={save}
          cargoCapacity={cargoCapacity}
          onClose={() => setLabOpen(false)}
          onAnalyzeSample={analyzeSample}
        />
      )}

      {/* Aethelgard Space City Shipyard, Ship Parts, Custom GLB EVA Character & Settings */}
      {hangarOpen && (
        <ShipHangar
          save={save}
          maxFuel={maxFuel}
          cargoCapacity={cargoCapacity}
          jumpRangeLy={jumpRangeLy}
          nearEarth={telemetry.orbitPlanetId === 'earth' || telemetry.nearbyPlanetId === 'earth'}
          dockedAtSpaceCity={telemetry.spaceCity.docked}
          inSolSystem={telemetry.activeSystemId === 'sol'}
          customCharacter={customCharacter}
          characterBusy={characterBusy}
          characterError={characterError}
          onUploadCharacter={handleUploadCustomCharacter}
          onUpdateCharacterTransform={handleUpdateCharacterTransform}
          onResetDefaultCharacter={handleResetDefaultCharacter}
          onClose={() => setHangarOpen(false)}
          onPurchaseUpgrade={purchaseUpgrade}
          onPurchaseShip={purchaseShip}
          onSelectShip={selectShip}
          onLiveServiceTick={applyLiveServiceTick}
          onServiceSpaceCity={serviceAtSpaceCity}
          onServiceActiveChange={setHangarServicing}
          onFlyToSpaceCity={handleFlyToSpaceCity}
          onUndockSpaceCity={handleUndockSpaceCity}
          onAnalyzeAllSamples={handleAnalyzeAllSamples}
          onDockGateway={handleDockGateway}
          onToggleSurvivalMode={toggleSurvivalMode}
          onResetSave={resetProgress}
        />
      )}

      {/* Docked Inside Space City Quick Resume Bar (when Hangar modal is minimized) */}
      {telemetry.spaceCity.docked && !hangarOpen && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 transition-all duration-200 ${
            dockCollapsed ? 'bottom-16' : 'bottom-36 sm:bottom-32'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              closeAllDrawers();
              setHangarOpen(true);
            }}
            className="min-h-10 px-4 py-2 rounded-lg bg-cyan-400 text-slate-950 font-semibold text-xs sm:text-sm hover:bg-cyan-300 transition-colors flex items-center gap-2 shadow-xl whitespace-nowrap"
          >
            <Building2 className="w-4 h-4 shrink-0" />
            <span>Open Aethelgard City Services &amp; Shipyard</span>
          </button>
          <button
            type="button"
            onClick={handleUndockSpaceCity}
            className="min-h-10 px-3.5 py-2 rounded-lg bg-amber-400 text-slate-950 font-semibold text-xs sm:text-sm hover:bg-amber-300 transition-colors flex items-center gap-1.5 shadow-xl whitespace-nowrap"
          >
            <Rocket className="w-4 h-4 shrink-0" />
            <span>Launch</span>
          </button>
        </div>
      )}

      {/* Nearby Moon or Planet Approach Action (Manual Flight Proximity) */}
      {telemetry.flightMode === 'free' &&
        !telemetry.spaceCity.docked &&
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
                ['G / M / J', 'Galaxy Star Systems / Nav Map / Discovery Lab'],
                ['W / S / A / D', 'Fly spacecraft, walk on surface, or drive rover'],
                ['Shift / Space', 'Warp Boost / Stabilizer brake (or EVA Jump)'],
                ['L / F', 'Land at chosen site / Orbit / Launch back to space'],
                ['1 / 2 / 3', 'Planet Scanner / Sample Collector / Exploration Camera'],
                ['R / V', 'Board or Exit Planetary Rover / 3rd- or 1st-Person EVA'],
                ['C / H', 'Toggle Cockpit camera / Hide bottom dock'],
                ['Mouse Drag', 'Steer shuttle / rotate orbit / look around on surface'],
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
          {/* Row 1: One-Click Warp Destination Strip (Active Star System) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {activeBodies.map((body) => {
              const isCurrent =
                telemetry.orbitPlanetId === body.id || telemetry.autopilotTargetId === body.id;
              const isVisited = telemetry.visitedIds.includes(body.id);
              return (
                <div key={body.id} className="flex items-center gap-1.5 shrink-0">
                  <button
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
                  {body.id === 'earth' && telemetry.activeSystemId === 'sol' && (
                    <button
                      type="button"
                      onClick={handleFlyToSpaceCity}
                      className={`min-h-9 px-3 rounded-lg flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
                        telemetry.spaceCity.docked || telemetry.autopilotTargetId === 'space-city'
                          ? 'bg-cyan-400/22 text-cyan-100 border-cyan-400/80'
                          : 'bg-cyan-400/10 text-cyan-200 border-cyan-400/40 hover:bg-cyan-400/20 hover:text-white'
                      }`}
                      title="Fly to Aethelgard Orbital Metropolis between Earth and Mars (Repairs, Refuel, Upgrades & 4-Tier Shipyard)"
                    >
                      <Building2 className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span>Space City</span>
                    </button>
                  )}
                </div>
              );
            })}
            <span className="w-px h-5 bg-white/15 shrink-0 mx-0.5" aria-hidden="true" />
            {activeSystem.hasHeliosphere ? (
              <>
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
                    closeAllDrawers();
                    setGalaxyOpen(true);
                  }}
                  className="min-h-9 px-3 rounded-lg flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border bg-cyan-400/10 text-cyan-200 border-cyan-400/35 hover:bg-cyan-400/20 hover:text-white"
                  title="Interstellar Warp Jump to Proxima Centauri, TRAPPIST-1, or Kepler-186 (G)"
                >
                  <Globe className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span>Other Star Systems</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleSwitchStarSystem('sol')}
                  className="min-h-9 px-3 rounded-lg flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border bg-amber-400/12 text-amber-200 border-amber-400/40 hover:bg-amber-400/22 hover:text-white"
                  title="Interstellar Warp Jump back to Earth's Sol System"
                >
                  <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Return to Sol</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeAllDrawers();
                    setGalaxyOpen(true);
                  }}
                  className="min-h-9 px-3 rounded-lg flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border bg-purple-500/14 text-purple-200 border-purple-400/40 hover:bg-purple-500/24 hover:text-white"
                  title="Switch to another exoplanet star system (G)"
                >
                  <Globe className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                  <span>Star Systems</span>
                </button>
              </>
            )}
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

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {/* Compact Travel Mode Selector */}
              <div className="hidden lg:flex items-center gap-1 p-0.5 rounded-lg bg-white/[0.04] border border-white/10">
                {(['manual', 'assisted', 'cruise', 'warp'] as TravelMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => engineRef.current?.setTravelMode(mode)}
                    className={`min-h-7 px-2 rounded text-[11px] font-medium capitalize transition-colors whitespace-nowrap ${
                      telemetry.travelMode === mode
                        ? 'bg-cyan-400 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              {telemetry.travelMode === 'cruise' && (
                <div className="hidden xl:flex items-center gap-0.5">
                  {([1, 5, 20, 50] as CruiseCompression[]).map((mult) => (
                    <button
                      key={mult}
                      type="button"
                      onClick={() => engineRef.current?.setCruiseCompression(mult)}
                      className={`min-h-7 px-1.5 rounded text-[10.5px] font-mono-tabular border ${
                        telemetry.cruiseCompression === mult
                          ? 'bg-cyan-400/20 text-cyan-200 border-cyan-400/60'
                          : 'text-slate-400 border-white/10 hover:text-white'
                      }`}
                    >
                      {mult}×
                    </button>
                  ))}
                </div>
              )}

              {/* Active Mission Tracker Snippet */}
              {activeMission && !save.claimedMissionIds.includes(activeMission.id) && (
                <button
                  type="button"
                  onClick={() => {
                    closeAllDrawers();
                    setMissionsOpen(true);
                  }}
                  className="hidden md:flex items-center gap-1.5 text-[11px] font-mono-tabular text-slate-300 hover:text-cyan-200 whitespace-nowrap"
                  title="Open active mission in Mission Control"
                >
                  <Target className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>{activeMission.title}:</span>
                  <span className="text-cyan-300">
                    {activeMission.objectives.filter((o) => evaluateObjectiveProgress(o, save).complete).length}/
                    {activeMission.objectives.length}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Persistent Corner Ship Structural Integrity & Red Impact/Combat Alert Display */}
      <ShipIntegrityHud
        shipId={save.activeShipId}
        shipName={activeShip.name}
        hullIntegrity={save.hullIntegrity}
        hullAlert={telemetry.hullAlert}
        dockCollapsed={dockCollapsed}
        isRepairing={hangarServicing}
        leftPanelOccupied={
          telemetry.flightMode === 'orbit' ||
          telemetry.flightMode === 'moon-orbit' ||
          telemetry.flightMode === 'probe-inspect' ||
          telemetry.flightMode === 'surface'
        }
        onRepairClick={() => {
          if (telemetry.spaceCity.docked) {
            closeAllDrawers();
            setHangarOpen(true);
          } else {
            handleFlyToSpaceCity();
          }
        }}
      />

      {/* Bottom-Right Live Space Hub Minimap */}
      {!navMapOpen && (
        <SpaceHubMinimap
          getMapSnapshot={() => engineRef.current?.getSolarMapSnapshot() ?? null}
          flightMode={telemetry.flightMode}
          heliocentricAU={telemetry.heliocentricAU}
          nearestBodyName={telemetry.nearestBodyName}
          spaceRegion={telemetry.spaceRegion}
          activeTargetName={telemetry.autopilotTargetName}
          dockCollapsed={dockCollapsed}
          onOpenFullMap={() => {
            closeAllDrawers();
            setNavMapOpen(true);
          }}
        />
      )}
    </div>
  );
}
