// Large header for song, artist and playlist pages: artwork on the left, title and actions on the right.
export default function PageHead({ kicker, title, art, letter, round, meta, children }) {
  return (
    <section className="phead">
      <div className={'phead-art' + (round ? ' round' : '')}>{art ? <img src={art} alt="" /> : <span>{letter}</span>}</div>
      <div className="phead-copy">
        <p className="kicker">{kicker}</p>
        <h1>{title}</h1>
        {meta && <div className="phead-meta">{meta}</div>}
        {children}
      </div>
    </section>
  )
}
