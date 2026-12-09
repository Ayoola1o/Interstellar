import { AlertTriangle, Building2, Crosshair, Lock, Navigation, ShieldCheck } from 'lucide-react';
import { SpaceCityTelemetry } from '../../three/solarScene';

interface DockingCorridorHUDProps {
  spaceCity: SpaceCityTelemetry;
  autopilotToSpaceCity: boolean;
  onAlignCorridor: () => void;
  onCancelAutopilot?: () => void;
}

const METERS_PER_UNIT = 12;
const CORRIDOR_MAX_INTERIOR_UNITS = 94;

function formatDistanceMeters(units: number): string {
  if (!Number.isFinite(units)) return '—';
  const meters = Math.max(0, units * METERS_PER_UNIT);
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  return `${Math.round(meters)} m`;
}

function formatSignedMeters(units: number): string {
  const m = units * METERS_PER_UNIT;
  const rounded = Math.abs(m) < 0.5 ? 0 : Math.round(m);
  return `${rounded > 0 ? '+' : ''}${rounded}m`;
}

function formatSignedVelocity(unitsPerSec: number): string {
  const mps = unitsPerSec * METERS_PER_UNIT;
  if (Math.abs(mps) < 0.05) return '0.0';
  return `${mps > 0 ? '+' : ''}${mps.toFixed(1)}`;
}

export function DockingCorridorHUD({
  spaceCity,
  autopilotToSpaceCity,
  onAlignCorridor,
  onCancelAutopilot,
}: DockingCorridorHUDProps) {
  const alignPct = Math.round(Math.max(0, Math.min(1, spaceCity.alignmentScore)) * 100);
  const inCorridor = spaceCity.inApproachCorridor;
  const closingMps = spaceCity.closingSpeed * METERS_PER_UNIT;
  const speedTooFast = spaceCity.closingSpeed > 68;
  const driftingAway = spaceCity.closingSpeed < -3;

  // Clamp readiness state machine
  const clampState: 'ready' | 'speed-warn' | 'aligning' | 'approach' = spaceCity.clampReady
    ? 'ready'
    : inCorridor && speedTooFast
      ? 'speed-warn'
      : inCorridor
        ? 'aligning'
        : 'approach';

  const accentHex =
    clampState === 'ready'
      ? '#34d399'
      : clampState === 'speed-warn'
        ? '#fbbf24'
        : '#38bdf8';

  // Map lateral offset (-18..+18 units) into SVG boresight (-76..+76 px around center 120,120)
  const clampPx = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));
  const shipDotX = 120 + clampPx((spaceCity.lateralOffsetX / 17) * 74, 78);
  const shipDotY = 120 - clampPx((spaceCity.lateralOffsetY / 17) * 74, 78);

  // Map real-time lateral drift velocity into vector arrow (px) from shipDot
  const driftVecMag = Math.hypot(spaceCity.driftVelX, spaceCity.driftVelY);
  const driftArrowScale = 4.2;
  const driftDxRaw = spaceCity.driftVelX * driftArrowScale;
  const driftDyRaw = -spaceCity.driftVelY * driftArrowScale; // SVG +Y is down
  const driftArrowLen = Math.hypot(driftDxRaw, driftDyRaw);
  const clampedArrowLen = Math.min(44, driftArrowLen);
  const driftNormX = driftArrowLen > 0.01 ? driftDxRaw / driftArrowLen : 0;
  const driftNormY = driftArrowLen > 0.01 ? driftDyRaw / driftArrowLen : 0;
  const arrowEndX = shipDotX + driftNormX * clampedArrowLen;
  const arrowEndY = shipDotY + driftNormY * clampedArrowLen;

  // Compute arrowhead wing points
  const showDriftArrow = clampedArrowLen >= 5;
  const headLen = 7;
  const headAngle = Math.atan2(driftNormY, driftNormX);
  const headLeftX = arrowEndX - headLen * Math.cos(headAngle - 0.5);
  const headLeftY = arrowEndY - headLen * Math.sin(headAngle - 0.5);
  const headRightX = arrowEndX - headLen * Math.cos(headAngle + 0.5);
  const headRightY = arrowEndY - headLen * Math.sin(headAngle + 0.5);

  // Corridor range progress (0% at 94u exterior -> 100% at 0u interior clamp)
  const interiorProgressPct = Math.round(
    Math.max(
      0,
      Math.min(1, 1 - spaceCity.distanceToInteriorUnits / CORRIDOR_MAX_INTERIOR_UNITS),
    ) * 100,
  );
  const gateMeters = Math.max(0, Math.round(spaceCity.distanceToEntranceUnits * METERS_PER_UNIT));

  return (
    <>
      {/* Center-Viewport Target-Alignment Boresight & Real-Time Drift Vector Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[16] flex items-center justify-center"
      >
        <svg
          viewBox="0 0 240 240"
          className={`w-[220px] h-[220px] sm:w-[260px] sm:h-[260px] transition-opacity duration-200 ${
            inCorridor ? 'opacity-95' : 'opacity-55'
          }`}
        >
          {/* Outer corridor tolerance ring */}
          <circle
            cx="120"
            cy="120"
            r="96"
            fill="none"
            stroke={accentHex}
            strokeOpacity="0.22"
            strokeWidth="1.2"
            strokeDasharray="6 6"
          />

          {/* Inner magnetic docking clamp capture envelope (alignment >= 72%) */}
          <circle
            cx="120"
            cy="120"
            r="34"
            fill="none"
            stroke={accentHex}
            strokeOpacity={clampState === 'ready' ? '0.85' : '0.45'}
            strokeWidth={clampState === 'ready' ? '1.8' : '1.2'}
          />

          {/* Four precision corner alignment brackets */}
          <g stroke={accentHex} strokeWidth="1.8" strokeOpacity={inCorridor ? '0.85' : '0.45'} fill="none">
            <path d="M 38 64 L 38 38 L 64 38" />
            <path d="M 176 38 L 202 38 L 202 64" />
            <path d="M 38 176 L 38 202 L 64 202" />
            <path d="M 176 202 L 202 202 L 202 176" />
          </g>

          {/* Tunnel Centerline Bore-Sight Crosshair (leaves center clear for sightline) */}
          <g stroke={accentHex} strokeOpacity="0.5" strokeWidth="1">
            <line x1="120" y1="74" x2="120" y2="108" />
            <line x1="120" y1="132" x2="120" y2="166" />
            <line x1="74" y1="120" x2="108" y2="120" />
            <line x1="132" y1="120" x2="166" y2="120" />
          </g>

          {/* Dashed alignment error tether from tunnel center to craft offset */}
          {(Math.abs(shipDotX - 120) > 3 || Math.abs(shipDotY - 120) > 3) && (
            <line
              x1="120"
              y1="120"
              x2={shipDotX}
              y2={shipDotY}
              stroke={accentHex}
              strokeOpacity="0.45"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          )}

          {/* Real-Time Lateral Drift Vector Arrow */}
          {showDriftArrow && (
            <g>
              <line
                x1={shipDotX}
                y1={shipDotY}
                x2={arrowEndX}
                y2={arrowEndY}
                stroke={driftVecMag > 4 ? '#fbbf24' : '#67e8f9'}
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d={`M ${headLeftX} ${headLeftY} L ${arrowEndX} ${arrowEndY} L ${headRightX} ${headRightY}`}
                fill="none"
                stroke={driftVecMag > 4 ? '#fbbf24' : '#67e8f9'}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* Craft Position Marker inside Tunnel Cross-Section */}
          <g transform={`translate(${shipDotX}, ${shipDotY})`}>
            <polygon
              points="0,-6 6,0 0,6 -6,0"
              fill={clampState === 'ready' ? 'rgba(52, 211, 153, 0.25)' : 'rgba(56, 189, 248, 0.2)'}
              stroke={accentHex}
              strokeWidth="1.6"
            />
            <circle cx="0" cy="0" r="1.8" fill="#ffffff" />
          </g>

          {/* Subtle SVG HUD labels along top/bottom rim */}
          <text
            x="120"
            y="24"
            textAnchor="middle"
            fill={accentHex}
            fontSize="8.5"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            letterSpacing="1.2"
          >
            {clampState === 'ready'
              ? 'CLAMP LOCK READY'
              : inCorridor
                ? 'BAY 01 CORRIDOR'
                : 'APPROACH VECTOR'}
          </text>
          <text
            x="120"
            y="224"
            textAnchor="middle"
            fill="#cbd5e1"
            fontSize="8.5"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            INT {formatDistanceMeters(spaceCity.distanceToInteriorUnits)} · ALIGN {alignPct}%
          </text>
        </svg>
      </div>

      {/* Persistent Top-Center Docking Corridor Telemetry & Clamp Readiness Strip */}
      <aside
        aria-label="Aethelgard Docking Corridor Telemetry"
        aria-live="polite"
        className={`fixed top-20 sm:top-24 left-1/2 -translate-x-1/2 z-20 w-[min(600px,94vw)] rounded-xl border px-3.5 sm:px-4 py-2.5 shadow-2xl transition-colors ${
          clampState === 'ready'
            ? 'bg-[#041816]/94 border-emerald-400/75'
            : clampState === 'speed-warn'
              ? 'bg-[#1f1406]/94 border-amber-400/75'
              : 'bg-[#05111f]/94 border-cyan-400/60'
        }`}
      >
        {/* Row 1: Header + Explicit Docking-Clamp Readiness Indicator */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <Building2
              className={`w-4 h-4 shrink-0 ${
                clampState === 'ready'
                  ? 'text-emerald-300'
                  : clampState === 'speed-warn'
                    ? 'text-amber-300'
                    : 'text-cyan-300'
              }`}
            />
            <span className="font-display font-bold text-xs sm:text-sm text-white truncate">
              Aethelgard Space City · Hangar Bay 01
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-mono-tabular font-bold tracking-wide uppercase ${
                clampState === 'ready'
                  ? 'text-emerald-300'
                  : clampState === 'speed-warn'
                    ? 'text-amber-300'
                    : 'text-cyan-300'
              }`}
            >
              {clampState === 'ready' ? (
                <>
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Clamp Ready · Fly In</span>
                </>
              ) : clampState === 'speed-warn' ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Reduce Closing Speed</span>
                </>
              ) : clampState === 'aligning' ? (
                <>
                  <Crosshair className="w-3.5 h-3.5 shrink-0" />
                  <span>Align Centerline</span>
                </>
              ) : (
                <>
                  <Navigation className="w-3.5 h-3.5 shrink-0" />
                  <span>Enter Runway Cone</span>
                </>
              )}
            </span>

            {autopilotToSpaceCity && onCancelAutopilot ? (
              <button
                type="button"
                onClick={onCancelAutopilot}
                className="min-h-7 px-2.5 rounded-md bg-white/[0.08] hover:bg-white/15 border border-white/15 text-slate-200 text-[11px] font-semibold whitespace-nowrap transition-colors"
              >
                Manual Control
              </button>
            ) : (
              !autopilotToSpaceCity && (
                <button
                  type="button"
                  onClick={onAlignCorridor}
                  className="min-h-7 px-2.5 rounded-md bg-cyan-400/18 hover:bg-cyan-400/30 border border-cyan-400/50 text-cyan-200 text-[11px] font-semibold whitespace-nowrap transition-colors"
                >
                  Auto-Align
                </button>
              )
            )}
          </div>
        </div>

        {/* Row 2: Distance-to-Interior | Real-Time Drift Vectors | Clamp Readiness Checks */}
        <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 font-mono-tabular text-[11px]">
          {/* Distance to Interior Bay */}
          <div className="sm:pr-2 sm:border-r sm:border-white/10">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400">
              <span>Dist. to Interior</span>
              <span className="text-slate-300">Gate {gateMeters}m</span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-2">
              <span className="text-sm font-bold text-white">
                {formatDistanceMeters(spaceCity.distanceToInteriorUnits)}
              </span>
              <span
                className={`text-[10.5px] font-semibold ${
                  speedTooFast
                    ? 'text-amber-300'
                    : driftingAway
                      ? 'text-slate-400'
                      : 'text-cyan-300'
                }`}
              >
                {closingMps >= 0 ? `+${Math.round(closingMps)}` : Math.round(closingMps)} m/s
              </span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full transition-[width] duration-75 ${
                  clampState === 'ready' ? 'bg-emerald-400' : 'bg-cyan-400'
                }`}
                style={{ width: `${interiorProgressPct}%` }}
              />
            </div>
          </div>

          {/* Real-Time Drift Vectors (Offset + Lateral Velocity) */}
          <div className="sm:pr-2 sm:border-r sm:border-white/10">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400">
              <span>Drift Vector</span>
              <span className={driftVecMag > 4 ? 'text-amber-300' : 'text-emerald-300'}>
                {driftVecMag > 4 ? 'HIGH DRIFT' : 'STABLE'}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between text-slate-200">
              <span className="text-slate-400">Offset</span>
              <span className="font-semibold">
                X {formatSignedMeters(spaceCity.lateralOffsetX)} · Y{' '}
                {formatSignedMeters(spaceCity.lateralOffsetY)}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between text-slate-200">
              <span className="text-slate-400">Drift</span>
              <span className={driftVecMag > 4 ? 'text-amber-300 font-semibold' : 'text-cyan-300'}>
                {formatSignedVelocity(spaceCity.driftVelX)} /{' '}
                {formatSignedVelocity(spaceCity.driftVelY)} m/s
              </span>
            </div>
          </div>

          {/* Docking-Clamp Readiness Indicator */}
          <div>
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400">
              <span>Docking Clamps</span>
              <span className={clampState === 'ready' ? 'text-emerald-300 font-bold' : 'text-slate-300'}>
                {clampState === 'ready' ? 'ARMED' : 'STANDBY'}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between">
              <span className="text-slate-400">Centerline</span>
              <span
                className={`font-bold ${
                  alignPct >= 72 ? 'text-emerald-300' : alignPct >= 45 ? 'text-cyan-300' : 'text-amber-300'
                }`}
              >
                {alignPct}%
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between">
              <span className="text-slate-400">Capture Gate</span>
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  clampState === 'ready'
                    ? 'text-emerald-300'
                    : speedTooFast
                      ? 'text-amber-300'
                      : 'text-slate-300'
                }`}
              >
                {clampState === 'ready' && <ShieldCheck className="w-3 h-3 shrink-0" />}
                <span>
                  {clampState === 'ready'
                    ? 'AUTO-LOCK ON ENTRY'
                    : speedTooFast
                      ? 'DECELERATE'
                      : 'HOLD CENTER'}
                </span>
              </span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
