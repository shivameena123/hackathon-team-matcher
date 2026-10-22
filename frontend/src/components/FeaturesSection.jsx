function FeaturesSection() {
  const features = [
    {
      id: 1,
      title: "Hackathon Explorer",
      description:
        "Explore events by theme, date and mode, with official registration links.",
    },
    {
      id: 2,
      title: "Project Showcase",
      description:
        "Share your previous projects, skills and GitHub or demo links.",
    },
    {
      id: 3,
      title: "AI Requirement Analyzer",
      description:
        "Get suggested skills and roles from your project idea, then review them.",
    },
    {
      id: 4,
      title: "Skill-Based Matching",
      description:
        "Find teammates who contribute the skills missing from your team.",
    },
    {
      id: 5,
      title: "Team Invitations",
      description:
        "Review profiles, send invitations and form a team after acceptance.",
    },
    {
      id: 6,
      title: "Team Task Board",
      description:
        "Assign tasks, set deadlines and track your team's progress.",
    },
  ];

  return (
    <section
      id="features"
      className="bg-white py-5"
      aria-labelledby="features-title"
    >
      <div className="container">
        <div className="text-center mb-4">
          <h2 id="features-title" className="fw-bold">
            Everything your team needs
          </h2>

          <p className="text-secondary">
            Discover an event, find your team and organise your work.
          </p>
        </div>

        <div className="row g-4">
          {features.map((feature) => (
            <div className="col-md-6 col-lg-4" key={feature.id}>
              <article className="card h-100">
                <div className="card-body p-4">
                  <h3 className="h5 text-primary">
                    {feature.title}
                  </h3>

                  <p className="text-secondary mb-0">
                    {feature.description}
                  </p>
                </div>
              </article>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default FeaturesSection;