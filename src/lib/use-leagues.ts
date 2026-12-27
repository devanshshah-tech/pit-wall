'use client'

import useSWR from 'swr'
import type { LeagueListResponse } from './league-types'

async function enroll(): Promise<LeagueListResponse> {
  const request = async () => {
    const response = await fetch('/api/leagues', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'enroll' }), signal: AbortSignal.timeout(30_000),
    })
    if (!response.ok) throw new Error('League enrollment unavailable')
    return response.json()
  }
  // First visits in two tabs must share the cookie issued by the first response.
  return navigator.locks ? navigator.locks.request('pit-wall-enrollment', request) : request()
}

export function useLeagueList(season: number) {
  return useSWR(['pit-league', season], enroll, { revalidateOnFocus: false, errorRetryCount: 1 })
}
