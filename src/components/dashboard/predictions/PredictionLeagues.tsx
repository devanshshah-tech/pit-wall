'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { Copy, Link2, Trophy, Users } from 'lucide-react'
import { usePitWallStore } from '@/lib/store'
import { fetchJson } from '@/lib/api-client'
import { useSeason } from '@/lib/use-season'
import { useLeagueList } from '@/lib/use-leagues'
import { inviteFromFragment, leagueInvitePath } from '@/lib/league-invite'
import type { LeagueDetail, LeagueSummary, LeagueRound, Podium } from '@/lib/league-types'

interface LeagueDetailResponse { configured: boolean; detail: LeagueDetail }
interface ActionResponse { leagueId?: string; invite?: string; saved?: boolean; error?: string }

async function sendAction(body: object): Promise<ActionResponse> {
  const response = await fetch('/api/leagues', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await response.json() as ActionResponse
  if (!response.ok) throw new Error(data.error ?? 'Request failed')
  return data
}

function LeagueSettings({ league, onRemoved }: { league: LeagueSummary; onRemoved: () => Promise<void> }) {
  const [confirmation, setConfirmation] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const action = league.owner ? 'delete' : 'leave'
  const label = league.owner ? 'Delete league' : 'Leave league'
  async function remove(event: React.FormEvent) {
    event.preventDefault()
    if (pending || confirmation !== league.name) return
    setPending(true)
    setError('')
    try {
      await sendAction({ action, leagueId: league.id, confirmation })
      await onRemoved()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to update membership.')
      setPending(false)
    }
  }
  return (
    <details className="rounded-xl border border-border p-4">
      <summary className="cursor-pointer font-semibold text-white">League settings</summary>
      <form onSubmit={remove} className="mt-4 space-y-3">
        <p className="text-sm text-ink-secondary break-words">
          {league.owner
            ? `Deleting ${league.name} (${league.season}) permanently removes all members’ predictions and scores and disables invitations.`
            : `Leaving ${league.name} (${league.season}) permanently removes your predictions and scores from this league.`}
        </p>
        <label className="flex flex-col gap-2 text-sm text-ink-muted break-words">
          Type {league.name} to confirm
          <input autoComplete="off" value={confirmation} onChange={event => setConfirmation(event.target.value)}
            className="min-w-0 max-w-md rounded-lg border border-border bg-surface px-3 py-2 text-white" />
        </label>
        <button type="submit" disabled={pending || confirmation !== league.name}
          className="rounded-lg border border-red-500 px-4 py-2 font-semibold text-white disabled:opacity-40">
          {pending ? 'Updating…' : label}
        </button>
        {error && <p role="alert" className="text-sm text-ink-secondary">{error}</p>}
      </form>
    </details>
  )
}

function PublicName({ league, onSaved }: { league: LeagueSummary; onSaved: () => Promise<unknown> }) {
  const suggested = usePitWallStore(state => state.userName)
  const [name, setName] = useState(league.displayName.startsWith('Fan ') ? suggested : league.displayName)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  async function save(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      await sendAction({ action: 'nickname', leagueId: league.id, name })
      await onSaved()
      setMessage('Public nickname updated.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save nickname.') }
    finally { setPending(false) }
  }
  return (
    <details className="rounded-xl border border-border p-4">
      <summary className="cursor-pointer font-semibold">Choose a public nickname</summary>
      <form onSubmit={save} className="mt-3 space-y-3">
        <p className="text-sm text-ink-muted">Everyone in PIT-League can see this name. You can keep your generated alias instead.</p>
        <label className="flex max-w-md flex-col gap-2 text-sm">Public nickname
          <input value={name} maxLength={24} onChange={event => setName(event.target.value)} className="rounded-lg border border-border bg-surface p-3" />
        </label>
        <button disabled={pending || !name.trim()} className="dashboard-link">Save nickname</button>
        <p role="status" className="text-sm text-ink-secondary">{message}</p>
      </form>
    </details>
  )
}

function ReportName({ leagueId, memberId }: { leagueId: string; memberId: string }) {
  const [status, setStatus] = useState('')
  async function report() {
    setStatus('Sending…')
    try {
      await sendAction({ action: 'report', leagueId, memberId })
      setStatus('Reported')
    } catch { setStatus('Try again') }
  }
  return <button type="button" disabled={status === 'Reported' || status === 'Sending…'} onClick={report}
    className="block text-xs text-ink-muted underline underline-offset-2">{status || 'Report name'}</button>
}

function PickForm({ detail, round, onSaved }: { detail: LeagueDetail; round: LeagueRound; onSaved: () => Promise<unknown> }) {
  const existing = detail.picks.find(pick => pick.memberId === detail.league.memberId && pick.round === round.round)
  const [podium, setPodium] = useState<Podium>(existing?.podium ?? ['', '', ''])
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (round.locked || now >= Date.parse(round.deadline)) return
    const timer = setTimeout(() => setNow(Date.now()), Math.min(60_000, Date.parse(round.deadline) - now))
    return () => clearTimeout(timer)
  }, [now, round.deadline, round.locked])
  const locked = round.locked || Date.parse(round.deadline) <= now
  useEffect(() => {
    if (locked && !round.locked) void onSaved()
  }, [locked, round.locked, onSaved])
  const valid = podium.every(Boolean) && new Set(podium).size === 3

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (saving || !valid || Date.now() >= Date.parse(round.deadline)) return
    setSaving(true)
    setMessage('')
    try {
      await sendAction({ action: 'predict', leagueId: detail.league.id, round: round.round, podium })
      await onSaved()
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Prediction could not be saved') } finally { setSaving(false) }
  }

  const count = podium.filter(Boolean).length
  const unchanged = existing?.podium.every((code, index) => code === podium[index])
  const positions = ['Winner', 'Second place', 'Third place']
  const deadline = new Date(round.deadline).toLocaleString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  })

  function choose(index: number, code: string) {
    const next = [...podium] as Podium
    const previous = next.indexOf(code)
    if (code && previous !== -1) next[previous] = next[index]
    next[index] = code
    setPodium(next)
    setMessage('')
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-white">Your podium</h3>
        <span role="status" className="text-sm font-semibold text-ink-secondary">
          {locked ? (existing ? 'Submitted' : 'No pick') : unchanged ? 'Saved' : count + ' of 3 selected'}
        </span>
      </div>
      <p className="text-sm text-ink-secondary">
        {locked ? 'Closed' : 'Closes'} · {deadline}
      </p>
      {locked && !existing ? <p className="text-sm text-ink-muted">You didn’t submit a prediction for this race.</p> :
        (locked && existing ? existing.podium : podium).map((code, index) => (
          <div key={index} className="flex items-center gap-3">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-white/5 font-bold text-white">
              P{index + 1}
            </span>
            {locked ? <span className="break-words text-sm font-semibold">
              {detail.drivers.find(driver => driver.code === code)?.name ?? code}
            </span> : <select aria-label={positions[index]} value={code} disabled={saving}
              onChange={event => choose(index, event.target.value)}
              className="min-h-11 w-0 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-white">
              <option value="">Choose driver</option>
              {detail.drivers.map(driver => <option key={driver.code} value={driver.code}>{driver.name}</option>)}
            </select>}
          </div>
        ))}
      {!locked && <>
        <button type="submit" disabled={!valid || saving || unchanged}
          className="prediction-submit min-h-11 w-full rounded-lg border px-4 py-2 font-bold">
          {saving ? 'Saving…' : unchanged ? 'Prediction saved' : existing ? 'Update prediction' : 'Save prediction'}
        </button>
        <p className="text-sm text-ink-muted">
          Select a driver already on your podium to swap positions.
        </p>
      </>}
      {message && <p role="status" className="text-sm text-ink-secondary">{message}</p>}
    </form>
  )
}

function LeagueView({ detail, invite, onInvite, onSaved }: { detail: LeagueDetail; invite: string | null; onInvite: (code: string) => void; onSaved: () => Promise<unknown> }) {
  const [roundNumber, setRoundNumber] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [rotating, setRotating] = useState(false)
  const { league, rounds, leaderboard, picks, members } = detail
  const ownScore = leaderboard.find(member => member.id === league.memberId)
  const round = rounds.find(item => item.round === roundNumber) ?? rounds.find(item => !item.locked) ?? rounds.at(-1)
  const revealed = round?.locked ? picks.filter(pick => pick.round === round.round) : []

  async function newInvite() {
    setRotating(true)
    try { const result = await sendAction({ action: 'invite', leagueId: league.id }); if (result.invite) onInvite(result.invite); setMessage('New invitation generated.') } catch (error) { setMessage(error instanceof Error ? error.message : 'Invitation unavailable') } finally { setRotating(false) }
  }

  async function copyInvite(mode: 'code' | 'link') {
    if (!invite) return
    try {
      const value = mode === 'link' ? new URL(leagueInvitePath(invite), window.location.origin).href : invite
      await navigator.clipboard.writeText(value)
      setMessage(mode === 'link' ? 'Invitation link copied.' : 'Invite copied.')
    } catch { setMessage('Select and copy the invite code.') }
  }

  return (
    <div className="mt-4 space-y-4">
      <div className="min-w-0"><h3 className="flex items-center gap-2 text-xl font-bold text-white"><Users size={20} aria-hidden="true" className="shrink-0" /><span className="min-w-0 break-words">{league.name}</span></h3><p className="mt-1 text-sm text-ink-muted break-words">{league.global ? 'Global · ' : 'Private · '}{league.season} · {members.length} member{members.length === 1 ? '' : 's'} · {league.displayName}</p></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4 rounded-xl border border-border p-4 sm:p-5">
          {!round ? <p className="text-ink-muted">The season schedule is not available yet.</p> : <>
            <label className="flex flex-col gap-2 text-sm text-ink-muted">
              Race
              <select id="prediction-round" value={round.round} onChange={event => setRoundNumber(Number(event.target.value))}
                className="min-h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 font-semibold text-white">
                {rounds.map(item => <option key={item.round} value={item.round}>
                  R{item.round} · {item.name}{item.locked ? ' (closed)' : ''}
                </option>)}
              </select>
            </label>
            <PickForm key={round.round} detail={detail} round={round} onSaved={onSaved} />
          </>}
          <details className="border-t border-border pt-3 text-sm text-ink-secondary">
            <summary className="cursor-pointer font-semibold">How scoring works</summary>
            <p className="mt-2">Earn 3 points for each exact position and 1 point for each driver on the podium in a different position. Maximum 9 points per race.</p>
            <p className="mt-2">{detail.scoringAvailable ? 'Scores use published official results.' : 'Some race results are temporarily unavailable.'}</p>
          </details>
        </div>
        <div className="min-w-0 space-y-4">
          <div className="overflow-hidden rounded-xl border border-border">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
              <h3 className="flex items-center gap-2 font-bold text-white">
                <Trophy size={18} className="text-accent" aria-hidden="true" />Leaderboard
              </h3>
              {ownScore && <p className="text-sm font-semibold text-accent">Your score · {ownScore.points} pts</p>}
            </div>
            <div className="max-h-80 overflow-auto" tabIndex={0} role="region" aria-label="League standings">
              <table className="w-full table-fixed text-left text-sm">
                <thead className="sticky top-0 bg-surface text-ink-muted">
                  <tr>
                    <th scope="col" className="p-3">Member</th>
                    <th scope="col" className="w-16 py-3 text-center">Races</th>
                    <th scope="col" className="w-14 py-3 pr-3 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {leaderboard.map(member => {
                    const mine = member.id === league.memberId
                    return <tr key={member.id} className={mine ? 'bg-accent/10 text-accent' : ''}>
                      <td className="break-words p-3">{member.displayName}{mine && ' (you)'}
                        {league.global && !mine && <ReportName leagueId={league.id} memberId={member.id} />}
                      </td>
                      <td className="text-center tabular-nums">{member.scoredPicks}</td>
                      <td className="pr-3 text-right font-bold tabular-nums">{member.points}</td>
                    </tr>
                  })}
                </tbody>
              </table>
            </div>
            {round && !round.locked && <p className="border-t border-border p-4 text-sm text-ink-muted">
              Other members’ picks appear after the deadline.
            </p>}
          </div>
          {league.global && <PublicName league={league} onSaved={onSaved} />}
        </div>
      </div>
      {league.owner && <button disabled={rotating} type="button" onClick={newInvite} className="dashboard-link">{rotating ? "Generating…" : "Generate new invite"}</button>}
      {league.owner && <p className="text-xs text-ink-muted">Generating a new invite invalidates previous invite codes. Existing members retain access.</p>}
      {invite && <div className="flex flex-wrap items-center gap-3 bg-white/5 border border-white/15 p-3 rounded-lg"><code className="text-sm text-white break-all">{invite}</code><button type="button" onClick={() => void copyInvite('code')} className="flex gap-2 items-center text-sm text-accent"><Copy size={15} aria-hidden="true" />Copy invite</button><button type="button" onClick={() => void copyInvite('link')} className="flex gap-2 items-center text-sm text-accent"><Link2 size={15} aria-hidden="true" />Copy invitation link</button></div>}
      {message && <p role="status" className="text-sm text-ink-muted">{message}</p>}
      {round?.locked && <div className="rounded-xl border border-white/10 p-4"><h3 className="font-semibold text-white">Round predictions · P1 / P2 / P3</h3>{revealed.length ? <ul className="mt-3 space-y-2">{revealed.map(pick => <li key={pick.memberId} className="text-sm text-ink-secondary flex flex-wrap justify-between gap-2"><span className="min-w-0 break-words">{members.find(member => member.id === pick.memberId)?.displayName}</span><span className="font-mono shrink-0">{pick.podium.join(' · ')}</span></li>)}</ul> : <p className="text-sm text-ink-muted mt-2">Nobody has submitted a prediction.</p>}</div>}
    </div>
  )
}

export default function PredictionLeagues({ open }: { open: boolean }) {
  const { current, season, automatic } = useSeason()
  const { userName } = usePitWallStore()
  const panel = useRef<HTMLElement>(null)
  const [inView, setInView] = useState(false)
  const [initialInvite] = useState(() => typeof window === 'undefined' ? null : inviteFromFragment(window.location.hash))
  const [invitationPending, setInvitationPending] = useState(Boolean(initialInvite))
  const [expanded, setOpened] = useState(Boolean(initialInvite))
  const opened = open || expanded
  const [selection, setSelection] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [displayName, setDisplayName] = useState(userName)
  const [inviteInput, setInviteInput] = useState(initialInvite ?? '')
  const [leagueSeasonChoice, setLeagueSeason] = useState<number | null>(null)
  const leagueSeason = leagueSeasonChoice !== null && leagueSeasonChoice >= current && leagueSeasonChoice <= current + 1 ? leagueSeasonChoice : Math.max(current, season)
  const [invite, setInvite] = useState<{ leagueId: string; code: string } | null>(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const { data, error, isLoading, mutate } = useLeagueList(automatic)
  const leagues = data?.leagues ?? []
  const leagueId = leagues.find(league => league.id === selection)?.id ?? data?.leagueId ?? leagues[0]?.id
  const { data: leagueResponse, error: detailError, isLoading: detailLoading, mutate: refresh } = useSWR(
    opened && leagueId ? `/api/leagues?league=${encodeURIComponent(leagueId)}` : null,
    fetchJson<LeagueDetailResponse>,
    { refreshInterval: inView ? 60_000 : 0, revalidateOnFocus: inView, revalidateOnReconnect: inView, errorRetryCount: 1 },
  )

  useEffect(() => {
    if (!opened || !panel.current) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
    observer.observe(panel.current)
    return () => observer.disconnect()
  }, [opened])

  useEffect(() => {
    if (inView && leagueId && !document.hidden) void refresh()
  }, [inView, leagueId, refresh])

  useEffect(() => {
    if (!initialInvite || inviteFromFragment(window.location.hash) !== initialInvite) return
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#predictions`)
    document.getElementById('predictions')?.scrollIntoView({ block: 'start' })
  }, [initialInvite])

  async function perform(action: 'create' | 'join') {
    setPending(true)
    setMessage('')
    try {
      const result = await sendAction(action === 'create' ? { action, name, displayName, season: leagueSeason } : { action, invite: inviteInput, displayName })
      if (result.leagueId) { setSelection(result.leagueId); if (result.invite) setInvite({ leagueId: result.leagueId, code: result.invite }) }
      if (action === 'join') { setInvitationPending(false); setInviteInput('') }
      setMessage(action === 'create' ? 'League created.' : 'League joined.')
      await mutate()
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Request failed') } finally { setPending(false) }
  }

  const refreshLeague = useCallback(async () => {
    const updated = await refresh()
    const prompt = data?.nextPrediction
    if (!updated || !prompt || updated.detail.league.id !== data.leagueId) return
    const saved = updated.detail.picks.some(pick => pick.memberId === updated.detail.league.memberId && pick.round === prompt.round)
    if (saved !== prompt.saved) {
      await mutate({ ...data, nextPrediction: { ...prompt, saved } }, { revalidate: false })
    }
  }, [data, mutate, refresh])

  async function onRemoved() {
    const removed = leagueResponse?.detail.league
    if (!removed || !data) return
    setSelection(null)
    setInvite(null)
    setMessage(removed.owner ? 'League deleted.' : 'You left the league.')
    await mutate({ ...data, leagues: leagues.filter(item => item.id !== removed.id) }, { revalidate: false })
    await refresh(undefined, { revalidate: false })
  }

  return (
    <section ref={panel} className="glass rounded-2xl p-3 sm:p-5 md:p-8 border-t-2 border-t-accent" aria-labelledby="predictions-title">
      <div className="flex flex-wrap items-start gap-3 justify-between"><div><h2 id="predictions-title" className="text-2xl font-bold text-white">Prediction leagues</h2><p className="text-sm text-ink-muted mt-1">Pick the top three before lights out.</p></div>{!opened && <button type="button" onClick={() => setOpened(true)} className="px-4 py-2 rounded-lg border border-accent/50 bg-accent/10 text-accent font-semibold">Open predictions</button>}</div>
      {opened && (isLoading ? <p role="status" className="mt-5 text-ink-muted">Loading leagues…</p> : error ? <p role="status" className="mt-5 text-ink-muted">Leagues are temporarily unavailable. <button type="button" className="text-accent underline" onClick={() => void mutate()}>Retry</button></p> : !data?.configured ? <p role="status" className="mt-5 text-ink-muted">Online prediction leagues are not available yet.</p> : <>
        {data.local && <p className="mt-4 text-xs text-ink-muted">Local leagues are stored on this computer. Shared online leagues require a hosted PostgreSQL database.</p>}
        {leagues.length > 1 && <label className="flex flex-col gap-1 mt-5 text-sm text-ink-muted">Your leagues<select aria-label="Your leagues" value={leagueId} onChange={event => setSelection(event.target.value)} className="bg-surface border border-white/20 rounded-lg px-3 py-2 text-white w-full sm:max-w-md">{leagues.map(league => <option key={league.id} value={league.id}>{league.name} · {league.season}{league.global ? ' · Global' : ' · Private'}</option>)}</select></label>}
        {detailLoading && <p role="status" className="mt-5 text-ink-muted">Loading league…</p>}
        {detailError && <p role="status" className="mt-5 text-ink-muted">League details temporarily unavailable. <button type="button" className="text-accent underline" onClick={() => void refresh()}>Retry</button></p>}
        {message && <p role="status" className="mt-4 text-sm text-ink-secondary">{message}</p>}
        <div>
          {leagueResponse?.detail && <LeagueView key={leagueResponse.detail.league.id} detail={leagueResponse.detail} invite={invite?.leagueId === leagueId ? invite.code : null} onInvite={code => setInvite({ leagueId: leagueResponse.detail.league.id, code })} onSaved={refreshLeague} />}
          {leagueResponse?.detail && !leagueResponse.detail.league.global && <LeagueSettings key={leagueId} league={leagueResponse.detail.league} onRemoved={onRemoved} />}
        </div>
        <details open={leagues.length === 0 || invitationPending ? true : undefined} className="mt-6 rounded-xl border border-white/10 p-4"><summary className="font-bold cursor-pointer text-white">Create or join a private league</summary>{invitationPending && <p className="text-sm text-ink-muted mt-3">Your invitation code is ready. Enter a display name and choose Join league.</p>}<label className="flex flex-col gap-1 text-sm text-ink-muted mt-4">Your display name<input value={displayName} maxLength={40} onChange={event => setDisplayName(event.target.value)} className="bg-surface border border-white/20 rounded-lg px-3 py-2 text-white" /></label><div className="grid md:grid-cols-2 gap-4 mt-4">
          <form className="space-y-3" onSubmit={event => { event.preventDefault(); void perform('create') }}><label className="flex flex-col gap-1 text-sm text-ink-muted">League name<input value={name} maxLength={60} onChange={event => setName(event.target.value)} className="bg-surface border border-white/20 rounded-lg px-3 py-2 text-white" required /></label><label className="flex flex-col gap-1 text-sm text-ink-muted">Season<select aria-label="League season" value={leagueSeason} onChange={event => setLeagueSeason(Number(event.target.value))} className="bg-surface border border-white/20 rounded-lg px-3 py-2 text-white"><option value={current}>{current}</option><option value={current + 1}>{current + 1}</option></select></label><button type="submit" disabled={pending || !name.trim() || !displayName.trim()} className="px-4 py-2 rounded-lg border border-accent/50 bg-accent/10 text-accent disabled:opacity-40">Create league</button></form>
          <form className="space-y-3" onSubmit={event => { event.preventDefault(); void perform('join') }}><label className="flex flex-col gap-1 text-sm text-ink-muted">Invitation code<input value={inviteInput} maxLength={22} onChange={event => setInviteInput(event.target.value)} autoComplete="off" className="bg-surface border border-white/20 rounded-lg px-3 py-2 text-white" required /></label><button type="submit" disabled={pending || !inviteInput.trim() || !displayName.trim()} className="px-4 py-2 rounded-lg border border-white/20 text-white disabled:opacity-40">Join league</button></form>
        </div><p className="text-xs text-ink-muted mt-4">Your league membership is linked to this browser. Keep its session cookie to retain access.</p></details>
      </>)}
    </section>
  )
}
