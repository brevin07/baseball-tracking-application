type Slide = { title: string; content: string }

type Props = {
  slide: Slide
  index: number
  total: number
  onPrev: () => void
  onNext: () => void
  onSkip: () => void
}

export default function TutorialModal({ slide, index, total, onPrev, onNext, onSkip }: Props) {
  return (
    <div id="tutorial-modal" className="modal-overlay">
      <div id="tutorial-box" className="modal">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 }}>
          <h2 id="tutorial-title" style={{ margin: 0 }}>{slide.title}</h2>
          <button className="btn btn-out" onClick={onSkip}>Skip</button>
        </div>
        <div id="tutorial-content" style={{ fontSize: 14, lineHeight: 1.6 }}>{slide.content}</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 15 }}>
          <button id="tutorial-prev" className="btn" onClick={onPrev} disabled={index === 0}>← Prev</button>
          <div id="tutorial-progress">{index + 1} of {total}</div>
          <button id="tutorial-next" className="btn active" onClick={onNext}>{index >= total - 1 ? 'Finish' : 'Next →'}</button>
        </div>
      </div>
    </div>
  )
}
