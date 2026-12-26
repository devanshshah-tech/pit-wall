export const FIRST_SEASON = 1950

export function currentSeason(now = new Date()): number {
  return now.getUTCFullYear()
}

export function parseSeason(value: string | null, now = new Date()): number | null {
  if (value === null) return currentSeason(now)
  if (!/^\d{4}$/.test(value)) return null
  const year = Number(value)
  return year >= FIRST_SEASON && year <= currentSeason(now) + 1 ? year : null
}

export function seasonUrl(path: string, season: number): string {
  return `${path}${path.includes('?') ? '&' : '?'}season=${season}`
}

export function seasonFinished(races: { date: string }[], today: string): boolean {
  return races.length > 0 && races.every(race => /^\d{4}-\d{2}-\d{2}$/.test(race.date) && race.date < today)
}

export function championshipStatus(
  finale: string | undefined,
  lastRace: { round: string; Results: { positionText: string }[] } | null | undefined,
  standings: { driverRound?: string; constructorRound?: string } | undefined,
) {
  const classified = Boolean(finale && lastRace?.round === finale && lastRace.Results.some(row => row.positionText === '1'))
  return {
    driversFinal: classified && standings?.driverRound === finale,
    constructorsFinal: classified && standings?.constructorRound === finale,
  }
}

export function openingWeek(races: { date: string; weekendStart?: string; FirstPractice?: { date: string } }[]) {
  const first = races.map(race => race.weekendStart ?? race.FirstPractice?.date ?? race.date)
    .filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)).sort()[0]
  if (!first) return null
  const date = new Date(first + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== first) return null
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
  return date.toISOString().slice(0, 10)
}

export function automaticSeason(today: string, races: Parameters<typeof openingWeek>[0]): number {
  const year = Number(today.slice(0, 4))
  const start = openingWeek(races)
  return start && today >= start ? year : year - 1
}
