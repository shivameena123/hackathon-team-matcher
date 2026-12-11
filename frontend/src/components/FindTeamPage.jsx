import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../auth/api";
import { useAuth } from "../auth/useAuth";
import { Link, useSearchParams } from "react-router-dom";
import { FindTeamCard, JoinRequestDialog } from "./JoinRequestComponents";
import "./findTeam.css";

export default function FindTeamPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState(() => searchParams.get("eventId") || "");
  const [problemStatementId, setProblemStatementId] = useState("");
  const [problemCounts, setProblemCounts] = useState([]);
  const [skill, setSkill] = useState("");
  const [search, setSearch] = useState("");
  const [city, setCity] = useState(""); const [state, setState] = useState(""); const [mode, setMode] = useState(""); const [attend, setAttend] = useState(true);
  const [items, setItems] = useState([]);
  const [emptyReason, setEmptyReason] = useState("");
  const [emptyReasonMessage, setEmptyReasonMessage] = useState("");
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
    if (problemStatementId) params.set("problemStatementId", problemStatementId);
    if (skill.trim()) params.set("skill", skill.trim());
    if (search.trim()) params.set("q", search.trim());
    if (city.trim()) params.set("city", city.trim());
    if (state.trim()) params.set("state", state.trim());
    if (mode) params.set("mode", mode);
    if (attend) params.set("attend", "true");
    try {
      const result = await apiRequest(`/api/teams/open?${params.toString()}`);
      setItems((current) => append ? [...current, ...result.items] : result.items);
      setEmptyReason(append ? "" : result.meta?.reason || "");
      setEmptyReasonMessage(append ? "" : result.meta?.message || "");
      setProblemCounts(result.problemCounts || []);
      setPage(result.page); setPages(result.pages); setError("");
    } catch (err) { setError(err.message || "Could not find open teams."); if (!append) setItems([]); }
    finally { setLoading(false); setMoreLoading(false); }
  }, [eventId, problemStatementId, skill, search, city, state, mode, attend]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void loadEvents(); void loadTeams(1, false); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadEvents, loadTeams]);

  async function sendRequest(message) {
    if (!selectedTeam) return;
    setSending(true); setDialogError("");
    try {
      const result = await apiRequest(`/api/teams/${encodeURIComponent(selectedTeam.teamId)}/join-requests`, { method: "POST", body: JSON.stringify({ message }) });
      setItems((current) => current.map((team) => team.teamId === selectedTeam.teamId ? { ...team, requestStatus: "pending", requestId: result.request?.id || null } : team));
      setSelectedTeam(null); window.dispatchEvent(new Event("hackmatch:join-requests-updated"));
    } catch (err) { setDialogError(err.message || "Could not send your request."); }
    finally { setSending(false); }
  }

  async function cancelRequest(team) {
    try {
      await apiRequest(`/api/join-requests/${encodeURIComponent(team.requestId)}/cancel`, { method: "POST", body: "{}" });
      setItems((current) => current.map((item) => item.teamId === team.teamId ? { ...item, requestStatus: "none", requestId: null } : item));
      window.dispatchEvent(new Event("hackmatch:join-requests-updated"));
    } catch (err) { setError(err.message || "Could not cancel your request."); }
  }

  function clearFilters() {
    setEventId(""); setProblemStatementId(""); setProblemCounts([]); setSkill(""); setSearch(""); setCity(""); setState(""); setMode(""); setAttend(true); setEmptyReason(""); setEmptyReasonMessage("");
  }

  function emptyState() {
    if (emptyReason === "alreadyInTeam") return <section className="find-team-empty"><h2>{emptyReasonMessage || "You already have a team for this hackathon."}</h2><Link className="hackathon-action primary" to="/teams/mine">View my team</Link></section>;
    if (emptyReason === "noTeams") return <section className="find-team-empty"><h2>No teams are open for this hackathon yet.</h2><Link className="hackathon-action primary" to={eventId ? `/teams/new?eventId=${encodeURIComponent(eventId)}` : "/teams/new"}>Create a team</Link></section>;
    if (emptyReason === "allFull") return <section className="find-team-empty"><h2>All teams for this hackathon are full or closed.</h2></section>;
    if (emptyReason === "filtered") return <section className="find-team-empty"><h2>No teams match these filters.</h2><button type="button" className="hackathon-action primary" onClick={clearFilters}>Clear filters</button></section>;
    if (emptyReason === "profileBusy") return <section className="find-team-empty"><h2>You are set to Busy. Set yourself to Available to request to join.</h2><Link className="hackathon-action primary" to="/profile">Update your profile</Link></section>;
    return <section className="find-team-empty"><h2>No open teams right now.</h2><p>Try a different hackathon or search term, or check again later.</p></section>;
  }

  return <main className="find-team-page"><div className="find-team-inner">
    <p className="hackathon-eyebrow">FIND YOUR NEXT CREW</p><h1>Find a team</h1><p className="find-team-intro">Explore open hackathon teams and ask to join one that fits your skills.</p>
    <form className="find-team-filters" onSubmit={(event) => { event.preventDefault(); loadTeams(1, false); }}>
      <label>Hackathon<select value={eventId} onChange={(event) => { setEventId(event.target.value); setProblemStatementId(""); setProblemCounts([]); }}><option value="">All upcoming hackathons</option>{events.map((event) => <option key={event.id} value={event.id}>{event.title || event.name}</option>)}</select></label>
      {eventId && problemCounts.length > 0 && <label>Problem statement<select value={problemStatementId} onChange={(event) => setProblemStatementId(event.target.value)}><option value="">All problems</option>{problemCounts.map((problem) => <option key={problem.id} value={problem.id}>{problem.title} ({problem.openTeamsCount} open)</option>)}</select></label>}
      <label>Skill<input value={skill} onChange={(event) => setSkill(event.target.value)} placeholder="e.g. Node.js" /></label>
      <label className="find-team-search">Search projects<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search a project description" /></label>
      <label>City<input value={city} onChange={(event) => setCity(event.target.value)} placeholder="Hackathon city" /></label><label>State<input value={state} onChange={(event) => setState(event.target.value)} placeholder="Hackathon state" /></label><label>Event mode<select value={mode} onChange={(event) => setMode(event.target.value)}><option value="">Any mode</option><option value="online">Online</option><option value="in-person">In person</option><option value="hybrid">Hybrid</option></select></label><label className="find-team-attend"><input type="checkbox" checked={attend} onChange={(event) => setAttend(event.target.checked)} />Only show events I can attend</label>
      <button className="hackathon-action primary" type="submit">Search teams</button>
    </form>
    {error && <div className="find-team-error" role="alert">{error}<button type="button" className="hackathon-action secondary small" onClick={() => loadTeams(1, false)}>Retry</button></div>}
    {loading ? <p className="find-team-state" role="status">Loading open teams…</p> : !items.length ? emptyState() : <div className="find-team-grid">{items.map((team) => <FindTeamCard key={team.teamId} team={team} onRequest={(selected) => { setSelectedTeam(selected); setDialogError(""); }} onCancel={cancelRequest} loggedIn={Boolean(user)} />)}</div>}
    {!loading && page < pages && <div className="find-team-more"><button type="button" className="hackathon-action secondary" disabled={moreLoading} onClick={() => loadTeams(page + 1, true)}>{moreLoading ? "Loading…" : "Load more"}</button></div>}
    {selectedTeam && <JoinRequestDialog team={selectedTeam} onClose={closeDialog} onSend={sendRequest} sending={sending} error={dialogError} />}
  </div></main>;
}
