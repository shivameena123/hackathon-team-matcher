import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../auth/api";
import { useAuth } from "../auth/useAuth";
import { addUniqueSkill, normalizedSkillKey } from "../auth/profileSkills";
import "./hackathons.css";
import TaskBoard from "./TaskBoard";
import TeamRatings from "./TeamRatings";
import { FindTeamCard, JoinRequestAction, JoinRequestDialog } from "./JoinRequestComponents";
import { ProblemStatementBadge, ProblemStatementsDisclosure } from "./ProblemStatements.jsx";
import PuzzleChip from "../theme/PuzzleChip";
import CompletenessRing from "../theme/CompletenessRing";

function State({ children, error, retry }) {
  return <div className={error ? "hackathon-error" : "hackathon-state"} role={error ? "alert" : undefined}>{children}{retry && <button className="hackathon-action secondary small" onClick={retry}>Try again</button>}</div>;
}

function SkillChips({ skills, setSkills, id = "team-skills", label = "Skills your team still needs", showChips = true, onMessage = () => {} }) {
  const [entry, setEntry] = useState("");
  const add = () => {
    const next = addUniqueSkill(skills, entry);
    if (!entry.trim()) return;
    if (next === skills) onMessage("Already in the list");
    else if (skills.length >= 20) onMessage("Limit of 20 reached");
    else { setSkills(next); onMessage(`${next.at(-1)} added`); }
    setEntry("");
  };
  return <div className={`hackathon-form-field field-span${showChips ? "" : " skill-entry-compact"}`}>
    <label htmlFor={id}>{label}</label>
    <div className="hackathon-chip-entry"><input id={id} value={entry} onChange={(event) => setEntry(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} placeholder="Type a skill, then press Enter" /><button type="button" className="hackathon-action secondary small" onClick={add} disabled={!entry.trim()}>Add</button></div>
    {showChips && <><div className="event-chips">{skills.map((skill) => <span className="event-chip skill-chip" key={skill}>{skill}<button type="button" aria-label={`Remove ${skill}`} onClick={() => setSkills(skills.filter((item) => item !== skill))}>×</button></span>)}</div><small>Examples: React, Node.js, UI design, MongoDB</small></>}
  </div>;
}

function RequirementSuggestions({ description, eventId, problemStatementId, problemStatement, skills, setSkills }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [announcement, setAnnouncement] = useState("");
  const [skillMessage, setSkillMessage] = useState("");
  const addedKeys = new Set(skills.map(normalizedSkillKey));
  async function suggest() {
    setLoading(true); setError(""); setResult(null); setShowAll(false); setSelectedKeys([]); setAnnouncement("");
    try {
      const response = await apiRequest("/api/teams/analyze-requirements", { method: "POST", body: JSON.stringify({ projectDescription: description, eventId: eventId || undefined, problemStatementId: problemStatementId || undefined, currentSkills: skills }) });
      setResult(response);
    } catch (err) { setError(err.message || "Could not create suggestions. You can still add skills manually."); }
    finally { setLoading(false); }
  }
  const visibleSkills = result?.skills.slice(0, showAll ? result.skills.length : 8) || [];
  const selectableSkills = (result?.skills || []).filter((item) => !addedKeys.has(normalizedSkillKey(item.name)));
  const analysisTextLength = [problemStatement?.title, problemStatement?.description, description].filter(Boolean).join(" ").trim().length;
  function addSelected() {
    const chosen = selectableSkills.filter((item) => selectedKeys.includes(normalizedSkillKey(item.name)));
    if (!chosen.length) return;
    const additions = chosen.reduce((list, item) => addUniqueSkill(list, item.name), [...skills]);
    if (additions.length > 20) {
      setAnnouncement("Limit of 20 reached. Remove a skill before adding this selection.");
      setSkillMessage("Limit of 20 reached");
      return;
    }
    const added = additions.slice(skills.length);
    setSkills(additions);
    setSelectedKeys([]);
    setAnnouncement(`${added.join(", ")} added`);
    setSkillMessage(`${added.join(", ")} added`);
  }
  const skillGroups = visibleSkills.reduce((groups, item) => {
    const reason = item.reason || "Suggested based on your project description.";
    const group = groups.find((candidate) => candidate.reason === reason);
    if (group) group.skills.push(item);
    else groups.push({ reason, skills: [item] });
    return groups;
  }, []);
  return <div className="requirement-suggest-block field-span">
    {problemStatement?.title && <p className="requirement-problem-context">Analyzing problem: <strong>{problemStatement.title}</strong></p>}
    <button type="button" className="hackathon-action secondary" onClick={suggest} disabled={loading || analysisTextLength < 20}>
      {loading ? <><span className="requirement-spinner" aria-hidden="true" />Analyzing description…</> : "Suggest skills"}
    </button>
    <small className="requirement-suggest-help">Available when the problem details and project description contain at least 20 characters together.</small>
    {error && <p className="requirement-error" role="alert">{error}</p>}
    {result && <section className="requirement-panel" aria-live="polite">
      <div className="requirement-panel-heading"><div className="requirement-panel-title"><span className="requirement-source">{result.source === "ai" ? "AI suggestion" : "Keyword suggestion"}</span><h3>Possible project requirements</h3></div><button type="button" className="hackathon-action secondary small" onClick={() => setResult(null)}>Dismiss</button></div>
      {result.notice && <p className="requirement-notice">{result.notice}</p>}
      {result.aiEnabled === false && <p className="requirement-ai-off">AI is off. Using keyword suggestions.</p>}
      <p className="requirement-review-note">Suggestions can be wrong. Please review them before saving.</p>
      {!result.skills.length && !result.roles.length ? <p>No suggestions were found. You can keep adding skills manually.</p> : <>
        {!!result.skills.length && <div className="requirement-subheading"><h4>Suggested skills</h4><div className="requirement-selection-actions"><button type="button" className="hackathon-action secondary small" onClick={() => setSelectedKeys(selectableSkills.map((item) => normalizedSkillKey(item.name)))} disabled={!selectableSkills.length}>Select all</button><button type="button" className="hackathon-action secondary small" onClick={() => setSelectedKeys([])} disabled={!selectedKeys.length}>Clear selection</button><button type="button" className="hackathon-action primary small" onClick={addSelected} disabled={!selectedKeys.length}>Add selected ({selectedKeys.length})</button></div></div>}
        <div className="requirement-groups">{skillGroups.map((group) => <section className="requirement-skill-group" key={group.reason}><p className="requirement-group-reason">{group.reason}</p><div className="requirement-suggestion-grid">{group.skills.map((item) => {
          const key = normalizedSkillKey(item.name);
          const alreadyAdded = addedKeys.has(key);
          const wasInFormBeforeSuggestions = Boolean(item.alreadyAdded);
          const label = alreadyAdded ? (wasInFormBeforeSuggestions ? "Already added" : "Added") : "Select";
          return <label className={`requirement-suggestion-card${alreadyAdded ? " is-added" : ""}`} key={key} title={item.reason}><input type="checkbox" checked={alreadyAdded || selectedKeys.includes(key)} disabled={alreadyAdded} onChange={(event) => setSelectedKeys((current) => event.target.checked ? [...new Set([...current, key])] : current.filter((value) => value !== key))} /><span className="requirement-suggestion-copy"><strong>{item.name}</strong><small>{item.reason}</small></span><span className={`requirement-skill-state${alreadyAdded ? " is-added" : ""}`}>{label}</span></label>;
        })}</div></section>)}</div>
        {result.skills.length > 8 && <button type="button" className="hackathon-action secondary small requirement-show-more" onClick={() => setShowAll(!showAll)}>{showAll ? "Show less" : `Show more (${result.skills.length - 8})`}</button>}
        <SkillChips skills={skills} setSkills={setSkills} id="suggested-skill-input" label="Add another skill" showChips={false} onMessage={setSkillMessage} />
        {skillMessage && <p className="requirement-skill-message" role="status" aria-live="polite">{skillMessage}</p>}
        {!!result.roles.length && <div className="requirement-roles"><h4>Suggested roles <small>(information only)</small></h4><div className="requirement-role-grid">{result.roles.map((item) => <span className="requirement-role" key={item.name} title={item.reason}>{item.name}</span>)}</div></div>}
      </>}
      <span className="visually-hidden" role="status" aria-live="polite">{announcement}</span>
    </section>}
  </div>;
}

export function CreateTeamPage({ navigate, eventId = "" }) {
  const [events, setEvents] = useState([]); const [myTeams, setMyTeams] = useState([]); const [form, setForm] = useState({ eventId, problemStatementId: "", name: "", projectDescription: "", requiredSkills: [], maxSize: "", lookingForMembers: true });
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [error, setError] = useState("");
  useEffect(() => { let active = true; Promise.all([apiRequest("/api/hackathons?limit=20&upcoming=false"), apiRequest("/api/teams/mine")]).then(([eventResult, teamResult]) => { if (active) { const approved = eventResult.items.filter((event) => event.status === "approved"); setEvents(approved); setMyTeams(teamResult.items || []); setForm((current) => current.eventId ? current : { ...current, eventId: eventId || approved[0]?.id || "", maxSize: String(approved.find((item) => item.id === eventId)?.teamSizeMax || approved[0]?.teamSizeMax || "") }); } }).catch((err) => { if (active) setError(err.message); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [eventId]);
  const selected = events.find((event) => event.id === form.eventId);
  const selectedProblem = selected?.problemStatements?.find((problem) => problem.id === form.problemStatementId);
  const alreadyInProblem = selected && myTeams.some((team) => team.hackathon?.id === selected.id);
  async function submit(event) { event.preventDefault(); setSaving(true); setError(""); try { const result = await apiRequest("/api/teams", { method: "POST", body: JSON.stringify({ ...form, problemStatementId: selected?.problemStatements?.length ? form.problemStatementId : null, maxSize: Number(form.maxSize) }) }); navigate(`/teams/${result.team.id}`); } catch (err) { setError(err.message || "Could not create your team."); } finally { setSaving(false); } }
  if (loading) return <main className="hackathon-page"><State>Loading approved hackathons…</State></main>;
  return <main className="hackathon-page"><div className="hackathon-page-inner hackathon-form-page"><button className="hackathon-back" onClick={() => navigate("/hackathons")}>← Back to hackathons</button><div className="hackathon-page-title"><div><p className="hackathon-eyebrow">START BUILDING TOGETHER</p><h1>Create your team</h1><p>Pick an approved event and tell teammates what you are building.</p></div></div>{error && <div className="hackathon-error" role="alert">{error}</div>}{events.length === 0 ? <div className="hackathon-empty"><h2>No approved hackathons yet</h2><p>Once an event is approved, you can create a team for it here.</p></div> : <form className="hackathon-form-card" onSubmit={submit}><div className="hackathon-form-grid">
    <label className="hackathon-form-field field-span">Hackathon<select required value={form.eventId} onChange={(event) => { const next = events.find((item) => item.id === event.target.value); setForm({ ...form, eventId: event.target.value, problemStatementId: "", maxSize: String(next?.teamSizeMax || "") }); }}><option value="">Choose an event</option>{events.map((item) => <option value={item.id} key={item.id}>{item.title} ({item.teamSizeMin}–{item.teamSizeMax})</option>)}</select></label>
    {!!selected?.problemStatements?.length && <div className="hackathon-form-field field-span"><label htmlFor="team-problem-statement">Problem <span>(required)</span></label><select id="team-problem-statement" required value={form.problemStatementId} onChange={(event) => setForm({ ...form, problemStatementId: event.target.value })}><option value="">Choose a problem</option>{selected.problemStatements.map((problem) => <option key={problem.id} value={problem.id}>{problem.title}</option>)}</select>{selected.problemStatements.find((item) => item.id === form.problemStatementId)?.description && <p className="problem-statement-description">{selected.problemStatements.find((item) => item.id === form.problemStatementId).description}</p>}{alreadyInProblem && <p className="hackathon-error" role="status">You already have a team for this hackathon.</p>}</div>}
    <label className="hackathon-form-field field-span">Team name<input required maxLength="80" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Campus Green Builders" /></label>
    <label className="hackathon-form-field field-span">Project idea <small>(Describe how your team plans to solve the problem.)</small><textarea maxLength="1000" value={form.projectDescription} onChange={(event) => setForm({ ...form, projectDescription: event.target.value })} placeholder="How will your team solve this problem?" /></label>
    <RequirementSuggestions description={form.projectDescription} eventId={form.eventId} problemStatementId={form.problemStatementId} problemStatement={selectedProblem} skills={form.requiredSkills} setSkills={(requiredSkills) => setForm((current) => ({ ...current, requiredSkills }))} />
    <SkillChips skills={form.requiredSkills} setSkills={(requiredSkills) => setForm({ ...form, requiredSkills })} />
    <label className="hackathon-form-field">Team size<input type="number" required min={selected?.teamSizeMin || 2} max={Math.min(10, selected?.teamSizeMax || 10)} value={form.maxSize} onChange={(event) => setForm({ ...form, maxSize: event.target.value })} /></label>
    <label className="team-checkbox"><input type="checkbox" checked={form.lookingForMembers} onChange={(event) => setForm({ ...form, lookingForMembers: event.target.checked })} /> We are looking for teammates</label>
  </div><div className="hackathon-form-submit"><span>Your account will be added as the team leader.</span><button className="hackathon-action primary" disabled={saving || Boolean(alreadyInProblem) || Boolean(selected?.problemStatements?.length && !form.problemStatementId)}>{saving ? "Creating…" : "Create team"}</button></div></form>}</div></main>;
}

export function MyTeamsPage({ navigate }) {
  const [items, setItems] = useState(null); const [error, setError] = useState("");
  const load = () => { setItems(null); setError(""); apiRequest("/api/teams/mine").then((result) => setItems(result.items)).catch((err) => { setError(err.message); setItems([]); }); };
  useEffect(() => { let active = true; apiRequest("/api/teams/mine").then((result) => { if (active) setItems(result.items); }).catch((err) => { if (active) { setError(err.message); setItems([]); } }); return () => { active = false; }; }, []);
  return <main className="hackathon-page"><div className="hackathon-page-inner"><div className="hackathon-page-title"><div><p className="hackathon-eyebrow">YOUR HACKATHON CREWS</p><h1>My Teams</h1><p>See the teams you lead or belong to and check their skill coverage.</p></div><button className="hackathon-action primary" onClick={() => navigate("/teams/new")}>＋ Create a team</button></div>{items === null ? <State>Loading your teams…</State> : error ? <State error retry={load}>{error}</State> : items.length === 0 ? <div className="hackathon-empty"><h2>You haven’t joined a team yet</h2><p>Choose a hackathon and create your first team.</p><button className="hackathon-action primary" onClick={() => navigate("/hackathons")}>Browse hackathons</button></div> : <div className="hackathon-grid">{items.map((team) => <article className="hackathon-card" key={team.id}><div className="event-card-heading"><h2>{team.name}</h2><span className="mode-tag">{team.status}</span></div><p className="event-organizer">{team.hackathon?.title || "Hackathon"}</p><ProblemStatementBadge problemStatement={team.problemStatement} /><p>{team.memberCount} / {team.maxSize} members {team.lookingForMembers ? "· Recruiting" : "· Not recruiting"}</p><div className="team-coverage-mini"><strong>Still needed</strong><div className="event-chips">{team.skillCoverage.missing.length ? team.skillCoverage.missing.map((skill) => <span className="event-chip missing-chip" key={skill}>{skill}</span>) : <span>All required skills covered</span>}</div></div><button className="hackathon-action primary" onClick={() => navigate(`/teams/${team.id}`)}>View team</button></article>)}</div>}</div></main>;
}

export function HackathonTeamsPage({ id, navigate }) {
  const { user } = useAuth();
  const [data, setData] = useState(null); const [error, setError] = useState("");
  const [selectedTeam, setSelectedTeam] = useState(null); const [dialogError, setDialogError] = useState(""); const [sending, setSending] = useState(false);
  const load = () => { setData(null); setError(""); apiRequest(`/api/hackathons/${encodeURIComponent(id)}/teams`).then(setData).catch((err) => setError(err.message)); };
  useEffect(() => { let active = true; apiRequest(`/api/hackathons/${encodeURIComponent(id)}/teams`).then((result) => { if (active) setData(result); }).catch((err) => { if (active) setError(err.message); }); return () => { active = false; }; }, [id]);
  async function sendRequest(message) {
    if (!selectedTeam) return;
    setSending(true); setDialogError("");
    try {
      const result = await apiRequest(`/api/teams/${encodeURIComponent(selectedTeam.teamId)}/join-requests`, { method: "POST", body: JSON.stringify({ message }) });
      setData((current) => ({ ...current, items: current.items.map((item) => item.id === selectedTeam.id ? { ...item, requestStatus: "pending", requestId: result.request?.id || null } : item) }));
      setSelectedTeam(null); window.dispatchEvent(new Event("hackmatch:join-requests-updated"));
    } catch (err) { setDialogError(err.message || "Could not send your request."); }
    finally { setSending(false); }
  }
  async function cancelRequest(team) {
    try {
      await apiRequest(`/api/join-requests/${encodeURIComponent(team.requestId)}/cancel`, { method: "POST", body: "{}" });
      setData((current) => ({ ...current, items: current.items.map((item) => item.id === team.id ? { ...item, requestStatus: "none", requestId: null } : item) }));
      window.dispatchEvent(new Event("hackmatch:join-requests-updated"));
    } catch (err) { setError(err.message || "Could not cancel your request."); }
  }
  return <main className="hackathon-page"><div className="hackathon-page-inner"><button className="hackathon-back" onClick={() => navigate("/hackathons")}>← Back to hackathons</button>{error ? <State error retry={load}>{error}</State> : !data ? <State>Loading teams…</State> : <><div className="hackathon-page-title"><div><p className="hackathon-eyebrow">BUILD WITH OTHER STUDENTS</p><h1>Teams for {data.hackathon.title}</h1><p>Explore teams and the skills they are still looking for.</p><ProblemStatementsDisclosure problemStatements={data.hackathon.problemStatements} /></div><button className="hackathon-action primary" onClick={() => navigate(`/teams/new?eventId=${encodeURIComponent(id)}`)}>＋ Create a team</button></div>{data.items.length ? <div className="find-team-grid">{data.items.map((team) => <FindTeamCard key={team.id} team={team} loggedIn={Boolean(user)} onRequest={(selected) => { setSelectedTeam(selected); setDialogError(""); }} onCancel={cancelRequest} navigate={navigate} />)}</div> : <div className="hackathon-empty"><h2>No teams yet</h2><p>Be the first to start a team for this hackathon.</p><button className="hackathon-action primary" onClick={() => navigate(`/teams/new?eventId=${encodeURIComponent(id)}`)}>Create the first team</button></div>}</>}{selectedTeam && <JoinRequestDialog team={selectedTeam} onClose={() => setSelectedTeam(null)} onSend={sendRequest} sending={sending} error={dialogError} />}</div></main>;
}

function PreviewPanel({ candidate, preview, loading, error, onClose, onRetry, onInvite, invited }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  useEffect(() => {
    closeRef.current?.focus();
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab") return;
      const focusable = [...dialog.querySelectorAll('button:not(:disabled),a[href], [tabindex]:not([tabindex="-1"])')];
      if (!focusable.length) { event.preventDefault(); return; }
      const first = focusable[0]; const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, preview, loading, error]);

  const matchedKeys = new Set(candidate.matchedSkills.map(normalizedSkillKey));
  return <div className="candidate-preview-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="candidate-preview-panel" role="dialog" aria-modal="true" aria-labelledby="candidate-preview-title" ref={dialogRef}>
      <div className="candidate-preview-header"><div><p className="hackathon-eyebrow">CANDIDATE PREVIEW</p><h2 id="candidate-preview-title">{preview?.fullName || candidate.fullName}</h2></div><button ref={closeRef} type="button" className="candidate-preview-close" aria-label="Close preview" onClick={onClose}>×</button></div>
      {loading ? <p className="candidate-preview-state" role="status">Loading candidate…</p> : error ? <div className="candidate-preview-state" role="alert"><p>{error}</p><button type="button" className="hackathon-action secondary" onClick={onRetry}>Retry</button></div> : preview && <div className="candidate-preview-content">
        <p className="candidate-preview-meta">{preview.year ? `Year ${preview.year}` : "Year not set"} · {preview.branch || "Branch not set"}{preview.college ? ` · ${preview.college}` : ""}</p>
        {(preview.homeCity || preview.homeState || preview.country) && <p className="candidate-preview-meta">{[preview.homeCity, preview.homeState, preview.country].filter(Boolean).join(", ")}</p>}
        <p className="candidate-teamwork-rating">Teamwork rating: {preview.ratingSummary?.visible ? `${preview.ratingSummary.average.toFixed(1)} stars from ${preview.ratingSummary.count} ratings` : "Not enough ratings yet"}</p>
        <Link className="candidate-preview-full-profile" to={`/students/${preview.studentId}`}>Open full profile</Link>
        {preview.bio && <p className="candidate-preview-bio">{preview.bio}</p>}
        {!!preview.preferredRoles?.length && <div className="event-chips">{preview.preferredRoles.map((role) => <span className="event-chip theme-chip" key={role}>{role}</span>)}</div>}
        {preview.linkedinUrl && <a className="hackathon-action secondary small" href={preview.linkedinUrl} target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>}
        <span className={`availability-badge ${preview.availability === "available" ? "available" : "busy"}`}>{preview.availability === "available" ? "Available" : "Busy"}</span>
        <section className="preview-section"><h3>Match breakdown</h3>{[["Skill coverage", candidate.breakdown.coverage], ["Interests", candidate.breakdown.interests], ["Experience", candidate.breakdown.experience]].map(([label, value]) => <div className="match-meter" key={label}><div><strong>{label}</strong><span>{value}%</span></div><div className="match-meter-track"><span style={{ width: `${value}%` }} /></div></div>)}</section>
        <section className="preview-section"><h3>Skills</h3>{preview.skills.length ? <div className="event-chips">{preview.skills.map((skill) => <PuzzleChip status={matchedKeys.has(normalizedSkillKey(skill)) ? "covered" : "neutral"} key={normalizedSkillKey(skill)}>{skill}</PuzzleChip>)}</div> : <p className="preview-muted">No skills listed.</p>}</section>
        <section className="preview-section"><h3>Interests</h3>{preview.interests.length ? <div className="event-chips">{preview.interests.map((interest) => <span className="event-chip preview-interest-chip" key={interest}>{interest}</span>)}</div> : <p className="preview-muted">No interests listed.</p>}</section>
        <section className="preview-section"><h3>Projects</h3>{preview.projects.length ? <div className="preview-projects">{preview.projects.map((project) => <article className="preview-project" key={`${project.title}-${project.url}`}><h4>{project.title}</h4>{project.technologies.length > 0 && <div className="event-chips">{project.technologies.map((technology) => <span className="event-chip theme-chip" key={normalizedSkillKey(technology)}>{technology}</span>)}</div>}{project.contribution && <p>{project.contribution}</p>}<div className="preview-project-links">{project.url && <a href={project.url} target="_blank" rel="noopener noreferrer">GitHub ↗</a>}{project.demoLink && <a href={project.demoLink} target="_blank" rel="noopener noreferrer">Live demo ↗</a>}</div></article>)}</div> : <p className="preview-muted">No projects listed.</p>}</section>
        <p className="preview-contact-note">Contact details are shared after the student accepts your invitation.</p><button type="button" className="hackathon-action primary preview-invite-action" disabled={invited} onClick={() => onInvite(candidate)}>{invited ? "Invited" : "Invite"}</button>
      </div>}
    </aside>
  </div>;
}

function InviteDialog({ candidate, onClose, onSend, sending, error, message, setMessage }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  useEffect(() => {
    closeRef.current?.focus();
    const dialog = dialogRef.current;
    const onKeyDown = (event) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab") return;
      const focusable = [...dialog.querySelectorAll('button:not(:disabled),textarea')];
      if (!focusable.length) return;
      if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable.at(-1).focus(); }
      else if (!event.shiftKey && document.activeElement === focusable.at(-1)) { event.preventDefault(); focusable[0].focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [candidate, onClose]);
  return <div className="invite-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="invite-dialog" role="dialog" aria-modal="true" aria-labelledby="invite-dialog-title" ref={dialogRef}>
    <div className="invite-dialog-heading"><div><p className="hackathon-eyebrow">TEAM INVITATION</p><h2 id="invite-dialog-title">Invite {candidate.fullName}</h2></div><button ref={closeRef} type="button" className="candidate-preview-close" aria-label="Close invitation" onClick={onClose}>×</button></div>
    <label className="invite-message-label" htmlFor="invite-message">Optional message</label><textarea id="invite-message" maxLength={300} rows={4} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Tell them what you are building…" /><div className="invite-message-meta"><span>{message.length}/300</span>{error && <span role="alert">{error}</span>}</div>
    <div className="invite-dialog-actions"><button type="button" className="hackathon-action secondary" onClick={onClose}>Cancel</button><button type="button" className="hackathon-action primary" disabled={sending} onClick={onSend}>{sending ? "Sending…" : "Send invitation"}</button></div>
  </section></div>;
}

export function FindTeammatesPage({ id, navigate }) {
  const { user } = useAuth();
  const [team, setTeam] = useState(null);
  const [matches, setMatches] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [allSkillsOnly, setAllSkillsOnly] = useState(false);
  const [filters, setFilters] = useState({ q: "", skill: "", city: "", state: "", college: "", branch: "", year: "", mode: "", travel: true, canContribute: false, minRating: "", sort: "best match" });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [matchesPage, setMatchesPage] = useState(1);
  const [moreMatchesLoading, setMoreMatchesLoading] = useState(false);
  const [previewCandidate, setPreviewCandidate] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [inviteCandidate, setInviteCandidate] = useState(null);
  const [inviteMessage, setInviteMessage] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteSending, setInviteSending] = useState(false);
  const [invitedIds, setInvitedIds] = useState(() => new Set());
  const inviteTrigger = useRef(null);
  const previewTrigger = useRef(null);

  async function fetchMatches(page = 1, append = false, nextFilters = filters) {
    if (append) setMoreMatchesLoading(true); else { setLoading(true); setError(""); }
    const params = new URLSearchParams({ page: String(page), limit: "20", sort: nextFilters.sort });
    for (const field of ["q", "skill", "city", "state", "college", "branch", "year", "mode", "minRating"]) if (nextFilters[field]) params.set(field, nextFilters[field]);
    if (nextFilters.travel && ["in-person", "hybrid"].includes(team?.hackathon?.mode)) params.set("travel", "attendable");
    else if (!nextFilters.travel) params.set("travel", "all");
    if (nextFilters.canContribute) params.set("canContribute", "true");
    try {
      const result = await apiRequest(`/api/teams/${encodeURIComponent(id)}/matches?${params}`);
      setMatches((current) => append && current ? { ...result, candidates: [...current.candidates, ...result.candidates] } : result);
      setMatchesPage(page);
    } catch (err) { setError(err.message || "Could not load teammate matches."); }
    finally { setLoading(false); setMoreMatchesLoading(false); }
  }

  async function load() {
    setLoading(true); setError(""); setMatches(null);
    try {
      const { team: result } = await apiRequest(`/api/teams/${encodeURIComponent(id)}`);
      setTeam(result);
      if (result.leader?.id !== user?.id) { setLoading(false); return; }
      const matchResult = await apiRequest(`/api/teams/${encodeURIComponent(id)}/matches?limit=20`);
      const sent = await apiRequest(`/api/teams/${encodeURIComponent(id)}/invitations`);
      setInvitedIds(new Set((sent.items || []).filter((invite) => invite.status === "pending").map((invite) => invite.student?.id).filter(Boolean)));
      setMatches(matchResult);
    } catch (err) { setError(err.message || "Could not load teammate matches."); }
    finally { setLoading(false); }
  }
  useEffect(() => { let active = true; (async () => {
    try {
      const { team: result } = await apiRequest(`/api/teams/${encodeURIComponent(id)}`);
      if (!active) return;
      setTeam(result);
      if (result.leader?.id !== user?.id) { setLoading(false); return; }
      const params = new URLSearchParams({ limit: "20" });
      const eventMode = result.hackathon?.mode;
      if (["in-person", "hybrid"].includes(eventMode)) params.set("travel", "attendable");
      const matchResult = await apiRequest(`/api/teams/${encodeURIComponent(id)}/matches?${params}`);
      const sent = await apiRequest(`/api/teams/${encodeURIComponent(id)}/invitations`);
      if (active) { setMatches(matchResult); setInvitedIds(new Set((sent.items || []).filter((invite) => invite.status === "pending").map((invite) => invite.student?.id).filter(Boolean))); }
    } catch (err) { if (active) setError(err.message || "Could not load teammate matches."); }
    finally { if (active) setLoading(false); }
  })(); return () => { active = false; }; }, [id, user?.id]);

  async function openPreview(candidate, trigger) {
    previewTrigger.current = trigger;
    setPreviewCandidate(candidate); setPreview(null); setPreviewError(""); setPreviewLoading(true);
    try {
      const { student } = await apiRequest(`/api/teams/${encodeURIComponent(id)}/candidates/${encodeURIComponent(candidate.studentId)}`);
      setPreview(student);
    } catch (err) { setPreviewError(err.message || "Could not load this candidate."); }
    finally { setPreviewLoading(false); }
  }
  function closePreview() { setPreviewCandidate(null); setPreview(null); setPreviewError(""); previewTrigger.current?.focus(); }
  function openInvite(candidate, trigger) { inviteTrigger.current = trigger; setInviteCandidate(candidate); setInviteMessage(""); setInviteError(""); }
  const closeInvite = useCallback(() => { setInviteCandidate(null); setInviteError(""); requestAnimationFrame(() => {
    const trigger = inviteTrigger.current;
    if (trigger?.disabled || !trigger?.isConnected) {
      const fallback = trigger?.closest(".candidate-card-actions")?.querySelector("button:not(:disabled)") || trigger?.closest(".candidate-preview-panel")?.querySelector(".candidate-preview-close") || previewTrigger.current;
      fallback?.focus();
    } else trigger.focus();
  }); }, []);
  function openInviteFromPreview(candidate) {
    inviteTrigger.current = previewTrigger.current;
    setInviteCandidate(candidate); setInviteMessage(""); setInviteError("");
    setPreviewCandidate(null); setPreview(null); setPreviewError("");
  }
  async function sendInvite() {
    if (!inviteCandidate) return;
    setInviteSending(true); setInviteError("");
    try {
      await apiRequest(`/api/teams/${encodeURIComponent(id)}/invitations`, { method: "POST", body: JSON.stringify({ studentId: inviteCandidate.studentId, message: inviteMessage }) });
      setInvitedIds((current) => new Set([...current, inviteCandidate.studentId]));
      window.dispatchEvent(new Event("hackmatch:invitations-updated"));
      closeInvite();
    } catch (err) { setInviteError(err.message || "This student is no longer available."); }
    finally { setInviteSending(false); }
  }

  if (loading) return <main className="hackathon-page"><div className="hackathon-page-inner find-teammates-page"><State>Finding potential teammates…</State></div></main>;
  if (team && team.leader?.id !== user?.id) return <main className="hackathon-page"><div className="hackathon-page-inner"><section className="hackathon-card find-not-allowed"><h1>Not allowed</h1><p>Your account does not have permission to open this page.</p><button className="hackathon-action secondary" onClick={() => navigate(`/teams/${id}`)}>Back to team</button></section></div></main>;
  const candidates = matches?.candidates || [];
  const missingSkills = matches?.missingSkills || [];
  const visibleCandidates = candidates.filter((candidate) => !allSkillsOnly || candidate.matchedSkills.length === missingSkills.length);
  return <main className="hackathon-page find-teammates-page"><div className="hackathon-page-inner">
    <button className="hackathon-back" onClick={() => navigate(`/teams/${id}`)}>← Back to team</button>
    {error ? <State error retry={load}>{error}</State> : <>
      <header className="find-team-heading"><p className="hackathon-eyebrow">{team?.hackathon?.title || "HACKATHON TEAM"}</p><h1>Find teammates for {team?.name}</h1><p className="find-team-event">Event: {team?.hackathon?.title || "Hackathon"}</p>
        <div className="find-team-needed"><strong>Still needed</strong><div className="event-chips">{missingSkills.map((skill) => <PuzzleChip status="missing" key={normalizedSkillKey(skill)}>{skill}</PuzzleChip>)}{!missingSkills.length && <span className="find-no-skills">No required skills added yet.</span>}</div></div>
      </header>
      {matches?.message?.startsWith("Add required skills") ? <div className="hackathon-empty find-empty"><h2>Add project requirements first</h2><p>{matches.message}</p><button className="hackathon-action primary" onClick={() => navigate(`/teams/${id}?edit=1`)}>Edit team</button></div>
        : matches?.message === "All required skills are currently covered." ? <div className="hackathon-empty find-empty"><h2>All required skills are covered</h2><p>This team does not have any missing skills to match right now.</p></div>
          : matches?.message ? <div className="hackathon-error" role="alert">{matches.message}</div>
            : <>
              <div className="candidate-filter-row"><button type="button" className="hackathon-action secondary small" onClick={() => setFiltersOpen((current) => !current)} aria-expanded={filtersOpen}>Filters</button><label>Sort by<select value={filters.sort} onChange={(event) => { const next = { ...filters, sort: event.target.value }; setFilters(next); void fetchMatches(1, false, next); }}><option>best match</option><option value="rating">Rating</option><option value="name">Name</option></select></label><label className="candidate-all-skills"><input type="checkbox" checked={allSkillsOnly} onChange={(event) => setAllSkillsOnly(event.target.checked)} />Show only candidates who match all missing skills</label></div>
              {filtersOpen && <form className="candidate-filter-panel" onSubmit={(event) => { event.preventDefault(); void fetchMatches(1); }}><label>Name<input value={filters.q} onChange={(event) => setFilters({ ...filters, q: event.target.value })} /></label><label>Skill<input value={filters.skill} onChange={(event) => setFilters({ ...filters, skill: event.target.value })} /></label><label>City<input value={filters.city} onChange={(event) => setFilters({ ...filters, city: event.target.value })} /></label><label>State<input value={filters.state} onChange={(event) => setFilters({ ...filters, state: event.target.value })} /></label><label>College<input value={filters.college} onChange={(event) => setFilters({ ...filters, college: event.target.value })} /></label><label>Branch<input value={filters.branch} onChange={(event) => setFilters({ ...filters, branch: event.target.value })} /></label><label>Year<input type="number" min="1" max="8" value={filters.year} onChange={(event) => setFilters({ ...filters, year: event.target.value })} /></label><label>Mode<select value={filters.mode} onChange={(event) => setFilters({ ...filters, mode: event.target.value })}><option value="">Any mode</option><option value="online">Online</option><option value="in-person">In person</option><option value="hybrid">Hybrid</option></select></label><label>Minimum visible rating<select value={filters.minRating} onChange={(event) => setFilters({ ...filters, minRating: event.target.value })}><option value="">Any rating</option>{[3,4,4.5,5].map((value) => <option key={value} value={value}>{value}+ stars</option>)}</select></label>{["in-person", "hybrid"].includes(team?.hackathon?.mode) && <label className="candidate-all-skills"><input type="checkbox" checked={filters.travel} onChange={(event) => setFilters({ ...filters, travel: event.target.checked })} />Hide people who cannot travel to this event</label>}<label className="candidate-all-skills"><input type="checkbox" checked={filters.canContribute} onChange={(event) => setFilters({ ...filters, canContribute: event.target.checked })} />Can share costs</label><div className="candidate-filter-actions"><button className="hackathon-action primary" type="submit">Apply filters</button><button type="button" className="hackathon-action secondary" onClick={() => { const next = { ...filters, q: "", skill: "", city: "", state: "", college: "", branch: "", year: "", mode: "", travel: ["in-person", "hybrid"].includes(team?.hackathon?.mode), canContribute: false, minRating: "", sort: "best match" }; setFilters(next); void fetchMatches(1, false, next); }}>Clear all filters</button></div></form>}
              <p className="candidate-result-count">{matches?.meta?.total ?? candidates.length} candidate{(matches?.meta?.total ?? candidates.length) === 1 ? "" : "s"}</p>
              {!!Object.entries(filters).filter(([key, value]) => key !== "travel" && key !== "canContribute" && key !== "sort" && value || key === "canContribute" && value || key === "travel" && !value).length && <div className="candidate-active-filters" aria-label="Active filters">{Object.entries(filters).filter(([key, value]) => key !== "sort" && key !== "travel" && key !== "canContribute" && value || key === "canContribute" && value || key === "travel" && !value).map(([key, value]) => <span className="candidate-active-filter" key={key}>{key === "travel" ? "Include cannot travel" : key === "canContribute" ? "Can share costs" : `${key}: ${value}`}</span>)}<button type="button" className="candidate-clear-link" onClick={() => { const next = { ...filters, q: "", skill: "", city: "", state: "", college: "", branch: "", year: "", mode: "", travel: ["in-person", "hybrid"].includes(team?.hackathon?.mode), canContribute: false, minRating: "", sort: "best match" }; setFilters(next); void fetchMatches(1, false, next); }}>Clear all filters</button></div>}
              {!visibleCandidates.length ? <div className="hackathon-empty find-empty"><p>{allSkillsOnly ? "No candidates match every missing skill." : "No matching students yet. Try clearing a filter, adding more skills or check again later."}</p>{Object.entries(filters).some(([key, value]) => key !== "sort" && Boolean(value)) && <button type="button" className="hackathon-action secondary" onClick={() => { const next = { ...filters, q: "", skill: "", city: "", state: "", college: "", branch: "", year: "", mode: "", travel: ["in-person", "hybrid"].includes(team?.hackathon?.mode), canContribute: false, minRating: "", sort: "best match" }; setFilters(next); void fetchMatches(1, false, next); }}>Clear all filters</button>}</div> : <div className="candidate-grid">{visibleCandidates.map((candidate) => <article className="candidate-card" key={candidate.studentId}>
                <div className="candidate-card-heading"><div><h2>{candidate.fullName}</h2><p>Year {candidate.year || "not set"}, {candidate.branch || "Branch not set"}</p></div><span className="candidate-score">{candidate.score}%</span></div>
                <div className="candidate-card-skills">{candidate.matchedSkills.map((skill) => <PuzzleChip status="covered" key={normalizedSkillKey(skill)}>{skill}</PuzzleChip>)}</div>
                <div className={`candidate-compatibility compatibility-${candidate.eventCompatibility?.status || "unknown"}`}>{candidate.eventCompatibility?.label || "Location not set"}{candidate.eventCompatibility?.canShareCosts && <span className="can-share-costs-chip">Can share costs</span>}</div>
                {candidate.ratingSummary?.visible && <p className="candidate-rating-summary">★ {candidate.ratingSummary.average} from {candidate.ratingSummary.count} ratings</p>}
                <p className="candidate-reason" title={candidate.reason}>{candidate.reason}</p>
                <div className="candidate-card-actions"><button type="button" className="hackathon-action secondary" onClick={(event) => openPreview(candidate, event.currentTarget)}>Preview</button><button type="button" className="hackathon-action primary" disabled={invitedIds.has(candidate.studentId)} onClick={(event) => openInvite(candidate, event.currentTarget)}>{invitedIds.has(candidate.studentId) ? "Invited" : "Invite"}</button></div>
              </article>)}</div>}
              {matches?.meta?.hasMore && <div className="find-team-more"><button type="button" className="hackathon-action secondary" disabled={moreMatchesLoading} onClick={() => void fetchMatches(matchesPage + 1, true)}>{moreMatchesLoading ? "Loading…" : "Load more"}</button></div>}
            </>}
    </>}
    {previewCandidate && <PreviewPanel candidate={previewCandidate} preview={preview} loading={previewLoading} error={previewError} onClose={closePreview} onRetry={() => openPreview(previewCandidate, previewTrigger.current)} onInvite={openInviteFromPreview} invited={invitedIds.has(previewCandidate.studentId)} />}
    {inviteCandidate && <InviteDialog candidate={inviteCandidate} onClose={closeInvite} onSend={sendInvite} sending={inviteSending} error={inviteError} message={inviteMessage} setMessage={setInviteMessage} />}
  </div></main>;
}

function SentInvitations({ teamId, visible, onMessage }) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const load = useCallback(async () => {
    try { const result = await apiRequest(`/api/teams/${encodeURIComponent(teamId)}/invitations`); setError(""); setItems(result.items || []); }
    catch (err) { setError(err.message || "Could not load sent invitations."); }
  }, [teamId]);
  useEffect(() => {
    if (visible) apiRequest(`/api/teams/${encodeURIComponent(teamId)}/invitations`).then((result) => { setError(""); setItems(result.items || []); }).catch((err) => setError(err.message || "Could not load sent invitations."));
  }, [visible, teamId]);
  async function cancel(invitationId) {
    setBusyId(invitationId); setError("");
    try { await apiRequest(`/api/invitations/${encodeURIComponent(invitationId)}/cancel`, { method: "POST", body: "{}" }); onMessage("Invitation cancelled."); await load(); }
    catch (err) { setError(err.message || "Could not cancel this invitation."); }
    finally { setBusyId(""); }
  }
  if (!visible) return null;
  return <section className="hackathon-card team-invitations-section"><div className="event-card-heading"><h2>Invitations sent</h2><button type="button" className="hackathon-action secondary small" onClick={load}>Refresh</button></div>
    {error && <div className="invitation-error" role="alert">{error}<button type="button" className="hackathon-action secondary small" onClick={load}>Retry</button></div>}
    {!error && !items.length ? <p>No invitations sent yet.</p> : <div className="sent-invitation-list">{items.map((invite) => <article className="sent-invitation-row" key={invite.id}><div><strong>{invite.student?.id ? <Link to={`/students/${invite.student.id}`}>{invite.student.fullName || "Student"}</Link> : invite.student?.fullName || "Student"}</strong><p>{invite.student?.year ? `Year ${invite.student.year}` : "Year not set"}{invite.student?.branch ? ` · ${invite.student.branch}` : ""} · Sent {dateShort(invite.createdAt)}</p></div><span className={`invitation-status ${invite.status}`}>{invite.status}</span>{invite.status === "pending" && <button type="button" className="hackathon-action reject small" disabled={busyId === invite.id} onClick={() => cancel(invite.id)}>{busyId === invite.id ? "Cancelling…" : "Cancel"}</button>}</article>)}</div>}
  </section>;
}

const dateShort = (value) => value ? new Date(value).toLocaleDateString() : "recently";

function JoinRequestsSection({ teamId, visible, onAccepted }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const load = useCallback(async () => {
    try { const result = await apiRequest(`/api/teams/${encodeURIComponent(teamId)}/join-requests`); setItems(result.items || []); setError(""); }
    catch (err) { setError(err.message || "Could not load join requests."); setItems([]); }
  }, [teamId]);
  useEffect(() => { if (visible) apiRequest(`/api/teams/${encodeURIComponent(teamId)}/join-requests`).then((result) => { setItems(result.items || []); setError(""); }).catch((err) => { setItems([]); setError(err.message || "Could not load join requests."); }); }, [visible, teamId]);
  async function respond(item, action) {
    setBusyId(item.id); setError("");
    try {
      await apiRequest(`/api/join-requests/${encodeURIComponent(item.id)}/${action}`, { method: "POST", body: "{}" });
      window.dispatchEvent(new Event("hackmatch:join-requests-updated"));
      if (action === "accept") { await onAccepted(); window.dispatchEvent(new CustomEvent("hackmatch:success-moment", { detail: "joined" })); }
      await load();
    } catch (err) { setError(err.message || "Could not update this join request."); }
    finally { setBusyId(""); }
  }
  if (!visible) return null;
  return <section className="hackathon-card join-requests-section"><div className="event-card-heading"><h2>Join requests</h2><button type="button" className="hackathon-action secondary small" onClick={load}>Refresh</button></div>
    {error && <div className="invitation-error" role="alert">{error}<button type="button" className="hackathon-action secondary small" onClick={load}>Retry</button></div>}
    {items === null ? <p role="status">Loading join requests…</p> : !items.length ? <p>No join requests yet.</p> : <div className="sent-invitation-list">{items.map((item) => <article className="sent-invitation-row join-request-row" key={item.id}><div><strong>{item.student?.id ? <Link to={`/students/${item.student.id}`}>{item.student.fullName}</Link> : item.student?.fullName || "Student"}</strong><p>{item.student?.year ? `Year ${item.student.year}` : "Year not set"}{item.student?.branch ? ` · ${item.student.branch}` : ""} · Sent {dateShort(item.createdAt)}</p>{item.message && <p className="join-request-message">{item.message}</p>}<div className="event-chips">{item.matchedSkills.map((skill) => <span className="event-chip skill-chip" key={normalizedSkillKey(skill)}>{skill}</span>)}</div></div><span className={`invitation-status ${item.status}`}>{item.status}</span>{item.status === "pending" && <div className="join-request-actions"><button type="button" className="hackathon-action primary small" disabled={busyId === item.id} onClick={() => respond(item, "accept")}>{busyId === item.id ? "Saving…" : "Accept"}</button><button type="button" className="hackathon-action secondary small" disabled={busyId === item.id} onClick={() => respond(item, "decline")}>Decline</button></div>}</article>)}</div>}
  </section>;
}

export function TeamDetailPage({ id, navigate, startEditing = false }) {
  const { user } = useAuth();
  const [team, setTeam] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(startEditing);
  const [saving, setSaving] = useState(false);
  const [membershipBusy, setMembershipBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [joinDialogTeam, setJoinDialogTeam] = useState(null);
  const [joinDialogError, setJoinDialogError] = useState("");
  const [joinSending, setJoinSending] = useState(false);
  const editFormRef = useRef(null);
  const load = useCallback(() => { setTeam(null); setError(""); apiRequest(`/api/teams/${encodeURIComponent(id)}`).then((result) => setTeam(result.team)).catch((err) => setError(err.message)); }, [id]);
  const refreshTeam = useCallback(async () => { const result = await apiRequest(`/api/teams/${encodeURIComponent(id)}`); setTeam(result.team); }, [id]);
  useEffect(() => { let active = true; apiRequest(`/api/teams/${encodeURIComponent(id)}`).then((result) => { if (active) setTeam(result.team); }).catch((err) => { if (active) setError(err.message); }); return () => { active = false; }; }, [id]);
  useEffect(() => { if (editing && editFormRef.current) requestAnimationFrame(() => editFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })); }, [editing]);
  async function save(event) { event.preventDefault(); setSaving(true); setError(""); try { const result = await apiRequest(`/api/teams/${id}`, { method: "PUT", body: JSON.stringify({ name: team.name, projectDescription: team.projectDescription, requiredSkills: team.requiredSkills, maxSize: Number(team.maxSize), lookingForMembers: team.lookingForMembers }) }); setTeam(result.team); setEditing(false); setMessage("Team details saved."); } catch (err) { setError(err.message); } finally { setSaving(false); } }
  async function remove() { if (!window.confirm("Delete this team? This cannot be undone.")) return; try { await apiRequest(`/api/teams/${id}`, { method: "DELETE" }); navigate("/teams/mine"); } catch (err) { setError(err.message); } }
  async function teamAction(action, confirmMessage) {
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    setMembershipBusy(true); setError("");
    try { const result = await apiRequest(`/api/teams/${encodeURIComponent(id)}/${action}`, { method: "POST", body: "{}" }); await refreshTeam(); setMessage(result.message || "Team updated."); }
    catch (err) { setError(err.message || "Could not update this team."); }
    finally { setMembershipBusy(false); }
  }
  async function sendJoinRequest(optionalMessage) {
    setJoinSending(true); setJoinDialogError("");
    try {
      const result = await apiRequest(`/api/teams/${encodeURIComponent(id)}/join-requests`, { method: "POST", body: JSON.stringify({ message: optionalMessage }) });
      setTeam((current) => ({ ...current, viewer: { ...current.viewer, requestStatus: "pending", requestId: result.request?.id || null } }));
      setJoinDialogTeam(null); window.dispatchEvent(new Event("hackmatch:join-requests-updated"));
    } catch (err) { setJoinDialogError(err.message || "Could not send your request."); }
    finally { setJoinSending(false); }
  }
  async function cancelJoinRequest() {
    if (!team.viewer?.requestId) return;
    try {
      await apiRequest(`/api/join-requests/${encodeURIComponent(team.viewer.requestId)}/cancel`, { method: "POST", body: "{}" });
      setTeam((current) => ({ ...current, viewer: { ...current.viewer, requestStatus: "none", requestId: null } }));
      window.dispatchEvent(new Event("hackmatch:join-requests-updated"));
    } catch (err) { setError(err.message || "Could not cancel your request."); }
  }
  async function removeMember(member) {
    if (!window.confirm(`Remove ${member.fullName} from this team?`)) return;
    setMembershipBusy(true); setError("");
    try { const result = await apiRequest(`/api/teams/${encodeURIComponent(id)}/members/${encodeURIComponent(member.id)}/remove`, { method: "POST", body: "{}" }); await refreshTeam(); setMessage(result.message || "Team member removed."); }
    catch (err) { setError(err.message || "Could not remove this member."); }
    finally { setMembershipBusy(false); }
  }
  if (error && !team) return <main className="hackathon-page"><div className="hackathon-page-inner"><State error retry={load}>{error}</State></div></main>;
  if (!team) return <main className="hackathon-page"><State>Loading team…</State></main>;
  const isLeader = team.leader?.id === user?.id;
  const isMember = Boolean(team.viewer?.isMember || team.members.some((member) => member.id === user?.id));
  const hasRequiredSkills = team.skillCoverage.required.length > 0;
  return <main className="hackathon-page"><div className="hackathon-page-inner">
    <button className="hackathon-back" onClick={() => navigate(team.hackathon ? `/hackathons/${team.hackathon.id}/teams` : "/teams/mine")}>← Back to teams</button>
    <div className="hackathon-page-title"><div><p className="hackathon-eyebrow">{team.hackathon?.title || "HACKATHON TEAM"}</p><h1>{team.name}</h1><ProblemStatementBadge problemStatement={team.problemStatement} /><p>{team.projectDescription || "This team is ready to build something together."}</p></div><div className="team-detail-heading-actions"><span className="mode-tag">{team.status}</span>{isLeader && team.status === "open" && team.memberCount < team.maxSize && <button className="hackathon-action primary" onClick={() => navigate(`/teams/${id}/find-teammates`)}>Find teammates</button>}{isLeader && team.status !== "closed" && <button type="button" className="hackathon-action reject" disabled={membershipBusy} onClick={() => teamAction("close", "Close this team and cancel its pending invitations and requests?")}>Close team</button>}{isLeader && team.status === "closed" && team.memberCount < team.maxSize && <button type="button" className="hackathon-action primary" disabled={membershipBusy} onClick={() => teamAction("reopen")}>Reopen</button>}{!isLeader && isMember && <button type="button" className="hackathon-action reject" disabled={membershipBusy} onClick={() => teamAction("leave", "Leave this team? You will need another invitation or request to rejoin.")}>Leave team</button>}</div></div>
    {isMember ? <div className="team-join-banner"><span className="join-team-status is-member">You are in this team</span></div> : <div className="team-join-banner"><JoinRequestAction team={{ id: team.id, name: team.name, memberCount: team.memberCount, maxSize: team.maxSize, status: team.status, lookingForMembers: team.lookingForMembers, ...team.viewer }} onRequest={setJoinDialogTeam} onCancel={cancelJoinRequest} /></div>}
    {error && <div className="hackathon-error" role="alert">{error}</div>}{message && <div className="hackathon-success" role="status">{message}</div>}
    <div className="team-detail-grid"><section className="hackathon-card"><div className="event-card-heading"><h2>Team members</h2><span>{team.memberCount}/{team.maxSize}</span></div>{team.members.map((member) => <article className="team-member-row" key={member.id}><div className="team-avatar">{member.fullName?.slice(0, 1).toUpperCase()}</div><div><strong><Link className="team-member-profile-link" to={`/students/${member.id}`}>{member.fullName}</Link></strong><p>{member.year ? `Year ${member.year}` : "Student"}{member.branch ? ` · ${member.branch}` : ""} · {member.availability || "availability not set"}</p>{member.email && <a className="team-member-email" href={`mailto:${member.email}`}>{member.email}</a>}<div className="event-chips">{member.skills.map((skill) => <span className="event-chip theme-chip" key={skill}>{skill}</span>)}</div></div>{member.id === team.leader?.id ? <span className="team-leader-tag">Leader</span> : isLeader && <button type="button" className="hackathon-action reject small" disabled={membershipBusy} onClick={() => removeMember(member)}>Remove</button>}</article>)}</section>
      <section className="hackathon-card team-coverage-card"><h2>Skill coverage</h2>{hasRequiredSkills ? <div className="team-coverage-summary"><CompletenessRing covered={team.skillCoverage.available.length} total={team.skillCoverage.required.length} /><p>{team.skillCoverage.available.length} of {team.skillCoverage.required.length} requested skills are covered.</p></div> : <p>No required skills added yet</p>}{hasRequiredSkills ? <><div className="team-coverage-section"><strong>Already in the team</strong><div className="event-chips">{team.skillCoverage.available.length ? team.skillCoverage.available.map((skill) => <PuzzleChip status="covered" key={skill}>{skill}</PuzzleChip>) : <span>No required skills covered yet</span>}</div></div><div className="team-coverage-section"><strong>Still needed</strong><div className="event-chips">{team.skillCoverage.missing.length ? team.skillCoverage.missing.map((skill) => <PuzzleChip status="missing" key={skill}>{skill}</PuzzleChip>) : <span>All requested skills are covered</span>}</div></div></> : <p className="team-coverage-empty">Add the skills this project needs to see what your team covers and what is missing.</p>}{isLeader && <div className="team-leader-actions"><button className="hackathon-action secondary" onClick={() => setEditing(!editing)}>{editing ? "Cancel edit" : "Edit team"}</button>{!hasRequiredSkills && <small className="requirement-edit-hint">You can also use Suggest skills when you edit the team.</small>}<button className="hackathon-action reject" onClick={remove}>Delete team</button></div>}</section>
    </div>
    {editing && isLeader && <form ref={editFormRef} className="hackathon-form-card team-edit-form" onSubmit={save}><div className="hackathon-form-grid"><label className="hackathon-form-field">Team name<input value={team.name} onChange={(event) => setTeam({ ...team, name: event.target.value })} maxLength="80" required /></label><label className="hackathon-form-field">Maximum members<input type="number" min={team.memberCount} max="10" value={team.maxSize} onChange={(event) => setTeam({ ...team, maxSize: event.target.value })} required /></label><label className="hackathon-form-field field-span">Project idea<textarea value={team.projectDescription} onChange={(event) => setTeam({ ...team, projectDescription: event.target.value })} maxLength="1000" /></label><RequirementSuggestions description={team.projectDescription} eventId={team.hackathon?.id} problemStatementId={team.problemStatement?.id} problemStatement={team.problemStatement} skills={team.requiredSkills} setSkills={(requiredSkills) => setTeam((current) => ({ ...current, requiredSkills }))} /><SkillChips skills={team.requiredSkills} setSkills={(requiredSkills) => setTeam((current) => ({ ...current, requiredSkills }))} label="Required skills" /><label className="team-checkbox"><input type="checkbox" checked={team.lookingForMembers} onChange={(event) => setTeam({ ...team, lookingForMembers: event.target.checked })} /> Looking for members</label></div><div className="hackathon-form-submit"><span>Updates are visible to the team.</span><button className="hackathon-action primary" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button></div></form>}
    <SentInvitations teamId={id} visible={isLeader} onMessage={setMessage} />
    {(isLeader || team.members.some((member) => member.id === user?.id)) && <TaskBoard team={team} user={user} isLeader={isLeader} />}
    {team.members.some((member) => member.id === user?.id) && <TeamRatings teamId={id} />}
    <JoinRequestsSection teamId={id} visible={isLeader} onAccepted={refreshTeam} />
    {joinDialogTeam && <JoinRequestDialog team={joinDialogTeam} onClose={() => setJoinDialogTeam(null)} onSend={sendJoinRequest} sending={joinSending} error={joinDialogError} />}
  </div></main>;
}
