
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { MouseEvent } from 'react'
import type { CompletedGame, LocalTeamMap, Player, PlayerHistoryMap, Team } from '../lib/types'
import { graphqlFetch, loadPersistentData, saveLocalGames, saveLocalTeams, savePlayerHistoricalData, saveCsvFile } from '../lib/api'
import { formatGameDate, getHitColor, todayIso } from '../lib/utils'
import TutorialModal from './modals/TutorialModal'
import PlayerHitModal from './modals/PlayerHitModal'

const tutorialSlides = [
  {
    title: 'Welcome to the Dashboard',
    content: 'This tutorial will walk you through the main areas of the Baseball Scorekeeper.',
  },
  {
    title: 'Game Setup',
    content: 'Pick teams, search rosters, and build your lineups before starting a game.',
  },
  {
    title: 'Saved Games',
    content: 'Review completed games and export stats.',
  },
  {
    title: 'Team Manager',
    content: 'Create and manage local teams and rosters.',
  },
  {
    title: 'Player Data',
    content: 'Track historical plays and hit charts for players.',
  },
]

type GameState = {
  isTop: boolean
  inning: number
  outs: number
  balls: number
  strikes: number
  homeScore: number
  awayScore: number
  log: any[]
  batterIndex: { home: number; away: number }
  homeTeamName?: string
  awayTeamName?: string
}

type PitchState = {
  type: string | null
  zone: number | null
  result: string | null
  outcomeType: string | null
  safeOut: string | null
  location: { x: number; y: number } | null
}

export default function Dashboard() {
  const [view, setView] = useState<'welcome' | 'main' | 'game' | 'game-details' | 'hit-selector'>('welcome')
  const [activeTab, setActiveTab] = useState<'setup' | 'saved' | 'teams' | 'playerdata'>('setup')

  const [showTutorial, setShowTutorial] = useState(false)
  const [tutorialIndex, setTutorialIndex] = useState(0)

  const [teams, setTeams] = useState<Team[]>([])
  const [players, setPlayers] = useState<Player[]>([])
  const [localTeams, setLocalTeamsState] = useState<LocalTeamMap>(() => JSON.parse(localStorage.getItem('localTeams') || '{}'))
  const [playerHistory, setPlayerHistory] = useState<PlayerHistoryMap>(() => JSON.parse(localStorage.getItem('playerHistoricalData') || '{}'))
  const [localGames, setLocalGamesState] = useState<any[]>(() => JSON.parse(localStorage.getItem('localGames') || '[]'))

  const [homeTeamId, setHomeTeamId] = useState<string>('')
  const [awayTeamId, setAwayTeamId] = useState<string>('')
  const [gameDate, setGameDate] = useState('')
  const [homeSearch, setHomeSearch] = useState('')
  const [awaySearch, setAwaySearch] = useState('')

  const [lineups, setLineups] = useState<{ home: Player[]; away: Player[] }>({ home: [], away: [] })
  const [gameState, setGameState] = useState<GameState>({
    isTop: true,
    inning: 1,
    outs: 0,
    balls: 0,
    strikes: 0,
    homeScore: 0,
    awayScore: 0,
    log: [],
    batterIndex: { home: 0, away: 0 },
  })
  const [baseState, setBaseState] = useState<{ 1: boolean; 2: boolean; 3: boolean }>({ 1: false, 2: false, 3: false })
  const [currentPitch, setCurrentPitch] = useState<PitchState>({
    type: null,
    zone: null,
    result: null,
    outcomeType: null,
    safeOut: null,
    location: null,
  })

  const [currentGameDetails, setCurrentGameDetails] = useState<CompletedGame | null>(null)
  const [loadedGameLog, setLoadedGameLog] = useState<any[]>([])
  const [allLoadedGames, setAllLoadedGames] = useState<CompletedGame[]>([])

  const [editingTeam, setEditingTeam] = useState<string | null>(null)
  const [newTeamName, setNewTeamName] = useState('')
  const [newPlayerDraft, setNewPlayerDraft] = useState({ name: '', number: '', position: 'P', bats: 'R', throws: 'R' })

  const [currentPlayerDataPlayer, setCurrentPlayerDataPlayer] = useState<Player | null>(null)
  const [tempPlayerDataHit, setTempPlayerDataHit] = useState<{ x: number; y: number } | null>(null)

  const [showPlayerHitModal, setShowPlayerHitModal] = useState(false)
  const [playerHitModal, setPlayerHitModal] = useState<{ playerName: string; teamName: string } | null>(null)

  useEffect(() => {
    localStorage.setItem('localTeams', JSON.stringify(localTeams))
  }, [localTeams])

  useEffect(() => {
    localStorage.setItem('playerHistoricalData', JSON.stringify(playerHistory))
  }, [playerHistory])

  useEffect(() => {
    localStorage.setItem('localGames', JSON.stringify(localGames))
  }, [localGames])

  const syncLocalToGlobal = useCallback(() => {
    const localTeamList: Team[] = []
    const localPlayersList: Player[] = []
    Object.keys(localTeams).forEach(teamName => {
      const teamId = `local_${teamName}`
      const teamPlayers = localTeams[teamName].map((p, idx) => ({
        ...p,
        id: p.id || `local_${teamName}_${idx}`,
        teamId,
      }))
      localTeamList.push({ id: teamId, name: teamName })
      localPlayersList.push(...teamPlayers)
    })

    setTeams(prev => [...prev.filter(t => !String(t.id).startsWith('local_')), ...localTeamList])
    setPlayers(prev => [...prev.filter(p => !String(p.id).startsWith('local_')), ...localPlayersList])
  }, [localTeams])

  useEffect(() => {
    syncLocalToGlobal()
  }, [syncLocalToGlobal])

  useEffect(() => {
    const init = async () => {
      const data = await graphqlFetch<{ teams: Team[]; players: Player[] }>(
        `query { teams { id name } players { id name number position bats throws teamId } }`
      )
      if (data?.teams) setTeams(data.teams)
      if (data?.players) setPlayers(data.players)

      const persisted = await loadPersistentData()
      if (persisted?.teams) setLocalTeamsState(persisted.teams)
      if (persisted?.playerData) setPlayerHistory(persisted.playerData)
      if (persisted?.games) setLocalGamesState(persisted.games)
    }
    init()
  }, [])

  const getTeamNameById = useCallback(
    (teamId: string | number) => {
      const team = teams.find(t => String(t.id) === String(teamId))
      if (team) return team.name
      if (String(teamId).startsWith('local_')) return String(teamId).replace('local_', '')
      return 'Unknown'
    },
    [teams]
  )

  const getTeamRoster = useCallback(
    (teamIdRaw: string, search: string) => {
      if (!teamIdRaw) return []
      let roster: Player[] = []
      if (teamIdRaw.startsWith('local_')) {
        roster = localTeams[teamIdRaw.replace('local_', '')] || []
      } else {
        const tid = parseInt(teamIdRaw, 10)
        roster = players.filter(p => p.teamId === tid)
      }
      if (!search) return roster
      return roster.filter(p => p.name.toLowerCase().includes(search.toLowerCase()) || String(p.number).includes(search))
    },
    [localTeams, players]
  )

  const homeRoster = useMemo(() => getTeamRoster(homeTeamId, homeSearch), [getTeamRoster, homeTeamId, homeSearch])
  const awayRoster = useMemo(() => getTeamRoster(awayTeamId, awaySearch), [getTeamRoster, awayTeamId, awaySearch])

  const currentBatter = useMemo(() => {
    const side = gameState.isTop ? 'away' : 'home'
    const idx = gameState.batterIndex[side]
    return lineups[side][idx % (lineups[side].length || 1)]
  }, [gameState, lineups])

  const startGame = () => {
    if (!homeTeamId || !awayTeamId) return
    if (lineups.home.length < 9 || lineups.away.length < 9) return

    setGameState({
      isTop: true,
      inning: 1,
      outs: 0,
      balls: 0,
      strikes: 0,
      homeScore: 0,
      awayScore: 0,
      log: [],
      batterIndex: { home: 0, away: 0 },
      homeTeamName: getTeamNameById(homeTeamId),
      awayTeamName: getTeamNameById(awayTeamId),
    })
    setBaseState({ 1: false, 2: false, 3: false })
    setCurrentPitch({ type: null, zone: null, result: null, outcomeType: null, safeOut: null, location: null })
    setView('game')
  }

  const commitPlay = () => {
    if (!currentPitch.result) return

    const side = gameState.isTop ? 'away' : 'home'
    const batter = lineups[side][gameState.batterIndex[side] % (lineups[side].length || 1)]
    const pitcherName = (document.getElementById('pitcher-select') as HTMLSelectElement | null)?.value || 'Unknown'
    const notes = (document.getElementById('play-notes') as HTMLTextAreaElement | null)?.value || ''

    const runnersOn = Object.keys(baseState)
      .filter(b => baseState[parseInt(b, 10) as 1 | 2 | 3])
      .join('-') || '0'

    let next = { ...gameState }
    let result = currentPitch.result

    if (currentPitch.result === 'Ball') {
      next.balls += 1
      if (next.balls >= 4) result = 'BB'
    }

    if (currentPitch.result === 'Strike') {
      next.strikes += 1
      if (next.strikes >= 3) result = 'K'
    }

    const entry = {
      type: 'play',
      inning: next.inning,
      top: next.isTop,
      team: next.isTop ? next.awayTeamName : next.homeTeamName,
      batter: batter?.name || 'Unknown',
      result,
      details: {
        pitch: currentPitch.type,
        zone: currentPitch.zone,
        hit: currentPitch.outcomeType,
        notes,
        pitcher: pitcherName,
        runners: runnersOn,
        count: `${next.balls}-${next.strikes}`,
        outs: next.outs,
        location: currentPitch.location,
      },
    }

    next = { ...next, log: [...next.log, entry] }

    if (['BB', 'K', 'InPlay', 'Foul'].includes(result)) {
      next = nextBatter(next)
    }

    setGameState(next)
    setCurrentPitch({ type: null, zone: null, result: null, outcomeType: null, safeOut: null, location: null })
  }

  const nextBatter = (state: GameState) => {
    const side = state.isTop ? 'away' : 'home'
    return {
      ...state,
      balls: 0,
      strikes: 0,
      batterIndex: { ...state.batterIndex, [side]: state.batterIndex[side] + 1 },
    }
  }

  const endGame = async () => {
    const logJson = JSON.stringify(gameState.log)
    const baseJson = JSON.stringify(baseState)
    const dateStr = gameDate || todayIso()

    const result = await graphqlFetch(
      `mutation { saveGame(date: "${dateStr}", homeId: ${String(homeTeamId).startsWith('local_') ? 0 : homeTeamId}, awayId: ${String(awayTeamId).startsWith('local_') ? 0 : awayTeamId}, homeScore: ${gameState.homeScore}, awayScore: ${gameState.awayScore}, logJson: "${logJson.replace(/"/g, '\\"')}", hitJson: "${baseJson.replace(/"/g, '\\"')}" ) }`
    )

    if (!result) {
      const entry = {
        id: `local-${Date.now()}`,
        date: dateStr,
        homeTeam: { name: gameState.homeTeamName || 'Home' },
        awayTeam: { name: gameState.awayTeamName || 'Away' },
        homeScore: gameState.homeScore,
        awayScore: gameState.awayScore,
        gameLogJson: logJson,
      }
      const next = [...localGames, entry]
      setLocalGamesState(next)
      await saveLocalGames(next)
    }

    setView('main')
    setActiveTab('saved')
  }

  const loadSavedGames = useCallback(async () => {
    const data = await graphqlFetch<{ completedGames: CompletedGame[] }>(
      `query { completedGames { id date homeScore awayScore gameLogJson homeTeam { name } awayTeam { name } } }`,
      true
    )
    const remote = data?.completedGames || []
    const local = localGames.map(g => ({
      id: g.id || g.gameId,
      date: g.date,
      homeTeam: g.homeTeam,
      awayTeam: g.awayTeam,
      homeScore: g.homeScore,
      awayScore: g.awayScore,
      gameLogJson: g.gameLogJson,
    }))

    const merged = [...remote, ...local]
    merged.sort((a, b) => new Date(b.date || '1970-01-01').getTime() - new Date(a.date || '1970-01-01').getTime())
    setAllLoadedGames(merged)
  }, [localGames])

  useEffect(() => {
    if (activeTab === 'saved') loadSavedGames()
  }, [activeTab, loadSavedGames])

  const startTutorial = () => {
    setTutorialIndex(0)
    setShowTutorial(true)
  }

  const loadGameDetails = (game: CompletedGame) => {
    setCurrentGameDetails(game)
    setLoadedGameLog(JSON.parse(game.gameLogJson || '[]'))
    setView('game-details')
  }

  const openPlayerHit = (playerName: string, teamName: string) => {
    setPlayerHitModal({ playerName, teamName })
    setShowPlayerHitModal(true)
  }

  const saveNewTeam = async () => {
    if (!newTeamName.trim()) return
    const next = { ...localTeams, [newTeamName.trim()]: [] }
    setLocalTeamsState(next)
    await saveLocalTeams(next)
    setEditingTeam(newTeamName.trim())
    setNewTeamName('')
  }

  const addPlayerToTeam = async () => {
    if (!editingTeam || !newPlayerDraft.name.trim()) return
    const roster = localTeams[editingTeam] || []
    const nextRoster = [...roster, { ...newPlayerDraft, number: Number(newPlayerDraft.number) || 0 }]
    const next = { ...localTeams, [editingTeam]: nextRoster }
    setLocalTeamsState(next)
    await saveLocalTeams(next)
    setNewPlayerDraft({ name: '', number: '', position: 'P', bats: 'R', throws: 'R' })
  }

  const removePlayerFromTeam = async (idx: number) => {
    if (!editingTeam) return
    const roster = localTeams[editingTeam] || []
    const next = { ...localTeams, [editingTeam]: roster.filter((_, i) => i !== idx) }
    setLocalTeamsState(next)
    await saveLocalTeams(next)
  }

  const addPlayerDataHit = (evt: MouseEvent<SVGSVGElement>) => {
    if (!currentPlayerDataPlayer) return
    const rect = evt.currentTarget.getBoundingClientRect()
    const x = ((evt.clientX - rect.left) / rect.width) * 100
    const y = ((evt.clientY - rect.top) / rect.height) * 100
    setTempPlayerDataHit({ x, y })
  }

  const playerKey = currentPlayerDataPlayer
    ? `${currentPlayerDataPlayer.name}_${currentPlayerDataPlayer.number}_${getTeamNameById(currentPlayerDataPlayer.teamId)}`
    : ''

  const commitPlayerDataHit = async () => {
    if (!currentPlayerDataPlayer || !tempPlayerDataHit) return
    const outcome = (document.getElementById('pd-outcome') as HTMLSelectElement | null)?.value
    const hitType = (document.getElementById('pd-hittype') as HTMLSelectElement | null)?.value
    const data = playerHistory[playerKey] || { plays: [], hits: [] }
    const next = {
      ...playerHistory,
      [playerKey]: {
        ...data,
        hits: [...data.hits, { ...tempPlayerDataHit, outcome, hitType, timestamp: Date.now() }],
      },
    }
    setPlayerHistory(next)
    await savePlayerHistoricalData(next)
    setTempPlayerDataHit(null)
  }

  const addPlayerDataPlay = async () => {
    if (!currentPlayerDataPlayer) return
    const pitch = (document.getElementById('pd-pitch') as HTMLInputElement | null)?.value
    const result = (document.getElementById('pd-result') as HTMLSelectElement | null)?.value
    const outcome = (document.getElementById('pd-outcome') as HTMLSelectElement | null)?.value
    const hittype = (document.getElementById('pd-hittype') as HTMLSelectElement | null)?.value
    const notes = (document.getElementById('pd-notes') as HTMLTextAreaElement | null)?.value

    const data = playerHistory[playerKey] || { plays: [], hits: [] }
    const next = {
      ...playerHistory,
      [playerKey]: {
        ...data,
        plays: [...data.plays, { pitch, zone: null, result, outcome, hittype, notes, timestamp: Date.now() }],
      },
    }
    setPlayerHistory(next)
    await savePlayerHistoricalData(next)
  }

  const exportPlayerData = async () => {
    let csv = ''
    Object.keys(playerHistory).forEach(key => {
      const [name, number, team] = key.split('_')
      const data = playerHistory[key]
      data.plays.forEach(play => {
        csv += ['Play', name, number, team, play.pitch, play.zone, play.result, play.outcome, play.hittype, play.notes, play.timestamp].join(',') + '\n'
      })
      data.hits.forEach(hit => {
        csv += ['Hit', name, number, team, hit.x, hit.y, hit.outcome, hit.hitType, hit.timestamp].join(',') + '\n'
      })
    })
    await saveCsvFile('player_historical_data.csv', csv)
  }

  return (
    <div>
      {view === 'welcome' && (
        <div id="welcome-view" className="view-container" style={{ justifyContent: 'center', alignItems: 'center', background: 'linear-gradient(135deg, #2c3e50 0%, #34495e 100%)' }}>
          <div style={{ textAlign: 'center', color: 'white', maxWidth: 600, padding: 40 }}>
            <div style={{ fontSize: 80, marginBottom: 20 }}>⚾</div>
            <h1 style={{ fontSize: 48, margin: '0 0 10px 0', fontWeight: 'bold' }}>Welcome to the Ballpark!</h1>
            <p style={{ fontSize: 20, margin: '0 0 30px 0', color: '#ecf0f1' }}>Your Complete Baseball Analytics Dashboard</p>
            <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: 12, padding: 30, marginBottom: 30 }}>
              <h2 style={{ margin: '0 0 20px 0', color: '#f39c12' }}>🏟️ Step Up to the Plate</h2>
              <div style={{ textAlign: 'left', display: 'inline-block' }}>
                <p style={{ margin: '10px 0' }}>⚡ Track live games pitch-by-pitch</p>
                <p style={{ margin: '10px 0' }}>📊 Build comprehensive player scouting reports</p>
                <p style={{ margin: '10px 0' }}>📈 Analyze hit charts and spray patterns</p>
                <p style={{ margin: '10px 0' }}>🎯 Create custom teams and rosters</p>
                <p style={{ margin: '10px 0' }}>💾 Export detailed game statistics</p>
              </div>
            </div>
            <button onClick={() => setView('main')} style={{ background: '#27ae60', color: 'white', border: 'none', padding: '18px 50px', fontSize: 24, fontWeight: 'bold', borderRadius: 50, cursor: 'pointer' }}>
              Play Ball! ⚾
            </button>
          </div>
        </div>
      )}

      {view === 'main' && (
        <div id="main-menu-view" className="view-container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <h1 style={{ margin: 0 }}>Baseball Dashboard</h1>
            <button className="btn" onClick={startTutorial} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#17a2b8', color: 'white', borderColor: '#17a2b8' }}>
              Tutorial
            </button>
          </div>

          <div className="tab-header" style={{ position: 'relative' }}>
            <button className={`tab-btn ${activeTab === 'setup' ? 'active' : ''}`} onClick={() => setActiveTab('setup')}>Game Setup</button>
            <button className={`tab-btn ${activeTab === 'saved' ? 'active' : ''}`} onClick={() => setActiveTab('saved')}>Saved Games</button>
            <button className={`tab-btn ${activeTab === 'teams' ? 'active' : ''}`} onClick={() => setActiveTab('teams')}>Team Manager</button>
            <button className={`tab-btn ${activeTab === 'playerdata' ? 'active' : ''}`} onClick={() => setActiveTab('playerdata')}>Player Data</button>
          </div>

          {activeTab === 'setup' && (
            <div id="tab-setup" className="tab-content active">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ flex: 1 }} />
                <div className="text-center" style={{ flex: 1 }}><label>Game Date: <input type="date" id="game-date" value={gameDate} onChange={e => setGameDate(e.target.value)} /></label></div>
                <div style={{ flex: 1 }} />
              </div>
              <div className="team-setup-container">
                <div className="team-col">
                  <h2 style={{ color: '#007bff' }}>HOME TEAM</h2>
                  <select id="home-select" value={homeTeamId} onChange={e => setHomeTeamId(e.target.value)} style={{ width: '100%', padding: 5, marginBottom: 10 }}>
                    <option value="">Select Team</option>
                    {teams.map(team => (<option key={team.id} value={String(team.id)}>{team.name}</option>))}
                  </select>
                  <input type="text" id="home-search" placeholder="Search Roster..." value={homeSearch} onChange={e => setHomeSearch(e.target.value)} style={{ width: '100%', padding: 5 }} />
                  <div className="roster-list" id="home-roster">
                    {homeRoster.map(player => (
                      <div className="list-item draggable" key={String(player.id)}>
                        <span>#{player.number} {player.name} ({player.position})</span>
                        <button className="btn" onClick={() => setLineups(prev => ({ ...prev, home: prev.home.length < 9 ? [...prev.home, player] : prev.home }))}>Add</button>
                      </div>
                    ))}
                  </div>
                  <h3>Lineup (<span id="home-count">{lineups.home.length}</span>/9)</h3>
                  <div className="lineup-list" id="home-lineup">
                    {lineups.home.map((player, idx) => (
                      <div className="list-item" key={`${player.id}-${idx}`}>
                        <span>#{player.number} {player.name} ({player.position})</span>
                        <button className="btn" onClick={() => setLineups(prev => ({ ...prev, home: prev.home.filter((_, i) => i !== idx) }))}>Remove</button>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="team-col">
                  <h2 style={{ color: '#dc3545' }}>AWAY TEAM</h2>
                  <select id="away-select" value={awayTeamId} onChange={e => setAwayTeamId(e.target.value)} style={{ width: '100%', padding: 5, marginBottom: 10 }}>
                    <option value="">Select Team</option>
                    {teams.map(team => (<option key={team.id} value={String(team.id)}>{team.name}</option>))}
                  </select>
                  <input type="text" id="away-search" placeholder="Search Roster..." value={awaySearch} onChange={e => setAwaySearch(e.target.value)} style={{ width: '100%', padding: 5 }} />
                  <div className="roster-list" id="away-roster">
                    {awayRoster.map(player => (
                      <div className="list-item draggable" key={String(player.id)}>
                        <span>#{player.number} {player.name} ({player.position})</span>
                        <button className="btn" onClick={() => setLineups(prev => ({ ...prev, away: prev.away.length < 9 ? [...prev.away, player] : prev.away }))}>Add</button>
                      </div>
                    ))}
                  </div>
                  <h3>Lineup (<span id="away-count">{lineups.away.length}</span>/9)</h3>
                  <div className="lineup-list" id="away-lineup">
                    {lineups.away.map((player, idx) => (
                      <div className="list-item" key={`${player.id}-${idx}`}>
                        <span>#{player.number} {player.name} ({player.position})</span>
                        <button className="btn" onClick={() => setLineups(prev => ({ ...prev, away: prev.away.filter((_, i) => i !== idx) }))}>Remove</button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <button onClick={startGame} style={{ width: '100%', padding: 15, background: '#28a745', color: 'white', fontSize: 20, marginTop: 20, border: 'none', borderRadius: 4, cursor: 'pointer' }}>START GAME</button>
            </div>
          )}

          {activeTab === 'saved' && (
            <div id="tab-saved" className="tab-content active">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                <h2 style={{ margin: 0 }}>Saved Games <span id="games-count" style={{ color: '#666', fontSize: 18, fontWeight: 'normal' }}>({allLoadedGames.length} total)</span></h2>
                <button className="btn" onClick={loadSavedGames}>Refresh</button>
              </div>
              <div className="games-list" id="games-list-container">
                {allLoadedGames.length === 0 && (
                  <p className="text-center" style={{ gridColumn: '1/-1', color: '#777' }}>No saved games yet.</p>
                )}
                {allLoadedGames.map((g, index) => (
                  <div className="game-card" key={`${g.id}-${index}`} onClick={() => loadGameDetails(g)}>
                    <h3>{g.awayTeam?.name} vs {g.homeTeam?.name}</h3>
                    <div style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 5 }}>{g.awayScore} - {g.homeScore}</div>
                    <div className="date" style={{ color: '#666', fontSize: 14 }}>{formatGameDate(g.date)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'teams' && (
            <div id="tab-teams" className="tab-content active">
              <div className="manager-container">
                <div className="manager-sidebar">
                  <h3>Teams</h3>
                  <div id="team-list">
                    {Object.keys(localTeams).map(name => (
                      <div
                        key={name}
                        className={`team-list-item ${editingTeam === name ? 'active' : ''}`}
                        onClick={() => setEditingTeam(name)}
                      >
                        {name}
                      </div>
                    ))}
                  </div>
                  <input className="input-box" type="text" placeholder="New Team Name" value={newTeamName} onChange={e => setNewTeamName(e.target.value)} />
                  <button className="btn" onClick={saveNewTeam}>Create Team</button>
                </div>
                <div className="manager-main">
                  <h3>Roster</h3>
                  {editingTeam ? (
                    <>
                      <div className="player-row">
                        <input className="input-box" placeholder="Name" value={newPlayerDraft.name} onChange={e => setNewPlayerDraft(prev => ({ ...prev, name: e.target.value }))} />
                        <input className="input-box" placeholder="Number" value={newPlayerDraft.number} onChange={e => setNewPlayerDraft(prev => ({ ...prev, number: e.target.value }))} />
                        <select className="input-box" value={newPlayerDraft.position} onChange={e => setNewPlayerDraft(prev => ({ ...prev, position: e.target.value }))}>
                          {['P','C','1B','2B','3B','SS','LF','CF','RF'].map(pos => (<option key={pos} value={pos}>{pos}</option>))}
                        </select>
                        <select className="input-box" value={newPlayerDraft.bats} onChange={e => setNewPlayerDraft(prev => ({ ...prev, bats: e.target.value }))}>
                          {['R','L','S'].map(val => (<option key={val} value={val}>{val}</option>))}
                        </select>
                        <select className="input-box" value={newPlayerDraft.throws} onChange={e => setNewPlayerDraft(prev => ({ ...prev, throws: e.target.value }))}>
                          {['R','L'].map(val => (<option key={val} value={val}>{val}</option>))}
                        </select>
                        <button className="btn" onClick={addPlayerToTeam}>Add Player</button>
                      </div>
                      <table className="roster-table">
                        <thead><tr><th>Name</th><th>#</th><th>Pos</th><th>Bats</th><th>Throws</th><th></th></tr></thead>
                        <tbody>
                          {(localTeams[editingTeam] || []).map((p, idx) => (
                            <tr key={`${p.name}-${idx}`}>
                              <td>{p.name}</td>
                              <td>{p.number}</td>
                              <td>{p.position}</td>
                              <td>{p.bats}</td>
                              <td>{p.throws}</td>
                              <td><button className="btn" onClick={() => removePlayerFromTeam(idx)}>Remove</button></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </>
                  ) : (
                    <p>Select a team to edit.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'playerdata' && (
            <div id="tab-playerdata" className="tab-content active">
              <div style={{ display: 'flex', gap: 20 }}>
                <div style={{ width: 260 }}>
                  <h3>Team</h3>
                  <select id="playerdata-team-select" style={{ width: '100%', padding: 6 }} onChange={e => {
                    const tidRaw = e.target.value
                    let roster: Player[] = []
                    if (tidRaw.startsWith('local_')) {
                      const teamName = tidRaw.replace('local_', '')
                      roster = (localTeams[teamName] || []).map(p => ({ ...p, teamId: tidRaw }))
                    } else {
                      const tid = parseInt(tidRaw, 10)
                      roster = players.filter(p => p.teamId === tid)
                    }
                    setCurrentPlayerDataPlayer(roster[0] || null)
                  }}>
                    <option value="">Select Team</option>
                    {teams.map(team => (<option key={team.id} value={String(team.id)}>{team.name}</option>))}
                  </select>
                  <div id="playerdata-player-list" style={{ marginTop: 10 }}>
                    {currentPlayerDataPlayer && (
                      <div className="list-item">#{currentPlayerDataPlayer.number} {currentPlayerDataPlayer.name}</div>
                    )}
                  </div>
                </div>
                <div style={{ flex: 1 }}>
                  <h3>Player Data</h3>
                  {!currentPlayerDataPlayer && <p>Select a player to get started.</p>}
                  {currentPlayerDataPlayer && (
                    <>
                      <div style={{ display: 'flex', gap: 20 }}>
                        <div>
                          <div className="label">Pitch</div>
                          <input id="pd-pitch" className="input-box" placeholder="Pitch type" />
                          <div className="label">Result</div>
                          <select id="pd-result" className="input-box">
                            <option value="">Select</option>
                            <option value="Ball">Ball</option>
                            <option value="Strike">Strike</option>
                            <option value="InPlay">In Play</option>
                          </select>
                          <div id="pd-inplay-section">
                            <div className="label">Outcome</div>
                            <select id="pd-outcome" className="input-box">
                              <option value="">Select</option>
                              <option value="1B">1B</option>
                              <option value="2B">2B</option>
                              <option value="3B">3B</option>
                              <option value="HR">HR</option>
                              <option value="Out">Out</option>
                            </select>
                            <div className="label">Hit Type</div>
                            <select id="pd-hittype" className="input-box">
                              <option value="">Select</option>
                              <option value="GB">GB</option>
                              <option value="LD">LD</option>
                              <option value="FB">FB</option>
                              <option value="PU">PU</option>
                            </select>
                          </div>
                          <div className="label">Notes</div>
                          <textarea id="pd-notes" className="input-box" />
                          <button className="btn" onClick={addPlayerDataPlay}>Add Play</button>
                          <button className="btn" onClick={commitPlayerDataHit}>Add Hit</button>
                          <button className="btn" onClick={exportPlayerData}>Export CSV</button>
                        </div>
                        <div>
                          <div id="hit-chart-instruction">Click the field to add a hit location.</div>
                          <svg id="playerdata-field-svg" width="400" height="300" viewBox="0 0 100 100" onClick={addPlayerDataHit} style={{ background: '#f4f6f8', border: '1px solid #ccc' }}>
                            <rect x="0" y="0" width="100" height="100" fill="#e8eaf6" />
                            {(playerHistory[playerKey]?.hits || []).map((hit, idx) => (
                              <circle key={idx} cx={hit.x} cy={hit.y} r="3" fill={getHitColor(hit.outcome, hit.hitType)} stroke="white" strokeWidth="1" />
                            ))}
                            {tempPlayerDataHit && (
                              <circle cx={tempPlayerDataHit.x} cy={tempPlayerDataHit.y} r="4" fill={getHitColor(null, null)} stroke="black" strokeWidth="1" />
                            )}
                          </svg>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {view === 'game' && (
        <div id="game-view" className="view-container">
          <div className="scoreboard-header">
            <div className="team-score-box">
              <span className="team-name">{gameState.awayTeamName}</span>
              <div className="score">{gameState.awayScore}</div>
              <div className="at-bat-indicator" style={{ visibility: gameState.isTop ? 'visible' : 'hidden' }}>AT BAT</div>
            </div>
            <div className="game-info">
              <div className="inning-outs">Inning {gameState.inning} ({gameState.isTop ? 'Top' : 'Bottom'})</div>
              <div>Outs: {gameState.outs}</div>
              <div className="count-header"><span className="ball-count">{gameState.balls}</span>-<span className="strike-count">{gameState.strikes}</span></div>
            </div>
            <div className="team-score-box">
              <span className="team-name">{gameState.homeTeamName}</span>
              <div className="score">{gameState.homeScore}</div>
              <div className="at-bat-indicator" style={{ visibility: !gameState.isTop ? 'visible' : 'hidden' }}>AT BAT</div>
            </div>
          </div>

          <div className="game-content">
            <div className="controls-col">
              <div className="batter-box">
                <div>
                  <span className="label">Batter</span>
                  <div><b>{currentBatter?.name || '—'}</b></div>
                </div>
                <div>
                  <span className="label">Pitcher</span>
                  <select id="pitcher-select" className="input-box">
                    {getTeamRoster(gameState.isTop ? homeTeamId : awayTeamId, '').map(p => (
                      <option key={String(p.id)} value={p.name}>{p.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <span className="label">Pitch Type</span>
                <div className="btn-row">
                  {['FB','CB','SL','CH','SP','CT'].map(p => (
                    <button key={p} className={`btn ${currentPitch.type === p ? 'active' : ''}`} onClick={() => setCurrentPitch(prev => ({ ...prev, type: p }))}>{p}</button>
                  ))}
                </div>
              </div>

              <div>
                <span className="label">Zone</span>
                <div className="zone-container">
                  <div className="zone-grid">
                    {[1,2,3,4,5,6,7,8,9].map(zone => (
                      <button key={zone} className={`zone-btn ${currentPitch.zone === zone ? 'active' : ''}`} onClick={() => setCurrentPitch(prev => ({ ...prev, zone }))}>{zone}</button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <span className="label">Result</span>
                <div className="btn-row">
                  {['Ball','Strike','Foul','InPlay'].map(r => (
                    <button key={r} className={`btn ${currentPitch.result === r ? 'active' : ''}`} onClick={() => setCurrentPitch(prev => ({ ...prev, result: r }))}>{r}</button>
                  ))}
                </div>
              </div>

              {currentPitch.result === 'InPlay' && (
                <div>
                  <span className="label">Outcome</span>
                  <div className="btn-row">
                    {['1B','2B','3B','HR','Out'].map(o => (
                      <button key={o} className={`btn ${currentPitch.outcomeType === o ? 'active' : ''}`} onClick={() => setCurrentPitch(prev => ({ ...prev, outcomeType: o }))}>{o}</button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <span className="label">Notes</span>
                <textarea id="play-notes" className="input-box" />
              </div>

              <button className="save-btn" disabled={!currentPitch.result} onClick={commitPlay}>SAVE PLAY</button>
              <button className="end-game-btn" onClick={endGame}>END GAME</button>
            </div>

            <div className="field-col">
              <span className="label">Field</span>
              <svg id="live-field-svg" width="400" height="300" viewBox="0 0 100 100" onClick={e => {
                const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
                const x = ((e.clientX - rect.left) / rect.width) * 100
                const y = ((e.clientY - rect.top) / rect.height) * 100
                setCurrentPitch(prev => ({ ...prev, location: { x, y } }))
              }} style={{ background: '#f4f6f8', border: '1px solid #ccc' }}>
                <rect x="0" y="0" width="100" height="100" fill="#e8eaf6" />
                {currentPitch.location && (
                  <circle id="hit-marker" cx={currentPitch.location.x} cy={currentPitch.location.y} r="4" fill={getHitColor(null, currentPitch.outcomeType)} stroke="black" strokeWidth="1" />
                )}
              </svg>
            </div>
          </div>
        </div>
      )}

      {view === 'game-details' && currentGameDetails && (
        <div id="game-details-view" className="view-container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2>{currentGameDetails.awayTeam.name} vs {currentGameDetails.homeTeam.name}</h2>
            <button className="btn" onClick={() => setView('main')}>Back</button>
          </div>
          <div style={{ fontSize: 18, marginBottom: 20 }}>Final Score: {currentGameDetails.awayScore} - {currentGameDetails.homeScore}</div>
          <div style={{ marginTop: 20 }}>
            <button className="btn" onClick={() => setView('hit-selector')}>Hit Charts</button>
          </div>
        </div>
      )}

      {view === 'hit-selector' && currentGameDetails && (
        <div id="hit-selector-view" className="view-container">
          <button className="btn" onClick={() => setView('game-details')}>Back</button>
          <div style={{ display: 'flex', gap: 20, marginTop: 20 }}>
            <div style={{ flex: 1 }}>
              <h3>{currentGameDetails.homeTeam.name}</h3>
              {[...new Set(loadedGameLog.filter(l => l.team === currentGameDetails.homeTeam.name && l.details?.location).map(l => l.batter))].map((name, idx) => (
                <div key={idx} className="player-hit-btn" onClick={() => openPlayerHit(String(name), currentGameDetails.homeTeam.name)}>
                  <span>{name}</span>
                </div>
              ))}
            </div>
            <div style={{ flex: 1 }}>
              <h3>{currentGameDetails.awayTeam.name}</h3>
              {[...new Set(loadedGameLog.filter(l => l.team === currentGameDetails.awayTeam.name && l.details?.location).map(l => l.batter))].map((name, idx) => (
                <div key={idx} className="player-hit-btn" onClick={() => openPlayerHit(String(name), currentGameDetails.awayTeam.name)}>
                  <span>{name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showTutorial && (
        <TutorialModal
          slide={tutorialSlides[tutorialIndex]}
          index={tutorialIndex}
          total={tutorialSlides.length}
          onPrev={() => setTutorialIndex(prev => Math.max(prev - 1, 0))}
          onNext={() => {
            if (tutorialIndex >= tutorialSlides.length - 1) {
              setShowTutorial(false)
              return
            }
            setTutorialIndex(prev => prev + 1)
          }}
          onSkip={() => setShowTutorial(false)}
        />
      )}

      {showPlayerHitModal && playerHitModal && (
        <PlayerHitModal
          player={playerHitModal.playerName}
          hits={loadedGameLog.filter(l => l.batter === playerHitModal.playerName && l.details?.location)}
          onClose={() => setShowPlayerHitModal(false)}
        />
      )}
    </div>
  )
}
