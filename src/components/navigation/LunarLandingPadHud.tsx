import {
  AlertTriangle,
  ArrowDown,
  CheckCircle2,
  Crosshair,
  FastForward,
  Mountain,
  Sun,
} from 'lucide-react';
import { LunarBaseLandingHudTelemetry } from '../../three/surfaceWorld';

interface LunarLandingPadHudProps {
  hud: LunarBaseLandingHudTelemetry;
  etaSeconds?: number | null;
  gravityPullG?: number | null;
  gLoadFelt?: number | null;
  onInitiatePadDescent?: () => void;
  onSkipDescent?: () => void;
}

const VELOCITY_STYLE: Record<
  LunarBaseLandingHudTelemetry['velocityState'],
  { border: string; badgeBg: string; badgeText: string; barColor: string }
> = {
  nominal: {
    border: 'border-emerald-400/60',
    badgeBg: 'bg-emerald-400/16 border-emerald-400/55',
    badgeText: 'text-emerald-200',
    barColor: 'bg-gradient-to-t from-cyan-400 to-emerald-400',
  },
  caution: {
    border: 'border-amber-400/55',
    badgeBg: 'bg-amber-400/16 border-amber-400/50',
    badgeText: 'text-amber-200',
    barColor: 'bg-amber-400',
  },
  warning: {
    border: 'border-rose-500/70',
    badgeBg: 'bg-rose-500/20 border-rose-500/65',
    badgeText: 'text-rose-200',
    barColor: 'bg-rose-500',
  },
  touchdown: {
    border: 'border-emerald-400/75',
    badgeBg: 'bg-emerald-400/22 border-emerald-400/65',
    badgeText: 'text-emerald-200',
    barColor: 'bg-emerald-400',
  },
};

export function LunarLandingPadHud({
  hud,
  etaSeconds,
  gravityPullG,
  gLoadFelt,
  onInitiatePadDescent,
  onSkipDescent,
}: LunarLandingPadHudProps) {
  if (!hud.active) return null;

  const style = VELOCITY_STYLE[hud.velocityState];
  const isSafeEnvelope = hud.velocityState === 'nominal';
  const isTouchdown = hud.velocityState === 'touchdown';

  const distDisplay =
    hud.distanceMeters >= 1000
      ? `${hud.distanceKm.toFixed(2)} km`
      : `${hud.distanceMeters.toLocaleString()} m`;

  // Clamp normalized shuttle reticle offset within [-1, 1] over a ±85 m lateral window
  const normX = Math.max(-1, Math.min(1, hud.offsetXMeters / 85));
  const normZ = Math.max(-1, Math.min(1, hud.offsetZMeters / 85));
  const pipX = 64 + normX * 42;
  const pipY = 64 + normZ * 42;

  const sinkScaleMax = Math.max(45, hud.safeMaxVelocityMps * 1.6);
  const sinkPct = Math.min(100, (hud.descentVelocityMps / sinkScaleMax) * 100);
  const safeLinePct = Math.min(95, (hud.safeMaxVelocityMps / sinkScaleMax) * 100);

  // Compact top-center beacon bar during orbital approach within 5 km
  if (hud.source === 'orbit-approach') {
    return (
      <aside
        aria-label="Lunar Base 5 km Landing Pad Approach HUD"
        className={`fixed top-16 left-1/2 -translate-x-1/2 z-20 w-[min(92vw,520px)] rounded-xl bg-[#060b14]/94 border transition-colors duration-300 ${style.border} px-4 py-3 shadow-2xl`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Crosshair className="w-4 h-4 text-cyan-300 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10.5px] font-mono-tabular uppercase tracking-wider text-cyan-300">
                5 KM LANDING CORRIDOR · {hud.padId}
              </div>
              <div className="text-xs font-display font-semibold text-white truncate">
                {hud.baseName}
              </div>
            </div>
          </div>

          <div
            className={`px-2 py-0.5 rounded border text-[10.5px] font-mono-tabular font-semibold flex items-center gap-1 whitespace-nowrap transition-colors duration-300 ${style.badgeBg} ${style.badgeText} ${
              isSafeEnvelope ? 'hud-safe-pulse' : ''
            }`}
          >
            {hud.velocityState === 'warning' || hud.velocityState === 'caution' ? (
              <AlertTriangle className="w-3 h-3 shrink-0" />
            ) : (
              <CheckCircle2 className="w-3 h-3 shrink-0" />
            )}
            <span>{hud.velocityLabel}</span>
          </div>
        </div>

        <div className="mt-2.5 grid grid-cols-4 gap-2 text-[11px] font-mono-tabular border-t border-white/10 pt-2.5">
          <div>
            <div className="text-[10px] text-slate-400">RANGE</div>
            <div className="text-white font-semibold">{distDisplay}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">ALT AGL</div>
            <div className="text-white font-semibold">{hud.altitudeMeters.toLocaleString()} m</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">PAD ALIGN</div>
            <div
              className={
                hud.padAligned ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'
              }
            >
              {hud.padAligned ? 'LOCKED' : `±${hud.lateralErrorMeters} m`}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">SINK RATE</div>
            <div className={`font-semibold transition-colors duration-200 ${style.badgeText}`}>
              {hud.descentVelocityMps.toFixed(1)} m/s
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-3">
          <p className="text-[11px] text-slate-300 truncate">{hud.guidanceHint}</p>
          {onInitiatePadDescent && (
            <button
              type="button"
              onClick={onInitiatePadDescent}
              className="min-h-8 px-3 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-[11px] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowDown className="w-3.5 h-3.5" />
              <span>Guided Pad Descent</span>
            </button>
          )}
        </div>
      </aside>
    );
  }

  // Full Guided Descent Landing Pad Alignment & Velocity HUD during powered lunar base landing
  return (
    <div
      aria-label="Lunar Base Landing Pad Guidance HUD"
      className="fixed inset-0 z-20 pointer-events-none flex flex-col items-center justify-between py-16 px-4"
    >
      {/* Top Instrument Strip */}
      <div
        className={`w-[min(94vw,560px)] rounded-xl bg-[#060b14]/92 border transition-colors duration-300 ${style.border} px-4 py-2.5 shadow-2xl pointer-events-auto`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[10.5px] font-mono-tabular uppercase tracking-wider text-cyan-300">
              LUNAR BASE GUIDED DESCENT · {hud.padId}
              {typeof etaSeconds === 'number' && etaSeconds > 0
                ? ` · T-${etaSeconds.toFixed(1)}s`
                : ''}
            </div>
            <div className="text-xs font-display font-semibold text-white">{hud.baseName}</div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className={`px-2.5 py-1 rounded border text-[11px] font-mono-tabular font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all duration-300 ${style.badgeBg} ${style.badgeText} ${
                isSafeEnvelope || isTouchdown ? 'hud-safe-pulse' : ''
              }`}
            >
              {hud.velocityState === 'warning' || hud.velocityState === 'caution' ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{hud.velocityLabel}</span>
            </div>

            {onSkipDescent && hud.source === 'surface-descent' && (
              <button
                type="button"
                onClick={onSkipDescent}
                className="min-h-7 px-2 rounded border border-white/15 bg-white/[0.04] hover:bg-white/12 text-[10.5px] font-mono-tabular text-slate-300 hover:text-white flex items-center gap-1 transition-colors"
                title="Fast-forward to touchdown"
              >
                <FastForward className="w-3 h-3" />
                <span>Land</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-2 pt-2 border-t border-white/10 grid grid-cols-4 sm:grid-cols-5 gap-2 text-[11px] font-mono-tabular">
          <div>
            <div className="text-[10px] text-slate-400">SLANT RANGE</div>
            <div className="text-white font-semibold">{distDisplay}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">ALTITUDE AGL</div>
            <div className="text-white font-semibold">{hud.altitudeMeters.toLocaleString()} m</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">SINK VELOCITY</div>
            <div className={`font-semibold transition-colors duration-200 ${style.badgeText}`}>
              {hud.descentVelocityMps.toFixed(1)} m/s
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">SAFE LIMIT</div>
            <div className="text-slate-200 font-semibold">
              {hud.safeMaxVelocityMps.toFixed(1)} m/s
            </div>
          </div>
          <div className="hidden sm:block">
            <div className="text-[10px] text-slate-400">GRAV / LOAD</div>
            <div className="text-cyan-200 font-semibold">
              {(gravityPullG ?? 0.17).toFixed(2)}G / {(gLoadFelt ?? 0.17).toFixed(2)}G
            </div>
          </div>
        </div>

        {/* Live Lunar Base Descent Hazard Warning Icons (Uneven Terrain & Solar Array Proximity) */}
        {hud.hazards && hud.hazards.length > 0 && !isTouchdown && (
          <div
            role="status"
            aria-label="Lunar landing zone hazards"
            className="mt-2.5 pt-2 border-t border-white/10 flex flex-wrap items-center gap-2"
          >
            {hud.hazards.map((hz) => {
              const isWarn = hz.severity === 'warning';
              const Icon = hz.kind === 'uneven-terrain' ? Mountain : Sun;
              return (
                <div
                  key={hz.id}
                  title={hz.detail}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[10.5px] font-mono-tabular ${
                    isWarn
                      ? 'bg-rose-500/18 border-rose-500/60 text-rose-200'
                      : 'bg-amber-500/15 border-amber-400/55 text-amber-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="font-semibold tracking-wide">{hz.label}</span>
                  <span className="text-white/80">· {hz.clearanceMeters}m</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Transparent-Center Hexagonal Pad Alignment Reticle + Vertical Sink-Rate Gauge */}
      <div className="flex items-center gap-4">
        <div className="relative w-36 h-36 flex items-center justify-center">
          <svg
            viewBox="0 0 128 128"
            className={`w-36 h-36 transition-[filter] duration-300 ${
              isSafeEnvelope || isTouchdown
                ? 'drop-shadow-[0_0_12px_rgba(52,211,153,0.42)]'
                : 'drop-shadow-[0_0_8px_rgba(34,211,238,0.28)]'
            }`}
            aria-hidden="true"
          >
            {/* Outer Hexagonal Pad Perimeter */}
            <polygon
              points="64,10 111,37 111,91 64,118 17,91 17,37"
              fill="rgba(6, 11, 20, 0.28)"
              stroke={hud.padAligned || isSafeEnvelope ? '#34d399' : '#22d3ee'}
              strokeWidth={isSafeEnvelope || isTouchdown ? '2.2' : '1.8'}
              strokeDasharray={isTouchdown ? 'none' : '6 3'}
              className={isSafeEnvelope ? 'hud-safe-ring' : ''}
            />

            {/* Touchdown Confirmation Ripple Ring */}
            {isTouchdown && (
              <circle
                cx="64"
                cy="64"
                r="26"
                fill="none"
                stroke="#34d399"
                strokeWidth="1.8"
                className="hud-touchdown-ripple"
              />
            )}

            {/* Safe Touchdown Inner Ring (smoothly color-shifts when sink rate is inside safe envelope) */}
            <circle
              cx="64"
              cy="64"
              r="18"
              fill={isSafeEnvelope || isTouchdown ? 'rgba(52, 211, 153, 0.12)' : 'none'}
              stroke={
                hud.padAligned || isSafeEnvelope || isTouchdown
                  ? '#34d399'
                  : 'rgba(148, 163, 184, 0.55)'
              }
              strokeWidth={isSafeEnvelope ? '1.8' : '1.4'}
              className={isSafeEnvelope ? 'hud-safe-ring' : ''}
            />

            {/* Axis Crosshairs */}
            <line
              x1="64"
              y1="16"
              x2="64"
              y2="112"
              stroke="rgba(148,163,184,0.32)"
              strokeWidth="1"
            />
            <line
              x1="16"
              y1="64"
              x2="112"
              y2="64"
              stroke="rgba(148,163,184,0.32)"
              strokeWidth="1"
            />

            {/* Guidance Vector from Shuttle to Pad Bullseye */}
            <line
              x1={pipX}
              y1={pipY}
              x2="64"
              y2="64"
              stroke={hud.padAligned || isSafeEnvelope ? '#34d399' : '#fbbf24'}
              strokeWidth="1.5"
              className="transition-all duration-150 ease-out"
            />

            {/* Live Shuttle Alignment Pip */}
            <circle
              cx={pipX}
              cy={pipY}
              r="5.5"
              fill={hud.padAligned || isSafeEnvelope ? '#34d399' : '#f59e0b'}
              stroke="#060b14"
              strokeWidth="1.5"
              className="transition-all duration-150 ease-out"
            />

            {/* Pad Bullseye Dot */}
            <circle cx="64" cy="64" r="2.5" fill={isSafeEnvelope ? '#34d399' : '#22d3ee'} />
          </svg>
        </div>

        {/* Vertical Descent Velocity Meter with Safe-Envelope Shimmer */}
        <div
          className={`rounded-lg bg-[#060b14]/90 border transition-colors duration-300 px-2.5 py-2 flex flex-col items-center gap-1.5 ${
            isSafeEnvelope ? 'border-emerald-400/55 hud-safe-pulse' : 'border-white/14'
          }`}
        >
          <span className="text-[9.5px] font-mono-tabular uppercase tracking-wider text-slate-400">
            SINK m/s
          </span>
          <div className="relative w-3.5 h-24 rounded-sm bg-white/10 overflow-hidden">
            {/* Safe landing green zone shading below safe threshold */}
            <div
              className="absolute left-0 right-0 bottom-0 bg-emerald-400/14 pointer-events-none"
              style={{ height: `${safeLinePct}%` }}
            />
            {/* Safe threshold marker line */}
            <div
              className="absolute left-0 right-0 h-0.5 bg-white/90 z-10 transition-[bottom] duration-150"
              style={{ bottom: `${safeLinePct}%` }}
            />
            <div
              className={`absolute left-0 right-0 bottom-0 transition-[height] duration-150 ease-out overflow-hidden ${style.barColor}`}
              style={{ height: `${sinkPct}%` }}
            >
              {isSafeEnvelope && (
                <div className="absolute inset-0 bg-gradient-to-t from-transparent via-white/45 to-transparent hud-safe-shimmer" />
              )}
            </div>
          </div>
          <span className={`text-[10.5px] font-mono-tabular font-semibold ${style.badgeText}`}>
            {hud.descentVelocityMps.toFixed(1)}
          </span>
        </div>
      </div>

      {/* Bottom Compact Alignment Offset & Soft-Touchdown Guidance Strip */}
      <div
        className={`rounded-lg bg-[#060b14]/90 border transition-colors duration-300 px-4 py-2 text-[11px] font-mono-tabular flex flex-wrap items-center justify-center gap-x-4 gap-y-1 shadow-xl ${
          isSafeEnvelope || isTouchdown ? 'border-emerald-400/50' : 'border-white/14'
        }`}
      >
        <span
          className={`flex items-center gap-1 font-semibold ${
            isSafeEnvelope || isTouchdown
              ? 'text-emerald-300'
              : hud.padAligned
                ? 'text-cyan-300'
                : 'text-amber-200'
          }`}
        >
          {isSafeEnvelope && <ArrowDown className="w-3 h-3 hud-soft-chevron" />}
          <span>
            {isTouchdown
              ? 'SOFT TOUCHDOWN COMPLETE'
              : isSafeEnvelope
                ? 'SOFT LANDING ENVELOPE'
                : hud.padAligned
                  ? 'PAD ALIGNED'
                  : 'ALIGNING TO PAD'}
          </span>
        </span>
        <span className="text-slate-300">
          ΔX {hud.offsetXMeters >= 0 ? '+' : ''}
          {hud.offsetXMeters.toFixed(1)} m
        </span>
        <span className="text-slate-300">
          ΔZ {hud.offsetZMeters >= 0 ? '+' : ''}
          {hud.offsetZMeters.toFixed(1)} m
        </span>
        <span className="text-slate-400 font-sans">{hud.guidanceHint}</span>
      </div>
    </div>
  );
}
