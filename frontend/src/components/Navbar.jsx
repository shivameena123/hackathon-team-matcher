function Navbar({ user, logout, navigate }) {
  return (
    <header className="site-navbar">
      <nav className="container navbar-inner" aria-label="Main navigation">
        <div className="site-brand">
          <span className="brand-mark" aria-hidden="true">✣</span>
          <span>Hackathon Team Matcher</span>
        </div>
        <div className="product-nav-links">
          <a className="nav-item active" href="#top">Home</a>
          <a className="nav-item" href="#features">Hackathons</a>
          <a className="nav-item" href="#how-it-works">How it works</a>
          <a className="nav-item" href="#features">Features</a>
        </div>
        <div className="account-actions">
          {user ? <><span className="nav-user-name">{user.fullName}</span><button className="sign-in-button" type="button" onClick={() => navigate("/profile")}>My Profile</button>{user.role === "admin" && <button className="sign-in-button" type="button" onClick={() => navigate("/admin")}>Admin</button>}<button className="btn btn-primary signup-button" type="button" onClick={logout}>Log out</button></> : <><button className="sign-in-button" type="button" onClick={() => navigate("/login")}>Login</button><button className="btn btn-primary signup-button" type="button" onClick={() => navigate("/signup")}>Sign Up</button></>}
        </div>
      </nav>
    </header>
  );
}

export default Navbar;
