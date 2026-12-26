import { JOLPICA_BASE, upstreamJson } from '@/lib/upstream'
import type { JolpicaConstructorStanding, JolpicaDriverStanding, JolpicaResponse } from '@/types/jolpica'
import { hasHistorySeason } from '@/lib/history-source'
import { getHistorySeason } from '@/lib/history'
import { finiteNumericText } from '@/lib/result-pages'

function validStandingNumbers(row: { points: unknown; position: unknown; wins: unknown }): boolean {
  return finiteNumericText(row.points) && finiteNumericText(row.position) && Number.isSafeInteger(Number(row.position)) && Number(row.position) > 0 && finiteNumericText(row.wins) && Number.isSafeInteger(Number(row.wins)) && Number(row.wins) >= 0
}

async function readStandings<T>(season: number, endpoint: string, select: (data: JolpicaResponse) => T[], identity: (row: T) => string): Promise<{ rows: T[]; round?: string }> {
  const results: T[] = []
  const seen = new Set<string>()
  let expectedTotal: number | undefined
  let round: string | undefined
  const deadline = AbortSignal.timeout(25_000)
  for (let offset = 0; offset < 500;) {
    const data = await upstreamJson<JolpicaResponse>(`${JOLPICA_BASE}/${season}/${endpoint}.json${offset ? `?offset=${offset}` : ''}`, 600, deadline)
    const total = Number(data.MRData.total)
    const list = data.MRData.StandingsTable?.StandingsLists[0]
    const pageRound = list?.season === String(season) && typeof list.round === 'string' && /^[1-9]\d?$/.test(list.round) ? list.round : undefined
    if (offset && round !== pageRound) throw new Error('Standings changed during pagination')
    round = pageRound
    const page = select(data)
    if (!Array.isArray(page) || typeof data.MRData.total !== 'string' || !/^\d+$/.test(data.MRData.total) || !Number.isInteger(total) || total > 500 || typeof data.MRData.offset !== 'string' || !/^\d+$/.test(data.MRData.offset) || Number(data.MRData.offset) !== offset || (expectedTotal !== undefined && expectedTotal !== total) || results.length + page.length > total) throw new Error('Invalid standings response')
    expectedTotal = total
    for (const row of page) {
      const key = identity(row)
      if (seen.has(key)) throw new Error('Duplicate standings entry')
      seen.add(key)
    }
    results.push(...page)
    if (results.length === total) return { rows: results, round }
    if (!page.length) throw new Error('Incomplete standings')
    offset += page.length
  }
  throw new Error('Standings pagination limit exceeded')
}

export function getDriverTable(season: number) {
  if (hasHistorySeason(season)) return getHistorySeason(season).then(data => ({ rows: data.drivers, round: data.races.at(-1)?.race.round }))
  return readStandings<JolpicaDriverStanding>(season, 'driverstandings', data => {
    const rows = data.MRData.StandingsTable?.StandingsLists[0]?.DriverStandings ?? []
    if (!Array.isArray(rows) || rows.some(row => !row || typeof row.Driver?.driverId !== 'string' || !row.Driver.driverId || typeof row.Driver.givenName !== 'string' || typeof row.Driver.familyName !== 'string' || !Array.isArray(row.Constructors) || row.Constructors.some(team => typeof team?.constructorId !== 'string' || typeof team.name !== 'string') || !validStandingNumbers(row))) throw new Error('Invalid driver standings')
    return rows
  }, row => row.Driver.driverId)
}

export function getConstructorTable(season: number) {
  if (hasHistorySeason(season)) return getHistorySeason(season).then(data => ({ rows: data.constructors, round: data.races.at(-1)?.race.round }))
  return readStandings<JolpicaConstructorStanding>(season, 'constructorstandings', data => {
    const rows = data.MRData.StandingsTable?.StandingsLists[0]?.ConstructorStandings ?? []
    if (!Array.isArray(rows) || rows.some(row => !row || typeof row.Constructor?.constructorId !== 'string' || !row.Constructor.constructorId || typeof row.Constructor?.name !== 'string' || !validStandingNumbers(row))) throw new Error('Invalid constructor standings')
    return rows
  }, row => row.Constructor.constructorId)
}

export async function getDriverStandings(season: number) {
  return (await getDriverTable(season)).rows
}
