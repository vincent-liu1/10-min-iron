import { useCallback, useEffect, useState } from 'react'
import { isBowflexEquipment, snapToBowflexWeight, stepBowflexWeight } from '../data/bowflex'
import { getExercise } from '../data/exercises'
import { DEFAULT_DAY_KINDS, DEFAULT_SCHEDULE, toDateKey } from '../data/schedule'
import type {
  AbsFinisherId,
  AppDataState,
  DayDurationOverride,
  DayKind,
  DayOfWeek,
  ExerciseDefinition,
  ExerciseRepTargetOverride,
  StrengthFormat,
  TrainerTheme,
  WorkoutSession,
} from '../types'
import { evaluateSessionOverload, type ExerciseProgressInsight } from '../utils/overload'
import { clearAppState, loadAppState, saveAppState } from '../utils/storage'

export function useAppState() {
  const [state, setState] = useState<AppDataState>(() => loadAppState())

  useEffect(() => {
    saveAppState(state)
  }, [state])

  const getResolvedExercise = useCallback(
    (exerciseId: string): ExerciseDefinition =>
      getExercise(
        exerciseId,
        state.settings.customExercises,
        state.settings.exerciseRepTargets,
      ),
    [state.settings.customExercises, state.settings.exerciseRepTargets],
  )

  const getDayConfig = useCallback(
    (dayOfWeek: DayOfWeek) => {
      const base = DEFAULT_SCHEDULE[dayOfWeek]
      const customEx = state.settings.customDayExercises[dayOfWeek]
      const kind = state.settings.dayKinds[dayOfWeek] ?? base.kind
      const format = state.settings.dayFormats[dayOfWeek] ?? base.defaultFormat
      const customTitle = state.settings.customDayTitles[dayOfWeek]?.trim()
      return {
        ...base,
        title: customTitle || base.title,
        kind,
        defaultFormat: format,
        exerciseAId: customEx?.exerciseAId ?? base.exerciseAId,
        exerciseBId: customEx?.exerciseBId ?? base.exerciseBId,
      }
    },
    [state.settings],
  )

  const getDayDuration = useCallback(
    (dayOfWeek: DayOfWeek): DayDurationOverride => {
      const saved = state.settings.customDayDurations[dayOfWeek]
      if (saved) return saved
      const base = DEFAULT_SCHEDULE[dayOfWeek]
      const kind = state.settings.dayKinds[dayOfWeek] ?? base.kind
      return {
        durationMinutes: 10,
        includeRampUp: kind === 'core',
      }
    },
    [state.settings.customDayDurations, state.settings.dayKinds],
  )

  const getExerciseWeight = useCallback(
    (exerciseId: string): number | undefined => {
      const def = getExercise(
        exerciseId,
        state.settings.customExercises,
        state.settings.exerciseRepTargets,
      )
      if (!isBowflexEquipment(def.equipment)) return undefined
      const saved = state.settings.exerciseWeights[exerciseId]
      const raw = saved ?? def.defaultWeight ?? 20
      return snapToBowflexWeight(def.equipment, raw)
    },
    [
      state.settings.exerciseWeights,
      state.settings.customExercises,
      state.settings.exerciseRepTargets,
    ],
  )

  const setExerciseWeight = useCallback((exerciseId: string, weight: number) => {
    setState((prev) => {
      const def = getExercise(exerciseId, prev.settings.customExercises)
      const equipment = def.equipment
      if (!isBowflexEquipment(equipment)) return prev
      const snapped = snapToBowflexWeight(equipment, weight)
      return {
        ...prev,
        settings: {
          ...prev.settings,
          exerciseWeights: {
            ...prev.settings.exerciseWeights,
            [exerciseId]: snapped,
          },
        },
      }
    })
  }, [])

  const stepExerciseWeight = useCallback((exerciseId: string, direction: -1 | 1) => {
    setState((prev) => {
      const def = getExercise(exerciseId, prev.settings.customExercises)
      const equipment = def.equipment
      if (!isBowflexEquipment(equipment)) return prev
      const current = prev.settings.exerciseWeights[exerciseId] ?? def.defaultWeight ?? 20
      const next = stepBowflexWeight(equipment, current, direction)
      return {
        ...prev,
        settings: {
          ...prev.settings,
          exerciseWeights: {
            ...prev.settings.exerciseWeights,
            [exerciseId]: next,
          },
        },
      }
    })
  }, [])

  const setDayFormat = useCallback((dayOfWeek: DayOfWeek, format: StrengthFormat) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        dayFormats: {
          ...prev.settings.dayFormats,
          [dayOfWeek]: format,
        },
      },
    }))
  }, [])

  const swapDayExercise = useCallback(
    (dayOfWeek: DayOfWeek, slot: 'A' | 'B', newExerciseId: string) => {
      setState((prev) => {
        const base = DEFAULT_SCHEDULE[dayOfWeek]
        const existing = prev.settings.customDayExercises[dayOfWeek] ?? {
          exerciseAId: base.exerciseAId,
          exerciseBId: base.exerciseBId,
        }
        return {
          ...prev,
          settings: {
            ...prev.settings,
            customDayExercises: {
              ...prev.settings.customDayExercises,
              [dayOfWeek]: {
                exerciseAId: slot === 'A' ? newExerciseId : existing.exerciseAId,
                exerciseBId: slot === 'B' ? newExerciseId : existing.exerciseBId,
              },
            },
          },
        }
      })
    },
    [],
  )

  const resetDayExercises = useCallback((dayOfWeek: DayOfWeek) => {
    setState((prev) => {
      const nextCustom = { ...prev.settings.customDayExercises }
      delete nextCustom[dayOfWeek]
      return {
        ...prev,
        settings: {
          ...prev.settings,
          customDayExercises: nextCustom,
        },
      }
    })
  }, [])

  const recordSession = useCallback(
    (session: WorkoutSession): ExerciseProgressInsight[] => {
      const enrichedSession: WorkoutSession = {
        ...session,
        exercises: session.exercises.map((ex) => {
          const def = getExercise(ex.exerciseId, state.settings.customExercises)
          if (!def.isCustom) return ex
          return {
            ...ex,
            name: ex.name ?? def.name,
            equipment: ex.equipment ?? def.equipment,
            category: ex.category ?? def.category,
            singleDumbbell: ex.singleDumbbell ?? def.singleDumbbell,
            perLegSet: ex.perLegSet ?? def.perLegSet,
          }
        }),
      }

      const insights = evaluateSessionOverload(
        enrichedSession,
        state.sessions,
        state.settings.customExercises,
        state.settings.exerciseRepTargets,
      )

      setState((prev) => {
        const nextWeights = { ...prev.settings.exerciseWeights }
        const nextSuggestions = { ...prev.settings.levelUpSuggestions }

        // Save used weights & apply any Bowflex Level-Up auto-suggestions for next session
        for (const ex of enrichedSession.exercises) {
          if (ex.weight !== undefined) {
            nextWeights[ex.exerciseId] = ex.weight
            // Only clear pending suggestion when working reps were actually logged at/above suggested weight
            const pending = nextSuggestions[ex.exerciseId]
            if (pending && ex.totalValue > 0 && ex.weight >= pending.suggestedWeight) {
              delete nextSuggestions[ex.exerciseId]
            }
          }
        }

        for (const insight of insights) {
          if (insight.levelUpSuggestion) {
            nextSuggestions[insight.exerciseId] = insight.levelUpSuggestion
            if (!insight.levelUpSuggestion.atMaxDial) {
              nextWeights[insight.exerciseId] = insight.levelUpSuggestion.suggestedWeight
            }
          }
        }

        return {
          ...prev,
          sessions: [enrichedSession, ...prev.sessions],
          settings: {
            ...prev.settings,
            exerciseWeights: nextWeights,
            levelUpSuggestions: nextSuggestions,
          },
        }
      })

      return insights
    },
    [state.sessions, state.settings.customExercises, state.settings.exerciseRepTargets],
  )

  const updateSession = useCallback(
    (updated: WorkoutSession): ExerciseProgressInsight[] => {
      const enriched: WorkoutSession = {
        ...updated,
        exercises: updated.exercises.map((ex) => {
          const def = getExercise(ex.exerciseId, state.settings.customExercises)
          if (!def.isCustom) return ex
          return {
            ...ex,
            name: ex.name ?? def.name,
            equipment: ex.equipment ?? def.equipment,
            category: ex.category ?? def.category,
            singleDumbbell: ex.singleDumbbell ?? def.singleDumbbell,
            perLegSet: ex.perLegSet ?? def.perLegSet,
          }
        }),
      }

      const priorSessions = state.sessions.filter((s) => s.id !== enriched.id)
      const insights = evaluateSessionOverload(
        enriched,
        priorSessions,
        state.settings.customExercises,
        state.settings.exerciseRepTargets,
      )

      setState((prev) => {
        const nextWeights = { ...prev.settings.exerciseWeights }
        const nextSuggestions = { ...prev.settings.levelUpSuggestions }

        for (const ex of enriched.exercises) {
          if (ex.weight !== undefined) {
            nextWeights[ex.exerciseId] = ex.weight
          }
          // Clear previous suggestion from this session before re-applying
          if (nextSuggestions[ex.exerciseId]?.createdAt === enriched.completedAt) {
            delete nextSuggestions[ex.exerciseId]
          }
        }

        for (const insight of insights) {
          if (insight.levelUpSuggestion) {
            nextSuggestions[insight.exerciseId] = insight.levelUpSuggestion
            if (!insight.levelUpSuggestion.atMaxDial) {
              nextWeights[insight.exerciseId] = insight.levelUpSuggestion.suggestedWeight
            }
          }
        }

        return {
          ...prev,
          sessions: prev.sessions.map((s) => (s.id === enriched.id ? enriched : s)),
          settings: {
            ...prev.settings,
            exerciseWeights: nextWeights,
            levelUpSuggestions: nextSuggestions,
          },
        }
      })

      return insights
    },
    [state.sessions, state.settings.customExercises, state.settings.exerciseRepTargets],
  )

  const deleteSession = useCallback((sessionId: string) => {
    setState((prev) => {
      const target = prev.sessions.find((s) => s.id === sessionId)
      const nextSuggestions = { ...prev.settings.levelUpSuggestions }
      if (target) {
        for (const [exId, suggestion] of Object.entries(nextSuggestions)) {
          if (suggestion.createdAt === target.completedAt) {
            delete nextSuggestions[exId]
          }
        }
      }
      return {
        ...prev,
        sessions: prev.sessions.filter((s) => s.id !== sessionId),
        settings: {
          ...prev.settings,
          levelUpSuggestions: nextSuggestions,
        },
      }
    })
  }, [])

  const dismissLevelUpSuggestion = useCallback((exerciseId: string) => {
    setState((prev) => {
      const next = { ...prev.settings.levelUpSuggestions }
      delete next[exerciseId]
      return {
        ...prev,
        settings: {
          ...prev.settings,
          levelUpSuggestions: next,
        },
      }
    })
  }, [])

  const adjustParentModeCount = useCallback(
    (dateKey: string, dayOfWeek: DayOfWeek, exerciseId: string, delta: number) => {
      const key = `${dateKey}:${dayOfWeek}`
      setState((prev) => {
        const existing = prev.parentDrafts[key] ?? {
          dateKey,
          dayOfWeek,
          counts: {},
          updatedAt: Date.now(),
        }
        const currentVal = existing.counts[exerciseId] ?? 0
        const nextVal = Math.max(0, currentVal + delta)
        return {
          ...prev,
          parentDrafts: {
            ...prev.parentDrafts,
            [key]: {
              ...existing,
              counts: {
                ...existing.counts,
                [exerciseId]: nextVal,
              },
              updatedAt: Date.now(),
            },
          },
        }
      })
    },
    [],
  )

  const clearParentModeDraft = useCallback((dateKey: string, dayOfWeek: DayOfWeek) => {
    const key = `${dateKey}:${dayOfWeek}`
    setState((prev) => {
      const nextDrafts = { ...prev.parentDrafts }
      delete nextDrafts[key]
      return {
        ...prev,
        parentDrafts: nextDrafts,
      }
    })
  }, [])

  const setDayKind = useCallback((dayOfWeek: DayOfWeek, kind: DayKind) => {
    setState((prev) => {
      if (kind === 'optional') {
        const coreCount = Object.values(prev.settings.dayKinds).filter(
          (k) => k === 'core',
        ).length
        if (coreCount <= 1 && prev.settings.dayKinds[dayOfWeek] === 'core') {
          return prev
        }
      }
      return {
        ...prev,
        settings: {
          ...prev.settings,
          dayKinds: {
            ...prev.settings.dayKinds,
            [dayOfWeek]: kind,
          },
        },
      }
    })
  }, [])

  const resetScheduleDefaults = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        dayKinds: { ...DEFAULT_DAY_KINDS },
        customDayExercises: {},
        customDayTitles: {},
        customDayDurations: {},
        dayFormats: {},
      },
    }))
  }, [])

  const setDayDuration = useCallback(
    (dayOfWeek: DayOfWeek, override: DayDurationOverride | null) => {
      setState((prev) => {
        const next = { ...prev.settings.customDayDurations }
        if (override === null) {
          delete next[dayOfWeek]
        } else {
          next[dayOfWeek] = override
        }
        return {
          ...prev,
          settings: {
            ...prev.settings,
            customDayDurations: next,
          },
        }
      })
    },
    [],
  )

  const setDayTitle = useCallback((dayOfWeek: DayOfWeek, title: string | null) => {
    setState((prev) => {
      const next = { ...prev.settings.customDayTitles }
      const cleaned = title?.trim()
      if (!cleaned) {
        delete next[dayOfWeek]
      } else {
        next[dayOfWeek] = cleaned
      }
      return {
        ...prev,
        settings: {
          ...prev.settings,
          customDayTitles: next,
        },
      }
    })
  }, [])

  const saveCustomExercise = useCallback((exercise: ExerciseDefinition) => {
    const normalized: ExerciseDefinition = {
      ...exercise,
      levelUpRepTarget:
        exercise.trackingUnit === 'seconds' ? undefined : exercise.levelUpRepTarget,
      isCustom: true,
    }
    setState((prev) => {
      const existing = prev.settings.customExercises.find((e) => e.id === normalized.id)
      const nextList = existing
        ? prev.settings.customExercises.map((e) => (e.id === normalized.id ? normalized : e))
        : [normalized, ...prev.settings.customExercises]
      const nextWeights = { ...prev.settings.exerciseWeights }
      const nextSuggestions = { ...prev.settings.levelUpSuggestions }
      const nextTargets = { ...prev.settings.exerciseRepTargets }

      if (isBowflexEquipment(normalized.equipment) && normalized.defaultWeight !== undefined) {
        const equipmentChanged = existing && existing.equipment !== normalized.equipment
        const defaultWeightChanged =
          existing && existing.defaultWeight !== normalized.defaultWeight
        const baseWeight =
          !existing || equipmentChanged || defaultWeightChanged
            ? normalized.defaultWeight
            : (nextWeights[normalized.id] ?? normalized.defaultWeight)
        nextWeights[normalized.id] = snapToBowflexWeight(normalized.equipment, baseWeight)
        if (equipmentChanged) {
          delete nextSuggestions[normalized.id]
        }
      } else {
        delete nextWeights[normalized.id]
        delete nextSuggestions[normalized.id]
      }

      // Clear stale inline rep-target override when user edits targets directly in CustomExerciseModal
      if (existing) {
        delete nextTargets[normalized.id]
      }

      return {
        ...prev,
        settings: {
          ...prev.settings,
          customExercises: nextList,
          exerciseWeights: nextWeights,
          levelUpSuggestions: nextSuggestions,
          exerciseRepTargets: nextTargets,
        },
      }
    })
  }, [])

  const deleteCustomExercise = useCallback((exerciseId: string) => {
    setState((prev) => {
      const deletedDef = prev.settings.customExercises.find((e) => e.id === exerciseId)
      const nextCustomEx = prev.settings.customExercises.filter((e) => e.id !== exerciseId)

      // Snapshot deleted custom exercise metadata onto historical sessions so PRs/charts/CSV never break
      const nextSessions = deletedDef
        ? prev.sessions.map((session) => {
            if (!session.exercises.some((ex) => ex.exerciseId === exerciseId)) {
              return session
            }
            return {
              ...session,
              exercises: session.exercises.map((ex) =>
                ex.exerciseId === exerciseId
                  ? {
                      ...ex,
                      name: ex.name ?? deletedDef.name,
                      equipment: ex.equipment ?? deletedDef.equipment,
                      category: ex.category ?? deletedDef.category,
                      singleDumbbell: ex.singleDumbbell ?? deletedDef.singleDumbbell,
                      perLegSet: ex.perLegSet ?? deletedDef.perLegSet,
                    }
                  : ex,
              ),
            }
          })
        : prev.sessions

      const nextDayEx = { ...prev.settings.customDayExercises }
      for (const key of Object.keys(nextDayEx)) {
        const dow = Number(key) as DayOfWeek
        const entry = nextDayEx[dow]
        if (!entry) continue
        const base = DEFAULT_SCHEDULE[dow]
        if (entry.exerciseAId === exerciseId || entry.exerciseBId === exerciseId) {
          let nextA = entry.exerciseAId === exerciseId ? base.exerciseAId : entry.exerciseAId
          let nextB = entry.exerciseBId === exerciseId ? base.exerciseBId : entry.exerciseBId
          // Prevent duplicate slot assignment when paired slot already holds default
          if (nextA === nextB) {
            if (entry.exerciseAId === exerciseId) {
              nextA = nextB === base.exerciseAId ? base.exerciseBId : base.exerciseAId
            } else {
              nextB = nextA === base.exerciseBId ? base.exerciseAId : base.exerciseBId
            }
          }
          if (nextA === base.exerciseAId && nextB === base.exerciseBId) {
            delete nextDayEx[dow]
          } else {
            nextDayEx[dow] = { exerciseAId: nextA, exerciseBId: nextB }
          }
        }
      }

      const nextTargets = { ...prev.settings.exerciseRepTargets }
      delete nextTargets[exerciseId]
      const nextWeights = { ...prev.settings.exerciseWeights }
      delete nextWeights[exerciseId]
      const nextSuggestions = { ...prev.settings.levelUpSuggestions }
      delete nextSuggestions[exerciseId]

      return {
        ...prev,
        sessions: nextSessions,
        settings: {
          ...prev.settings,
          customExercises: nextCustomEx,
          customDayExercises: nextDayEx,
          exerciseRepTargets: nextTargets,
          exerciseWeights: nextWeights,
          levelUpSuggestions: nextSuggestions,
        },
      }
    })
  }, [])

  const setExerciseRepTarget = useCallback(
    (exerciseId: string, override: ExerciseRepTargetOverride | null) => {
      setState((prev) => {
        const next = { ...prev.settings.exerciseRepTargets }
        if (override === null) {
          delete next[exerciseId]
        } else {
          next[exerciseId] = {
            defaultRepsPerSet: Math.max(1, Math.round(override.defaultRepsPerSet)),
            levelUpRepTarget:
              override.levelUpRepTarget !== undefined
                ? Math.max(1, Math.round(override.levelUpRepTarget))
                : undefined,
          }
        }
        return {
          ...prev,
          settings: {
            ...prev.settings,
            exerciseRepTargets: next,
          },
        }
      })
    },
    [],
  )

  const setVoiceCuesEnabled = useCallback((voiceCuesEnabled: boolean) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        voiceCuesEnabled,
      },
    }))
  }, [])

  const setParentTarget = useCallback((exerciseId: string, target: number) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        parentTargets: {
          ...prev.settings.parentTargets,
          [exerciseId]: Math.max(1, Math.round(target)),
        },
      },
    }))
  }, [])

  const setDefaultMuted = useCallback((defaultMuted: boolean) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        defaultMuted,
      },
    }))
  }, [])

  const setRestTimerSeconds = useCallback((seconds: number) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        restTimerSeconds: Math.min(90, Math.max(10, Math.round(seconds))),
      },
    }))
  }, [])

  const setAutoRestOnLog = useCallback((autoRestOnLog: boolean) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        autoRestOnLog,
      },
    }))
  }, [])

  const setDefaultAbsFinisher = useCallback((finisher: AbsFinisherId) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        defaultAbsFinisher: finisher,
      },
    }))
  }, [])

  const setTrainerTheme = useCallback((trainerTheme: TrainerTheme) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        trainerTheme,
      },
    }))
  }, [])

  const setReminderTime = useCallback((reminderTime: string) => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime)) return
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        reminderTime,
      },
    }))
  }, [])

  const logRestDay = useCallback((dayOfWeek: DayOfWeek, dateKey = toDateKey(new Date())) => {
    const base = DEFAULT_SCHEDULE[dayOfWeek]
    const restSession: WorkoutSession = {
      id: `rest-${Date.now()}`,
      dateKey,
      completedAt: Date.now(),
      scheduledDay: dayOfWeek,
      sessionKind: 'rest',
      title: `${base.label} Rest Day`,
      format: 'rest',
      durationSeconds: 0,
      exercises: [],
    }
    setState((prev) => ({
      ...prev,
      sessions: [restSession, ...prev.sessions],
    }))
    return restSession
  }, [])

  const importState = useCallback((nextState: AppDataState) => {
    setState(nextState)
  }, [])

  const resetAllData = useCallback(() => {
    const fresh = clearAppState()
    setState(fresh)
  }, [])

  return {
    state,
    getResolvedExercise,
    getDayConfig,
    getDayDuration,
    getExerciseWeight,
    setExerciseWeight,
    stepExerciseWeight,
    setDayFormat,
    setDayDuration,
    setDayTitle,
    swapDayExercise,
    resetDayExercises,
    saveCustomExercise,
    deleteCustomExercise,
    setExerciseRepTarget,
    recordSession,
    updateSession,
    deleteSession,
    dismissLevelUpSuggestion,
    adjustParentModeCount,
    clearParentModeDraft,
    setDayKind,
    resetScheduleDefaults,
    setParentTarget,
    setDefaultMuted,
    setVoiceCuesEnabled,
    setRestTimerSeconds,
    setAutoRestOnLog,
    setDefaultAbsFinisher,
    setTrainerTheme,
    setReminderTime,
    logRestDay,
    importState,
    resetAllData,
  }
}
