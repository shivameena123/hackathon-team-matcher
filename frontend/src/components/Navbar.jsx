function Navbar({ user, logout, navigate }) {
  return (
    <header className="site-navbar">
      <nav className="container navbar-inner" aria-label="Main navigation">
        <div className="site-brand">
          <span className="brand-mark" aria-hidden="true">✣</span>
          <span>Hackathon Team Matcher</span>
        </div>
        <div className="product-nav-links">
          <button className="nav-item active" type="button" onClick={() => navigate("/")}>Home</button>
          <button className="nav-item" type="button" onClick={() => navigate("/hackathons")}>Hackathons</button>
          <button className="nav-item" type="button" onClick={() => { navigate("/"); window.setTimeout(() => document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" }), 80); }}>How it works</button>
          <button className="nav-item" type="button" onClick={() => { navigate("/"); window.setTimeout(() => document.getElementById("features")?.scrollIntoView({ behavior: "smooth" }), 80); }}>Features</button>
        </div>
        <div className="account-actions">
          {user ? <><span className="nav-user-name">{user.fullName}</span><button className="sign-in-button" type="button" onClick={() => navigate("/profile")}>My Profile</button><button className="sign-in-button" type="button" onClick={() => navigate("/hackathons/new")}>Add Hackathon</button><button className="sign-in-button" type="button" onClick={() => navigate("/hackathons/mine")}>My Submissions</button>{user.role === "admin" && <button className="sign-in-button" type="button" onClick={() => navigate("/admin/hackathons/pending")}>Pending</button>}<button className="btn btn-primary signup-button" type="button" onClick={logout}>Log out</button></> : <><button className="sign-in-button" type="button" onClick={() => navigate("/login")}>Login</button><button className="btn btn-primary signup-button" type="button" onClick={() => navigate("/signup")}>Sign Up</button></>}
        </div>
      </nav>
    </header>
  );
}

export default Navbar;
