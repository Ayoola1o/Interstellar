import { useMemo, useState } from 'react';
import { BookOpen, Camera, FlaskConical, Scale, X } from 'lucide-react';
import { SOLAR_BODIES } from '../../data/solarSystem';
import { getWorldEnvironmentProfile } from '../../data/upgrades';
import { DiscoveryCategory, GameSaveState } from '../../game/persistence/saveStore';

interface DiscoveryLabProps {
  save: GameSaveState;
  cargoCapacity: number;
  initialTab?: 'journal' | 'lab' | 'compare';
  onClose: () => void;
  onAnalyzeSample: (sampleId: string) => void;
}

interface ComparableBody {
  id: string;
  name: string;
  group: string;
  swatch: string;
  atmoPct: number;
  biome: string;
}

export function DiscoveryLab({
  save,
  cargoCapacity,
  initialTab = 'journal',
  onClose,
  onAnalyzeSample,
}: DiscoveryLabProps) {
  const [tab, setTab] = useState<'journal' | 'lab' | 'compare'>(initialTab);
  const [categoryFilter, setCategoryFilter] = useState<'All' | DiscoveryCategory>('All');
  const [leftBodyId, setLeftBodyId] = useState<string>('earth');
  const [rightBodyId, setRightBodyId] = useState<string>('mars');

  const comparableBodies: ComparableBody[] = useMemo(() => {
    const list: ComparableBody[] = [];
    for (const p of SOLAR_BODIES) {
      if (p.id === 'sun') continue;
      list.push({
        id: p.id,
        name: p.name,
        group: p.category,
        swatch: p.swatch,
        atmoPct: Math.round(p.atmosphericDensity * 100),
        biome: p.surfaceBiome,
      });
      for (const m of p.moons ?? []) {
        list.push({
          id: m.id,
          name: `${m.name} (${p.name})`,
          group: `Moon of ${p.name}`,
          swatch: p.swatch,
          atmoPct: Math.round((m.atmosphericDensity ?? 0) * 100),
          biome: m.surfaceBiome ?? 'icy',
        });
      }
    }
    return list;
  }, []);

  const leftBody = comparableBodies.find((b) => b.id === leftBodyId) ?? comparableBodies[2];
  const rightBody = comparableBodies.find((b) => b.id === rightBodyId) ?? comparableBodies[3];
  const leftEnv = getWorldEnvironmentProfile(leftBody.id);
  const rightEnv = getWorldEnvironmentProfile(rightBody.id);

  const filteredDiscoveries = useMemo(
    () =>
      categoryFilter === 'All'
        ? save.discoveries
        : save.discoveries.filter((d) => d.category === categoryFilter),
    [save.discoveries, categoryFilter],
  );

  const unanalyzedCount = save.samples.filter((s) => !s.analyzed).length;

  const categories: Array<'All' | DiscoveryCategory> = [
    'All',
    'Geological',
    'Water & Ice',
    'Mineral',
    'Habitability',
    'Historical Mission',
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Discovery Journal and Research Laboratory"
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-black/75"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[88vh] overflow-y-auto rounded-xl bg-[#060b14] border border-white/15 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/12 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-mono-tabular text-cyan-300">
              {save.discoveries.length} Scans · {save.samples.length} Specimens ({unanalyzedCount}/{cargoCapacity} in Cargo) ·{' '}
              {save.photos.length} Photos
            </div>
            <h2 className="mt-0.5 font-display font-bold text-xl text-white">
              Scientific Discovery Journal &amp; Research Lab
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.04] border border-white/10">
              <button
                type="button"
                onClick={() => setTab('journal')}
                className={`min-h-8 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  tab === 'journal' ? 'bg-cyan-400 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Journal</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('lab')}
                className={`min-h-8 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  tab === 'lab' ? 'bg-cyan-400 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Lab &amp; Photos</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('compare')}
                className={`min-h-8 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  tab === 'compare' ? 'bg-cyan-400 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Compare Worlds</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Discovery Lab"
              className="min-w-10 min-h-10 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* TAB 1: Discovery Journal */}
        {tab === 'journal' && (
          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`min-h-8 px-3 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                    categoryFilter === cat
                      ? 'bg-cyan-400/20 text-cyan-200 border-cyan-400/70'
                      : 'bg-white/[0.03] text-slate-400 border-white/10 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {filteredDiscoveries.length === 0 ? (
              <div className="py-12 text-center border border-white/10 rounded-xl bg-white/[0.02]">
                <p className="text-sm font-medium text-slate-200">
                  No planetary scans logged in this category yet.
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Land on the Moon, Mars, Europa, or Titan and use the Planet Scanner [1] near landmarks or glowing outcrops.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredDiscoveries.map((entry) => (
                  <article
                    key={entry.id}
                    className="rounded-xl border border-white/10 bg-white/[0.025] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-cyan-300">
                      <span>
                        {entry.bodyName} · {entry.category}
                      </span>
                      <span className="text-emerald-300">+{entry.xpAwarded} XP</span>
                    </div>
                    <h3 className="font-display font-semibold text-base text-white">
                      {entry.title}
                    </h3>
                    <div className="text-[11.5px] font-mono-tabular text-slate-400">
                      {entry.classification}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">{entry.summary}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Specimen Research Lab & Exploration Photo Gallery */}
        {tab === 'lab' && (
          <div className="p-6 space-y-6">
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-base text-white">
                  Specimen Research Laboratory
                </h3>
                <span className="text-xs font-mono-tabular text-slate-400">
                  Cargo Bay: {unanalyzedCount}/{cargoCapacity} unanalyzed
                </span>
              </div>

              {save.samples.length === 0 ? (
                <div className="py-8 text-center border border-white/10 rounded-xl bg-white/[0.02]">
                  <p className="text-sm text-slate-300">
                    No geological or ice specimens collected yet.
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Approach a planetary outcrop or beacon on EVA and press Collect Sample [2].
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {save.samples.map((sample) => (
                    <div
                      key={sample.id}
                      className="rounded-xl border border-white/10 bg-white/[0.025] p-4 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
                        <span className="text-cyan-300">
                          {sample.bodyName} · {sample.massKg.toFixed(1)} kg
                        </span>
                        <span className={sample.analyzed ? 'text-emerald-300' : 'text-amber-300'}>
                          {sample.analyzed ? 'Analyzed' : 'Pending Lab Assay'}
                        </span>
                      </div>
                      <h4 className="font-display font-semibold text-sm text-white">
                        {sample.name}
                      </h4>
                      <div className="text-xs font-mono-tabular text-slate-400">
                        {sample.composition}
                      </div>
                      {sample.analyzed ? (
                        <p className="text-xs leading-relaxed text-slate-300 pt-1 border-t border-white/10">
                          {sample.analysisReport}
                        </p>
                      ) : (
                        <div className="pt-2 mt-auto flex items-center justify-between gap-2">
                          <span className="text-xs font-mono-tabular text-slate-400">
                            Yield: +{sample.valueXP} XP · +{sample.valueCredits} CR
                          </span>
                          <button
                            type="button"
                            onClick={() => onAnalyzeSample(sample.id)}
                            className="min-h-9 px-3.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs whitespace-nowrap"
                          >
                            Analyze Specimen
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Exploration Camera Gallery */}
            <section className="space-y-3 pt-4 border-t border-white/10">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-base text-white flex items-center gap-2">
                  <Camera className="w-4 h-4 text-cyan-400" />
                  <span>Exploration Camera Archive</span>
                </h3>
                <span className="text-xs font-mono-tabular text-slate-400">
                  Press [3] or Camera Shutter in orbit or on EVA
                </span>
              </div>

              {save.photos.length === 0 ? (
                <div className="py-8 text-center border border-white/10 rounded-xl bg-white/[0.02]">
                  <p className="text-xs text-slate-400">
                    Capture Saturn’s rings, Jupiter’s moons, or Martian landscapes with the Exploration Camera.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                  {save.photos.map((ph) => (
                    <figure
                      key={ph.id}
                      className="rounded-lg overflow-hidden border border-white/12 bg-[#040811]"
                    >
                      <img
                        src={ph.dataUrl}
                        alt={ph.caption}
                        className="w-full aspect-video object-cover"
                      />
                      <figcaption className="p-2.5 text-xs">
                        <div className="font-medium text-white truncate">{ph.bodyName}</div>
                        <div className="text-[11px] text-slate-400 truncate">{ph.caption}</div>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: Interactive Planetary Comparison Tool */}
        {tab === 'compare' && (
          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="compare-left" className="text-xs text-slate-400">
                  World A
                </label>
                <select
                  id="compare-left"
                  value={leftBodyId}
                  onChange={(e) => setLeftBodyId(e.target.value)}
                  className="w-full min-h-10 px-3 rounded-lg bg-[#0b1324] border border-white/15 text-sm text-white"
                >
                  {comparableBodies.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="compare-right" className="text-xs text-slate-400">
                  World B
                </label>
                <select
                  id="compare-right"
                  value={rightBodyId}
                  onChange={(e) => setRightBodyId(e.target.value)}
                  className="w-full min-h-10 px-3 rounded-lg bg-[#0b1324] border border-white/15 text-sm text-white"
                >
                  {comparableBodies.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick Scientific Presets */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400">Quick Comparisons:</span>
              {[
                ['Earth vs Mars', 'earth', 'mars'],
                ['Europa vs Enceladus', 'europa', 'enceladus'],
                ['Venus vs Mercury', 'venus', 'mercury'],
                ['Titan vs Earth', 'titan', 'earth'],
                ['Saturn vs Uranus', 'saturn', 'uranus'],
              ].map(([label, a, b]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setLeftBodyId(a);
                    setRightBodyId(b);
                  }}
                  className="px-2.5 py-1 rounded-md border border-white/12 bg-white/[0.03] hover:border-cyan-400/60 text-slate-200 whitespace-nowrap"
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Side-by-Side Quantitative Metrics */}
            <div className="rounded-xl border border-white/12 divide-y divide-white/10 bg-[#040811]">
              {[
                {
                  metric: 'Diameter',
                  aVal: `${leftEnv.diameterKm.toLocaleString()} km`,
                  bVal: `${rightEnv.diameterKm.toLocaleString()} km`,
                  aPct: Math.min(100, (leftEnv.diameterKm / Math.max(leftEnv.diameterKm, rightEnv.diameterKm, 1)) * 100),
                  bPct: Math.min(100, (rightEnv.diameterKm / Math.max(leftEnv.diameterKm, rightEnv.diameterKm, 1)) * 100),
                },
                {
                  metric: 'Surface Gravity',
                  aVal: `${leftEnv.gravityG} g`,
                  bVal: `${rightEnv.gravityG} g`,
                  aPct: Math.min(100, (leftEnv.gravityG / Math.max(leftEnv.gravityG, rightEnv.gravityG, 0.05)) * 100),
                  bPct: Math.min(100, (rightEnv.gravityG / Math.max(leftEnv.gravityG, rightEnv.gravityG, 0.05)) * 100),
                },
                {
                  metric: 'Atmospheric Density',
                  aVal: `${leftBody.atmoPct}%`,
                  bVal: `${rightBody.atmoPct}%`,
                  aPct: leftBody.atmoPct,
                  bPct: rightBody.atmoPct,
                },
                {
                  metric: 'Habitability Index',
                  aVal: `${leftEnv.habitabilityScore} / 100`,
                  bVal: `${rightEnv.habitabilityScore} / 100`,
                  aPct: leftEnv.habitabilityScore,
                  bPct: rightEnv.habitabilityScore,
                },
                {
                  metric: 'Mean Temp · Radiation',
                  aVal: `${leftEnv.meanTempC} °C · ${leftEnv.radiationLevel}`,
                  bVal: `${rightEnv.meanTempC} °C · ${rightEnv.radiationLevel}`,
                  aPct: Math.max(8, Math.min(100, ((leftEnv.meanTempC + 250) / 750) * 100)),
                  bPct: Math.max(8, Math.min(100, ((rightEnv.meanTempC + 250) / 750) * 100)),
                },
                {
                  metric: 'Heliocentric Distance',
                  aVal: `${leftEnv.orbitAU} AU`,
                  bVal: `${rightEnv.orbitAU} AU`,
                  aPct: Math.min(100, (leftEnv.orbitAU / Math.max(leftEnv.orbitAU, rightEnv.orbitAU, 0.4)) * 100),
                  bPct: Math.min(100, (rightEnv.orbitAU / Math.max(leftEnv.orbitAU, rightEnv.orbitAU, 0.4)) * 100),
                },
              ].map((row) => (
                <div key={row.metric} className="p-4 grid grid-cols-1 md:grid-cols-12 items-center gap-3">
                  <div className="md:col-span-3 text-xs font-medium text-slate-300">
                    {row.metric}
                  </div>
                  <div className="md:col-span-4 space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono-tabular">
                      <span className="text-slate-400 truncate">{leftBody.name}</span>
                      <span className="text-cyan-300 font-semibold">{row.aVal}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-cyan-400" style={{ width: `${Math.round(row.aPct)}%` }} />
                    </div>
                  </div>
                  <div className="md:col-span-5 space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono-tabular">
                      <span className="text-slate-400 truncate">{rightBody.name}</span>
                      <span className="text-amber-300 font-semibold">{row.bVal}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-amber-400" style={{ width: `${Math.round(row.bPct)}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
