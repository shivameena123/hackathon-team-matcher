function Navbar() {
  return (
    <header className="site-navbar border-bottom ">
      <nav className="container py-3" aria-label="Main navigation">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <a className="site-brand fs-5" href="/">
            {"</>"} Hackathon Team Matcher
          </a>

          <div className="d-flex flex-wrap align-items-center gap-3">
            <a className="site-link" href="#how-it-works">
              How It Works
            </a>

            <a className="site-link" href="#features">
              Features
            </a>

            <button
              type="button"
              className="btn btn-outline-secondary"
              disabled
            >
              Explore Hackathons
            </button>

            <button
              type="button"
              className="btn btn-outline-primary"
              disabled
            >
              Login
            </button>

            <button
              type="button"
              className="btn btn-primary"
              disabled
            >
              Sign Up
            </button>
          </div>
        </div>
      </nav>
    </header>
  );
}

export default Navbar;