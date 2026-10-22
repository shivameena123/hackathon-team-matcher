function Footer() {
  return (
    <footer className="bg-white border-top py-4">
      <div className="container d-flex flex-wrap justify-content-between gap-3">
        <div>
          <p className="fw-bold mb-1">
            Hackathon Team Matcher
          </p>

          <p className="text-secondary small mb-0">
            Find teammates. Build together.
          </p>
        </div>

        <nav
          className="d-flex align-items-center gap-3"
          aria-label="Footer navigation"
        >
          <a
            href="#how-it-works"
            className="text-secondary text-decoration-none"
          >
            How It Works
          </a>

          <a
            href="#features"
            className="text-secondary text-decoration-none"
          >
            Features
          </a>
        </nav>
      </div>
    </footer>
  );
}

export default Footer;