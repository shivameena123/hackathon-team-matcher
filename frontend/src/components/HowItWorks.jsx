function HowItWorks() {
  const steps = [
    {
      id: 1,
      title: "Create your profile",
      description:
        "Add your skills, interests, availability and previous projects.",
    },
    {
      id: 2,
      title: "Find suitable teammates",
      description:
        "Confirm your project requirements and explore recommended profiles.",
    },
    {
      id: 3,
      title: "Build together",
      description:
        "Send invitations, form your team and manage project tasks.",
    },
  ];

  return (
    <section
      id="how-it-works"
      className="container py-5"
      aria-labelledby="how-it-works-title"
    >
      <div className="text-center mb-4">
        <h2 id="how-it-works-title" className="fw-bold">
          How it works
        </h2>

        <p className="text-secondary">
          From your project idea to your next team.
        </p>
      </div>

      <div className="row g-4">
        {steps.map((step) => (
          <div className="col-md-4" key={step.id}>
            <div className="card h-100 border-0 shadow-sm">
              <div className="card-body p-4">
                <span className="badge bg-primary mb-3">
                  Step {step.id}
                </span>

                <h3 className="h5">{step.title}</h3>

                <p className="text-secondary mb-0">
                  {step.description}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default HowItWorks;