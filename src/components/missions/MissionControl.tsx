import { Award, CheckCircle2, Compass, Target, X } from 'lucide-react';
import {
  getExplorerRank,
  PLAYABLE_MISSIONS,
  PlayableMission,
} from '../../data/missions';
import { GameSaveState } from '../../game/persistence/saveStore';
import {
  evaluateObjectiveProgress,
  isMissionReadyToClaim,
} from '../../game/state/useGameProgress';

interface MissionControlProps {
  save: GameSaveState;
  onClose: () => void;
  onSetActiveMission: (missionId: string) => void;
  onClaimReward: (missionId: string) => void;
  onLaunchToDestination: (mission: PlayableMission) => void;
}

export function MissionControl({
  save,
  onClose,
  onSetActiveMission,
  onClaimReward,
  onLaunchToDestination,
}: MissionControlProps) {
  const rank = getExplorerRank(save.xp);
  const completedBadges = PLAYABLE_MISSIONS.filter((m) =>
    save.claimedMissionIds.includes(m.id),
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mission Control"
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-black/75"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-xl bg-[#060b14] border border-white/15 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header & Explorer Rank Summary */}
        <div className="px-6 py-4 border-b border-white/12 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-mono-tabular text-cyan-300">
              Rank {rank.current.level} · {rank.current.title} · {save.xp.toLocaleString()} XP ·{' '}
              {save.credits.toLocaleString()} Credits
            </div>
            <h2 className="mt-0.5 font-display font-bold text-xl text-white">
              Mission Control &amp; Progression
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Mission Control"
            className="min-w-10 min-h-10 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Rank Progress Bar & Earned Badges */}
        <div className="px-6 py-4 border-b border-white/10 bg-[#040811] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex-1 max-w-md space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono-tabular">
              <span className="text-slate-300">
                {rank.next ? `Next Rank: ${rank.next.title}` : 'Maximum Explorer Rank Achieved'}
              </span>
              <span className="text-cyan-300">{rank.progressPct}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-[width] duration-300"
                style={{ width: `${rank.progressPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
            <span className="flex items-center gap-1.5 text-amber-300 font-medium">
              <Award className="w-4 h-4 shrink-0" />
              <span>
                {completedBadges.length}/{PLAYABLE_MISSIONS.length} Badges
              </span>
            </span>
            {completedBadges.length > 0 && (
              <span className="text-slate-400">
                {completedBadges.map((b) => b.badgeTitle).join(' · ')}
              </span>
            )}
          </div>
        </div>

        {/* Mission List */}
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {PLAYABLE_MISSIONS.map((mission) => {
            const isClaimed = save.claimedMissionIds.includes(mission.id);
            const isReady = isMissionReadyToClaim(mission, save);
            const isTracked = save.activeMissionId === mission.id && !isClaimed;

            return (
              <article
                key={mission.id}
                className={`rounded-xl border p-4 flex flex-col gap-3 transition-colors ${
                  isReady
                    ? 'bg-emerald-500/[0.08] border-emerald-400/50'
                    : isTracked
                      ? 'bg-cyan-400/[0.06] border-cyan-400/45'
                      : 'bg-white/[0.025] border-white/10'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11.5px] font-mono-tabular text-slate-400">
                      {mission.category} · +{mission.rewardXP} XP · +{mission.rewardCredits} CR
                    </div>
                    <h3 className="mt-0.5 font-display font-bold text-base text-white">
                      {mission.title}
                    </h3>
                  </div>
                  {isClaimed ? (
                    <span className="text-xs font-mono-tabular text-emerald-300 flex items-center gap-1 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Completed</span>
                    </span>
                  ) : isTracked ? (
                    <span className="text-xs font-mono-tabular text-cyan-300 flex items-center gap-1 shrink-0">
                      <Target className="w-3.5 h-3.5" />
                      <span>Tracked</span>
                    </span>
                  ) : null}
                </div>

                <p className="text-xs leading-relaxed text-slate-300">{mission.briefing}</p>

                {/* Objectives Progress */}
                <ul className="space-y-1.5 pt-2 border-t border-white/10">
                  {mission.objectives.map((obj) => {
                    const prog = evaluateObjectiveProgress(obj, save);
                    return (
                      <li
                        key={obj.id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span
                          className={
                            prog.complete ? 'text-emerald-300 line-through opacity-85' : 'text-slate-200'
                          }
                        >
                          {obj.label}
                        </span>
                        <span className="font-mono-tabular text-slate-400 shrink-0">
                          {prog.current}/{prog.required}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                {/* Actions */}
                <div className="pt-2 mt-auto flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono-tabular text-amber-300/90">
                    Badge: {mission.badgeTitle}
                  </span>

                  <div className="flex items-center gap-2">
                    {isReady ? (
                      <button
                        type="button"
                        onClick={() => onClaimReward(mission.id)}
                        className="min-h-9 px-3.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-semibold text-xs whitespace-nowrap"
                      >
                        Claim Reward
                      </button>
                    ) : !isClaimed ? (
                      <>
                        {!isTracked && (
                          <button
                            type="button"
                            onClick={() => onSetActiveMission(mission.id)}
                            className="min-h-9 px-3 rounded-lg border border-white/15 hover:bg-white/10 text-xs font-medium text-slate-200 whitespace-nowrap"
                          >
                            Track
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onSetActiveMission(mission.id);
                            onLaunchToDestination(mission);
                            onClose();
                          }}
                          className="min-h-9 px-3 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Compass className="w-3.5 h-3.5" />
                          <span>Set Course</span>
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
