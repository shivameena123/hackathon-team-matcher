import { Link } from "react-router-dom";

function TeamOptions() {
  const options = [
    {
      id: "create-team",
      number: "01",
      title: "Create a team",
      description: "Have a hackathon idea? Start with your project skills and find teammates who can fill the gaps.",
      action: "Create a team",
      target: "/teams/new",
    },
    {
      id: "find-team",
      number: "02",
      title: "Find a team",
      description: "Looking to join a project? Share your skills and discover teams that need what you bring.",
      action: "Find a team",
      target: "/teams/find",
    },
  ];

  return (
    <section className="team-options-section" id="team-options" aria-labelledby="team-options-title">
      <div className="container">
        <div className="section-heading">
          <h2 className="section-title" id="team-options-title">How would you like to team up?</h2>
          <p className="section-lede">Choose the path that fits you. These are homepage previews for now.</p>
        </div>
        <div className="row g-3">
          {options.map((option) => (
            <div className="col-md-6" key={option.id}>
              <article className={`team-option-card team-option-${option.id}`} id={option.id}>
                <span className="team-option-number">{option.number}</span>
                <h3>{option.title}</h3>
                <p>{option.description}</p>
                <Link className="team-option-link" to={option.target}>{option.action} <span aria-hidden="true">→</span></Link>
              </article>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default TeamOptions;
