'use client'

import { createContext, useContext, useMemo, useSyncExternalStore } from 'react'
import useSWR from 'swr'
import { automaticSeason, championshipStatus, seasonFinished, seasonUrl } from './season'
import { fetchJson } from './api-client'
import type { ScheduleResponse, StandingsResponse } from '@/types/jolpica'
import type { LastRaceResponse } from '@/types/openf1'
import { calendar2027 } from './schedule-2027'
import { hasHistorySeason, historySource } from './history-source'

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
  const { data: previous } = useSWR(archive === null && season < current && !hasHistorySeason(season) ? seasonUrl('/api/schedule', season) : null, fetchJson<ScheduleResponse>, { refreshInterval: 600_000 })
  const seasonRaces = season === current ? races : previous?.races ?? []
  const finale = seasonRaces.at(-1)
  const pastFinale = archive !== null || season < current || seasonFinished(seasonRaces, today)
  const confirmed = pastFinale && hasHistorySeason(season)
  const verify = !confirmed && archive === null && Boolean(finale && finale.date <= today)
  const { data: standings } = useSWR(verify ? seasonUrl('/api/standings', season) : null, fetchJson<StandingsResponse>, { refreshInterval: 600_000 })
  const { data: results } = useSWR(verify ? seasonUrl('/api/last-race', season) : null, fetchJson<LastRaceResponse>, { refreshInterval: 600_000 })
  const status = championshipStatus(verify ? finale?.round : undefined, results?.race, standings)
  const driversFinal = confirmed || status.driversFinal
  const constructorsFinal = confirmed || status.constructorsFinal
  const completed = driversFinal && (constructorsFinal || season < 1958)
  return { season, current, automatic, today, statisticsSeason: season, completed, driversFinal, constructorsFinal, archived: archive !== null }
}

export function useStatisticsSeason() {
  const { season, completed, archived, driversFinal, constructorsFinal } = useSeason()
  return { season, completed, archived, driversFinal, constructorsFinal }
}

function utcDate(): string { return new Date().toISOString().slice(0, 10) }
