import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MissionObjective,
  PLAYABLE_MISSIONS,
  PlayableMission,
} from '../../data/missions';
import {
  computeShipPerformance,
  getCargoCapacity,
  getMaxFuel,
  getUpgradeCost,
  SHIP_UPGRADES,
  UpgradeId,
} from '../../data/upgrades';
import {
  computeInterstellarJumpRangeLy,
  getShipSpec,
  ShipClassId,
} from '../../data/ships';
import {
  CapturedPhoto,
  clearGameSave,
  DiscoveryCategory,
  DiscoveryEntry,
  GameSaveState,
  INITIAL_GAME_SAVE,
  loadGameSave,
  persistGameSave,
  SpecimenSample,
} from '../persistence/saveStore';

export interface ToastNotice {
  id: number;
  title: string;
  detail: string;
  tone: 'cyan' | 'amber' | 'emerald' | 'purple';
}

export function evaluateObjectiveProgress(
  obj: MissionObjective,
  save: GameSaveState,
): { current: number; required: number; complete: boolean } {
  let current = 0;
  switch (obj.type) {
    case 'visit-body':
      current = obj.targetBodyId
        ? save.visitedBodyIds.includes(obj.targetBodyId)
          ? 1
          : 0
        : save.visitedBodyIds.length;
      break;
    case 'land-body':
      current = obj.targetBodyId
        ? save.landedBodyIds.includes(obj.targetBodyId)
          ? 1
          : 0
        : save.landedBodyIds.length;
      break;
    case 'scan-body':
      current = obj.targetBodyId
        ? save.discoveries.filter((d) => d.bodyId === obj.targetBodyId).length
        : save.discoveries.length;
      break;
    case 'collect-sample':
      current = obj.targetBodyId
        ? save.samples.filter((s) => s.bodyId === obj.targetBodyId).length
        : save.samples.length;
      break;
    case 'drive-rover':
      current = obj.targetBodyId
        ? save.roverDrivenBodyIds.includes(obj.targetBodyId)
          ? 1
          : 0
        : save.roverDrivenBodyIds.length;
      break;
    case 'capture-photo':
      current = obj.targetBodyId
        ? save.photos.filter((p) => p.bodyId === obj.targetBodyId).length
        : save.photos.length;
      break;
    case 'visit-probe':
      current = save.visitedProbeIds.length;
      break;
    case 'cross-heliopause':
      current = save.heliopauseCrossed ? 1 : 0;
      break;
    case 'dock-station':
      current = save.stationDockCount;
      break;
    case 'analyze-sample':
      current = save.samples.filter((s) => s.analyzed).length;
      break;
  }
  const clamped = Math.min(obj.requiredCount, current);
  return {
    current: clamped,
    required: obj.requiredCount,
    complete: current >= obj.requiredCount,
  };
}

export function isMissionReadyToClaim(mission: PlayableMission, save: GameSaveState): boolean {
  if (save.claimedMissionIds.includes(mission.id)) return false;
  return mission.objectives.every((obj) => evaluateObjectiveProgress(obj, save).complete);
}

export function useGameProgress() {
  const [save, setSave] = useState<GameSaveState>(INITIAL_GAME_SAVE);
  const [loaded, setLoaded] = useState(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const toastSeqRef = useRef(1);
  const saveTimerRef = useRef<number | null>(null);

  const pushToast = useCallback(
    (title: string, detail: string, tone: ToastNotice['tone'] = 'cyan') => {
      const id = toastSeqRef.current++;
      setToasts((prev) => [...prev.slice(-2), { id, title, detail, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4600);
    },
    [],
  );

  // Hydrate from IndexedDB on mount
  useEffect(() => {
    let active = true;
    loadGameSave().then((restored) => {
      if (!active) return;
      setSave(restored);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Debounced auto-save to IndexedDB
  useEffect(() => {
    if (!loaded) return;
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      persistGameSave(save);
    }, 350);
    return () => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    };
  }, [save, loaded]);

  const activeShip = useMemo(() => getShipSpec(save.activeShipId), [save.activeShipId]);
  const performance = useMemo(
    () => computeShipPerformance(save.upgrades, save.activeShipId),
    [save.upgrades, save.activeShipId],
  );
  const maxFuel = useMemo(
    () => getMaxFuel(save.upgrades, save.activeShipId),
    [save.upgrades, save.activeShipId],
  );
  const cargoCapacity = useMemo(
    () => getCargoCapacity(save.upgrades, save.activeShipId),
    [save.upgrades, save.activeShipId],
  );
  const jumpRangeLy = useMemo(
    () => computeInterstellarJumpRangeLy(save.activeShipId, save.upgrades),
    [save.activeShipId, save.upgrades],
  );

  const recordSystemVisited = useCallback(
    (systemId: string, systemName?: string) => {
      setSave((prev) => {
        if (prev.visitedSystemIds.includes(systemId)) return prev;
        const mult = computeShipPerformance(prev.upgrades, prev.activeShipId).creditMultiplier;
        const creditBonus = Math.round(90 * mult);
        if (systemName) {
          pushToast(
            `First Arrival: ${systemName}`,
            `+85 Interstellar XP · +${creditBonus} Research Credits`,
            'purple',
          );
        }
        return {
          ...prev,
          xp: prev.xp + 85,
          credits: prev.credits + creditBonus,
          visitedSystemIds: [...prev.visitedSystemIds, systemId],
        };
      });
    },
    [pushToast],
  );

  const recordBodyVisited = useCallback((bodyId: string, bodyName?: string) => {
    setSave((prev) => {
      if (prev.visitedBodyIds.includes(bodyId)) return prev;
      if (bodyName) {
        pushToast(`Arrived at ${bodyName}`, '+40 Exploration XP · Logged in Journal', 'cyan');
      }
      return {
        ...prev,
        xp: prev.xp + 40,
        credits: prev.credits + 25,
        visitedBodyIds: [...prev.visitedBodyIds, bodyId],
      };
    });
  }, [pushToast]);

  const recordBodyLanded = useCallback((bodyId: string, bodyName: string) => {
    setSave((prev) => {
      if (prev.landedBodyIds.includes(bodyId)) return prev;
      pushToast(`Touchdown: ${bodyName}`, '+65 XP · Deploy scanner or board the rover', 'emerald');
      return {
        ...prev,
        xp: prev.xp + 65,
        credits: prev.credits + 45,
        visitedBodyIds: prev.visitedBodyIds.includes(bodyId)
          ? prev.visitedBodyIds
          : [...prev.visitedBodyIds, bodyId],
        landedBodyIds: [...prev.landedBodyIds, bodyId],
      };
    });
  }, [pushToast]);

  const recordProbeVisited = useCallback((probeId: string, probeName: string) => {
    setSave((prev) => {
      if (prev.visitedProbeIds.includes(probeId)) return prev;
      pushToast(`Intercepted ${probeName}`, '+75 XP · Deep-space telemetry recorded', 'purple');
      return {
        ...prev,
        xp: prev.xp + 75,
        credits: prev.credits + 50,
        visitedProbeIds: [...prev.visitedProbeIds, probeId],
      };
    });
  }, [pushToast]);

  const recordHeliopauseCrossed = useCallback(() => {
    setSave((prev) => {
      if (prev.heliopauseCrossed) return prev;
      pushToast('Heliopause Crossed (121 AU)', '+150 XP · Entered Interstellar Medium', 'purple');
      return {
        ...prev,
        xp: prev.xp + 150,
        credits: prev.credits + 100,
        heliopauseCrossed: true,
      };
    });
  }, [pushToast]);

  const recordRoverDriven = useCallback((bodyId: string, bodyName: string) => {
    setSave((prev) => {
      if (prev.roverDrivenBodyIds.includes(bodyId)) return prev;
      pushToast(`${bodyName} Rover Deployed`, '+35 XP · High-speed surface traverse active', 'cyan');
      return {
        ...prev,
        xp: prev.xp + 35,
        roverDrivenBodyIds: [...prev.roverDrivenBodyIds, bodyId],
      };
    });
  }, [pushToast]);

  const recordDiscovery = useCallback(
    (input: {
      id: string;
      bodyId: string;
      bodyName: string;
      title: string;
      category: DiscoveryCategory;
      classification: string;
      summary: string;
    }): boolean => {
      let added = false;
      setSave((prev) => {
        if (prev.discoveries.some((d) => d.id === input.id)) return prev;
        added = true;
        const mult = computeShipPerformance(prev.upgrades, prev.activeShipId).creditMultiplier;
        const xpAwarded = 55;
        const creditsAwarded = Math.round(45 * mult);
        const entry: DiscoveryEntry = {
          ...input,
          xpAwarded,
          creditsAwarded,
          timestamp: Date.now(),
        };
        pushToast(
          `Scanned: ${input.title}`,
          `${input.classification} · +${xpAwarded} XP · +${creditsAwarded} CR`,
          'emerald',
        );
        return {
          ...prev,
          xp: prev.xp + xpAwarded,
          credits: prev.credits + creditsAwarded,
          discoveries: [entry, ...prev.discoveries],
        };
      });
      return added;
    },
    [pushToast],
  );

  const collectSample = useCallback(
    (input: {
      id: string;
      bodyId: string;
      bodyName: string;
      name: string;
      category: DiscoveryCategory;
      composition: string;
      massKg: number;
      analysisReport: string;
    }): { ok: boolean; reason?: string } => {
      let result: { ok: boolean; reason?: string } = { ok: false };
      setSave((prev) => {
        if (prev.samples.some((s) => s.id === input.id)) {
          result = { ok: false, reason: 'Already collected' };
          return prev;
        }
        const cap = getCargoCapacity(prev.upgrades, prev.activeShipId);
        const unanalyzedCount = prev.samples.filter((s) => !s.analyzed).length;
        if (unanalyzedCount >= cap) {
          result = { ok: false, reason: 'Cargo bay full — analyze samples in Research Lab or upgrade Cargo Bay' };
          pushToast('Cargo Bay Full', 'Analyze specimens in the Research Lab or upgrade Cargo Bay.', 'amber');
          return prev;
        }
        const mult = computeShipPerformance(prev.upgrades, prev.activeShipId).creditMultiplier;
        const sample: SpecimenSample = {
          ...input,
          valueCredits: Math.round(75 * mult),
          valueXP: 60,
          analyzed: false,
          collectedAt: Date.now(),
        };
        result = { ok: true };
        pushToast(
          `Specimen Collected: ${input.name}`,
          `${input.massKg.toFixed(1)} kg stored · Analyze in Research Lab`,
          'cyan',
        );
        return {
          ...prev,
          xp: prev.xp + 25,
          samples: [sample, ...prev.samples],
        };
      });
      return result;
    },
    [pushToast],
  );

  const analyzeSample = useCallback(
    (sampleId: string) => {
      setSave((prev) => {
        const target = prev.samples.find((s) => s.id === sampleId);
        if (!target || target.analyzed) return prev;
        pushToast(
          `Lab Analysis Complete: ${target.name}`,
          `+${target.valueXP} XP · +${target.valueCredits} Research Credits`,
          'emerald',
        );
        return {
          ...prev,
          xp: prev.xp + target.valueXP,
          credits: prev.credits + target.valueCredits,
          samples: prev.samples.map((s) =>
            s.id === sampleId ? { ...s, analyzed: true } : s,
          ),
        };
      });
    },
    [pushToast],
  );

  const addCapturedPhoto = useCallback(
    (bodyId: string, bodyName: string, caption: string, dataUrl: string) => {
      const photo: CapturedPhoto = {
        id: `photo-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        bodyId,
        bodyName,
        caption,
        dataUrl,
        timestamp: Date.now(),
      };
      setSave((prev) => ({
        ...prev,
        xp: prev.xp + 30,
        credits: prev.credits + 20,
        photos: [photo, ...prev.photos].slice(0, 18),
      }));
      pushToast(`Photo Saved: ${bodyName}`, '+30 XP · Stored in Discovery Journal', 'cyan');
    },
    [pushToast],
  );

  const setActiveMission = useCallback((missionId: string) => {
    setSave((prev) => ({ ...prev, activeMissionId: missionId }));
  }, []);

  const claimMissionReward = useCallback(
    (missionId: string) => {
      const mission = PLAYABLE_MISSIONS.find((m) => m.id === missionId);
      if (!mission) return;
      setSave((prev) => {
        if (!isMissionReadyToClaim(mission, prev)) return prev;
        pushToast(
          `Mission Complete: ${mission.title}`,
          `Badge "${mission.badgeTitle}" · +${mission.rewardXP} XP · +${mission.rewardCredits} CR`,
          'emerald',
        );
        const nextUnclaimed = PLAYABLE_MISSIONS.find(
          (m) => m.id !== missionId && !prev.claimedMissionIds.includes(m.id),
        );
        return {
          ...prev,
          xp: prev.xp + mission.rewardXP,
          credits: prev.credits + mission.rewardCredits,
          claimedMissionIds: [...prev.claimedMissionIds, missionId],
          activeMissionId: nextUnclaimed?.id ?? prev.activeMissionId,
        };
      });
    },
    [pushToast],
  );

  const purchaseUpgrade = useCallback(
    (upgradeId: UpgradeId) => {
      const spec = SHIP_UPGRADES.find((u) => u.id === upgradeId);
      if (!spec) return;
      setSave((prev) => {
        const curLevel = prev.upgrades[upgradeId] ?? 1;
        if (curLevel >= spec.maxLevel) return prev;
        const cost = getUpgradeCost(spec, curLevel);
        if (prev.credits < cost) {
          pushToast('Insufficient Research Credits', `Need ${cost} CR for ${spec.name} Mk.${curLevel + 1}`, 'amber');
          return prev;
        }
        const nextUpgrades = { ...prev.upgrades, [upgradeId]: curLevel + 1 };
        const nextMaxFuel = getMaxFuel(nextUpgrades, prev.activeShipId);
        pushToast(
          `Upgraded: ${spec.name} Mk.${curLevel + 1}`,
          spec.effectPerLevel,
          'emerald',
        );
        return {
          ...prev,
          credits: prev.credits - cost,
          upgrades: nextUpgrades,
          fuel: upgradeId === 'fuelTanks' ? nextMaxFuel : prev.fuel,
        };
      });
    },
    [pushToast],
  );

  const purchaseShip = useCallback(
    (shipId: ShipClassId) => {
      const spec = getShipSpec(shipId);
      setSave((prev) => {
        if (prev.ownedShipIds.includes(shipId)) {
          return { ...prev, activeShipId: shipId };
        }
        if (prev.credits < spec.costCredits) {
          pushToast(
            'Insufficient Research Credits',
            `Need ${spec.costCredits.toLocaleString()} CR to commission ${spec.name}.`,
            'amber',
          );
          return prev;
        }
        const nextFuel = getMaxFuel(prev.upgrades, shipId);
        const nextRange = computeInterstellarJumpRangeLy(shipId, prev.upgrades);
        pushToast(
          `Commissioned ${spec.name}`,
          `${spec.classLabel} equipped · Jump Range ${nextRange} ly · Tanks topped off`,
          'emerald',
        );
        return {
          ...prev,
          credits: prev.credits - spec.costCredits,
          ownedShipIds: [...prev.ownedShipIds, shipId],
          activeShipId: shipId,
          fuel: nextFuel,
          hullIntegrity: 100,
        };
      });
    },
    [pushToast],
  );

  const selectShip = useCallback(
    (shipId: ShipClassId) => {
      const spec = getShipSpec(shipId);
      setSave((prev) => {
        if (!prev.ownedShipIds.includes(shipId) || prev.activeShipId === shipId) return prev;
        const nextMaxFuel = getMaxFuel(prev.upgrades, shipId);
        pushToast(`Active Ship: ${spec.name}`, `${spec.classLabel} launched from shipyard bay`, 'cyan');
        return {
          ...prev,
          activeShipId: shipId,
          fuel: Math.min(nextMaxFuel, Math.max(prev.fuel, Math.round(nextMaxFuel * 0.65))),
        };
      });
    },
    [pushToast],
  );

  const applyLiveServiceTick = useCallback(
    (nextFuel: number | null, nextHull: number | null) => {
      setSave((prev) => {
        const fullFuel = getMaxFuel(prev.upgrades, prev.activeShipId);
        const clampedFuel =
          nextFuel === null ? prev.fuel : Math.max(0, Math.min(fullFuel, Math.round(nextFuel * 10) / 10));
        const clampedHull =
          nextHull === null ? prev.hullIntegrity : Math.max(0, Math.min(100, Math.round(nextHull * 10) / 10));
        if (
          Math.abs(clampedFuel - prev.fuel) < 0.05 &&
          Math.abs(clampedHull - prev.hullIntegrity) < 0.05
        ) {
          return prev;
        }
        return {
          ...prev,
          fuel: clampedFuel,
          hullIntegrity: clampedHull,
        };
      });
    },
    [],
  );

  const serviceAtSpaceCity = useCallback(
    (mode: 'refuel' | 'repair' | 'full', forceComplete = false) => {
      setSave((prev) => {
        const fullFuel = getMaxFuel(prev.upgrades, prev.activeShipId);
        const needsFuel = prev.fuel < fullFuel - 0.5;
        const needsRepair = prev.hullIntegrity < 99.5;
        if (!forceComplete) {
          if (mode === 'refuel' && !needsFuel) {
            pushToast('Propellant Full', 'Cryo-propellant tanks are already at 100%.', 'cyan');
            return prev;
          }
          if (mode === 'repair' && !needsRepair) {
            pushToast('Hull Nominal', 'Thermal tiles and frame integrity are already at 100%.', 'cyan');
            return prev;
          }
          if (mode === 'full' && !needsFuel && !needsRepair) {
            pushToast('Systems Nominal', 'Propellant and hull armor are already at 100%.', 'cyan');
            return prev;
          }
        }

        const baseFee = mode === 'full' ? 20 : mode === 'repair' ? 15 : 10;
        // Cheap Space City pit stop: subsidized free if explorer is low on credits
        const fee = prev.credits >= baseFee ? baseFee : 0;

        const nextFuel = mode === 'repair' ? prev.fuel : fullFuel;
        const nextHull = mode === 'refuel' ? prev.hullIntegrity : 100;

        pushToast(
          mode === 'full'
            ? 'Aethelgard Pit Stop Complete'
            : mode === 'refuel'
              ? 'Cryo-Propellant Refilled'
              : 'Hull Armor Restored',
          fee > 0
            ? `Charged ${fee} CR · Fuel ${Math.round(nextFuel)}/${fullFuel} · Hull ${Math.round(nextHull)}%`
            : `Subsidized Explorer Service (0 CR) · Ready for deep-space launch`,
          'emerald',
        );

        return {
          ...prev,
          credits: Math.max(0, prev.credits - fee),
          fuel: nextFuel,
          hullIntegrity: nextHull,
          stationDockCount: prev.stationDockCount + 1,
          spaceCityDockCount: prev.spaceCityDockCount + 1,
          xp: prev.spaceCityDockCount === 0 ? prev.xp + 75 : prev.xp,
        };
      });
    },
    [pushToast],
  );

  const damageHull = useCallback((amount: number) => {
    if (amount <= 0) return;
    setSave((prev) => {
      const next = Math.max(15, prev.hullIntegrity - amount);
      if (Math.abs(next - prev.hullIntegrity) < 0.25) return prev;
      return { ...prev, hullIntegrity: Math.round(next * 10) / 10 };
    });
  }, []);

  const consumeFuel = useCallback((amount: number) => {
    if (amount <= 0) return;
    setSave((prev) => {
      const next = Math.max(0, prev.fuel - amount);
      if (Math.abs(next - prev.fuel) < 0.05) return prev;
      return { ...prev, fuel: next };
    });
  }, []);

  const dockAndServiceShip = useCallback(() => {
    setSave((prev) => {
      const fullFuel = getMaxFuel(prev.upgrades, prev.activeShipId);
      pushToast(
        'Docked at Orbital Station',
        'Propellant tanks topped off · Hull & EMU suit restored to 100%',
        'emerald',
      );
      return {
        ...prev,
        fuel: fullFuel,
        hullIntegrity: 100,
        stationDockCount: prev.stationDockCount + 1,
        xp: prev.stationDockCount === 0 ? prev.xp + 50 : prev.xp,
      };
    });
  }, [pushToast]);

  const toggleSurvivalMode = useCallback(() => {
    setSave((prev) => ({ ...prev, survivalMode: !prev.survivalMode }));
  }, []);

  const resetProgress = useCallback(async () => {
    await clearGameSave();
    setSave({ ...INITIAL_GAME_SAVE, lastSavedAt: Date.now() });
    pushToast('Explorer Profile Reset', 'New career initialized in Earth orbit.', 'amber');
  }, [pushToast]);

  const readyMissionCount = useMemo(
    () => PLAYABLE_MISSIONS.filter((m) => isMissionReadyToClaim(m, save)).length,
    [save],
  );

  return {
    save,
    loaded,
    toasts,
    activeShip,
    performance,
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
  };
}
