export type Team = { id: string | number; name: string }
export type Player = {
  id: string | number
  name: string
  number: number
  position: string
  bats?: string
  throws?: string
  teamId: string | number
}

export type GameLogEntry = {
  type?: string
  inning: number
  top: boolean
  team: string
  batter: string
  result: string
  details?: {
    pitch?: string | null
    zone?: number | null
    hit?: string | null
    notes?: string
    pitcher?: string
    runners?: string
    count?: string
    outs?: number
    location?: { x: number; y: number }
  }
}

export type CompletedGame = {
  id: string | number
  date: string
  homeScore: number
  awayScore: number
  homeTeam: { name: string }
  awayTeam: { name: string }
  gameLogJson: string
}

export type LocalTeamMap = Record<string, Player[]>
export type PlayerHistory = {
  plays: {
    pitch?: string
    zone?: number | null
    result?: string
    outcome?: string
    hittype?: string
    notes?: string
    timestamp: number
  }[]
  hits: {
    x: number
    y: number
    outcome?: string
    hitType?: string
    timestamp: number
  }[]
}
export type PlayerHistoryMap = Record<string, PlayerHistory>
