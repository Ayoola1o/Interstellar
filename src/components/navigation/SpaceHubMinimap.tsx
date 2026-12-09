import { useEffect, useState } from 'react';
import { Compass, Maximize2, Minimize2 } from 'lucide-react';
import { FlightMode, SolarMapSnapshot } from '../../three/solarScene';
import { DEEP_SPACE_BOUNDARIES, SpaceRegionId } from '../../data/spaceMissions';
import { SOL_SCALE_ANCHORS } from '../../data/solarSystem';
import { getStarSystemById } from '../../data/starSystems';

interface SpaceHubMinimapProps {
  getMapSnapshot: () => SolarMapSnapshot | null;
  flightMode: FlightMode;
  heliocentricAU: number;
  nearestBodyName: string;
  spaceRegion: SpaceRegionId;
  activeTargetName: string | null;
  dockCollapsed: boolean;
  onOpenFullMap: () => void;
}

const REGION_SHORT: Record<SpaceRegionId, string> = {
  'inner-heliosphere': 'HELIOSPHERE',
  heliosheath: 'HELIOSHEATH',
  interstellar: 'INTERSTELLAR',
};

const SVG_SIZE = 160;
const CENTER = SVG_SIZE / 2;
const MAX_R = 68;

function projectLog(x: number, z: number, maxSceneR: number): { cx: number; cy: number } {
  const r = Math.hypot(x, z);
  if (r < 0.01) return { cx: CENTER, cy: CENTER };
  const angle = Math.atan2(z, x);
  const k = 14 / Math.max(240, maxSceneR);
  const norm = Math.min(1, Math.log1p(r * k) / Math.log1p(maxSceneR * k));
  const pxR = norm * MAX_R;
  return {
    cx: CENTER + Math.cos(angle) * pxR,
    cy: CENTER + Math.sin(angle) * pxR,
  };
}

function projectOrbitRadius(orbitRadius: number, maxSceneR: number): number {
  const k = 14 / Math.max(240, maxSceneR);
  const norm = Math.min(1, Math.log1p(orbitRadius * k) / Math.log1p(maxSceneR * k));
  return norm * MAX_R;
}

export function SpaceHubMinimap({
  getMapSnapshot,
  flightMode,
  heliocentricAU,
  nearestBodyName,
  spaceRegion,
  activeTargetName,
  dockCollapsed,
  onOpenFullMap,
}: SpaceHubMinimapProps) {
  const [minimized, setMinimized] = useState(false);
  const [snapshot, setSnapshot] = useState<SolarMapSnapshot | null>(() => getMapSnapshot());

  useEffect(() => {
    const update = () => setSnapshot(getMapSnapshot());
    update();
    const id = window.setInterval(update, 220);
    return () => window.clearInterval(id);
  }, [getMapSnapshot]);

  // Keep cleanly anchored bottom-right with zero overlap against bottom flight dock or surface EVA bar
  const bottomClass =
    flightMode === 'surface'
      ? 'bottom-16 sm:bottom-4'
      : dockCollapsed
        ? 'bottom-12 2xl:bottom-4'
        : 'bottom-[138px] sm:bottom-[134px] 2xl:bottom-4';

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        aria-label="Expand Space Hub Minimap"
        className={`fixed right-3 sm:right-5 ${bottomClass} z-20 px-3 py-2 rounded-xl bg-[#060b14]/92 border border-white/15 hover:border-cyan-400/55 shadow-2xl flex items-center gap-2 text-xs font-mono-tabular text-slate-200 transition-all duration-200`}
      >
        <Compass className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
        <span>HUB · {heliocentricAU.toFixed(1)} AU</span>
      </button>
    );
  }

  const maxSceneR = Math.max(240, snapshot?.maxOrbitRadius ?? DEEP_SPACE_BOUNDARIES.HELIOPAUSE_RADIUS);
  const isSol = !snapshot || snapshot.systemId === 'sol';
  const systemShortLabel = isSol
    ? 'SPACE HUB'
    : getStarSystemById(snapshot.systemId).name.toUpperCase();
  const starSwatch = snapshot?.bodies.find((b) => b.orbitRadius === 0)?.swatch ?? '#fde047';

  const shuttlePt = snapshot
    ? projectLog(snapshot.shuttleX, snapshot.shuttleZ, maxSceneR)
    : { cx: CENTER + 24, cy: CENTER };
  const targetPt =
    snapshot && snapshot.targetX !== null && snapshot.targetZ !== null
      ? projectLog(snapshot.targetX, snapshot.targetZ, maxSceneR)
      : null;

  const headingDeg = snapshot ? (snapshot.shuttleHeadingRad * 180) / Math.PI : 0;
  const heliopauseR = projectOrbitRadius(DEEP_SPACE_BOUNDARIES.HELIOPAUSE_RADIUS, maxSceneR);
  const kuiperMidR = projectOrbitRadius(
    (SOL_SCALE_ANCHORS.KUIPER_INNER + SOL_SCALE_ANCHORS.KUIPER_OUTER) * 0.5,
    maxSceneR,
  );
  const cometPoints = (
    snapshot?.comets ??
    (snapshot?.comet
      ? [{ id: 'halley-1p', name: snapshot.comet.name, x: snapshot.comet.x, z: snapshot.comet.z, solarHeat: 0.7 }]
      : [])
  ).map((c) => ({
    ...c,
    ...projectLog(c.x, c.z, maxSceneR),
  }));

  return (
    <aside
      aria-label="Space Hub Minimap"
      className={`fixed right-3 sm:right-5 ${bottomClass} z-20 w-[184px] sm:w-[196px] rounded-xl bg-[#060b14]/92 border border-white/15 shadow-2xl overflow-hidden transition-[bottom] duration-200`}
    >
      {/* Header */}
      <div className="px-2.5 py-1.5 border-b border-white/10 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <Compass className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="text-[10px] font-mono-tabular uppercase tracking-wider text-cyan-300 truncate">
            {systemShortLabel}
          </span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onOpenFullMap}
            aria-label="Open full Solar System Navigation Map"
            title="Expand Full Navigation Map (M)"
            className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-cyan-300 hover:bg-white/10 transition-colors"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label="Minimize Space Hub Minimap"
            title="Minimize Minimap"
            className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <Minimize2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Heliocentric Radar Plot */}
      <div
        onClick={onOpenFullMap}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenFullMap();
          }
        }}
        title="Click to open full Solar System Map"
        className="relative flex items-center justify-center bg-[#040811] py-1 cursor-pointer group"
      >
        <svg viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`} className="w-[152px] h-[152px] sm:w-[162px] sm:h-[162px]">
          {/* Subtle radar crosshairs */}
          <line x1={CENTER} y1={8} x2={CENTER} y2={SVG_SIZE - 8} stroke="rgba(148,163,184,0.12)" strokeWidth="0.75" />
          <line x1={8} y1={CENTER} x2={SVG_SIZE - 8} y2={CENTER} stroke="rgba(148,163,184,0.12)" strokeWidth="0.75" />

          {/* Heliopause Boundary & Kuiper Belt (Sol System) */}
          {isSol && (
            <>
              <circle
                cx={CENTER}
                cy={CENTER}
                r={heliopauseR}
                fill="none"
                stroke="rgba(168,85,247,0.42)"
                strokeWidth="0.9"
                strokeDasharray="3 2.5"
              />
              <circle
                cx={CENTER}
                cy={CENTER}
                r={kuiperMidR}
                fill="none"
                stroke="rgba(148,163,184,0.16)"
                strokeWidth="3.2"
                strokeDasharray="1.5 2.5"
              />
            </>
          )}

          {/* Planetary Orbit Rings */}
          {snapshot?.bodies.map((body) => {
            if (body.orbitRadius <= 0) return null;
            const r = projectOrbitRadius(body.orbitRadius, maxSceneR);
            return (
              <circle
                key={`orb-${body.id}`}
                cx={CENTER}
                cy={CENTER}
                r={r}
                fill="none"
                stroke="rgba(148,163,184,0.16)"
                strokeWidth="0.7"
              />
            );
          })}

          {/* Course Vector Line to Active Target */}
          {targetPt && (
            <line
              x1={shuttlePt.cx}
              y1={shuttlePt.cy}
              x2={targetPt.cx}
              y2={targetPt.cy}
              stroke="#22d3ee"
              strokeWidth="1.1"
              strokeDasharray="3 2"
              opacity="0.85"
            />
          )}

          {/* Central Host Star */}
          <circle cx={CENTER} cy={CENTER} r="4.8" fill={starSwatch} opacity="0.28" />
          <circle cx={CENTER} cy={CENTER} r="2.6" fill={starSwatch} />

          {/* Live Orbiting Planets */}
          {snapshot?.bodies.map((body) => {
            if (body.orbitRadius <= 0) return null;
            const pt = projectLog(body.x, body.z, maxSceneR);
            const isNearest = nearestBodyName.toLowerCase() === body.name.toLowerCase();
            return (
              <g key={body.id}>
                {isNearest && (
                  <circle
                    cx={pt.cx}
                    cy={pt.cy}
                    r="5.2"
                    fill="none"
                    stroke="rgba(34,211,238,0.65)"
                    strokeWidth="0.9"
                  />
                )}
                <circle
                  cx={pt.cx}
                  cy={pt.cy}
                  r={body.id === 'jupiter' || body.id === 'saturn' ? 2.8 : 2.1}
                  fill={body.swatch}
                />
              </g>
            );
          })}

          {/* Active Halley-Style Comets with anti-solar particle tail glyphs */}
          {cometPoints.map((c) => {
            const tailScale = 0.08 + Math.min(1.2, c.solarHeat) * 0.14;
            return (
              <g key={c.id}>
                <line
                  x1={c.cx}
                  y1={c.cy}
                  x2={c.cx + (c.cx - CENTER) * tailScale}
                  y2={c.cy + (c.cy - CENTER) * tailScale}
                  stroke="#7dd3fc"
                  strokeWidth={1.0 + Math.min(1, c.solarHeat) * 0.5}
                  strokeLinecap="round"
                  opacity={0.45 + Math.min(1, c.solarHeat) * 0.45}
                />
                <circle cx={c.cx} cy={c.cy} r="1.7" fill="#e0f2fe" />
              </g>
            );
          })}

          {/* Active Waypoint Reticle */}
          {targetPt && (
            <circle
              cx={targetPt.cx}
              cy={targetPt.cy}
              r="4.6"
              fill="none"
              stroke="#22d3ee"
              strokeWidth="1.1"
            />
          )}

          {/* Player Space Shuttle Heading Arrow */}
          <g transform={`translate(${shuttlePt.cx}, ${shuttlePt.cy}) rotate(${headingDeg})`}>
            <polygon
              points="0,-5.5 3.6,4.2 0,2.2 -3.6,4.2"
              fill="#22d3ee"
              stroke="#060b14"
              strokeWidth="0.8"
            />
          </g>
        </svg>

        <span className="pointer-events-none absolute top-1.5 right-2 text-[9px] font-mono-tabular text-slate-400 group-hover:text-cyan-300 transition-colors">
          {REGION_SHORT[spaceRegion]}
        </span>
      </div>

      {/* Compact Position Readout Footer */}
      <div className="px-2.5 py-1.5 border-t border-white/10 text-[10.5px] font-mono-tabular flex items-center justify-between gap-2">
        <div className="min-w-0 truncate text-slate-200 font-medium">
          {flightMode === 'surface'
            ? `ON ${nearestBodyName.toUpperCase()}`
            : activeTargetName
              ? `→ ${activeTargetName}`
              : nearestBodyName}
        </div>
        <div className="text-cyan-300 font-semibold shrink-0">{heliocentricAU.toFixed(1)} AU</div>
      </div>
    </aside>
  );
}
