import { useCallback, useEffect, useState } from 'react'
import { isBowflexEquipment, snapToBowflexWeight, stepBowflexWeight } from '../data/bowflex'
import { getExercise } from '../data/exercises'
import { DEFAULT_DAY_KINDS, DEFAULT_SCHEDULE, toDateKey } from '../data/schedule'
import type {
  AbsFinisherId,
  AppDataState,
  DayKind,
  DayOfWeek,
  StrengthFormat,
  WorkoutSession,
} from '../types'
import { evaluateSessionOverload, type ExerciseProgressInsight } from '../utils/overload'
import { clearAppState, loadAppState, saveAppState } from '../utils/storage'

export function useAppState() {
  const [state, setState] = useState<AppDataState>(() => loadAppState())

  useEffect(() => {
    saveAppState(state)
  }, [state])

  const getDayConfig = useCallback(
    (dayOfWeek: DayOfWeek) => {
      const base = DEFAULT_SCHEDULE[dayOfWeek]
      const customEx = state.settings.customDayExercises[dayOfWeek]
      const kind = state.settings.dayKinds[dayOfWeek] ?? base.kind
      const format = state.settings.dayFormats[dayOfWeek] ?? base.defaultFormat
      return {
        ...base,
        kind,
        defaultFormat: format,
        exerciseAId: customEx?.exerciseAId ?? base.exerciseAId,
        exerciseBId: customEx?.exerciseBId ?? base.exerciseBId,
      }
    },
    [state.settings],
  )

  const getExerciseWeight = useCallback(
    (exerciseId: string): number | undefined => {
      const def = getExercise(exerciseId)
      if (!isBowflexEquipment(def.equipment)) return undefined
      const saved = state.settings.exerciseWeights[exerciseId]
      const raw = saved ?? def.defaultWeight ?? 20
      return snapToBowflexWeight(def.equipment, raw)
    },
    [state.settings.exerciseWeights],
  )

  const setExerciseWeight = useCallback((exerciseId: string, weight: number) => {
    const def = getExercise(exerciseId)
    const equipment = def.equipment
    if (!isBowflexEquipment(equipment)) return
    const snapped = snapToBowflexWeight(equipment, weight)
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        exerciseWeights: {
          ...prev.settings.exerciseWeights,
          [exerciseId]: snapped,
        },
      },
    }))
  }, [])

  const stepExerciseWeight = useCallback((exerciseId: string, direction: -1 | 1) => {
    const def = getExercise(exerciseId)
    const equipment = def.equipment
    if (!isBowflexEquipment(equipment)) return
    setState((prev) => {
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
      const insights = evaluateSessionOverload(session, state.sessions)

      setState((prev) => {
        const nextWeights = { ...prev.settings.exerciseWeights }
        const nextSuggestions = { ...prev.settings.levelUpSuggestions }

        // Save used weights & apply any Bowflex Level-Up auto-suggestions for next session
        for (const ex of session.exercises) {
          if (ex.weight !== undefined) {
            nextWeights[ex.exerciseId] = ex.weight
            // If user completed a session at or above a pending suggestion, clear old suggestion
            const pending = nextSuggestions[ex.exerciseId]
            if (pending && ex.weight >= pending.suggestedWeight) {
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
          sessions: [session, ...prev.sessions],
          settings: {
            ...prev.settings,
            exerciseWeights: nextWeights,
            levelUpSuggestions: nextSuggestions,
          },
        }
      })

      return insights
    },
    [state.sessions],
  )

  const updateSession = useCallback(
    (updated: WorkoutSession): ExerciseProgressInsight[] => {
      const priorSessions = state.sessions.filter((s) => s.id !== updated.id)
      const insights = evaluateSessionOverload(updated, priorSessions)

      setState((prev) => {
        const nextWeights = { ...prev.settings.exerciseWeights }
        const nextSuggestions = { ...prev.settings.levelUpSuggestions }

        for (const ex of updated.exercises) {
          if (ex.weight !== undefined) {
            nextWeights[ex.exerciseId] = ex.weight
          }
          // Clear previous suggestion from this session before re-applying
          if (nextSuggestions[ex.exerciseId]?.createdAt === updated.completedAt) {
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
          sessions: prev.sessions.map((s) => (s.id === updated.id ? updated : s)),
          settings: {
            ...prev.settings,
            exerciseWeights: nextWeights,
            levelUpSuggestions: nextSuggestions,
          },
        }
      })

      return insights
    },
    [state.sessions],
  )

  const deleteSession = useCallback((sessionId: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.id !== sessionId),
    }))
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
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        dayKinds: {
          ...prev.settings.dayKinds,
          [dayOfWeek]: kind,
        },
      },
    }))
  }, [])

  const resetScheduleDefaults = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        dayKinds: { ...DEFAULT_DAY_KINDS },
        customDayExercises: {},
        dayFormats: {},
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
    getDayConfig,
    getExerciseWeight,
    setExerciseWeight,
    stepExerciseWeight,
    setDayFormat,
    swapDayExercise,
    resetDayExercises,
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
    setRestTimerSeconds,
    setAutoRestOnLog,
    setDefaultAbsFinisher,
    logRestDay,
    importState,
    resetAllData,
  }
}
