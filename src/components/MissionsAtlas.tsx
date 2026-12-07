import { useState } from 'react';
import { Eye, EyeOff, Navigation, Radio, Satellite, Sparkles, X } from 'lucide-react';
import {
  DEEP_SPACE_PROBES,
  EARTH_SATELLITE_SHELLS,
  HELIOSPHERE_ZONES,
  SatelliteShellInfo,
} from '../data/spaceMissions';

type AtlasTab = 'earth' | 'probes' | 'heliosphere';

interface MissionsAtlasProps {
  initialTab?: AtlasTab;
  satellitesVisible: boolean;
  heliosphereVisible: boolean;
  highlightedShell: 'leo' | 'meo' | 'geo' | 'l2' | null;
  onClose: () => void;
  onToggleSatellites: () => void;
  onToggleHeliosphere: () => void;
  onSelectShell: (shellId: 'leo' | 'meo' | 'geo' | 'l2' | null) => void;
  onFlyToEarth: () => void;
  onFlyToProbe: (probeId: string) => void;
  onTriggerPulse: () => void;
  onFlyToHeliosphere: () => void;
  onFlyToHeliopause: () => void;
  onFlyToInterstellar: () => void;
}

export function MissionsAtlas({
  initialTab = 'earth',
  satellitesVisible,
  heliosphereVisible,
  highlightedShell,
  onClose,
  onToggleSatellites,
  onToggleHeliosphere,
  onSelectShell,
  onFlyToEarth,
  onFlyToProbe,
  onTriggerPulse,
  onFlyToHeliosphere,
  onFlyToHeliopause,
  onFlyToInterstellar,
}: MissionsAtlasProps) {
  const [tab, setTab] = useState<AtlasTab>(initialTab);
  const activeShell: SatelliteShellInfo =
    EARTH_SATELLITE_SHELLS.find((s) => s.id === highlightedShell) ?? EARTH_SATELLITE_SHELLS[0];

  return (
    <aside
      aria-label="Satellites, Deep Space Probes, and Heliosphere Atlas"
      className="fixed z-30 top-20 right-3 left-3 bottom-20 md:left-auto md:right-6 md:top-20 md:bottom-24 md:w-[440px] rounded-xl bg-[#060b14]/95 border border-white/15 flex flex-col overflow-hidden shadow-2xl"
    >
      {/* Header */}
      <div className="px-5 pt-4 pb-3 border-b border-white/12 flex items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono-tabular text-cyan-300 tracking-wide">
            HUMAN SPACECRAFT · HELIOSPHERE TELEMETRY
          </div>
          <h2 className="mt-0.5 font-display font-bold text-lg tracking-wide text-white">
            SATELLITES &amp; DEEP SPACE
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-w-9 min-h-9 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
          aria-label="Close missions atlas"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tab Strip */}
      <div className="px-4 py-2 border-b border-white/10 flex items-center gap-1.5">
        {(
          [
            ['earth', 'Earth (LEO/MEO/GEO)'],
            ['probes', 'Deep Space'],
            ['heliosphere', 'Heliosphere'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`min-h-8 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              tab === id
                ? 'bg-cyan-400 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/8'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Scrollable Tab Content */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {tab === 'earth' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  onFlyToEarth();
                  onClose();
                }}
                className="min-h-9 px-3 rounded-lg bg-cyan-400 text-slate-950 font-semibold text-xs hover:bg-cyan-300 transition-colors flex items-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Orbit Earth &amp; View Shells</span>
              </button>
              <button
                type="button"
                onClick={onToggleSatellites}
                className="min-h-9 px-3 rounded-lg border border-white/15 text-xs text-slate-200 hover:bg-white/10 flex items-center gap-1.5"
              >
                {satellitesVisible ? <Eye className="w-3.5 h-3.5 text-cyan-400" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
                <span>{satellitesVisible ? '3D Sats On' : '3D Sats Off'}</span>
              </button>
            </div>

            {/* Orbital Band Selector */}
            <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Earth satellite orbital shells">
              {EARTH_SATELLITE_SHELLS.map((shell) => {
                const selected = activeShell.id === shell.id;
                return (
                  <button
                    key={shell.id}
                    type="button"
                    onClick={() => onSelectShell(shell.id)}
                    className={`min-h-9 rounded border text-xs font-mono-tabular font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                      selected
                        ? 'bg-white/14 text-white border-cyan-400/80'
                        : 'bg-white/[0.03] text-slate-300 border-white/12 hover:border-white/30'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: shell.color }}
                    />
                    <span>{shell.code}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Shell Dossier */}
            <div className="pt-3 border-t border-white/12 space-y-3">
              <div>
                <div className="text-[11px] font-mono-tabular" style={{ color: activeShell.color }}>
                  {activeShell.code} · {activeShell.altitudeLabel}
                </div>
                <h3 className="mt-0.5 font-display font-semibold text-base text-white">
                  {activeShell.name}
                </h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-slate-300">
                  {activeShell.summary}
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-3 py-2.5 border-y border-white/10 text-xs">
                <div>
                  <dt className="text-slate-400">Orbital Period</dt>
                  <dd className="mt-0.5 font-mono-tabular font-semibold text-white">
                    {activeShell.orbitalPeriod}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Orbital Speed</dt>
                  <dd className="mt-0.5 font-mono-tabular font-semibold text-white">
                    {activeShell.orbitalSpeed}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2.5">
                <div className="text-[11px] font-mono-tabular text-slate-400 uppercase tracking-wider">
                  Notable Human Satellites
                </div>
                {activeShell.notableCraft.map((craft) => (
                  <div
                    key={craft.name}
                    className="pb-2.5 border-b border-white/8 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[13px] font-semibold text-white">{craft.name}</span>
                      <span className="text-[11px] font-mono-tabular text-cyan-300 shrink-0">
                        {craft.altitude}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400 leading-relaxed">{craft.role}</p>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === 'probes' && (
          <>
            <p className="text-[12.5px] leading-relaxed text-slate-300">
              Select any human deep-space mission below to engage warp autopilot and inspect the spacecraft live in 3D space—from the Sun’s corona to Voyager 1 past 1 light-day in interstellar space.
            </p>
            <div className="space-y-2.5">
              {DEEP_SPACE_PROBES.map((probe) => (
                <div
                  key={probe.id}
                  className="p-3.5 rounded-lg bg-white/[0.03] border border-white/10 hover:border-cyan-400/45 transition-colors space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: probe.swatch }}
                        />
                        <span className="font-display font-semibold text-sm text-white">
                          {probe.name}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] font-mono-tabular text-slate-400">
                        {probe.agency} · {probe.launchYear} · {probe.status}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onFlyToProbe(probe.id);
                        onClose();
                      }}
                      className="min-h-8 px-2.5 rounded bg-cyan-400/15 hover:bg-cyan-400 hover:text-slate-950 text-cyan-300 text-xs font-semibold transition-colors flex items-center gap-1 shrink-0"
                    >
                      <Satellite className="w-3 h-3" />
                      <span>Visit</span>
                    </button>
                  </div>
                  <div className="text-[11.5px] font-mono-tabular text-cyan-200">
                    {probe.distanceAU} · {probe.region} · {probe.speedKms}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{probe.summary}</p>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'heliosphere' && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onFlyToHeliopause();
                  onClose();
                }}
                className="min-h-9 px-3 rounded-lg bg-purple-400 text-slate-950 font-semibold text-xs hover:bg-purple-300 transition-colors flex items-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Fly to Heliopause (121 AU)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlyToInterstellar();
                  onClose();
                }}
                className="min-h-9 px-3 rounded-lg bg-cyan-400/18 hover:bg-cyan-400 hover:text-slate-950 text-cyan-200 border border-cyan-400/40 font-semibold text-xs transition-colors flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Cross to Interstellar</span>
              </button>
              <button
                type="button"
                onClick={onTriggerPulse}
                className="min-h-9 px-3 rounded-lg bg-white/10 hover:bg-white/18 text-white font-medium text-xs transition-colors flex items-center gap-1.5"
              >
                <Radio className="w-3.5 h-3.5 text-cyan-300" />
                <span>Emit Pulse Wave</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlyToHeliosphere();
                  onClose();
                }}
                className="min-h-9 px-3 rounded-lg border border-white/15 hover:bg-white/10 text-slate-200 font-medium text-xs transition-colors"
              >
                <span>Overview</span>
              </button>
              <button
                type="button"
                onClick={onToggleHeliosphere}
                className="min-h-9 px-2.5 rounded-lg border border-white/15 text-xs text-slate-300 hover:text-white"
              >
                {heliosphereVisible ? 'Hide Bubble' : 'Show Bubble'}
              </button>
            </div>

            <p className="text-[13px] leading-relaxed text-slate-300">
              Our Sun continuously inflates a giant magnetic cavity—the Heliosphere—sweeping rhythmic supersonic solar wind pulses across every planet before colliding with interstellar space at the Heliopause.
            </p>

            <div className="space-y-3 pt-1">
              {HELIOSPHERE_ZONES.map((zone) => (
                <div key={zone.id} className="pt-3 border-t border-white/10">
                  <div className="flex items-baseline justify-between gap-2 text-[11px] font-mono-tabular">
                    <span style={{ color: zone.color }}>{zone.distanceAU}</span>
                    <span className="text-slate-300">{zone.metric}</span>
                  </div>
                  <h3 className="mt-0.5 font-display font-semibold text-sm text-white">
                    {zone.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-300 leading-relaxed">{zone.summary}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
