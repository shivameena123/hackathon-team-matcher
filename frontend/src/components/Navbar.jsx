import { NavLink, useLocation } from "react-router-dom";

function navClass(isActive) { return `nav-item${isActive ? " active" : ""}`; }

function Navbar({ user, logout }) {
  const location = useLocation();
  const profileActive = location.pathname === "/profile" || location.pathname.startsWith("/users/");
  const myTeamsActive = location.pathname === "/teams/mine" || /^\/teams\/[a-f\d]{24}$/i.test(location.pathname);
  const scrollToSection = (section) => window.setTimeout(() => document.getElementById(section)?.scrollIntoView({ behavior: "smooth" }), 80);

  return (
    <header className="site-navbar">
      <nav className="container navbar-inner" aria-label="Main navigation">
          <NavLink className="site-brand" to="/" end aria-label="HackMatch home">
          <span className="brand-mark" aria-hidden="true">✣</span>
          <span>Hackathon Team Matcher</span>
        </NavLink>
        <div className="product-nav-links">
          <NavLink className={() => navClass(location.pathname === "/" && !location.hash)} aria-current={location.pathname === "/" && !location.hash ? "page" : false} to="/" end>Home</NavLink>
          <NavLink className={({ isActive }) => navClass(isActive)} to="/hackathons">Hackathons</NavLink>
          <NavLink className={() => navClass(location.pathname === "/" && location.hash === "#how-it-works")} aria-current={location.pathname === "/" && location.hash === "#how-it-works" ? "page" : false} to="/#how-it-works" end onClick={() => scrollToSection("how-it-works")}>How it works</NavLink>
          <NavLink className={() => navClass(location.pathname === "/" && location.hash === "#features")} aria-current={location.pathname === "/" && location.hash === "#features" ? "page" : false} to="/#features" end onClick={() => scrollToSection("features")}>Features</NavLink>
        </div>
        <div className="account-actions">
          {user ? <>
            <span className="nav-user-name">{user.fullName}</span>
            {user.role === "student" && <NavLink className={() => navClass(myTeamsActive)} aria-current={myTeamsActive ? "page" : undefined} to="/teams/mine">My Teams</NavLink>}
            <NavLink className={() => navClass(profileActive)} aria-current={profileActive ? "page" : undefined} to="/profile">My Profile</NavLink>
            <NavLink className={({ isActive }) => navClass(isActive)} to="/hackathons/new">Add Hackathon</NavLink>
            <NavLink className={({ isActive }) => navClass(isActive)} to="/hackathons/mine">My Submissions</NavLink>
            {user.role === "admin" && <>
              <NavLink className={({ isActive }) => navClass(isActive)} to="/admin">Admin</NavLink>
              <NavLink className={({ isActive }) => navClass(isActive)} to="/admin/hackathons/pending">Pending</NavLink>
            </>}
            <button className="btn btn-primary signup-button" type="button" onClick={logout}>Log out</button>
          </> : <>
            <NavLink className="sign-in-button" to="/login">Login</NavLink>
            <NavLink className="btn btn-primary signup-button" to="/signup">Sign Up</NavLink>
          </>}
        </div>
      </nav>
    </header>
  );
}

export default Navbar;
