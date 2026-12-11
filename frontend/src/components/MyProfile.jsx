import { useEffect, useId, useMemo, useRef, useState } from "react";
import { apiRequest } from "../auth/api";
import { useAuth } from "../auth/useAuth";
import { addUniqueSkill, normalizedSkillKey } from "../auth/profileSkills";
import { NavLink } from "react-router-dom";
import TeamworkFeedback from "./TeamworkFeedback";
import "./profile.css";

const blankProfile = { id: "", name: "", collegeYear: "", college: "", branch: "", homeCity: "", homeState: "", country: "", bio: "", linkedinUrl: "", skills: [], interests: [], availability: "available", preferredRoles: [], participationModes: [], travelPreference: "", preferredLocations: [], canContributeToCosts: false, projects: [] };
const skillSuggestions = ["React", "Node.js", "MongoDB", "Python", "Java", "DSA", "UI/UX", "ML", "JavaScript", "Figma", "Express", "CSS"];
const interestSuggestions = ["Web Development", "AI / ML", "Open Source", "Education", "Health Tech", "Climate Tech", "Accessibility", "Developer Tools"];
const roleOptions = ["Frontend", "Backend", "Database", "UI/UX", "Mobile", "DevOps", "ML/AI", "Data", "Testing", "Product", "Presentation", "Hardware", "Game Dev"];

function ChipInput({ label, value, onChange, suggestions, kind = "skill", maxItems }) {
  const inputId = useId();
  const [entry, setEntry] = useState("");
  const add = (raw = entry) => {
    const next = addUniqueSkill(value, raw);
    if (next !== value) onChange(next);
    setEntry("");
  };
  const addOnEnter = (event) => { if (event.key === "Enter") { event.preventDefault(); add(); } };
  const availableSuggestions = suggestions.filter((suggestion) => !value.some((item) => normalizedSkillKey(item) === normalizedSkillKey(suggestion)));
  return <div className={`profile-field chip-field ${kind === "interest" ? "interest-field" : ""}`}>
    <label htmlFor={inputId}>{label}</label>
    <div className="chip-input-row"><input id={inputId} value={entry} onChange={(event) => setEntry(event.target.value)} onKeyDown={addOnEnter} placeholder={`Type ${label.toLowerCase()} and press Enter`} /><button type="button" className="profile-button secondary small" onClick={() => add()} disabled={!entry.trim() || value.length >= maxItems}>Add</button></div>
    <div className="profile-chips" aria-label={`${label} list`}>
      {value.map((item) => <span className={`profile-chip ${kind}-chip`} key={`${normalizedSkillKey(item)}-${item}`}>{item}<button type="button" aria-label={`Remove ${item}`} onClick={() => onChange(value.filter((current) => current !== item))}>×</button></span>)}
      {!value.length && <span className="profile-empty-inline">No {label.toLowerCase()} added yet.</span>}
    </div>
    {!!availableSuggestions.length && <div className="suggestion-row"><span>Suggestions:</span>{availableSuggestions.slice(0, 8).map((suggestion) => <button type="button" className="suggestion-chip" key={suggestion} onClick={() => add(suggestion)} disabled={value.length >= maxItems}>{suggestion} +</button>)}</div>}
  </div>;
}

function PreferredLocationsInput({ value, onChange }) {
  const inputId = useId();
  const [entry, setEntry] = useState("");
  const add = () => {
    const city = entry.trim().replace(/\s+/g, " ");
    if (city && !value.some((item) => item.toLocaleLowerCase() === city.toLocaleLowerCase()) && value.length < 10) onChange([...value, city]);
    setEntry("");
  };
  return <div className="profile-field preferred-locations-field"><label htmlFor={inputId}>Preferred cities <span className="profile-count">{value.length}/10</span></label><div className="chip-input-row"><input id={inputId} value={entry} maxLength={80} onChange={(event) => setEntry(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} placeholder="Type a city and press Enter" /><button type="button" className="profile-button secondary small" onClick={add} disabled={!entry.trim() || value.length >= 10}>Add</button></div><div className="profile-chips">{value.map((city) => <span className="profile-chip interest-chip" key={city}>{city}<button type="button" aria-label={`Remove ${city}`} onClick={() => onChange(value.filter((item) => item !== city))}>×</button></span>)}</div><span className="profile-help">Add cities you would prefer to travel to.</span></div>;
}

function ProjectEditor({ project, onCancel, onSave, onDraftChange }) {
  const initial = project || { title: "", description: "", technologies: [], myContribution: "", githubLink: "", demoLink: "" };
  const [values, setValues] = useState(initial);
  const [techEntry, setTechEntry] = useState("");
  const [errors, setErrors] = useState({});
  const dirty = JSON.stringify(values) !== JSON.stringify(initial) || Boolean(techEntry);
  const set = (key, value) => { setValues((current) => ({ ...current, [key]: value })); setErrors((current) => ({ ...current, [key]: "" })); onDraftChange(true); };
  const addTech = (raw = techEntry) => { const next = addUniqueSkill(values.technologies, raw); set("technologies", next); setTechEntry(""); };
  const cancel = () => { if (dirty && !window.confirm("Discard your unsaved project changes?")) return; onCancel(); };
  function submit(event) {
    event.preventDefault();
    const next = {};
    if (!values.title.trim()) next.title = "Enter a project title.";
    if (values.title.length > 100) next.title = "Use 100 characters or fewer.";
    if (values.description.length > 500) next.description = "Use 500 characters or fewer.";
    if (values.myContribution.length > 300) next.myContribution = "Use 300 characters or fewer.";
    if (values.technologies.length > 15) next.technologies = "Add no more than 15 technologies.";
    for (const field of ["githubLink", "demoLink"]) {
      const link = values[field].trim();
      if (link) { try { const url = new URL(link); if (!/^https?:$/.test(url.protocol) || !/^https?:\/\//i.test(link)) next[field] = "Use a valid http or https link."; } catch { next[field] = "Use a valid http or https link."; } }
    }
    if (Object.keys(next).length) { setErrors(next); return; }
    onSave({ ...values, title: values.title.trim(), description: values.description.trim(), myContribution: values.myContribution.trim(), githubLink: values.githubLink.trim(), demoLink: values.demoLink.trim() });
  }
  return <div className="project-modal-backdrop"><form className="project-editor profile-card" onSubmit={submit} noValidate role="dialog" aria-modal="true" aria-labelledby="project-editor-title">
    <div className="profile-section-heading"><h3 id="project-editor-title">{project ? "Edit project" : "Add a project"}</h3><button className="icon-button" type="button" onClick={cancel} aria-label="Close project form">×</button></div>
    <label className="profile-field">Project title<input value={values.title} onChange={(event) => set("title", event.target.value)} maxLength={101} aria-invalid={Boolean(errors.title)} />{errors.title && <small className="profile-error">{errors.title}</small>}</label>
    <label className="profile-field">Description<textarea rows="3" value={values.description} onChange={(event) => set("description", event.target.value)} maxLength={501} />{errors.description && <small className="profile-error">{errors.description}</small>}</label>
    <div className="profile-field"><label htmlFor="project-technologies">Technologies</label><div className="chip-input-row"><input id="project-technologies" value={techEntry} onChange={(event) => { setTechEntry(event.target.value); onDraftChange(true); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addTech(); } }} placeholder="Type and press Enter" /><button type="button" className="profile-button secondary small" onClick={() => addTech()} disabled={!techEntry.trim()}>Add</button></div><div className="profile-chips">{values.technologies.map((item) => <span className="profile-chip skill-chip" key={item}>{item}<button type="button" aria-label={`Remove ${item}`} onClick={() => set("technologies", values.technologies.filter((current) => current !== item))}>×</button></span>)}</div>{errors.technologies && <small className="profile-error">{errors.technologies}</small>}</div>
    <label className="profile-field">My contribution<textarea rows="2" value={values.myContribution} onChange={(event) => set("myContribution", event.target.value)} maxLength={301} />{errors.myContribution && <small className="profile-error">{errors.myContribution}</small>}</label>
    <label className="profile-field">GitHub link<input type="url" value={values.githubLink} onChange={(event) => set("githubLink", event.target.value)} placeholder="https://github.com/..." aria-invalid={Boolean(errors.githubLink)} />{errors.githubLink && <small className="profile-error">{errors.githubLink}</small>}</label>
    <label className="profile-field">Demo link<input type="url" value={values.demoLink} onChange={(event) => set("demoLink", event.target.value)} placeholder="https://..." aria-invalid={Boolean(errors.demoLink)} />{errors.demoLink && <small className="profile-error">{errors.demoLink}</small>}</label>
    <div className="profile-actions"><button className="profile-button secondary" type="button" onClick={cancel}>Cancel</button><button className="profile-button primary" type="submit">Save project</button></div>
  </form></div>;
}

function fromServer(profile) {
  return { ...blankProfile, ...profile, collegeYear: profile.collegeYear === "" ? "" : String(profile.collegeYear), skills: [...(profile.skills || [])], interests: [...(profile.interests || [])], preferredRoles: [...(profile.preferredRoles || [])], participationModes: [...(profile.participationModes || [])], preferredLocations: [...(profile.preferredLocations || [])], projects: (profile.projects || []).map((item) => ({ ...item, technologies: [...(item.technologies || [])] })) };
}

export default function MyProfile({ navigate }) {
  const { logout, updateUser } = useAuth();
  const [profile, setProfile] = useState(blankProfile);
  const [savedSnapshot, setSavedSnapshot] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState({});
  const [success, setSuccess] = useState("");
  const [editor, setEditor] = useState(null);
  const [editorDirty, setEditorDirty] = useState(false);
  const pageTop = useRef(null);
  const serialized = useMemo(() => JSON.stringify(profile), [profile]);
  const dirty = Boolean(savedSnapshot && serialized !== savedSnapshot);

  useEffect(() => {
    let active = true;
    apiRequest("/api/profile").then(({ profile: current }) => {
      if (!active) return;
      const clean = fromServer(current);
      setProfile(clean); setSavedSnapshot(JSON.stringify(clean));
    }).catch((err) => { if (active) setError(err.message || "Could not load your profile."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const hasUnsavedChanges = dirty || editorDirty;
    window.__hackmatchProfileDirty = hasUnsavedChanges;
    const warn = (event) => { if (hasUnsavedChanges) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("beforeunload", warn); window.__hackmatchProfileDirty = false; };
  }, [dirty, editorDirty]);

  const change = (key, value) => { setProfile((current) => ({ ...current, [key]: value })); setFieldError((current) => ({ ...current, [key]: "" })); setSuccess(""); };
  async function saveProfile() {
    setSaving(true); setError(""); setFieldError({}); setSuccess("");
    try {
      const result = await apiRequest("/api/profile", { method: "PUT", body: JSON.stringify(profile) });
      const clean = fromServer(result.profile);
      setProfile(clean); setSavedSnapshot(JSON.stringify(clean)); updateUser({ fullName: clean.name }); setSuccess("Your profile has been saved.");
    } catch (err) {
      if (err.field) setFieldError({ [err.field]: err.message });
      else setError(err.message || "Could not save your profile.");
    } finally { setSaving(false); }
  }

  if (loading) return <main className="profile-page"><p className="profile-state">Loading your profile…</p></main>;
  if (error && !profile.id) return <main className="profile-page"><section className="profile-card profile-state"><h1>We couldn’t load your profile</h1><p>{error}</p><button className="profile-button secondary" type="button" onClick={() => navigate("/")}>Back home</button></section></main>;

  const hints = [];
  if (profile.skills.length < 3) hints.push(`Add ${3 - profile.skills.length} more skill${3 - profile.skills.length === 2 ? "s" : ""} for better matches`);
  if (!profile.projects.length) hints.push("Add a project to show what you’ve built");
  if (!profile.preferredRoles.length) hints.push("Choose the roles you enjoy");

  return <main className="profile-page" ref={pageTop}>
    <header className="profile-topbar"><NavLink className="profile-link-button" to="/" end onClick={(event) => { event.preventDefault(); navigate("/"); }}>Home</NavLink><span>Signed in as <strong>{profile.name}</strong></span><NavLink className="profile-link-button active" to="/profile" end aria-current="page">My Profile</NavLink><button type="button" className="profile-link-button" onClick={() => { if (!dirty || window.confirm("You have unsaved changes. Leave this page?")) { window.__hackmatchProfileDirty = false; logout(); navigate("/"); } }}>Log out</button></header>
    <div className="profile-main"><div className="profile-title-row"><div><p className="profile-eyebrow">STUDENT PROFILE</p><h1>My Profile</h1><p className="profile-subtitle">Tell teammates what you’re good at and what you want to build.</p></div><button type="button" className="profile-button secondary" onClick={() => navigate(`/students/${profile.id}`)}>View public profile</button></div>
      {error && <p className="profile-error-banner" role="alert">{error}</p>}
      {success && <p className="profile-success" role="status">{success}</p>}
      {hints.length > 0 && <aside className="profile-hint"><strong>For better team matches:</strong><span>{hints.join(" · ")}</span></aside>}
      <TeamworkFeedback studentId={profile.id} />

      <section className="profile-card"><div className="profile-section-heading"><div><span className="profile-step">01</span><h2>Personal</h2></div></div><div className="profile-form-grid">
        <label className="profile-field">Full name<input value={profile.name} onChange={(event) => change("name", event.target.value)} maxLength={81} aria-invalid={Boolean(fieldError.name)} />{fieldError.name && <small className="profile-error">{fieldError.name}</small>}</label>
        <label className="profile-field">College name <span className="profile-optional">(optional)</span><input value={profile.college} onChange={(event) => change("college", event.target.value)} maxLength={120} />{fieldError.college && <small className="profile-error">{fieldError.college}</small>}</label>
        <label className="profile-field">College year<select value={profile.collegeYear} onChange={(event) => change("collegeYear", event.target.value)}><option value="">Choose year</option>{[1,2,3,4,5,6,7,8].map((year) => <option key={year} value={year}>{year}{year === 1 ? "st" : year === 2 ? "nd" : year === 3 ? "rd" : "th"} year</option>)}</select>{fieldError.collegeYear && <small className="profile-error">{fieldError.collegeYear}</small>}</label>
        <label className="profile-field">Branch or course <span className="profile-optional">(optional)</span><input value={profile.branch} onChange={(event) => change("branch", event.target.value)} maxLength={120} placeholder="Computer Science" />{fieldError.branch && <small className="profile-error">{fieldError.branch}</small>}</label>
        <label className="profile-field">City <span className="profile-optional">(optional)</span><input value={profile.homeCity} onChange={(event) => change("homeCity", event.target.value)} maxLength={80} />{fieldError.homeCity && <small className="profile-error">{fieldError.homeCity}</small>}</label>
        <label className="profile-field">State <span className="profile-optional">(optional)</span><input value={profile.homeState} onChange={(event) => change("homeState", event.target.value)} maxLength={80} />{fieldError.homeState && <small className="profile-error">{fieldError.homeState}</small>}</label>
        <label className="profile-field">Country <span className="profile-optional">(optional)</span><input value={profile.country} onChange={(event) => change("country", event.target.value)} maxLength={80} />{fieldError.country && <small className="profile-error">{fieldError.country}</small>}</label>
        <label className="profile-field bio-field">Bio<textarea rows="4" value={profile.bio} onChange={(event) => change("bio", event.target.value)} maxLength={500} placeholder="A little about what you like to build…" /><span className="char-counter">{profile.bio.length}/500</span>{fieldError.bio && <small className="profile-error">{fieldError.bio}</small>}</label>
      </div><p className="profile-help">City and state are visible to other students. Your email is not.</p></section>

      <section className="profile-card"><div className="profile-section-heading"><div><span className="profile-step">02</span><h2>Links</h2></div></div><label className="profile-field">LinkedIn profile <span className="profile-optional">(optional, HTTPS)</span><input type="url" value={profile.linkedinUrl} onChange={(event) => change("linkedinUrl", event.target.value)} maxLength={200} placeholder="https://www.linkedin.com/in/your-name" />{fieldError.linkedinUrl && <small className="profile-error">{fieldError.linkedinUrl}</small>}</label><p className="profile-help">Project GitHub links are managed inside each project below.</p></section>

      <section className="profile-card"><div className="profile-section-heading"><div><span className="profile-step">02</span><h2>Skills</h2></div><span className="profile-count">{profile.skills.length}/30</span></div><ChipInput label="Skills" value={profile.skills} onChange={(value) => change("skills", value)} suggestions={skillSuggestions} maxItems={30} />{fieldError.skills && <small className="profile-error">{fieldError.skills}</small>}</section>
      <section className="profile-card"><div className="profile-section-heading"><div><span className="profile-step interest-step">03</span><h2>Interests</h2></div><span className="profile-count">{profile.interests.length}/20</span></div><ChipInput label="Interests" kind="interest" value={profile.interests} onChange={(value) => change("interests", value)} suggestions={interestSuggestions} maxItems={20} />{fieldError.interests && <small className="profile-error">{fieldError.interests}</small>}</section>
      <section className="profile-card"><div className="profile-section-heading"><div><span className="profile-step">04</span><h2>Availability</h2></div></div><div className="availability-control" role="group" aria-label="Availability"><button type="button" aria-pressed={profile.availability === "available"} className={profile.availability === "available" ? "availability-option selected available" : "availability-option available"} onClick={() => change("availability", "available")}>● Available</button><button type="button" aria-pressed={profile.availability === "busy"} className={profile.availability === "busy" ? "availability-option selected busy" : "availability-option busy"} onClick={() => change("availability", "busy")}>● Busy</button></div><p className="profile-help">Busy students are not suggested as teammates.</p>{fieldError.availability && <small className="profile-error">{fieldError.availability}</small>}</section>
      <section className="profile-card"><div className="profile-section-heading"><div><span className="profile-step">05</span><h2>Preferred roles</h2></div><span className="profile-count">{profile.preferredRoles.length}/6</span></div><p className="profile-help">Choose up to six parts of a hackathon project you enjoy most.</p><div className="role-options">{roleOptions.map((role) => { const active = profile.preferredRoles.includes(role); return <button type="button" aria-pressed={active} disabled={!active && profile.preferredRoles.length >= 6} className={active ? "role-chip selected" : "role-chip"} key={role} onClick={() => change("preferredRoles", active ? profile.preferredRoles.filter((item) => item !== role) : [...profile.preferredRoles, role])}>{role}</button>; })}</div>{fieldError.preferredRoles && <small className="profile-error">{fieldError.preferredRoles}</small>}</section>
      <section className="profile-card"><div className="profile-section-heading"><div><span className="profile-step">06</span><h2>Participation and travel</h2></div></div><p className="profile-help">Choose how you can take part and how far you can travel for an in-person event.</p><fieldset className="participation-options"><legend>Participation modes</legend>{["online", "in-person", "hybrid"].map((mode) => <label key={mode}><input type="checkbox" checked={profile.participationModes.includes(mode)} onChange={(event) => change("participationModes", event.target.checked ? [...profile.participationModes, mode] : profile.participationModes.filter((item) => item !== mode))} />{mode === "in-person" ? "In person" : mode[0].toUpperCase() + mode.slice(1)}</label>)}</fieldset><label className="profile-field">Travel preference<select value={profile.travelPreference} onChange={(event) => change("travelPreference", event.target.value)}><option value="">Choose a travel range</option><option value="local">Local area only</option><option value="state">Within my state</option><option value="country">Within my country</option><option value="international">International</option></select></label><PreferredLocationsInput value={profile.preferredLocations} onChange={(value) => change("preferredLocations", value)} /><label className="participation-options"><input type="checkbox" checked={profile.canContributeToCosts} onChange={(event) => change("canContributeToCosts", event.target.checked)} />I can share travel or entry costs</label></section>
      <section className="profile-card"><div className="profile-section-heading"><div><span className="profile-step">07</span><h2>Projects</h2></div><button className="profile-button secondary" type="button" onClick={() => setEditor({ index: -1 })} disabled={profile.projects.length >= 10}>＋ Add project</button></div>
        {profile.projects.length ? <div className="profile-project-list">{profile.projects.map((project, index) => <article className="profile-project-card" key={project.id || `project-${index}`}><div className="profile-project-copy"><h3>{project.title}</h3><p>{project.description || "No description added."}</p>{project.technologies.length > 0 && <div className="profile-chips">{project.technologies.map((tech) => <span className="profile-chip skill-chip" key={`${tech}-${index}`}>{tech}</span>)}</div>}{project.myContribution && <p><strong>My contribution:</strong> {project.myContribution}</p>}</div><div className="project-card-actions"><button type="button" className="profile-button secondary small" onClick={() => setEditor({ index, project })}>Edit</button><button type="button" className="profile-button danger small" onClick={() => { if (window.confirm(`Delete “${project.title}”?`)) change("projects", profile.projects.filter((_, itemIndex) => itemIndex !== index)); }}>Delete</button></div></article>)}</div> : <div className="profile-empty"><strong>No projects added yet.</strong><span>Show a project you helped build, even if it’s a small one.</span><button className="profile-button secondary small" type="button" onClick={() => setEditor({ index: -1 })}>Add your first project</button></div>}{fieldError.projects && <small className="profile-error">{fieldError.projects}</small>}
      </section>
      <div className="profile-save-bar"><span>{dirty ? "You have unsaved changes." : "Your profile is up to date."}</span><button className="profile-button primary" type="button" onClick={saveProfile} disabled={saving || !dirty}>{saving ? "Saving…" : "Save Profile"}</button></div>
    </div>
    {editor && <ProjectEditor project={editor.project} onDraftChange={setEditorDirty} onCancel={() => { setEditor(null); setEditorDirty(false); }} onSave={(project) => { const projects = [...profile.projects]; if (editor.index < 0) projects.push(project); else projects[editor.index] = { ...projects[editor.index], ...project }; change("projects", projects); setEditor(null); setEditorDirty(false); }} />}
  </main>;
}
