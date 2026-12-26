'use client'

import { createContext, useContext, useMemo, useSyncExternalStore } from 'react'
import useSWR from 'swr'
import { automaticSeason, seasonFinished, seasonUrl } from './season'
import { fetchJson } from './api-client'
import type { ScheduleResponse } from '@/types/jolpica'
import { calendar2027 } from './schedule-2027'
import { historySource } from './history-source'

export const ArchiveSeason = createContext<number | null>(null)

function subscribe(listener: () => void) {
  const timer = setInterval(listener, 60_000)
  window.addEventListener('focus', listener)
  return () => {
    clearInterval(timer)
    window.removeEventListener('focus', listener)
  }
}

export function useSeason() {
  const archive = useContext(ArchiveSeason)
  const today = useSyncExternalStore(subscribe, utcDate, utcDate)
  const current = Number(today.slice(0, 4))
  const { data } = useSWR(archive === null ? seasonUrl('/api/schedule', current) : null, fetchJson<ScheduleResponse>, { refreshInterval: 600_000, errorRetryCount: 1 })
  const races = useMemo(() => data?.races.length ? data.races : current === 2027 ? calendar2027 : [], [data, current])
  const automatic = useMemo(() => current <= historySource.lastYear ? current : automaticSeason(today, races), [current, today, races])
  const season = archive ?? automatic
  const completed = archive !== null || season < current || seasonFinished(races, today)
  return { season, current, automatic, today, statisticsSeason: season, completed, archived: archive !== null }
}

export function useStatisticsSeason() {
  const { season, completed, archived } = useSeason()
  return { season, completed, archived }
}

function utcDate(): string { return new Date().toISOString().slice(0, 10) }
