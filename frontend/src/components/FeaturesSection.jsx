function FeaturesSection() {
  const features = [
    { id: 1, icon: "♙", title: "Student profiles", description: "Show your skills, preferred roles and previous projects with GitHub or demo links." },
    { id: 2, icon: "▣", title: "Hackathon explorer", description: "Filter events by date, mode and theme, and see deadlines, team size and the official registration link." },
    { id: 3, icon: "✣", title: "AI Requirement Analyzer", description: "Paste a project description and get skill suggestions you can edit before saving. Manual entry always works." },
    { id: 4, icon: "♧", title: "Skill-based matching", description: "Candidates are ranked by the skills your team is missing, with a short reason for each one." },
    { id: 5, icon: "✉", title: "Invitations and teams", description: "Preview a candidate's contribution, send an invite and form the team once they accept." },
    { id: 6, icon: "☑", title: "Shared task board", description: "Assign work, set deadlines and track tasks across To Do, In Progress and Done." },
  ];

  return (
    <section id="features" className="features-section" aria-labelledby="features-title">
      <div className="container">
        <div className="section-heading">
          <p className="section-kicker">Project scope</p>
          <h2 id="features-title" className="section-title">Everything a hackathon team needs</h2>
          <p className="section-lede">Discovery, matching and teamwork in one simple application.</p>
        </div>
        <div className="row g-3">
          {features.map((feature) => (
            <div className="col-md-6" key={feature.id}>
              <article className="card h-100 feature-card">
                <div className="card-body p-4">
                  <div className="feature-icon" aria-hidden="true">{feature.icon}</div>
                  <h3>{feature.title}</h3>
                  <p className="mb-0">{feature.description}</p>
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
