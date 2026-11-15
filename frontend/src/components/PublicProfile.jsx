import { useEffect, useState } from "react";
import { apiRequest } from "../auth/api";
import { NavLink, useLocation } from "react-router-dom";
import "./profile.css";

export default function PublicProfile({ id, navigate }) {
  const location = useLocation();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest(`/api/users/${encodeURIComponent(id)}`).then(({ profile: result }) => { if (active) setProfile(result); })
      .catch((err) => { if (active) setError(err.message || "We couldn’t find this profile."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  return <main className="profile-page public-profile-page">
    <header className="profile-topbar"><NavLink className="profile-link-button active" to="/profile" aria-current={location.pathname.startsWith("/users/") ? "page" : undefined}>My profile</NavLink><span>HackMatch student profile</span><NavLink className="profile-link-button" to="/" end>Home</NavLink></header>
    {loading ? <p className="profile-state">Loading student profile…</p> : error ? <section className="profile-card profile-state"><h1>Profile not found</h1><p>{error}</p><button type="button" className="profile-button secondary" onClick={() => navigate("/profile")}>Back to my profile</button></section> : <div className="profile-main public-profile-main">
      <section className="public-profile-hero profile-card"><p className="profile-eyebrow">HACKMATCH STUDENT</p><h1>{profile.name}</h1><p className="public-profile-meta">{profile.branch || "Student"}{profile.collegeYear ? ` · Year ${profile.collegeYear}` : ""}</p><span className={`availability-badge ${profile.availability === "busy" ? "busy" : "available"}`}>{profile.availability === "busy" ? "Busy" : "Available"}</span>{profile.bio && <p className="public-profile-bio">{profile.bio}</p>}</section>
      <section className="profile-card"><div className="profile-section-heading"><div><span className="profile-step">01</span><h2>Skills</h2></div></div>{profile.skills.length ? <div className="profile-chips">{profile.skills.map((skill, index) => <span className="profile-chip skill-chip" key={`${skill}-${index}`}>{skill}</span>)}</div> : <div className="profile-empty"><strong>No skills listed yet.</strong><span>This student hasn’t added skills to their profile.</span></div>}</section>
      <section className="profile-card"><div className="profile-section-heading"><div><span className="profile-step interest-step">02</span><h2>Interests</h2></div></div>{profile.interests.length ? <div className="profile-chips">{profile.interests.map((interest, index) => <span className="profile-chip interest-chip" key={`${interest}-${index}`}>{interest}</span>)}</div> : <div className="profile-empty"><strong>No interests listed yet.</strong><span>This student hasn’t added interests to their profile.</span></div>}</section>
      <section className="profile-card"><div className="profile-section-heading"><div><span className="profile-step role-step">03</span><h2>Preferred roles</h2></div></div>{profile.preferredRoles.length ? <div className="role-options">{profile.preferredRoles.map((role, index) => <span className="role-chip selected" key={`${role}-${index}`}>{role}</span>)}</div> : <div className="profile-empty"><strong>No preferred roles listed.</strong></div>}</section>
      <section className="profile-card"><div className="profile-section-heading"><div><span className="profile-step">04</span><h2>Projects</h2></div></div>{profile.projects.length ? <div className="profile-project-list">{profile.projects.map((project, index) => <article className="profile-project-card public-project-card" key={project.id || `public-project-${index}`}><div className="profile-project-copy"><h3>{project.title}</h3><p>{project.description || "No description provided."}</p>{project.technologies.length > 0 && <div className="profile-chips">{project.technologies.map((tech, techIndex) => <span className="profile-chip skill-chip" key={`${tech}-${techIndex}`}>{tech}</span>)}</div>}{project.myContribution && <p><strong>My contribution:</strong> {project.myContribution}</p>}</div><div className="public-project-links">{project.githubLink && <a className="profile-button secondary small" href={project.githubLink} target="_blank" rel="noopener noreferrer">GitHub ↗</a>}{project.demoLink && <a className="profile-button secondary small" href={project.demoLink} target="_blank" rel="noopener noreferrer">Live demo ↗</a>}</div></article>)}</div> : <div className="profile-empty"><strong>No projects shared yet.</strong><span>There are no project cards on this public profile.</span></div>}</section>
    </div>}
  </main>;
}
