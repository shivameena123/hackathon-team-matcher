import LinkLine from "../theme/LinkLine";

function HowItWorks() {
  const steps = [
    { id: 1, title: "Create your profile", description: "Add your skills, interests, availability and previous projects." },
    { id: 2, title: "Pick a hackathon", description: "Browse events, then create a team or mark yourself as looking for one." },
    { id: 3, title: "Get matched", description: "Confirm the skills your project needs and see candidates who fill the gaps." },
    { id: 4, title: "Build together", description: "Accept invitations, then assign and track tasks on a shared board." },
  ];

  return (
    <section id="how-it-works" className="container how-section" aria-labelledby="how-it-works-title">
      <div className="section-heading">
        <h2 id="how-it-works-title" className="section-title">How it works</h2>
        <p className="section-lede">From a blank profile to a working team in four steps.</p>
      </div>
      <div className="row g-3 how-steps-row">
        <LinkLine />
        {steps.map((step) => (
          <div className="col-sm-6 col-lg-3" key={step.id}>
            <article className={`card h-100 feature-card process-card process-card-${step.id}`} id={`step-${step.id}`}>
              <div className="card-body p-4">
                <span className={`step-number step-number-${step.id}`}>{step.id}</span>
                <h3>{step.title}</h3>
                <p className="mb-0">{step.description}</p>
              </div>
            </article>
          </div>
        ))}
      </div>
    </section>
  );
}

export default HowItWorks;
