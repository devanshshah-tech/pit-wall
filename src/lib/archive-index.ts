import 'server-only'
import { getHistorySeason } from './history'
import { historySource } from './history-source'
import { DRIVERS, isProfileDriver } from './teams'

export interface ArchiveYear {
  season: number
  races: number
  champion: string
  constructor?: string
  drivers: Record<string, { teams: string[]; position?: string; points?: string }>
}

// Build a compact index from actual entries, including drivers outside the points.
export async function getArchiveIndex() {
  const years: ArchiveYear[] = []
  for (let season = historySource.lastYear; season >= historySource.firstYear; season--) {
    const { drivers, constructors, races } = await getHistorySeason(season)
    const champion = drivers[0]?.Driver
    const year: ArchiveYear = {
      season, races: races.length,
      champion: champion ? champion.givenName + ' ' + champion.familyName : '',
      constructor: constructors[0]?.Constructor.name,
      drivers: {},
    }
    const entries = races.flatMap(race => race.Results)
    for (const { code } of DRIVERS) {
      const results = entries.filter(entry => isProfileDriver(entry.Driver, code))
      if (!results.length) continue
      const standing = drivers.find(row => isProfileDriver(row.Driver, code))
      year.drivers[code] = {
        teams: [...new Set(results.map(entry => entry.Constructor.name))],
        position: standing?.positionText,
        points: standing?.points,
      }
    }
    years.push(year)
  }
  return years
}
