function ClosingCta() {
  return (
    <section className="container closing-cta" aria-labelledby="closing-title">
      <div className="closing-mark" aria-hidden="true">↗</div>
      <div className="closing-copy">
        <p className="section-kicker">Your next team starts here</p>
        <h2 id="closing-title">Ready to build your hackathon team?</h2>
        <p>Register, complete your profile and start finding teammates today.</p>
      </div>
      <div className="closing-actions">
        <button type="button" className="btn btn-dark">Create an account</button>
        <button type="button" className="btn btn-light">Sign in</button>
      </div>
    </section>
  );
}

export default ClosingCta;
