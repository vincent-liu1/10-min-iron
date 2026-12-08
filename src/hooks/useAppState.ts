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
      const insights = evaluateSessionOverload(
        session,
        state.sessions,
        state.settings.customExercises,
        state.settings.exerciseRepTargets,
      )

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
    [state.sessions, state.settings.customExercises, state.settings.exerciseRepTargets],
  )

  const updateSession = useCallback(
    (updated: WorkoutSession): ExerciseProgressInsight[] => {
      const priorSessions = state.sessions.filter((s) => s.id !== updated.id)
      const insights = evaluateSessionOverload(
        updated,
        priorSessions,
        state.settings.customExercises,
        state.settings.exerciseRepTargets,
      )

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
    [state.sessions, state.settings.customExercises, state.settings.exerciseRepTargets],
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
      isCustom: true,
    }
    setState((prev) => {
      const exists = prev.settings.customExercises.some((e) => e.id === normalized.id)
      const nextList = exists
        ? prev.settings.customExercises.map((e) => (e.id === normalized.id ? normalized : e))
        : [normalized, ...prev.settings.customExercises]
      const nextWeights = { ...prev.settings.exerciseWeights }
      if (isBowflexEquipment(normalized.equipment) && normalized.defaultWeight !== undefined) {
        nextWeights[normalized.id] = snapToBowflexWeight(
          normalized.equipment,
          nextWeights[normalized.id] ?? normalized.defaultWeight,
        )
      }
      return {
        ...prev,
        settings: {
          ...prev.settings,
          customExercises: nextList,
          exerciseWeights: nextWeights,
        },
      }
    })
  }, [])

  const deleteCustomExercise = useCallback((exerciseId: string) => {
    setState((prev) => {
      const nextCustomEx = prev.settings.customExercises.filter((e) => e.id !== exerciseId)
      const nextDayEx = { ...prev.settings.customDayExercises }
      for (const key of Object.keys(nextDayEx)) {
        const dow = Number(key) as DayOfWeek
        const entry = nextDayEx[dow]
        if (!entry) continue
        const base = DEFAULT_SCHEDULE[dow]
        if (entry.exerciseAId === exerciseId || entry.exerciseBId === exerciseId) {
          nextDayEx[dow] = {
            exerciseAId: entry.exerciseAId === exerciseId ? base.exerciseAId : entry.exerciseAId,
            exerciseBId: entry.exerciseBId === exerciseId ? base.exerciseBId : entry.exerciseBId,
          }
        }
      }
      const nextTargets = { ...prev.settings.exerciseRepTargets }
      delete nextTargets[exerciseId]
      return {
        ...prev,
        settings: {
          ...prev.settings,
          customExercises: nextCustomEx,
          customDayExercises: nextDayEx,
          exerciseRepTargets: nextTargets,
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
    logRestDay,
    importState,
    resetAllData,
  }
}
