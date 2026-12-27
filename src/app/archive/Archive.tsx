'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import ThemeToggle from '@/components/ui/ThemeToggle'
import StandingsSection from '@/components/dashboard/standings/StandingsSection'
import ChampionshipProgression from '@/components/dashboard/standings/ChampionshipProgression'
import OverviewSection from '@/components/dashboard/overview/OverviewSection'
import CalendarSection from '@/components/dashboard/calendar/CalendarSection'
import RaceReplay from '@/components/dashboard/replay/RaceReplay'
import TeammateBattle from '@/components/dashboard/driver/TeammateBattle'
import { ArchiveSeason, useSeason } from '@/lib/use-season'
import { usePitWallStore } from '@/lib/store'
import { useHydrated } from '@/lib/use-hydrated'
import { DRIVERS } from '@/lib/teams'
import { archiveAttribution } from '@/lib/history-source'
import type { ArchiveYear } from '@/lib/archive-index'
import { chronologicalMoments } from '@/lib/race-moments'

function DriverHistory({ years, year }: { years: ArchiveYear[]; year: ArchiveYear }) {
  const code = usePitWallStore(state => state.driverCode)
  const driver = DRIVERS.find(item => item.code === code)
  if (!driver) return null
  const appearances = years.filter(item => item.drivers[code])
  if (!appearances.length) return null
  const entry = year.drivers[code]
  const debut = appearances.at(-1)!.season
  const name = driver.firstName + ' ' + driver.lastName
  return (
    <section className="glass rounded-2xl px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold">{name}</h2>
          {entry ? <p className="mt-1 text-sm text-ink-secondary">
            {entry.teams.join(' / ')}{entry.position && ' · P' + entry.position}{entry.points && ' · ' + entry.points + ' pts'}
          </p> : <p className="mt-1 text-sm text-ink-muted">
            {year.season < debut ? 'First raced in ' + debut : 'No entries in ' + year.season}
          </p>}
        </div>
        {entry ? <Link className="dashboard-link" href={'/driver/' + code + '?season=' + year.season}>Full season <ArrowRight size={16} /></Link>
          : <Link className="dashboard-link" href={'/archive?season=' + appearances[0].season}>View {appearances[0].season} <ArrowRight size={16} /></Link>}
      </div>
      <details className="mt-3 border-t border-border pt-3">
        <summary className="cursor-pointer text-sm font-semibold text-brand">Driver history · {appearances.length} {appearances.length === 1 ? 'season' : 'seasons'}</summary>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {appearances.map(item => <li key={item.season}>
            <Link href={'/driver/' + code + '?season=' + item.season} className="flex gap-3 rounded-xl bg-canvas p-3 text-sm hover:bg-surface-raised">
              <span className="font-bold">{item.season}</span>
              <span className="flex-1 text-ink-secondary">{item.drivers[code].teams.join(' / ')}</span>
              <ArrowRight size={16} className="shrink-0" />
            </Link>
          </li>)}
        </ul>
      </details>
    </section>
  )
}

export default function Archive({ years }: { years: ArchiveYear[] }) {
  const params = useSearchParams()
  const router = useRouter()
  const { automatic } = useSeason()
  const hydrated = useHydrated()
  const profile = usePitWallStore(state => state.onboardingComplete)
  const driverCode = usePitWallStore(state => state.driverCode)
  const available = years.filter(item => item.season < automatic)
  const requested = params.get('season')
  const year = requested ? available.find(item => String(item.season) === requested) : available[0]
  const view = params.get('view')
  const replay = view === 'replay' && Boolean(year && year.season >= 2023)
  const selected = replay ? 'replay' : view === 'races' ? 'races' : 'standings'
  const href = (season: number, panel = selected) => '/archive?season=' + season + '&view=' + panel
  const calls = chronologicalMoments.filter(item => item.season === year?.season)
  return (
    <main className="mx-auto max-w-[90rem] space-y-5 px-4 py-5 sm:px-8 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Link href={hydrated && profile ? '/dashboard' : '/'} className="dashboard-link"><ArrowLeft size={16} /> The Pit Wall</Link>
        <ThemeToggle />
      </header>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">F1 Archive</h1>
        {hydrated && year && <div className="flex items-center gap-2">
          <button type="button" aria-label="Previous season" disabled={year === available.at(-1)} onClick={() => router.push(href(year.season - 1))} className="grid size-11 place-items-center rounded-xl border border-border disabled:opacity-40"><ChevronLeft size={18} /></button>
          <select aria-label="Archive season" value={year.season} onChange={event => router.push(href(Number(event.target.value)))} className="min-h-11 rounded-xl border border-border bg-surface px-3 font-bold">
            {available.map(item => <option key={item.season} value={item.season}>{item.season}</option>)}
          </select>
          <button type="button" aria-label="Next season" disabled={year === available[0]} onClick={() => router.push(href(year.season + 1))} className="grid size-11 place-items-center rounded-xl border border-border disabled:opacity-40"><ChevronRight size={18} /></button>
        </div>}
      </div>
      {!hydrated ? <p role="status">Loading archive…</p> : !year ? <div className="glass rounded-2xl p-5">
        <p>{requested === String(automatic) ? 'F1 ' + automatic + ' is on the Pit Wall.' : 'This season is outside the archive.'}</p>
        <Link className="dashboard-link mt-3" href="/archive">Browse archived seasons</Link>
      </div> : <ArchiveSeason.Provider value={year.season}>
        <div className={driverCode ? 'grid gap-3 sm:grid-cols-2' : 'grid gap-3'}>
          <div className="glass rounded-2xl border-t-2 border-t-brand p-5">
            <p className="text-sm text-ink-muted">{year.season} · {year.races} Grands Prix</p>
            <h2 className="mt-1 text-2xl font-bold">{year.champion}</h2>
            <p className="text-sm text-ink-secondary">Drivers’ champion</p>
            {year.constructor && <p className="mt-3 text-sm text-ink-secondary">Constructors’ champion · <strong>{year.constructor}</strong></p>}
          </div>
          <DriverHistory years={available} year={year} />
        </div>
        <nav aria-label="Archive sections" className="flex flex-wrap gap-2">
          {['standings', 'races', ...(year.season >= 2023 ? ['replay'] : [])].map(panel => (
            <Link key={panel} href={href(year.season, panel)} aria-current={selected === panel ? 'page' : undefined} className="rounded-xl border border-border px-4 py-3 text-sm font-semibold hover:bg-surface-raised aria-[current=page]:bg-brand aria-[current=page]:text-brand-ink">
              {panel === 'standings' ? 'Standings' : panel === 'races' ? 'Race weekends' : 'Replay'}
            </Link>
          ))}
          {calls.length > 0 && <Link className="dashboard-link px-3" href={'/moments?season=' + year.season}>{year.season} race calls · {calls.length} <ArrowRight size={16} /></Link>}
        </nav>
        <div key={year.season} className="space-y-5">
          {selected === 'standings' && <>
            <StandingsSection />
            <ChampionshipProgression />
            {year.drivers[driverCode] && <TeammateBattle />}
          </>}
          {selected === 'races' && <><OverviewSection /><div id="calendar"><CalendarSection /></div></>}
          {selected === 'replay' && <RaceReplay key={params.get('round')} initialRound={params.get('round')} />}
        </div>
        <footer className="text-xs text-ink-muted">
          Data from <a className="underline" href={archiveAttribution.sourceUrl}>F1DB {archiveAttribution.release}</a> · <a className="underline" href={archiveAttribution.licenseUrl}>CC BY 4.0</a>
        </footer>
      </ArchiveSeason.Provider>}
    </main>
  )
}
