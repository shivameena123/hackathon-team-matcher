function HeroSection() {
  return (
    <section className="container py-5">
      <div className="row align-items-center g-4">
        <div className="col-lg-7">
          <p className="text-primary fw-semibold">
            Find your team. Start building.
          </p>

          <h1 className="display-5 fw-bold mb-3">
            Turn your hackathon idea into a team.
          </h1>

          <p className="lead text-secondary mb-4">
            Discover hackathons, find teammates with the skills
            your project needs, and manage your work together.
          </p>

          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled
          >
            Get Started
          </button>
        </div>

        <div className="col-lg-5">
          <div className="bg-white border rounded-3 p-4">
            <h2 className="h5 mb-3">Build a balanced team</h2>

            <p>Identify the skills your project needs.</p>
            <p>Find members who add missing skills.</p>
            <p className="mb-0">
              Plan tasks and track progress together.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export default HeroSection;