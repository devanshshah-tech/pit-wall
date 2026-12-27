'use client'

import CountryFlag from '@/components/ui/CountryFlag'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import { ArrowUp, Flag } from 'lucide-react'
import { usePitWallStore } from '@/lib/store'
import { DRIVERS, TEAMS } from '@/lib/teams'
import { useSeason } from '@/lib/use-season'
import Link from 'next/link'
import { useHydrated } from '@/lib/use-hydrated'
import Ticker from '@/components/dashboard/Ticker'
import StatStrip from '@/components/dashboard/StatStrip'
import WeekendFrontpage from '@/components/dashboard/WeekendFrontpage'
import ThemeToggle from '@/components/ui/ThemeToggle'
import { titleCase } from '@/lib/utils'
import DataAvailability from '@/components/dashboard/DataAvailability'
import { hasHistorySeason, historySource } from '@/lib/history-source'
import { inviteFromFragment, leagueInvitePath } from '@/lib/league-invite'

// Below-the-fold sections are code-split so the hero paints on a small bundle.
const SectionFallback = () => (
  <div className="glass rounded-2xl h-72 animate-pulse" />
)
const dyn = (loader: Parameters<typeof dynamic>[0]) =>
  dynamic(loader, { loading: SectionFallback })

const DriverSpotlight = dyn(() => import('@/components/dashboard/driver/DriverSpotlight'))
const TeammateBattle = dyn(() => import('@/components/dashboard/driver/TeammateBattle'))
const OverviewSection = dynamic(() => import('@/components/dashboard/overview/OverviewSection'), { loading: SectionFallback })
const StandingsSection = dyn(() => import('@/components/dashboard/standings/StandingsSection'))
const ChampionshipProgression = dyn(() => import('@/components/dashboard/standings/ChampionshipProgression'))
const LastRaceSection = dyn(() => import('@/components/dashboard/last-race/LastRaceSection'))
const RaceReplay = dynamic(() => import('@/components/dashboard/replay/RaceReplay'), { loading: SectionFallback })
const LiveRaceCentre = dyn(() => import('@/components/dashboard/live/LiveRaceCentre'))
const PredictionLeagues = dynamic(() => import('@/components/dashboard/predictions/PredictionLeagues'), { loading: SectionFallback })
const CalendarSection = dyn(() => import('@/components/dashboard/calendar/CalendarSection'))
const PaddockIntel = dyn(() => import('@/components/dashboard/paddock/PaddockIntel'))

const NAV_LINKS = [
  { label: 'Race Weekend', href: '#overview' },
  { label: 'Live Timing', href: '#live' },
  { label: 'Your Driver', href: '#driver' },
  { label: 'Standings', href: '#standings' },
  { label: 'Last Race', href: '#last-race' },
  { label: 'Replay', href: '#replay' },
  { label: 'Calendar', href: '#calendar' },
  { label: 'Predictions', href: '#predictions' },
  { label: 'Paddock Intel', href: '#paddock' },
]

export default function DashboardPage() {
  const router = useRouter()
  const { season, completed } = useSeason()
  const { onboardingComplete, accentColour, userName, driverCode, teamId } = usePitWallStore()
  const mounted = useHydrated()
  const controlsRef = useRef<HTMLElement>(null)
  const [showBackToTop, setShowBackToTop] = useState(false)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [predictionsOpen, setPredictionsOpen] = useState(false)
  const [replay, setReplay] = useState<{ season: number; round: string; request: number }>()
  const [activeSection, setActiveSection] = useState('')

  const driver = DRIVERS.find(d => d.code === driverCode)
  const team = TEAMS[teamId]

  const driverPill =
    driver && team ? (
      <div className="flex items-center gap-2 px-2.5 py-1 sm:px-3.5 sm:py-2 rounded-full bg-accent/[0.09] border border-accent/[0.21] whitespace-nowrap">
        <CountryFlag code={driver.countryCode} label={driver.nationality} className="w-5" />
        <span className="text-accent text-sm font-bold">{driver.code}</span>
        <span className="text-ink-muted text-sm">{team.shortName}</span>
      </div>
    ) : null

  const editButton = (
    <button
      onClick={() => router.push('/profile')}
      className="flex-none min-h-9 text-ink-muted hover:text-white transition-colors text-xs font-semibold bg-transparent cursor-pointer whitespace-nowrap"
    >
      / edit profile
    </button>
  )


  useEffect(() => {
    const timer = setTimeout(() => {
      if (mounted && !onboardingComplete) {
        const invite = inviteFromFragment(window.location.hash)
        router.replace(invite ? leagueInvitePath(invite) : '/')
      }
    }, 200)
    return () => clearTimeout(timer)
  }, [mounted, onboardingComplete, router])

  useEffect(() => {
    if (!mounted || !onboardingComplete || !accentColour) return
    const root = document.documentElement
    root.style.setProperty('--team-color', accentColour)
    return () => { root.style.removeProperty('--team-color') }
  }, [accentColour, mounted, onboardingComplete])

  useEffect(() => {
    const controls = controlsRef.current
    if (!mounted || !onboardingComplete || !controls) return
    const root = document.documentElement
    const sections = NAV_LINKS.map(({ href }) => ({
      href, element: document.getElementById(href.slice(1)), top: Infinity,
    }))
    let headerHeight = 0
    let previousSection = ''
    let showTop = false
    const updateScroll = () => {
      const scrollY = window.scrollY
      const line = scrollY + headerHeight + 48
      const currentSection = sections.findLast(section => section.top <= line)?.href ?? ''
      if (previousSection !== currentSection) {
        previousSection = currentSection
        setActiveSection(currentSection)
      }
      if (showTop !== (scrollY > 300)) {
        showTop = scrollY > 300
        setShowBackToTop(showTop)
      }
    }
    // Measure only when the layout changes, including lazy-loaded panels.
    const measure = () => {
      const height = controls.offsetHeight
      const scrollY = window.scrollY
      for (const section of sections) {
        if (section.element) section.top = section.element.getBoundingClientRect().top + scrollY
      }
      if (height !== headerHeight) {
        headerHeight = height
        root.style.setProperty('--dashboard-header-height', `${height}px`)
      }
      updateScroll()
    }
    const observer = new ResizeObserver(measure)
    observer.observe(controls)
    const main = document.getElementById('dashboard-main')
    if (main) observer.observe(main)
    for (const section of sections) {
      if (section.element) observer.observe(section.element)
    }
    measure()
    window.addEventListener('scroll', updateScroll, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', updateScroll)
      root.style.removeProperty('--dashboard-header-height')
    }
  }, [mounted, onboardingComplete])

  const backToTop = () => {
    controlsRef.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }

  useEffect(() => {
    const openDestination = () => {
      if (window.location.hash === '#calendar') setCalendarOpen(true)
      if (window.location.hash === '#predictions') setPredictionsOpen(true)
    }
    openDestination()
    window.addEventListener('hashchange', openDestination)
    return () => window.removeEventListener('hashchange', openDestination)
  }, [])

  if (!mounted || !onboardingComplete) return null

  const openCalendar = () => setCalendarOpen(true)
  const openPredictions = () => setPredictionsOpen(true)
  const replayRound = replay?.season === season ? replay.round : undefined

  return (
    <div id="dashboard-top" className="dashboard-shell bg-canvas min-h-screen">

      <header ref={controlsRef} tabIndex={-1} aria-label="Dashboard controls" className="sticky top-0 z-50 border-b border-border bg-canvas">
        <a href="#dashboard-main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-3 focus:text-brand-ink">Skip to dashboard</a>
        <Ticker />
        <div className="mx-auto max-w-[90rem] px-3 sm:px-6 lg:px-10">
          <div className="flex items-center justify-between gap-2 py-2 sm:gap-4 sm:py-3">
            <a href="#dashboard-top" onClick={event => { event.preventDefault(); backToTop() }} className="flex shrink-0 items-center gap-2 text-white">
              <span className="grid size-8 place-items-center rounded-[.65rem] bg-brand text-brand-ink sm:size-9"><Flag size={18} aria-hidden="true" /></span>
              <span className="text-[.74rem] font-black tracking-[-0.055em] uppercase max-[359px]:sr-only sm:text-base">The Pit Wall</span>
            </a>
            <div className="flex items-center gap-1.5 sm:gap-3">
              {[{ href: '/archive', label: 'F1 Archive' }, { href: '/moments', label: 'My Calls' }].map(({ href, label }) => (
                <Link key={href} href={href} className="inline-flex min-h-11 items-center whitespace-nowrap rounded-xl border border-border bg-surface px-2 text-xs font-semibold text-white hover:bg-surface-raised sm:px-3 sm:text-sm">{label}</Link>
              ))}
              <ThemeToggle />
            </div>
          </div>

          {/* All dashboard destinations remain reachable on narrow screens. */}
          <nav aria-label="Dashboard sections" className="flex gap-1 overflow-x-auto whitespace-nowrap -mx-1 px-1 py-1 min-w-0 sm:gap-2">
              {NAV_LINKS.map(link => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={link.href === '#calendar' ? openCalendar : link.href === '#predictions' ? openPredictions : undefined}
                  aria-current={activeSection === link.href ? 'location' : undefined}
                  className="flex min-h-9 flex-none items-center rounded-lg px-2.5 text-[.79rem] font-semibold text-ink-muted transition-colors hover:bg-surface-raised hover:text-white focus-visible:outline-offset-[-2px] aria-[current=location]:bg-brand/12 aria-[current=location]:text-brand sm:min-h-10 sm:px-3 sm:text-sm"
                >
                  {link.label}
                </a>
              ))}
          </nav>
        </div>
      </header>

      <main id="dashboard-main" tabIndex={-1} className="mx-auto max-w-[90rem] px-3 pb-12 pt-5 sm:px-6 sm:pt-7 lg:px-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2 sm:mb-5">
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight sm:text-2xl"><span className="[overflow-wrap:anywhere]">{titleCase(userName)}&apos;s</span> Pit Wall</h1>
            <p className="mt-1 text-xs text-ink-muted">F1 {season}{completed ? ' · Season complete' : ''}</p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">{driverPill}{editButton}</div>
        </div>
        <WeekendFrontpage season={season} onCalendar={openCalendar} onPredictions={openPredictions} onReplay={round => {
          setReplay(previous => ({ season, round, request: (previous?.request ?? 0) + 1 }))
        }} />
        <div className="mt-6 mb-7"><StatStrip /></div>
        <div className="flex flex-col gap-8 sm:gap-12">
          <DataAvailability />
          <section id="overview"><OverviewSection onCalendar={openCalendar} /></section>
          <section id="live"><LiveRaceCentre /></section>
          <section id="driver" className="space-y-6"><DriverSpotlight /><details className="glass rounded-2xl"><summary className="cursor-pointer px-5 py-4 font-semibold">Compare drivers</summary><TeammateBattle /></details></section>
          <section id="standings" className="space-y-6"><StandingsSection /><ChampionshipProgression /></section>
          <section id="last-race"><LastRaceSection /></section>
          <section id="replay"><RaceReplay key={replay?.request} initialRound={replayRound} autoLoad={Boolean(replayRound)} /></section>
          <section id="calendar" className="glass rounded-2xl">
            <button type="button" className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left font-semibold" aria-expanded={calendarOpen} aria-controls="season-calendar" onClick={() => setCalendarOpen(open => !open)}>
              {season} calendar <span className="text-sm text-brand">{calendarOpen ? 'Hide rounds' : 'View all rounds'}</span>
            </button>
            <div id="season-calendar" hidden={!calendarOpen} className="p-3 sm:p-5">{calendarOpen && <CalendarSection />}</div>
          </section>
          <section id="predictions"><PredictionLeagues open={predictionsOpen} /></section>
          <section id="paddock"><PaddockIntel /></section>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-6 px-[clamp(1.25rem,5vw,5rem)] border-t border-white/[0.06] mt-8">
        <div className="max-w-[90rem] mx-auto text-center text-ink-muted text-xs">
          <span className="font-bold text-white">The Pit Wall</span>
          {' '}· F1 {season}
          {hasHistorySeason(season) && <p className="mt-2">Completed season data from <a href={historySource.releaseUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">F1DB {historySource.release}</a> · <a href={historySource.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">CC BY 4.0</a>.</p>}
        </div>
      </footer>
      {showBackToTop && <button type="button" onClick={backToTop} aria-label="Back to top" title="Back to top" className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] sm:right-6 sm:bottom-6 z-40 grid place-items-center size-12 rounded-full bg-surface-raised text-white border border-white/25 shadow-lg shadow-black/40 hover:text-accent hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"><ArrowUp size={22} aria-hidden="true" /></button>}
    </div>
  )
}
