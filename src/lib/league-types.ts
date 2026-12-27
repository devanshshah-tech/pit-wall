export type Podium = [string, string, string]

export interface LeagueListResponse {
  configured: boolean
  local?: boolean
  leagues: LeagueSummary[]
  leagueId?: string
  nextPrediction?: { round: number; name: string; deadline: string; saved: boolean } | null
}

export interface LeagueSummary { id: string; name: string; season: number; owner: boolean; memberId: string; displayName: string; global: boolean }
export interface LeagueMember { id: string; displayName: string }
export interface LeaguePick { memberId: string; round: number; podium: Podium }
export interface LeagueRound { round: number; name: string; date: string; deadline: string; locked: boolean; hasResult: boolean }
export interface LeagueDriver { code: string; name: string }
export interface LeagueLeaderboardEntry { id: string; displayName: string; points: number; scoredPicks: number }
export interface LeagueDetail {
  league: LeagueSummary
  members: LeagueMember[]
  rounds: LeagueRound[]
  drivers: LeagueDriver[]
  picks: LeaguePick[]
  leaderboard: LeagueLeaderboardEntry[]
  scoringAvailable: boolean
}
