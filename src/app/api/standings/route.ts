import { seasonRoute } from '@/lib/upstream'
import { getConstructorTable, getDriverTable } from '@/lib/standings'
import { currentSeason } from '@/lib/season'
import { raceDataProvenance } from '@/lib/history-source'

export const GET = seasonRoute(async season => {
  if (season > currentSeason()) return { season, drivers: [], constructors: [] }
  const [driverData, constructorData] = await Promise.allSettled([
    getDriverTable(season), getConstructorTable(season),
  ])
  if (driverData.status === 'rejected' && constructorData.status === 'rejected') throw new Error('Standings unavailable')
  return {
    season,
    ...raceDataProvenance(season),
    drivers: driverData.status === 'fulfilled' ? driverData.value.rows : [],
    constructors: constructorData.status === 'fulfilled' ? constructorData.value.rows : [],
    driverRound: driverData.status === 'fulfilled' ? driverData.value.round : undefined,
    constructorRound: constructorData.status === 'fulfilled' ? constructorData.value.round : undefined,
    driversUnavailable: driverData.status === 'rejected',
    constructorsUnavailable: constructorData.status === 'rejected',
  }
})
