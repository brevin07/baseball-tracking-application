const GRAPHQL_URL = 'http://127.0.0.1:8000/graphql'

export async function graphqlFetch<T = any>(query: string, silent = false): Promise<T | null> {
  try {
    const res = await fetch(GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    })
    const json = await res.json()
    if (json.errors && !silent) {
      console.error(json.errors)
    }
    return json.data as T
  } catch (err) {
    if (!silent) console.error(err)
    return null
  }
}

async function waitForPyWebview(maxWaitMs = 5000): Promise<boolean> {
  const start = Date.now()
  while (!(window as any).pywebview?.api) {
    if (Date.now() - start > maxWaitMs) return false
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  return true
}

export async function saveCsvFile(filename: string, csvContent: string) {
  if ((window as any).pywebview?.api) {
    const result = await (window as any).pywebview.api.save_file(filename, csvContent)
    if (!result?.success) alert(result?.error || 'Save failed')
    return
  }
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export async function saveLocalTeams(data: any) {
  if (!(window as any).pywebview?.api) {
    await waitForPyWebview(1000)
  }
  try {
    await (window as any).pywebview.api.save_local_teams(data)
  } catch (err) {
    console.error(err)
  }
}

export async function saveLocalGames(data: any) {
  if (!(window as any).pywebview?.api) {
    await waitForPyWebview(1000)
  }
  try {
    await (window as any).pywebview.api.save_local_games(data)
  } catch (err) {
    console.error(err)
  }
}

export async function savePlayerHistoricalData(data: any) {
  if (!(window as any).pywebview?.api) {
    await waitForPyWebview(1000)
  }
  try {
    await (window as any).pywebview.api.save_player_historical_data(data)
  } catch (err) {
    console.error(err)
  }
}

export async function loadPersistentData() {
  const isReady = await waitForPyWebview()
  if (!isReady) return null
  try {
    const teamsResult = await (window as any).pywebview.api.load_local_teams()
    const playerDataResult = await (window as any).pywebview.api.load_player_historical_data()
    const gamesResult = await (window as any).pywebview.api.load_local_games()
    return {
      teams: teamsResult?.success ? teamsResult.data : null,
      playerData: playerDataResult?.success ? playerDataResult.data : null,
      games: gamesResult?.success ? gamesResult.data : null,
    }
  } catch (err) {
    console.error(err)
    return null
  }
}
