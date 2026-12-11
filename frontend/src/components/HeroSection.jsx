import { Link } from "react-router-dom";
import PuzzleChip from "../theme/PuzzleChip";

function HeroSection() {
  return (
    <section className="hero-wrap" aria-labelledby="hero-title">
      <div className="container hero-content">
        <div className="row align-items-center g-5">
          <div className="col-lg-6">
            <p className="eyebrow mb-4">Built for college hackathon teams</p>
            <h1 id="hero-title" className="hero-title fw-bold mb-4">Find the<br />teammates your<br />hackathon team is<br />missing.</h1>
            <p className="hero-copy mb-4">Create a profile, pick an event and get ranked teammate suggestions with a clear reason for every match. Then plan the work on one shared task board.</p>
            <div className="hero-actions">
              <Link className="btn btn-primary btn-lg px-4" to="/teams/new">Create a team</Link>
              <Link className="btn hero-secondary btn-lg px-4" to="/teams/find">Find a team</Link>
            </div>
          </div>
          <div className="col-lg-6">
            <div className="team-visual" role="img" aria-label="Sample team skill coverage and recommended teammate preview">
              <div className="coverage-preview-heading"><strong>Team skill coverage</strong><span>Sample preview</span></div>
              <div className="coverage-preview-block"><strong>In your team</strong><div className="preview-tags"><PuzzleChip status="covered">React</PuzzleChip><PuzzleChip status="covered">UI design</PuzzleChip></div></div>
              <div className="coverage-preview-block missing-skills"><strong>Still needed</strong><div className="preview-tags"><PuzzleChip status="missing">Node.js</PuzzleChip><PuzzleChip status="missing">MongoDB</PuzzleChip></div></div>
              <div className="candidate-preview-card">
                <span className="candidate-avatar" aria-hidden="true">♙</span>
                <span className="candidate-details"><small>Recommended candidate</small><strong>Sachin</strong><small>Contributes Node.js and MongoDB</small></span>
                <span className="candidate-invite">Invite</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default HeroSection;
