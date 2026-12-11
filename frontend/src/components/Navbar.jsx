import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { apiRequest } from "../auth/api";
import { EffectsSwitch, ThemeSwitch } from "../effects/EffectsProvider";
import "./Navbar.css";

const publicLinks = [
  { label: "Home", to: "/", end: true },
  { label: "Hackathons", to: "/hackathons" },
  { label: "How it works", to: "/#how-it-works", section: "how-it-works" },
  { label: "Features", to: "/#features", section: "features" },
];

function isProfilePage(pathname) { return pathname === "/profile" || pathname.startsWith("/users/"); }
function isTeamsPage(pathname) { return pathname.startsWith("/teams/"); }
function menuItemIsActive(key, pathname) {
  if (key === "dashboard") return pathname === "/dashboard";
  if (key === "profile") return isProfilePage(pathname);
  if (key === "teams") return isTeamsPage(pathname);
  if (key === "find-team") return pathname === "/teams/find";
  if (key === "join-requests") return pathname === "/teams/mine";
  if (key === "submissions") return pathname === "/hackathons/mine";
  if (key === "add-hackathon") return pathname === "/hackathons/new";
  if (key === "pending") return pathname === "/admin/hackathons/pending";
  if (key === "invitations") return pathname === "/invitations";
  return false;
}

function Navbar({ user, logout }) {
  const location = useLocation();
  const [profileOpenKey, setProfileOpenKey] = useState(null);
  const [mobileOpenKey, setMobileOpenKey] = useState(null);
  const [pendingInvitations, setPendingInvitations] = useState(0);
  const [pendingJoinRequests, setPendingJoinRequests] = useState(0);
  const profileOpen = profileOpenKey === location.key;
  const mobileOpen = mobileOpenKey === location.key;
  const profileWrapRef = useRef(null);
  const profileButtonRef = useRef(null);
  const profileMenuRef = useRef(null);
  const mobilePanelRef = useRef(null);
  const mobileButtonRef = useRef(null);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    const loadCount = () => apiRequest("/api/invitations/received/count").then(({ pending }) => { if (active) setPendingInvitations(Number(pending) || 0); }).catch(() => {});
    loadCount();
    window.addEventListener("hackmatch:invitations-updated", loadCount);
    return () => { active = false; window.removeEventListener("hackmatch:invitations-updated", loadCount); };
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    const loadCount = () => apiRequest("/api/join-requests/received/count").then(({ pending }) => { if (active) setPendingJoinRequests(Number(pending) || 0); }).catch(() => {});
    loadCount();
    window.addEventListener("hackmatch:join-requests-updated", loadCount);
    return () => { active = false; window.removeEventListener("hackmatch:join-requests-updated", loadCount); };
  }, [user]);

  const accountItems = user ? [
    { key: "dashboard", label: "Dashboard", to: "/dashboard" },
    { key: "profile", label: "My Profile", to: "/profile" },
    { key: "find-team", label: "Find a team", to: "/teams/find" },
    { key: "teams", label: "My Teams", to: "/teams/mine" },
    ...(pendingJoinRequests > 0 ? [{ key: "join-requests", label: "Join requests", to: "/teams/mine", count: pendingJoinRequests }] : []),
    { key: "invitations", label: "Invitations", to: "/invitations", count: user ? pendingInvitations : 0 },
    { key: "submissions", label: "My Submissions", to: "/hackathons/mine" },
    { key: "add-hackathon", label: "Add Hackathon", to: "/hackathons/new" },
    ...(user.role === "admin" ? [{ key: "pending", label: "Pending Hackathons", to: "/admin/hackathons/pending" }] : []),
  ] : [];

  useEffect(() => {
    if (profileOpen) profileMenuRef.current?.querySelector('[role="menuitem"]')?.focus();
  }, [profileOpen]);

  useEffect(() => {
    if (mobileOpen) mobilePanelRef.current?.querySelector("a, button")?.focus();
  }, [mobileOpen]);

  useEffect(() => {
    if (!profileOpen && !mobileOpen) return undefined;
    const onPointerDown = (event) => {
      if (profileOpen && !profileWrapRef.current?.contains(event.target)) {
        setProfileOpenKey(null);
        requestAnimationFrame(() => profileButtonRef.current?.focus());
      }
      if (mobileOpen && !mobilePanelRef.current?.contains(event.target) && !mobileButtonRef.current?.contains(event.target)) {
        setMobileOpenKey(null);
        requestAnimationFrame(() => mobileButtonRef.current?.focus());
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        if (profileOpen) {
          setProfileOpenKey(null);
          requestAnimationFrame(() => profileButtonRef.current?.focus());
        }
        if (mobileOpen) {
          setMobileOpenKey(null);
          requestAnimationFrame(() => mobileButtonRef.current?.focus());
        }
      }
      if (profileOpen && profileMenuRef.current?.contains(document.activeElement)) {
        const items = [...profileMenuRef.current.querySelectorAll('[role="menuitem"]')];
        const current = items.indexOf(document.activeElement);
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          const direction = event.key === "ArrowDown" ? 1 : -1;
          items[(current + direction + items.length) % items.length]?.focus();
        } else if (event.key === "Home") {
          event.preventDefault(); items[0]?.focus();
        } else if (event.key === "End") {
          event.preventDefault(); items.at(-1)?.focus();
        } else if (event.key === "Tab") {
          event.preventDefault();
          setProfileOpenKey(null);
          requestAnimationFrame(() => profileButtonRef.current?.focus());
        }
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [profileOpen, mobileOpen]);

  function publicLinkClass({ isActive }, link) {
    if (link.section) return `navbar-public-link${location.pathname === "/" && location.hash === `#${link.section}` ? " active" : ""}`;
    if (link.end && location.hash) return "navbar-public-link";
    return `navbar-public-link${isActive ? " active" : ""}`;
  }

  function renderPublicLinks(mobile = false, className = "navbar-public-links") {
    return <div className={className}>
      {publicLinks.map((link) => <NavLink
        key={link.label}
        to={link.to}
        end={link.end || Boolean(link.section)}
        className={(state) => publicLinkClass(state, link)}
        aria-current={link.section ? (location.pathname === "/" && location.hash === `#${link.section}` ? "page" : false) : link.end && location.hash ? false : undefined}
        onClick={() => { if (mobile) { setMobileOpenKey(null); requestAnimationFrame(() => mobileButtonRef.current?.focus()); } if (link.section) window.setTimeout(() => document.getElementById(link.section)?.scrollIntoView({ behavior: "smooth" }), 80); }}
      >{link.label}</NavLink>)}
      {!mobile && user && <NavLink to="/dashboard" end className={({ isActive }) => `navbar-public-link${isActive ? " active" : ""}`} aria-current={location.pathname === "/dashboard" ? "page" : undefined}>Dashboard</NavLink>}
    </div>;
  }

  function renderAccountLinks(mobile = false) {
    return <>
      {accountItems.map((item) => {
        const active = menuItemIsActive(item.key, location.pathname);
        return <NavLink
          key={item.key}
          to={item.to}
          role={mobile ? undefined : "menuitem"}
          tabIndex={mobile ? undefined : -1}
          className={`${mobile ? "mobile-account-link" : "profile-menu-item"}${active ? " active" : ""}`}
          aria-current={active ? "page" : undefined}
          onClick={() => { if (mobile) { setMobileOpenKey(null); requestAnimationFrame(() => mobileButtonRef.current?.focus()); } else { setProfileOpenKey(null); requestAnimationFrame(() => profileButtonRef.current?.focus()); } }}
        >{item.label}{item.count > 0 && <span className="profile-menu-count" aria-label={`${item.count} pending`}>{item.count}</span>}</NavLink>;
      })}
    </>;
  }

  const menuPageActive = accountItems.some((item) => menuItemIsActive(item.key, location.pathname));
  const firstName = user?.fullName?.trim().split(/\s+/)[0] || "Account";
  const initial = firstName.slice(0, 1).toUpperCase();

  return <header className="site-navbar">
    <nav className="navbar-inner container" aria-label="Main navigation">
      <NavLink className="site-brand" to="/" end aria-label="HackMatch home">
        <span className="brand-mark" aria-hidden="true">✣</span>
        <span>Hackathon Team Matcher</span>
      </NavLink>
      {renderPublicLinks(false, "navbar-public-links desktop-public-links")}
      <div className="navbar-actions">
        {user ? <div className="profile-menu-wrap" ref={profileWrapRef}>
          <button
            ref={profileButtonRef}
            className={`profile-menu-trigger${menuPageActive ? " active" : ""}`}
            type="button"
            aria-haspopup="menu"
            aria-expanded={profileOpen}
            aria-controls="profile-menu"
            onClick={() => setProfileOpenKey((key) => key === location.key ? null : location.key)}
          >
            <span className="profile-avatar" aria-hidden="true">{initial}</span>
            <span className="profile-trigger-name">{firstName}</span>
            <svg className={`profile-chevron${profileOpen ? " open" : ""}`} viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" /></svg>
          </button>
          <div className="profile-menu" id="profile-menu" role="menu" aria-label="Profile menu" ref={profileMenuRef} hidden={!profileOpen}>
            <div className="profile-menu-header"><strong>{user.fullName}</strong><span>{user.role === "admin" ? "Admin" : "Student"}</span></div>
            <div className="profile-menu-items">{renderAccountLinks(false)}</div>
            <div className="profile-preferences"><ThemeSwitch compact /><EffectsSwitch compact /></div>
            <div className="profile-menu-divider" />
            <button className="profile-menu-item profile-logout" type="button" role="menuitem" tabIndex={-1} onClick={() => { setProfileOpenKey(null); requestAnimationFrame(() => profileButtonRef.current?.focus()); logout(); }}>Log out</button>
          </div>
        </div> : <div className="navbar-auth-actions desktop-auth-actions">
          <NavLink className="navbar-login-button" to="/login">Login</NavLink>
          <NavLink className="btn btn-primary navbar-signup-button" to="/signup">Sign Up</NavLink>
        </div>}
      </div>
      <button
        ref={mobileButtonRef}
        className={`mobile-menu-toggle${mobileOpen ? " open" : ""}`}
        type="button"
        aria-label={mobileOpen ? "Close menu" : "Open menu"}
        aria-expanded={mobileOpen}
        aria-controls="mobile-navigation-panel"
        onClick={() => setMobileOpenKey((key) => key === location.key ? null : location.key)}
      ><span /><span /><span /></button>
      {mobileOpen && <div className="mobile-navigation-panel" id="mobile-navigation-panel" ref={mobilePanelRef}>
        {renderPublicLinks(true, "mobile-public-links")}
        {user ? <>
          <div className="mobile-account-group"><h2>My account</h2>{renderAccountLinks(true)}</div>
          <button className="mobile-logout-button" type="button" onClick={() => { setMobileOpenKey(null); requestAnimationFrame(() => mobileButtonRef.current?.focus()); logout(); }}>Log out</button>
        </> : <div className="mobile-auth-actions">
          <NavLink className="navbar-login-button" to="/login" onClick={() => { setMobileOpenKey(null); requestAnimationFrame(() => mobileButtonRef.current?.focus()); }}>Login</NavLink>
          <NavLink className="btn btn-primary navbar-signup-button" to="/signup" onClick={() => { setMobileOpenKey(null); requestAnimationFrame(() => mobileButtonRef.current?.focus()); }}>Sign Up</NavLink>
        </div>}
      </div>}
    </nav>
  </header>;
}

export default Navbar;
