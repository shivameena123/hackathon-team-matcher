import { useEffect, useState } from "react";
import { apiRequest } from "../auth/api";
import "./hackathons.css";
import { ProblemStatementsDisclosure } from "./ProblemStatements.jsx";

function eventDate(date) {
  if (!date) return "Date not listed";
  return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(date));
}

function EventCard({ event, user, navigate, participatingTeam }) {
  return <article className="hackathon-card">
    <div className="event-card-heading"><div><p className="event-organizer">{event.organizerName || "HackMatch event"}</p><h2>{event.title}</h2></div><span className="mode-tag">{event.mode === "in-person" ? "Offline" : event.mode}</span></div>
    {event.description && <p className="event-description">{event.description}</p>}
    {participatingTeam && <div className="event-participation-status"><strong>Your team is participating</strong><button className="hackathon-action secondary small" type="button" onClick={() => navigate(`/teams/${encodeURIComponent(participatingTeam.id)}`)}>View your team</button></div>}
    <p className={`candidate-compatibility compatibility-${event.eventCompatibility?.status || "unknown"}`}>{event.eventCompatibility?.label || "Location not set"}{event.eventCompatibility?.canShareCosts && <span className="can-share-costs-chip">Can share costs</span>}</p>
    <dl className="event-meta"><div><dt>Dates</dt><dd>{eventDate(event.startDate)} – {eventDate(event.endDate)}</dd></div><div><dt>Location</dt><dd>{event.mode === "online" ? "Online" : event.location}</dd></div><div><dt>Team size</dt><dd>{event.teamSizeMin}–{event.teamSizeMax} members</dd></div>{event.registrationDeadline && <div><dt>Register by</dt><dd>{eventDate(event.registrationDeadline)}</dd></div>}</dl>
    {event.themes.length > 0 && <div className="event-chip-group"><span className="event-chip-label">Themes</span><div className="event-chips">{event.themes.map((theme) => <span className="event-chip theme-chip" key={theme}>{theme}</span>)}</div></div>}
    <ProblemStatementsDisclosure problemStatements={event.problemStatements} />
    {event.registrationLink && <a className="hackathon-action secondary" href={event.registrationLink} target="_blank" rel="noopener noreferrer">Official link ↗</a>}
    <div className="team-card-actions"><button className="hackathon-action secondary small" type="button" onClick={() => navigate(`/hackathons/${event.id}/teams`)}>View teams</button><button className="hackathon-action secondary small" type="button" onClick={() => navigate(`/teams/find?eventId=${encodeURIComponent(event.id)}`)}>Find a team for this hackathon</button>{user?.role === "student" && <button className="hackathon-action primary small" type="button" onClick={() => navigate(`/teams/new?eventId=${encodeURIComponent(event.id)}`)}>＋ Create team</button>}</div>
  </article>;
}

export default function HackathonsPage({ user, navigate }) {
  const [filters, setFilters] = useState({ search: "", mode: "", theme: "", city: "", state: "", attend: false });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [myTeamsData, setMyTeamsData] = useState(null);

  useEffect(() => {
    let active = true;
    if (user?.role !== "student") return () => { active = false; };
    apiRequest("/api/teams/mine").then((data) => { if (active) setMyTeamsData({ userId: user.id, items: data.items || [] }); })
      .catch(() => { if (active) setMyTeamsData({ userId: user.id, items: [] }); });
    return () => { active = false; };
  }, [user?.id, user?.role]);
  const myTeamsLoading = user?.role === "student" && myTeamsData?.userId !== user.id;
  const myTeams = myTeamsData?.userId === user?.id ? myTeamsData.items : [];

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ page: String(page), limit: "9" });
    if (filters.search.trim()) params.set("search", filters.search.trim());
    if (filters.mode) params.set("mode", filters.mode);
    if (filters.theme.trim()) params.set("theme", filters.theme.trim());
    if (filters.city.trim()) params.set("city", filters.city.trim());
    if (filters.state.trim()) params.set("state", filters.state.trim());
    if (filters.attend) params.set("attend", "true");
    apiRequest(`/api/hackathons?${params.toString()}`).then((data) => { if (active) setResult(data); })
      .catch((err) => { if (active) setError(err.message || "We couldn’t load hackathons. Please try again."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, page, reload]);

  const updateFilter = (field, value) => { setLoading(true); setError(""); setFilters((current) => ({ ...current, [field]: value })); setPage(1); };
  const changePage = (update) => { setLoading(true); setError(""); setPage(update); };
  return <main className="hackathon-page">
    <div className="hackathon-page-inner">
      <div className="hackathon-page-title"><div><p className="hackathon-eyebrow">FIND YOUR NEXT BUILD</p><h1>Hackathons</h1><p>Browse approved events and find the next challenge for your team.</p></div>{user && <button className="hackathon-action primary" type="button" onClick={() => navigate("/hackathons/new")}>＋ Add Hackathon</button>}</div>
      {user?.role === "student" && <section className="my-hackathons-panel hackathon-card" aria-labelledby="my-hackathons-title"><div className="event-card-heading"><div><p className="hackathon-eyebrow">YOUR TEAMS</p><h2 id="my-hackathons-title">My Hackathons</h2></div></div>{myTeamsLoading ? <p role="status">Loading your hackathons…</p> : myTeams.length ? <ul className="my-hackathons-list">{myTeams.map((team) => <li key={team.id}><div><strong>{team.hackathon?.title || "Hackathon"}</strong><span>{team.name} · {team.memberCount} of {team.maxSize} members</span></div><button className="hackathon-action secondary small" type="button" onClick={() => navigate(`/teams/${encodeURIComponent(team.id)}`)}>Open team</button></li>)}</ul> : <p>You haven’t joined a hackathon team yet. Your teams will appear here.</p>}</section>}
      <section className="hackathon-filters" aria-label="Filter hackathons">
        <label className="hackathon-filter search-filter">Search by title<input type="search" value={filters.search} onChange={(event) => updateFilter("search", event.target.value)} placeholder="Search hackathons" /></label>
        <label className="hackathon-filter">Mode<select value={filters.mode} onChange={(event) => updateFilter("mode", event.target.value)}><option value="">All modes</option><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Hybrid</option></select></label>
        <label className="hackathon-filter">Theme<input value={filters.theme} onChange={(event) => updateFilter("theme", event.target.value)} placeholder="e.g. Education" /></label>
        <label className="hackathon-filter">City<input value={filters.city} onChange={(event) => updateFilter("city", event.target.value)} placeholder="e.g. Pune" /></label>
        <label className="hackathon-filter">State<input value={filters.state} onChange={(event) => updateFilter("state", event.target.value)} placeholder="e.g. Maharashtra" /></label>
        {user && <label className="hackathon-filter-inline"><input type="checkbox" checked={filters.attend} onChange={(event) => updateFilter("attend", event.target.checked)} />Only events I can attend</label>}
      </section>
      {error && <div className="hackathon-error" role="alert"><span>{error}</span><button className="hackathon-action secondary small" type="button" onClick={() => { setLoading(true); setError(""); setReload((value) => value + 1); }}>Try again</button></div>}
      {loading ? <div className="hackathon-grid" aria-label="Loading hackathons" aria-busy="true">{Array.from({ length: 6 }, (_, index) => <div className="hackathon-skeleton" key={index}><span /><span /><span /><span /></div>)}</div> : !error && result.items.length === 0 ? <div className="hackathon-empty"><span aria-hidden="true">⌕</span><h2>No hackathons found</h2><p>Try changing the filters, or check back after more events are approved.</p></div> : !error && <><div className="hackathon-grid">{result.items.map((event) => <EventCard event={event} user={user} navigate={navigate} participatingTeam={myTeams.find((team) => team.hackathon?.id === event.id)} key={event.id} />)}</div><div className="hackathon-pagination"><span>{result.pagination.total} approved event{result.pagination.total === 1 ? "" : "s"}</span><div><button className="hackathon-action secondary small" disabled={page <= 1} onClick={() => changePage((value) => value - 1)}>Previous</button><span>Page {result.pagination.page} of {Math.max(1, result.pagination.totalPages)}</span><button className="hackathon-action secondary small" disabled={page >= result.pagination.totalPages} onClick={() => changePage((value) => value + 1)}>Next</button></div></div></>}
    </div>
  </main>;
}
