export function getHitColor(outcome?: string | null, hitType?: string | null) {
  if (hitType === 'GB') return '#2ecc71'
  if (hitType === 'LD') return '#3498db'
  if (hitType === 'FB') return '#9b59b6'
  if (hitType === 'PU') return '#e67e22'
  if (outcome === '1B') return '#2ecc71'
  if (outcome === '2B') return '#3498db'
  if (outcome === '3B') return '#9b59b6'
  if (outcome === 'HR') return '#e74c3c'
  if (outcome === 'Out') return '#7f8c8d'
  return '#34495e'
}

export function formatGameDate(dateStr?: string | null) {
  if (!dateStr) return 'Unknown Date'
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return dateStr
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10)
}
