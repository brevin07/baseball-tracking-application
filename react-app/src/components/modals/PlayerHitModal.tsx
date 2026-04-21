import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import { getHitColor } from '../../lib/utils'

type HitEntry = {
  details?: {
    location?: { x: number; y: number }
    hit?: string
  }
}

type Props = {
  player: string
  hits: HitEntry[]
  onClose: () => void
}

export default function PlayerHitModal({ player, hits, onClose }: Props) {
  const downloadPdf = async () => {
    const element = document.getElementById('player-pdf-content')
    if (!element) return
    const canvas = await html2canvas(element, { scale: 2 })
    const imgData = canvas.toDataURL('image/png')
    const pdf = new jsPDF('landscape')
    const imgProps = pdf.getImageProperties(imgData)
    const pdfWidth = pdf.internal.pageSize.getWidth()
    const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width
    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight)
    pdf.save(`${player}_HitChart.pdf`)
  }

  return (
    <div className="modal-overlay">
      <div className="modal modal-lg" id="player-pdf-content">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>{player}</h2>
          <button className="btn" onClick={onClose}>Close</button>
        </div>
        <svg id="phm-svg" width="100%" height="300" viewBox="0 0 100 100">
          <rect x="0" y="0" width="100" height="100" fill="#e8eaf6" />
          {hits.map((p, idx) => (
            <circle key={idx} cx={p.details?.location?.x || 0} cy={p.details?.location?.y || 0} r="3" fill={getHitColor(null, p.details?.hit || null)} stroke="white" strokeWidth="1" />
          ))}
        </svg>
        <button className="btn" onClick={downloadPdf}>Download PDF</button>
      </div>
    </div>
  )
}
