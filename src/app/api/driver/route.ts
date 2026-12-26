import { NextResponse } from 'next/server'
import { JOLPICA_BASE, publicData, upstreamJson } from '@/lib/upstream'
import { currentSeason, parseSeason } from '@/lib/season'
import type { JolpicaResponse } from '@/types/jolpica'
import { getDriverStandings } from '@/lib/standings'
import { getSeasonRaceResults } from '@/lib/season-results'
import { raceDataProvenance } from '@/lib/history-source'
import { resolveDriverCode } from '@/lib/teams'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const season = parseSeason(params.get('season'))
  const code = params.get('code')?.toUpperCase()
  const id = params.get('id')
  const validId = id && /^[a-z0-9_-]{1,100}$/.test(id) && !code
  const validCode = code && /^[A-Z]{3}$/.test(code) && !id
  if (season === null || (!validId && !validCode)) {
    return NextResponse.json({ error: 'Invalid season or driver code' }, { status: 400 })
  }
  try {
    const provenance = raceDataProvenance(season)
    const archived = provenance.source === 'f1db-archive'
    const standings = season > currentSeason() ? [] : await getDriverStandings(season)
    const standing = code ? resolveDriverCode(standings, code) : standings.find(row => row.Driver.driverId === id)
    const driverId = standing?.Driver.driverId ?? (archived ? id : null)
    if (!driverId || !/^[a-z0-9_-]+$/i.test(driverId)) {
      return publicData({ season, ...provenance, code, driverId: null, position: null, points: null, seasonWins: null, rounds: 0, careerWins: null, careerPoles: null, raceNumber: null, constructorName: null, form: [] })
    }
    const [wins, poles, results] = await Promise.allSettled([
      archived ? Promise.resolve(null) : upstreamJson<JolpicaResponse>(`${JOLPICA_BASE}/drivers/${driverId}/results/1.json?limit=1`, 86400),
      archived ? Promise.resolve(null) : upstreamJson<JolpicaResponse>(`${JOLPICA_BASE}/drivers/${driverId}/qualifying/1.json?limit=1`, 86400),
      getSeasonRaceResults(season),
    ])
    const full = params.get('full') === 'true'
    const races = results.status === 'fulfilled' ? results.value.filter(race => race.Results.some(result => result.Driver.driverId === driverId)) : []
    const driver = standing?.Driver ?? races[0]?.Results.find(result => result.Driver.driverId === driverId)?.Driver
    const formRaces = full ? races : races.slice(-5)
    const form = formRaces.map(race => {
      const entries = race.Results.filter(result => result.Driver.driverId === driverId)
      const result = entries.find(entry => /^\d+$/.test(entry.positionText)) ?? entries[0]
      const finished = /^[0-9]+$/.test(result?.positionText ?? '')
      const status = result?.status ?? ''
      const label = finished ? null : result?.positionText === 'DNF' || result?.positionText === 'R' ? 'DNF' : result?.positionText === 'DSQ' || /disqualif|excluded/i.test(status) ? 'DSQ' : result?.positionText === 'DNS' || /did not start|withdraw/i.test(status) ? 'DNS' : result?.positionText === 'DNQ' || /did not qualify/i.test(status) ? 'DNQ' : 'NC'
      const awarded = entries.filter(entry => entry.points !== null).map(entry => Number(entry.points))
      return { round: race.round, gp: race.raceName.replace(' Grand Prix', ' GP'), pos: finished && result ? Number(result.position) : null, dnf: !finished, statusLabel: label, pts: awarded.length ? awarded.reduce((sum, points) => sum + points, 0) : null, constructorName: result?.Constructor.name, number: result?.number }
    })
    const recentResult = races.at(-1)?.Results.find(result => result.Driver.driverId === driverId)
    const raceNumber = recentResult && /^\d{1,3}$/.test(recentResult.number) ? recentResult.number : null
    const careerCount = (value: PromiseSettledResult<JolpicaResponse | null>) => {
      const total = value.status === 'fulfilled' ? value.value?.MRData?.total : undefined
      return typeof total === 'string' && /^\d+$/.test(total) && Number.isSafeInteger(Number(total)) ? Number(total) : null
    }
    const constructor = recentResult?.Constructor ?? standing?.Constructors.at(-1)
    return publicData({
      season, ...provenance, code, driverId: driver?.driverId ?? null, driver,
      position: standing ? Number(standing.position) : null,
      points: standing ? Number(standing.points) : null,
      seasonWins: standing ? Number(standing.wins) : null,
      rounds: results.status === 'fulfilled' ? races.length : null,
      careerWins: archived ? driver?.careerWins ?? null : careerCount(wins),
      careerPoles: archived ? driver?.careerPoles ?? null : careerCount(poles),
      raceNumber, constructorName: constructor?.name ?? null, constructorId: constructor?.constructorId ?? null, form,
    })
  } catch {
    return NextResponse.json({ error: 'Driver data temporarily unavailable' }, { status: 502 })
  }
}
