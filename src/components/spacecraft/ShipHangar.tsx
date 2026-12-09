import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Building2,
  Check,
  CheckCircle2,
  FlaskConical,
  Fuel,
  Gauge,
  Navigation,
  Rocket,
  RotateCcw,
  Shield,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  getCargoCapacity,
  getMaxFuel,
  getUpgradeCost,
  SHIP_UPGRADES,
  UpgradeId,
} from '../../data/upgrades';
import {
  computeInterstellarJumpRangeLy,
  SHIP_FLEET,
  ShipClassId,
  ShipSpec,
} from '../../data/ships';
import { GameSaveState } from '../../game/persistence/saveStore';
import { CustomCharacterSummary } from '../../game/persistence/characterAssetStore';
import { EvaCharacterUploader } from './EvaCharacterUploader';

export type SpaceCityServiceMode = 'refuel' | 'repair' | 'full';

interface ServiceStage {
  threshold: number;
  code: string;
  label: string;
  metric: string;
}

const SERVICE_DIAGNOSTIC_STAGES: Record<SpaceCityServiceMode, ServiceStage[]> = {
  repair: [
    {
      threshold: 0,
      code: 'DIAG-01',
      label: 'Laser-scanning titanium hull & thermal tiles',
      metric: 'SCANNING SEAMS',
    },
    {
      threshold: 0.26,
      code: 'WELD-02',
      label: 'Deploying robotic plasma-weld gantries',
      metric: 'ARC TEMP 1,420 K',
    },
    {
      threshold: 0.6,
      code: 'SEAL-03',
      label: 'Pressurizing composite armor & bulkheads',
      metric: 'LEAK 0.00 Pa/s',
    },
    {
      threshold: 0.86,
      code: 'CERT-04',
      label: 'Verifying structural load & deflector grid',
      metric: 'INTEGRITY 100%',
    },
  ],
  refuel: [
    {
      threshold: 0,
      code: 'CLMP-01',
      label: 'Locking cryogenic umbilical manifold',
      metric: 'SEAL 4.8 bar',
    },
    {
      threshold: 0.24,
      code: 'FLOW-02',
      label: 'Pumping slush-LH2 & methane propellant',
      metric: '+44.2 kg/s',
    },
    {
      threshold: 0.62,
      code: 'TRIM-03',
      label: 'Balancing primary & deep-space aux tanks',
      metric: 'CORE 20.4 K',
    },
    {
      threshold: 0.88,
      code: 'PURG-04',
      label: 'Purging cryo-lines & retracting fuel arms',
      metric: 'TANKS 100%',
    },
  ],
  full: [
    {
      threshold: 0,
      code: 'LOCK-01',
      label: 'Engaging Bay 01 clamps & laser scan array',
      metric: 'GANTRY LOCKED',
    },
    {
      threshold: 0.25,
      code: 'DUAL-02',
      label: 'Plasma-welding hull while pumping LH2 cryo',
      metric: 'DUAL BUS ACTIVE',
    },
    {
      threshold: 0.58,
      code: 'PRES-03',
      label: 'Sealing bulkheads & equalizing reserve tanks',
      metric: 'PRESSURE NOMINAL',
    },
    {
      threshold: 0.86,
      code: 'FLGT-04',
      label: 'Completing final flight-readiness certification',
      metric: 'ALL SYSTEMS 100%',
    },
  ],
};

interface ActiveServiceSequence {
  mode: SpaceCityServiceMode;
  progress: number;
  durationMs: number;
  startFuel: number;
  targetFuel: number;
  startHull: number;
  targetHull: number;
  completed: boolean;
}

interface ShipHangarProps {
  save: GameSaveState;
  maxFuel: number;
  cargoCapacity: number;
  jumpRangeLy: number;
  nearEarth: boolean;
  dockedAtSpaceCity: boolean;
  inSolSystem: boolean;
  customCharacter: CustomCharacterSummary | null;
  characterBusy: boolean;
  characterError: string | null;
  onUploadCharacter: (file: File) => Promise<void>;
  onUpdateCharacterTransform: (yawOffsetDeg: number, scaleMultiplier: number) => Promise<void>;
  onResetDefaultCharacter: () => Promise<void>;
  onClose: () => void;
  onPurchaseUpgrade: (id: UpgradeId) => void;
  onPurchaseShip: (id: ShipClassId) => void;
  onSelectShip: (id: ShipClassId) => void;
  onLiveServiceTick: (nextFuel: number | null, nextHull: number | null) => void;
  onServiceSpaceCity: (mode: SpaceCityServiceMode, forceComplete?: boolean) => void;
  onServiceActiveChange?: (active: boolean) => void;
  onFlyToSpaceCity: () => void;
  onUndockSpaceCity: () => void;
  onAnalyzeAllSamples: () => void;
  onDockGateway: () => void;
  onToggleSurvivalMode: () => void;
  onResetSave: () => void;
}

type HangarTab = 'shipyard' | 'upgrades' | 'eva';

function ShipSilhouette({ ship }: { ship: ShipSpec }) {
  const stroke = ship.accentHex;
  if (ship.id === 'deep-interceptor') {
    return (
      <svg viewBox="0 0 64 40" className="w-14 h-9 shrink-0" aria-hidden="true">
        <path
          d="M32 3 L40 16 L58 29 L55 34 L38 26 L36 35 L28 35 L26 26 L9 34 L6 29 L24 16 Z"
          fill="rgba(255,255,255,0.06)"
          stroke={stroke}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <line x1="22" y1="22" x2="22" y2="33" stroke={stroke} strokeWidth="2.2" />
        <line x1="42" y1="22" x2="42" y2="33" stroke={stroke} strokeWidth="2.2" />
      </svg>
    );
  }
  if (ship.id === 'science-cruiser') {
    return (
      <svg viewBox="0 0 64 40" className="w-14 h-9 shrink-0" aria-hidden="true">
        <rect
          x="18"
          y="7"
          width="9"
          height="26"
          rx="3"
          fill="rgba(255,255,255,0.06)"
          stroke={stroke}
          strokeWidth="1.6"
        />
        <rect
          x="37"
          y="7"
          width="9"
          height="26"
          rx="3"
          fill="rgba(255,255,255,0.06)"
          stroke={stroke}
          strokeWidth="1.6"
        />
        <rect
          x="25"
          y="13"
          width="14"
          height="14"
          rx="2"
          fill="rgba(255,255,255,0.12)"
          stroke={stroke}
          strokeWidth="1.6"
        />
        <circle cx="32" cy="20" r="4.5" fill="none" stroke="#fbbf24" strokeWidth="1.5" />
      </svg>
    );
  }
  if (ship.id === 'heavy-starliner') {
    return (
      <svg viewBox="0 0 64 40" className="w-14 h-9 shrink-0" aria-hidden="true">
        <ellipse cx="32" cy="20" rx="22" ry="9" fill="none" stroke={stroke} strokeWidth="1.5" />
        <ellipse cx="32" cy="20" rx="15" ry="6" fill="none" stroke={stroke} strokeWidth="1.2" opacity="0.7" />
        <path
          d="M32 4 L37 14 L37 32 L32 36 L27 32 L27 14 Z"
          fill="rgba(255,255,255,0.12)"
          stroke="#e2e8f0"
          strokeWidth="1.5"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 40" className="w-14 h-9 shrink-0" aria-hidden="true">
      <path
        d="M32 4 L37 16 L54 30 L52 34 L36 31 L32 35 L28 31 L12 34 L10 30 L27 16 Z"
        fill="rgba(255,255,255,0.06)"
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ShipHangar({
  save,
  maxFuel,
  cargoCapacity,
  jumpRangeLy,
  nearEarth,
  dockedAtSpaceCity,
  inSolSystem,
  customCharacter,
  characterBusy,
  characterError,
  onUploadCharacter,
  onUpdateCharacterTransform,
  onResetDefaultCharacter,
  onClose,
  onPurchaseUpgrade,
  onPurchaseShip,
  onSelectShip,
  onLiveServiceTick,
  onServiceSpaceCity,
  onServiceActiveChange,
  onFlyToSpaceCity,
  onUndockSpaceCity,
  onAnalyzeAllSamples,
  onDockGateway,
  onToggleSurvivalMode,
  onResetSave,
}: ShipHangarProps) {
  const [activeTab, setActiveTab] = useState<HangarTab>('shipyard');
  const [activeService, setActiveService] = useState<ActiveServiceSequence | null>(null);
  const serviceRafRef = useRef<number | null>(null);
  const serviceCompleteTimerRef = useRef<number | null>(null);
  const activeServiceModeRef = useRef<SpaceCityServiceMode | null>(null);
  const serviceFinalizedRef = useRef(false);

  const fuelPct = Math.round((save.fuel / Math.max(1, maxFuel)) * 100);
  const hullPct = Math.round(save.hullIntegrity);
  const unanalyzedSamples = save.samples.filter((s) => !s.analyzed);
  const unanalyzedCount = unanalyzedSamples.length;

  const refuelFee = save.credits >= 10 ? 10 : 0;
  const repairFee = save.credits >= 15 ? 15 : 0;
  const fullFee = save.credits >= 20 ? 20 : 0;

  const finalizePendingService = useCallback(() => {
    if (serviceRafRef.current !== null) {
      cancelAnimationFrame(serviceRafRef.current);
      serviceRafRef.current = null;
    }
    if (serviceCompleteTimerRef.current !== null) {
      window.clearTimeout(serviceCompleteTimerRef.current);
      serviceCompleteTimerRef.current = null;
    }
    if (activeServiceModeRef.current && !serviceFinalizedRef.current) {
      const pendingMode = activeServiceModeRef.current;
      serviceFinalizedRef.current = true;
      activeServiceModeRef.current = null;
      onServiceSpaceCity(pendingMode, true);
    }
    onServiceActiveChange?.(false);
  }, [onServiceActiveChange, onServiceSpaceCity]);

  useEffect(() => {
    return () => {
      finalizePendingService();
    };
  }, [finalizePendingService]);

  const startVisualService = useCallback(
    (mode: SpaceCityServiceMode) => {
      if (activeService && !activeService.completed) return;

      const needsFuel = save.fuel < maxFuel - 0.5;
      const needsHull = save.hullIntegrity < 99.5;
      if (
        (mode === 'refuel' && !needsFuel) ||
        (mode === 'repair' && !needsHull) ||
        (mode === 'full' && !needsFuel && !needsHull)
      ) {
        onServiceSpaceCity(mode, false);
        return;
      }

      if (serviceRafRef.current !== null) cancelAnimationFrame(serviceRafRef.current);
      if (serviceCompleteTimerRef.current !== null) {
        window.clearTimeout(serviceCompleteTimerRef.current);
      }

      const startFuel = save.fuel;
      const targetFuel = mode === 'repair' ? save.fuel : maxFuel;
      const startHull = save.hullIntegrity;
      const targetHull = mode === 'refuel' ? save.hullIntegrity : 100;
      const durationMs = mode === 'full' ? 3000 : 2500;

      activeServiceModeRef.current = mode;
      serviceFinalizedRef.current = false;
      onServiceActiveChange?.(true);

      setActiveService({
        mode,
        progress: 0,
        durationMs,
        startFuel,
        targetFuel,
        startHull,
        targetHull,
        completed: false,
      });

      const startedAt = performance.now();
      let lastTickAt = 0;

      const step = (now: number) => {
        const elapsed = now - startedAt;
        const rawT = Math.min(1, elapsed / durationMs);
        // Smooth aerospace servo ramp curve
        const eased = 1 - Math.pow(1 - rawT, 2.05);

        const nextFuel =
          mode === 'repair' ? null : startFuel + (targetFuel - startFuel) * eased;
        const nextHull =
          mode === 'refuel' ? null : startHull + (targetHull - startHull) * eased;

        if (now - lastTickAt >= 36 || rawT >= 1) {
          lastTickAt = now;
          onLiveServiceTick(nextFuel, nextHull);
          setActiveService({
            mode,
            progress: rawT,
            durationMs,
            startFuel,
            targetFuel,
            startHull,
            targetHull,
            completed: rawT >= 1,
          });
        }

        if (rawT < 1) {
          serviceRafRef.current = requestAnimationFrame(step);
        } else {
          serviceRafRef.current = null;
          if (!serviceFinalizedRef.current) {
            serviceFinalizedRef.current = true;
            activeServiceModeRef.current = null;
            onServiceSpaceCity(mode, true);
          }
          serviceCompleteTimerRef.current = window.setTimeout(() => {
            setActiveService(null);
            onServiceActiveChange?.(false);
            serviceCompleteTimerRef.current = null;
          }, 900);
        }
      };

      serviceRafRef.current = requestAnimationFrame(step);
    },
    [
      activeService,
      maxFuel,
      onLiveServiceTick,
      onServiceActiveChange,
      onServiceSpaceCity,
      save.fuel,
      save.hullIntegrity,
    ],
  );

  const handleClose = useCallback(() => {
    finalizePendingService();
    onClose();
  }, [finalizePendingService, onClose]);

  const isServicing = Boolean(activeService && !activeService.completed);
  const activeStages = activeService ? SERVICE_DIAGNOSTIC_STAGES[activeService.mode] : [];
  const activeStageIndex = activeService
    ? activeStages.reduce(
        (acc, stage, idx) => (activeService.progress >= stage.threshold ? idx : acc),
        0,
      )
    : 0;
  const activeProgressPct = activeService ? Math.round(activeService.progress * 100) : 0;
  const remainingSec = activeService
    ? Math.max(0, ((1 - activeService.progress) * activeService.durationMs) / 1000)
    : 0;
  const hullSegments = Math.round(hullPct / 10);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Aethelgard Space City Shipyard and Ship Hangar"
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-black/75"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] overflow-hidden rounded-xl bg-[#060b14] border border-white/15 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-white/12 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div>
            <div className="text-xs font-mono-tabular text-cyan-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{save.credits.toLocaleString()} CR</span>
              <span className="text-white/25">·</span>
              <span>Jump Range {jumpRangeLy.toLocaleString()} ly</span>
              <span className="text-white/25">·</span>
              <span>
                Cargo {unanalyzedCount}/{cargoCapacity}
              </span>
              {dockedAtSpaceCity && (
                <>
                  <span className="text-white/25">·</span>
                  <span className="text-emerald-300 font-semibold">Hangar Bay 01 Locked</span>
                </>
              )}
            </div>
            <h2 className="mt-0.5 font-display font-bold text-xl text-white">
              {dockedAtSpaceCity
                ? 'Aethelgard Orbital Metropolis · Hangar Bay 01'
                : 'Space City Shipyard & Ship Hangar'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#040811] border border-white/10">
              {(
                [
                  ['shipyard', 'Pit Stop & Shipyard'],
                  ['upgrades', 'Ship Parts'],
                  ['eva', 'EVA Suit & Save'],
                ] as [HangarTab, string][]
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setActiveTab(tabKey)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === tabKey
                      ? 'bg-cyan-400 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Close Ship Hangar"
              className="min-w-10 min-h-10 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Hull, Propellant & Space City Docking Status Bar */}
        <div className="px-5 sm:px-6 py-4 border-b border-white/10 bg-[#040811] grid grid-cols-1 md:grid-cols-12 gap-4 items-center shrink-0">
          <div className="md:col-span-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono-tabular">
              <span className="text-slate-300 flex items-center gap-1.5">
                <Fuel className="w-3.5 h-3.5 text-cyan-400" />
                <span>Cryo-Propellant</span>
              </span>
              <span className="text-white font-semibold">
                {Math.round(save.fuel)} / {maxFuel} ({fuelPct}%)
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full transition-[width] duration-75 ${
                  activeService && activeService.mode !== 'repair'
                    ? 'bg-emerald-400'
                    : fuelPct < 25
                      ? 'bg-amber-400'
                      : 'bg-cyan-400'
                }`}
                style={{ width: `${fuelPct}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-400">
              <span className="flex items-center gap-2">
                <span>
                  Hull Integrity:{' '}
                  <strong
                    className={
                      activeService && activeService.mode !== 'refuel'
                        ? 'text-emerald-300'
                        : hullPct < 60
                          ? 'text-amber-300'
                          : 'text-slate-200'
                    }
                  >
                    {hullPct}%
                  </strong>
                </span>
                <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                  {Array.from({ length: 10 }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`w-1.5 h-1.5 rounded-[1px] transition-colors ${
                        idx < hullSegments
                          ? activeService && activeService.mode !== 'refuel'
                            ? 'bg-emerald-400'
                            : hullPct < 60
                              ? 'bg-amber-400'
                              : 'bg-cyan-400'
                          : 'bg-white/12'
                      }`}
                    />
                  ))}
                </span>
              </span>
              <span>City Pit Stops: {save.spaceCityDockCount}</span>
            </div>
          </div>

          <div className="md:col-span-7 flex flex-wrap items-center justify-end gap-2">
            {dockedAtSpaceCity ? (
              <>
                <button
                  type="button"
                  disabled={isServicing}
                  onClick={() => startVisualService('refuel')}
                  className="min-h-9 px-3 rounded-lg bg-cyan-400/15 hover:bg-cyan-400/25 disabled:opacity-50 border border-cyan-400/45 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Fuel className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {activeService?.mode === 'refuel' && !activeService.completed
                      ? `Refilling ${activeProgressPct}%`
                      : `Refill Fuel (${refuelFee} CR)`}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isServicing}
                  onClick={() => startVisualService('repair')}
                  className="min-h-9 px-3 rounded-lg bg-emerald-400/15 hover:bg-emerald-400/25 disabled:opacity-50 border border-emerald-400/45 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Wrench className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {activeService?.mode === 'repair' && !activeService.completed
                      ? `Repairing ${activeProgressPct}%`
                      : `Repair Hull (${repairFee} CR)`}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isServicing}
                  onClick={() => startVisualService('full')}
                  className="min-h-9 px-3.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {activeService?.mode === 'full' && !activeService.completed
                      ? `Servicing ${activeProgressPct}%`
                      : `Full Pit Stop (${fullFee} CR)`}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isServicing}
                  onClick={onUndockSpaceCity}
                  className="min-h-9 px-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Rocket className="w-3.5 h-3.5 shrink-0" />
                  <span>Launch Out of Hangar</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onFlyToSpaceCity}
                  className="min-h-10 px-4 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  <Building2 className="w-4 h-4 shrink-0" />
                  <span>
                    {inSolSystem
                      ? 'Fly to Aethelgard Space City (Earth–Mars)'
                      : 'Return to Sol & Fly to Space City'}
                  </span>
                </button>
                {inSolSystem && (
                  <button
                    type="button"
                    onClick={onDockGateway}
                    className="min-h-10 px-3.5 rounded-lg border border-white/15 bg-white/[0.05] hover:bg-white/12 text-slate-200 font-medium text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Navigation className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                    <span>{nearEarth ? 'Dock Earth Gateway' : 'Earth Gateway'}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Live Visual Repair / Refuel Progress & Diagnostic HUD Overlay */}
        {activeService && (
          <section
            aria-live="polite"
            aria-label="Hangar Bay Live Service Diagnostics"
            className={`px-5 sm:px-6 py-4 border-b shrink-0 transition-colors ${
              activeService.completed
                ? 'bg-[#041b17] border-emerald-400/55'
                : activeService.mode === 'refuel'
                  ? 'bg-[#051424] border-cyan-400/50'
                  : 'bg-[#051819] border-emerald-400/50'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {activeService.completed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                ) : activeService.mode === 'refuel' ? (
                  <Gauge className="w-4 h-4 text-cyan-300 shrink-0" />
                ) : (
                  <Activity className="w-4 h-4 text-emerald-300 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-cyan-300">
                    {activeService.mode === 'repair'
                      ? 'Aethelgard Bay 01 · Automated Hull Repair Gantry'
                      : activeService.mode === 'refuel'
                        ? 'Aethelgard Bay 01 · Cryo-Propellant Umbilical Manifold'
                        : 'Aethelgard Bay 01 · Dual Hull & Cryo Pit Stop Overhaul'}
                  </div>
                  <div className="text-xs sm:text-sm font-display font-semibold text-white truncate">
                    {activeService.completed
                      ? 'Diagnostics Verified — Vessel Systems Restored to 100%'
                      : activeStages[activeStageIndex]?.label}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4 font-mono-tabular text-xs shrink-0">
                {activeService.mode !== 'refuel' && (
                  <div className="text-right">
                    <div className="text-[10px] uppercase text-slate-400">Live Hull</div>
                    <div className="text-emerald-300 font-bold">{hullPct}%</div>
                  </div>
                )}
                {activeService.mode !== 'repair' && (
                  <div className="text-right">
                    <div className="text-[10px] uppercase text-slate-400">Live Fuel</div>
                    <div className="text-cyan-300 font-bold">
                      {Math.round(save.fuel)}/{maxFuel}
                    </div>
                  </div>
                )}
                <div className="text-right min-w-[68px]">
                  <div className="text-[10px] uppercase text-slate-400">
                    {activeService.completed ? 'Status' : `ETA ${remainingSec.toFixed(1)}s`}
                  </div>
                  <div className="text-white font-bold">{activeProgressPct}%</div>
                </div>
              </div>
            </div>

            {/* Animated Progress Bar */}
            <div
              className="mt-3 h-2.5 rounded-full bg-white/10 overflow-hidden border border-white/10 relative"
              role="progressbar"
              aria-valuenow={activeProgressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Ship service progress"
            >
              <div
                className={`h-full transition-[width] duration-75 ${
                  activeService.mode === 'refuel'
                    ? 'bg-gradient-to-r from-cyan-500 via-sky-400 to-emerald-300'
                    : 'bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-300'
                }`}
                style={{ width: `${activeProgressPct}%` }}
              />
            </div>

            {/* 4-Stage Diagnostic HUD Text Overlays */}
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {activeStages.map((stage, idx) => {
                const isDone =
                  activeService.completed ||
                  (idx < activeStageIndex && activeService.progress >= stage.threshold);
                const isCurrent = !activeService.completed && idx === activeStageIndex;
                return (
                  <div
                    key={stage.code}
                    className={`rounded-lg border px-2.5 py-2 font-mono-tabular transition-colors ${
                      isDone
                        ? 'border-emerald-400/40 bg-emerald-400/[0.08] text-emerald-200'
                        : isCurrent
                          ? 'border-cyan-400/65 bg-cyan-400/[0.12] text-white'
                          : 'border-white/8 bg-white/[0.02] text-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] font-semibold">
                      <span>{stage.code}</span>
                      <span>{isDone ? 'OK' : isCurrent ? stage.metric : 'QUEUED'}</span>
                    </div>
                    <div className="mt-0.5 text-[10.5px] leading-snug font-sans truncate">
                      {stage.label}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Scrollable Tab Body */}
        <div className="overflow-y-auto flex-1">
          {/* TAB 1: Pit Stop & 4-Tier Spaceship Dealership */}
          {activeTab === 'shipyard' && (
            <div className="p-5 sm:p-6 space-y-5">
              {/* Science Assay Bay Strip when carrying unanalyzed specimens */}
              {unanalyzedCount > 0 && (
                <div className="rounded-xl border border-emerald-400/35 bg-emerald-400/[0.07] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-emerald-100">
                    <strong className="font-semibold">
                      {unanalyzedCount} unanalyzed {unanalyzedCount === 1 ? 'specimen' : 'specimens'} in cargo hold
                    </strong>{' '}
                    · Process in the Space City assay lab for instant Research Credits toward new starships.
                  </div>
                  <button
                    type="button"
                    onClick={onAnalyzeAllSamples}
                    className="min-h-9 px-3.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                    <span>Analyze All ({unanalyzedCount})</span>
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-base text-white">
                    Aethelgard Orbital Shipyard · 4-Tier Fleet
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Commission higher-tier hulls to dramatically expand interstellar light-year jump range, cryo-fuel tanks, cargo lockers, and deep-space radiation shielding.
                  </p>
                </div>
                <span className="text-[11px] font-mono-tabular text-cyan-300">
                  Owned: {save.ownedShipIds.length}/{SHIP_FLEET.length} Vessels
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {SHIP_FLEET.map((ship) => {
                  const isOwned = save.ownedShipIds.includes(ship.id);
                  const isActive = save.activeShipId === ship.id;
                  const canAfford = save.credits >= ship.costCredits;
                  const projectedRange = computeInterstellarJumpRangeLy(ship.id, save.upgrades);
                  const projectedFuel = getMaxFuel(save.upgrades, ship.id);
                  const projectedCargo = getCargoCapacity(save.upgrades, ship.id);

                  return (
                    <article
                      key={ship.id}
                      className={`rounded-xl border p-4 sm:p-5 flex flex-col gap-3.5 transition-colors ${
                        isActive
                          ? 'bg-[#091526] border-cyan-400/70'
                          : isOwned
                            ? 'bg-[#070f1d] border-emerald-400/35 hover:border-emerald-400/60'
                            : 'bg-[#070d18] border-white/12 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-16 h-12 rounded-lg bg-[#040811] border border-white/10 flex items-center justify-center shrink-0">
                            <ShipSilhouette ship={ship} />
                          </div>
                          <div className="min-w-0">
                            <div
                              className="text-[11px] font-mono-tabular font-semibold truncate"
                              style={{ color: ship.accentHex }}
                            >
                              {ship.classLabel}
                            </div>
                            <h4 className="font-display font-bold text-base text-white truncate">
                              {ship.name}
                            </h4>
                          </div>
                        </div>

                        <div className="text-right shrink-0 font-mono-tabular">
                          {isActive ? (
                            <span className="text-xs font-semibold text-cyan-300">Active</span>
                          ) : isOwned ? (
                            <span className="text-xs font-semibold text-emerald-300">Owned</span>
                          ) : (
                            <span className="text-xs font-semibold text-white">
                              {ship.costCredits.toLocaleString()} CR
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-xs leading-relaxed text-slate-300">{ship.description}</p>

                      {/* Clean unboxed spec readout */}
                      <dl className="grid grid-cols-4 gap-2 pt-2.5 border-t border-white/10 text-[11px] font-mono-tabular">
                        <div>
                          <dt className="text-slate-400">Range</dt>
                          <dd className="text-cyan-300 font-semibold mt-0.5">
                            {projectedRange} ly
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-400">Fuel</dt>
                          <dd className="text-white font-semibold mt-0.5">{projectedFuel}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-400">Cargo</dt>
                          <dd className="text-white font-semibold mt-0.5">{projectedCargo} slots</dd>
                        </div>
                        <div>
                          <dt className="text-slate-400">Warp</dt>
                          <dd className="text-emerald-300 font-semibold mt-0.5">
                            {ship.warpSpeedMultiplier.toFixed(2)}×
                          </dd>
                        </div>
                      </dl>

                      <div className="text-[11px] font-mono-tabular text-slate-400">
                        Shielding +{Math.round(ship.shieldMitigationBonus * 100)}% · Research Yield{' '}
                        {Math.round(ship.creditYieldMultiplier * 100)}%
                      </div>

                      <div className="pt-1 mt-auto">
                        {isActive ? (
                          <div className="w-full min-h-9 px-3 rounded-lg border border-cyan-400/45 bg-cyan-400/12 text-cyan-200 text-xs font-semibold flex items-center justify-center gap-1.5">
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>Currently Piloting</span>
                          </div>
                        ) : isOwned ? (
                          <button
                            type="button"
                            onClick={() => onSelectShip(ship.id)}
                            className="w-full min-h-9 px-3 rounded-lg bg-emerald-400/18 hover:bg-emerald-400/28 border border-emerald-400/45 text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <Rocket className="w-3.5 h-3.5 shrink-0" />
                            <span>Equip {ship.name}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onPurchaseShip(ship.id)}
                            className="w-full min-h-9 px-3 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:bg-white/10 disabled:text-slate-500 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <Rocket className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {canAfford
                                ? `Buy ${ship.name} (${ship.costCredits.toLocaleString()} CR)`
                                : `Need ${ship.costCredits.toLocaleString()} CR`}
                            </span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: Ship Part Upgrades */}
          {activeTab === 'upgrades' && (
            <div className="p-5 sm:p-6 space-y-4">
              <div className="text-xs text-slate-300">
                Upgrading <strong className="text-cyan-300">Alcubierre Warp Coils</strong> immediately expands your interstellar light-year jump range across all owned vessels.
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {SHIP_UPGRADES.map((spec) => {
                  const level = save.upgrades[spec.id] ?? 1;
                  const maxed = level >= spec.maxLevel;
                  const cost = getUpgradeCost(spec, level);
                  const canAfford = save.credits >= cost;

                  return (
                    <article
                      key={spec.id}
                      className="rounded-xl border border-white/10 bg-white/[0.025] p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-mono-tabular text-cyan-300">
                            {spec.category} · Mk.{level} / Mk.{spec.maxLevel}
                          </div>
                          <h3 className="mt-0.5 font-display font-semibold text-base text-white">
                            {spec.name}
                          </h3>
                        </div>
                        <div className="flex items-center gap-1 pt-1">
                          {Array.from({ length: spec.maxLevel }).map((_, i) => (
                            <span
                              key={i}
                              className={`w-4 h-1.5 rounded-sm ${
                                i < level ? 'bg-cyan-400' : 'bg-white/12'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <p className="text-xs leading-relaxed text-slate-300">{spec.description}</p>

                      <div className="pt-2 mt-auto border-t border-white/10 flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-mono-tabular text-slate-300">
                          {spec.effectPerLevel}
                        </span>

                        {maxed ? (
                          <span className="text-xs font-mono-tabular text-emerald-300 font-semibold">
                            Max Level
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onPurchaseUpgrade(spec.id)}
                            className="min-h-9 px-3.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:bg-white/10 disabled:text-slate-500 text-slate-950 font-semibold text-xs whitespace-nowrap"
                          >
                            Upgrade ({cost} CR)
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: EVA Suit & Save Settings */}
          {activeTab === 'eva' && (
            <div className="p-5 sm:p-6 space-y-5">
              <EvaCharacterUploader
                character={customCharacter}
                busy={characterBusy}
                error={characterError}
                onUploadFile={onUploadCharacter}
                onUpdateTransform={onUpdateCharacterTransform}
                onResetDefault={onResetDefaultCharacter}
              />

              <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-display font-semibold text-sm text-white">
                    Simulation &amp; Career Profile
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Saved automatically in browser IndexedDB · {save.visitedSystemIds.length} star systems visited · {save.visitedBodyIds.length} worlds charted.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleSurvivalMode}
                    aria-pressed={save.survivalMode}
                    className={`min-h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                      save.survivalMode
                        ? 'bg-emerald-400/14 border-emerald-400/50 text-emerald-200'
                        : 'bg-white/[0.04] border-white/15 text-slate-300'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>{save.survivalMode ? 'EVA Survival: On' : 'Exploration Safe Mode'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onResetSave}
                    className="min-h-9 px-3 rounded-lg border border-white/12 hover:border-amber-400/50 text-xs text-slate-400 hover:text-amber-200 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Career Save</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
