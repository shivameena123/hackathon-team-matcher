import { Link } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

function ClosingCta() {
  const { user } = useAuth();
  return (
    <section className="container closing-cta" aria-labelledby="closing-title">
      <div className="closing-mark" aria-hidden="true">↗</div>
      <div className="closing-copy">
        <p className="section-kicker">Your next team starts here</p>
        <h2 id="closing-title">Ready to build your hackathon team?</h2>
        <p>Register, complete your profile and start finding teammates today.</p>
      </div>
      <div className="closing-actions">
        {user ? <Link className="btn closing-primary" to="/profile">Go to your profile</Link> : <>
          <Link className="btn closing-primary" to="/signup">Create an account</Link>
          <Link className="btn closing-secondary" to="/login">Sign in</Link>
        </>}
      </div>
    </section>
  );
}

export default ClosingCta;
