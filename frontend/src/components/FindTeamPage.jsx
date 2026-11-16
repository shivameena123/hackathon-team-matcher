import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "../auth/api";
import { normalizedSkillKey } from "../auth/profileSkills";
import "./findTeam.css";

function JoinRequestDialog({ team, onClose, onSend, sending, error }) {
  const [message, setMessage] = useState("");
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab") return;
      const focusable = [...dialogRef.current.querySelectorAll('button:not(:disabled),textarea')];
      if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === focusable.at(-1)) { event.preventDefault(); focusable[0]?.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);
  return <div className="join-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="join-dialog" role="dialog" aria-modal="true" aria-labelledby="join-dialog-title" ref={dialogRef}>
    <div className="join-dialog-head"><div><p className="hackathon-eyebrow">REQUEST TO JOIN</p><h2 id="join-dialog-title">{team.name}</h2></div><button ref={closeRef} type="button" className="candidate-preview-close" onClick={onClose} aria-label="Close request dialog">×</button></div>
    <label htmlFor="join-request-message">Optional message</label><textarea id="join-request-message" rows="4" maxLength="300" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Tell the team why you would like to join…" />
    <div className="join-dialog-meta"><span>{message.length}/300</span>{error && <span role="alert">{error}</span>}</div>
    <div className="join-dialog-actions"><button type="button" className="hackathon-action secondary" onClick={onClose}>Cancel</button><button type="button" className="hackathon-action primary" disabled={sending} onClick={() => onSend(message)}>{sending ? "Sending…" : "Send request"}</button></div>
  </section></div>;
}

export default function FindTeamPage() {
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState("");
  const [skill, setSkill] = useState("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [moreLoading, setMoreLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [dialogError, setDialogError] = useState("");
  const [sending, setSending] = useState(false);
  const closeDialog = useCallback(() => setSelectedTeam(null), []);

  const loadEvents = useCallback(async () => {
    try { const result = await apiRequest("/api/hackathons?upcoming=true&limit=100"); setEvents(result.items || []); }
    catch { setEvents([]); }
  }, []);
  const loadTeams = useCallback(async (nextPage = 1, append = false) => {
    if (append) setMoreLoading(true); else { setLoading(true); setError(""); }
    const params = new URLSearchParams({ page: String(nextPage), limit: "12" });
    if (eventId) params.set("eventId", eventId);
    if (skill.trim()) params.set("skill", skill.trim());
    if (search.trim()) params.set("q", search.trim());
    try {
      const result = await apiRequest(`/api/teams/open?${params.toString()}`);
      setItems((current) => append ? [...current, ...result.items] : result.items);
      setPage(result.page); setPages(result.pages); setError("");
    } catch (err) { setError(err.message || "Could not find open teams."); if (!append) setItems([]); }
    finally { setLoading(false); setMoreLoading(false); }
  }, [eventId, skill, search]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void loadEvents(); void loadTeams(1, false); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadEvents, loadTeams]);

  async function sendRequest(message) {
    if (!selectedTeam) return;
    setSending(true); setDialogError("");
    try {
      await apiRequest(`/api/teams/${encodeURIComponent(selectedTeam.teamId)}/join-requests`, { method: "POST", body: JSON.stringify({ message }) });
      setItems((current) => current.map((team) => team.teamId === selectedTeam.teamId ? { ...team, requestStatus: "pending" } : team));
      setSelectedTeam(null); window.dispatchEvent(new Event("hackmatch:join-requests-updated"));
    } catch (err) { setDialogError(err.message || "Could not send your request."); }
    finally { setSending(false); }
  }

  return <main className="find-team-page"><div className="find-team-inner">
    <p className="hackathon-eyebrow">FIND YOUR NEXT CREW</p><h1>Find a team</h1><p className="find-team-intro">Explore open hackathon teams and ask to join one that fits your skills.</p>
    <form className="find-team-filters" onSubmit={(event) => { event.preventDefault(); loadTeams(1, false); }}>
      <label>Hackathon<select value={eventId} onChange={(event) => setEventId(event.target.value)}><option value="">All upcoming hackathons</option>{events.map((event) => <option key={event.id} value={event.id}>{event.title || event.name}</option>)}</select></label>
      <label>Skill<input value={skill} onChange={(event) => setSkill(event.target.value)} placeholder="e.g. Node.js" /></label>
      <label className="find-team-search">Search projects<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search a project description" /></label>
      <button className="hackathon-action primary" type="submit">Search teams</button>
    </form>
    {error && <div className="find-team-error" role="alert">{error}<button type="button" className="hackathon-action secondary small" onClick={() => loadTeams(1, false)}>Retry</button></div>}
    {loading ? <p className="find-team-state" role="status">Loading open teams…</p> : !items.length ? <section className="find-team-empty"><h2>No open teams right now.</h2><p>Try a different hackathon or search term, or check again later.</p></section> : <div className="find-team-grid">{items.map((team) => <article className="find-team-card" key={team.teamId}>
      <div className="find-team-card-head"><div><p className="hackathon-eyebrow">{team.eventName}</p><h2>{team.name}</h2></div><span className="find-fit-badge">{team.fit.percent}% fit</span></div>
      {team.projectDescription && <p className="find-project-description">{team.projectDescription}</p>}
      <p className="find-team-leader">Led by {team.leaderName}</p><p className="find-team-size">{team.memberCount} of {team.maxSize} members</p>
      <div className="find-chip-group"><strong>Skills needed</strong><div className="event-chips">{team.missingSkills.length ? team.missingSkills.map((name) => <span className="event-chip missing-chip" key={normalizedSkillKey(name)}>{name}</span>) : <span className="find-no-skills">No missing skills</span>}</div></div>
      <div className="find-chip-group"><strong>You match</strong><div className="event-chips">{team.fit.matchedSkills.length ? team.fit.matchedSkills.map((name) => <span className="event-chip skill-chip" key={normalizedSkillKey(name)}>{name}</span>) : <span className="find-muted">No matching missing skills yet</span>}</div></div>
      <button type="button" className="hackathon-action primary find-request-button" disabled={team.requestStatus === "pending"} onClick={() => { setSelectedTeam(team); setDialogError(""); }}>{team.requestStatus === "pending" ? "Requested" : "Request to join"}</button>
    </article>)}</div>}
    {!loading && page < pages && <div className="find-team-more"><button type="button" className="hackathon-action secondary" disabled={moreLoading} onClick={() => loadTeams(page + 1, true)}>{moreLoading ? "Loading…" : "Load more"}</button></div>}
    {selectedTeam && <JoinRequestDialog team={selectedTeam} onClose={closeDialog} onSend={sendRequest} sending={sending} error={dialogError} />}
  </div></main>;
}
