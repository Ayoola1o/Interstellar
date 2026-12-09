import { AlertTriangle, Shield, Wrench } from 'lucide-react';
import { ShipClassId } from '../../data/ships';
import { HullAlertTelemetry } from '../../three/solarScene';

interface ShipIntegrityHudProps {
  shipId: ShipClassId;
  shipName: string;
  hullIntegrity: number;
  hullAlert: HullAlertTelemetry;
  dockCollapsed: boolean;
  /** True when a left-side panel (orbit/moon/probe/surface) is active so the widget tucks to top-right without overlap */
  leftPanelOccupied: boolean;
  /** True while Aethelgard Space City repair gantry is actively restoring hull integrity in real time */
  isRepairing?: boolean;
  onRepairClick: () => void;
}

function ShipWireframeIcon({ shipId, stroke }: { shipId: ShipClassId; stroke: string }) {
  if (shipId === 'deep-interceptor') {
    return (
      <svg viewBox="0 0 48 36" className="w-10 h-8 shrink-0" aria-hidden="true">
        <path
          d="M24 3 L30 14 L44 26 L41 31 L29 24 L27 32 L21 32 L19 24 L7 31 L4 26 L18 14 Z"
          fill="rgba(255,255,255,0.05)"
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (shipId === 'science-cruiser') {
    return (
      <svg viewBox="0 0 48 36" className="w-10 h-8 shrink-0" aria-hidden="true">
        <rect
          x="11"
          y="6"
          width="8"
          height="24"
          rx="2.5"
          fill="rgba(255,255,255,0.05)"
          stroke={stroke}
          strokeWidth="1.5"
        />
        <rect
          x="29"
          y="6"
          width="8"
          height="24"
          rx="2.5"
          fill="rgba(255,255,255,0.05)"
          stroke={stroke}
          strokeWidth="1.5"
        />
        <rect
          x="19"
          y="12"
          width="10"
          height="12"
          rx="1.5"
          fill="rgba(255,255,255,0.1)"
          stroke={stroke}
          strokeWidth="1.5"
        />
      </svg>
    );
  }
  if (shipId === 'heavy-starliner') {
    return (
      <svg viewBox="0 0 48 36" className="w-10 h-8 shrink-0" aria-hidden="true">
        <ellipse cx="24" cy="18" rx="18" ry="8" fill="none" stroke={stroke} strokeWidth="1.4" />
        <path
          d="M24 3 L28 12 L28 29 L24 33 L20 29 L20 12 Z"
          fill="rgba(255,255,255,0.08)"
          stroke={stroke}
          strokeWidth="1.5"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 36" className="w-10 h-8 shrink-0" aria-hidden="true">
      <path
        d="M24 3 L28 14 L42 27 L40 31 L27 28 L24 32 L21 28 L8 31 L6 27 L20 14 Z"
        fill="rgba(255,255,255,0.05)"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ShipIntegrityHud({
  shipId,
  shipName,
  hullIntegrity,
  hullAlert,
  dockCollapsed,
  leftPanelOccupied,
  isRepairing = false,
  onRepairClick,
}: ShipIntegrityHudProps) {
  const hullPct = Math.max(0, Math.min(100, Math.round(hullIntegrity)));
  const damagePct = 100 - hullPct;
  const shieldPct = Math.max(0, Math.min(100, Math.round(hullAlert.shieldPct)));

  const isCriticalHull = hullPct <= 35 && !isRepairing;
  const isModerateDamage = hullPct > 35 && hullPct <= 70 && !isRepairing;
  const isFlashingRed =
    !isRepairing &&
    (hullAlert.alertActive || hullAlert.impactFlashIntensity > 0.08 || isCriticalHull);

  const damageLevelLabel = isRepairing
    ? 'GANTRY REPAIRING'
    : isFlashingRed
      ? hullAlert.alertType === 'combat'
        ? 'COMBAT ALERT'
        : hullAlert.alertType === 'impact'
          ? 'IMPACT ALERT'
          : hullAlert.alertType === 'solar-flare'
            ? 'THERMAL ALERT'
            : hullAlert.alertType === 'radiation'
              ? 'RADIATION ALERT'
              : 'HULL CRITICAL'
      : damagePct === 0
        ? 'NOMINAL'
        : isModerateDamage
          ? `MODERATE DMG (${damagePct}%)`
          : `LIGHT DMG (${damagePct}%)`;

  const wireStroke = isRepairing
    ? '#34d399'
    : isFlashingRed
      ? '#f87171'
      : isModerateDamage
        ? '#fbbf24'
        : '#38bdf8';

  const barActiveClass = isRepairing
    ? 'bg-emerald-400'
    : isFlashingRed
      ? 'bg-red-500'
      : isModerateDamage
        ? 'bg-amber-400'
        : 'bg-cyan-400';

  const statusTextClass = isRepairing
    ? 'text-emerald-300'
    : isFlashingRed
      ? 'text-red-300'
      : isModerateDamage
        ? 'text-amber-300'
        : 'text-emerald-300';

  const positionClass = leftPanelOccupied
    ? 'right-3 sm:right-6 top-[70px]'
    : dockCollapsed
      ? 'left-3 sm:left-5 bottom-12 sm:bottom-5'
      : 'left-3 sm:left-5 bottom-40 sm:bottom-36 xl:bottom-5';

  const filledSegments = Math.round(hullPct / 10);

  return (
    <>
      {/* Transient Red Peripheral Vignette during direct hull impacts or combat strikes */}
      {hullAlert.impactFlashIntensity > 0.04 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[15] transition-opacity duration-100"
          style={{
            opacity: Math.min(1, hullAlert.impactFlashIntensity),
            boxShadow:
              'inset 0 0 95px rgba(239, 68, 68, 0.58), inset 0 0 28px rgba(248, 113, 113, 0.42)',
          }}
        />
      )}

      {/* Persistent Corner Ship Structural Integrity Readout */}
      <section
        aria-label="Ship Structural Integrity"
        aria-live={isFlashingRed ? 'assertive' : 'polite'}
        className={`fixed ${positionClass} ${isRepairing ? 'z-[35]' : 'z-20'} w-[212px] sm:w-[228px] rounded-xl border px-3 py-2.5 shadow-2xl transition-[bottom,top,border-color] duration-200 ${
          isRepairing
            ? 'border-emerald-400/80 bg-[#041816]/96'
            : isFlashingRed
              ? 'hud-integrity-red-flash border-red-500 bg-[#2b090e]/95'
              : isModerateDamage
                ? 'border-amber-400/50 bg-[#060b14]/92'
                : 'border-white/14 bg-[#060b14]/92'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <ShipWireframeIcon shipId={shipId} stroke={wireStroke} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] font-mono-tabular uppercase tracking-wider text-slate-400 truncate">
                Hull Integrity
              </span>
              <span
                className={`font-mono-tabular text-xs font-bold shrink-0 ${
                  isFlashingRed
                    ? 'text-red-200'
                    : isModerateDamage
                      ? 'text-amber-200'
                      : 'text-white'
                }`}
              >
                {hullPct}%
              </span>
            </div>

            <div className={`mt-0.5 flex items-center gap-1 text-[10.5px] font-mono-tabular font-semibold ${statusTextClass}`}>
              {isFlashingRed ? (
                <AlertTriangle className="w-3 h-3 shrink-0 text-red-400" />
              ) : (
                <Shield className="w-3 h-3 shrink-0 text-cyan-400" />
              )}
              <span className="truncate">{damageLevelLabel}</span>
            </div>

            <div className="mt-0.5 text-[10px] text-slate-400 truncate">{shipName}</div>
          </div>
        </div>

        {/* 10-Segment Hull Integrity Bar */}
        <div
          className="mt-2 grid grid-cols-10 gap-0.5"
          role="progressbar"
          aria-valuenow={hullPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Ship hull integrity percentage"
        >
          {Array.from({ length: 10 }).map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-[2px] transition-colors ${
                idx < filledSegments ? barActiveClass : 'bg-white/12'
              }`}
            />
          ))}
        </div>

        {/* Secondary Shield / Thermal Baffle Readout */}
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] font-mono-tabular text-slate-400">
          <span>Shields</span>
          <div className="flex-1 h-1 rounded-full bg-white/10 overflow-hidden">
            <div
              className={`h-full transition-[width] duration-150 ${
                shieldPct < 35 ? 'bg-red-400' : 'bg-sky-400'
              }`}
              style={{ width: `${shieldPct}%` }}
            />
          </div>
          <span className="text-slate-200 w-7 text-right">{shieldPct}%</span>
        </div>

        {/* Active Impact / Combat Alert Detail Line */}
        {isFlashingRed && hullAlert.alertMessage && (
          <div className="mt-1.5 pt-1.5 border-t border-red-400/35 text-[10px] font-mono-tabular text-red-200 leading-snug">
            {hullAlert.alertMessage}
            {hullAlert.lastDamageAmount > 0 && hullAlert.alertType === 'impact' && (
              <span className="text-red-300 font-semibold"> (-{hullAlert.lastDamageAmount}%)</span>
            )}
          </div>
        )}

        {/* Quick Repair Action whenever hull sustains damage */}
        {hullPct < 96 && (
          <button
            type="button"
            onClick={onRepairClick}
            className="mt-2 w-full min-h-7 px-2 rounded-md bg-white/[0.06] hover:bg-cyan-400/20 border border-white/12 hover:border-cyan-400/50 text-[10.5px] font-medium text-cyan-200 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Wrench className="w-3 h-3 shrink-0" />
            <span>Repair at Space City</span>
          </button>
        )}
      </section>
    </>
  );
}
