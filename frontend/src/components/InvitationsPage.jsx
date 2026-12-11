import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../auth/api";
import "./invitations.css";
import { ProblemStatementBadge } from "./ProblemStatements.jsx";

const dateLabel = (value) => value ? new Date(value).toLocaleDateString() : "Date unavailable";
function expiryLabel(value) {
  const days = Math.ceil((new Date(value).getTime() - Date.now()) / 86400000);
  if (days <= 0) return "Expires today";
  return `Expires in ${days} day${days === 1 ? "" : "s"}`;
}
const statusLabel = (status) => status.charAt(0).toUpperCase() + status.slice(1);

export default function InvitationsPage() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [successTeam, setSuccessTeam] = useState(null);
  const [tab, setTab] = useState("invitations");
  const [requests, setRequests] = useState(null);
  const [requestError, setRequestError] = useState("");
  const load = useCallback(async () => {
    try { const result = await apiRequest("/api/invitations/received"); setError(""); setItems(result.items || []); }
    catch (err) { setError(err.message || "Could not load your invitations."); setItems((current) => current || []); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);
  const loadRequests = useCallback(async () => {
    setRequests(null);
    try { const result = await apiRequest("/api/join-requests/mine"); setRequestError(""); setRequests(result.items || []); }
    catch (err) { setRequestError(err.message || "Could not load your join requests."); setRequests([]); }
  }, []);
  useEffect(() => {
    if (tab !== "requests") return undefined;
    const timer = window.setTimeout(() => { void loadRequests(); }, 0);
    return () => window.clearTimeout(timer);
  }, [tab, loadRequests]);
  async function respond(invite, action) {
    setBusyId(invite.id); setError(""); setSuccessTeam(null);
    try {
      await apiRequest(`/api/invitations/${encodeURIComponent(invite.id)}/${action}`, { method: "POST", body: "{}" });
      window.dispatchEvent(new Event("hackmatch:invitations-updated"));
      if (action === "accept") { setSuccessTeam(invite.team); window.dispatchEvent(new CustomEvent("hackmatch:success-moment", { detail: "joined" })); }
      await load();
    } catch (err) { setError(err.message || "Could not update this invitation."); }
    finally { setBusyId(""); }
  }
  async function cancelRequest(requestId) {
    setBusyId(requestId); setRequestError("");
    try {
      await apiRequest(`/api/join-requests/${encodeURIComponent(requestId)}/cancel`, { method: "POST", body: "{}" });
      setRequests((current) => current.map((item) => item.id === requestId ? { ...item, status: "cancelled" } : item));
      window.dispatchEvent(new Event("hackmatch:join-requests-updated"));
    } catch (err) { setRequestError(err.message || "Could not cancel this request."); }
    finally { setBusyId(""); }
  }
  return <main className="invitations-page"><div className="invitations-inner">
    <p className="hackathon-eyebrow">YOUR TEAM INVITES</p><h1>Invitations</h1><p className="invitations-intro">Review invitations from teams that want to build with you.</p>
    <div className="invitation-tabs" role="tablist" aria-label="Team requests"><button type="button" role="tab" aria-selected={tab === "invitations"} className={tab === "invitations" ? "active" : ""} onClick={() => setTab("invitations")}>Invitations</button><button type="button" role="tab" aria-selected={tab === "requests"} className={tab === "requests" ? "active" : ""} onClick={() => setTab("requests")}>My requests</button></div>
    {tab === "invitations" ? <>
    {successTeam && <div className="invitation-success" role="status">You joined {successTeam.name}. <Link to={`/teams/${successTeam.id}`}>Open your team</Link></div>}
    {error && <div className="invitation-error" role="alert">{error} <button type="button" className="hackathon-action secondary small" onClick={load}>Retry</button></div>}
    {items === null ? <p className="invitation-state" role="status">Loading invitations…</p> : !items.length ? <section className="invitation-empty"><h2>No invitations yet.</h2><p>When a team invites you, it will appear here.</p></section> : <div className="invitation-list">{items.map((invite) => {
      const pending = invite.status === "pending";
      const matched = new Set(invite.matchedSkills || []);
      return <article className="invitation-card" key={invite.id}>
        <header className="invitation-card-head"><div><p className="hackathon-eyebrow">{invite.eventName}</p><h2>{invite.team?.name || "Team invitation"}</h2></div><span className={`invitation-status ${invite.status}`}>{statusLabel(invite.status)}</span></header>
        <ProblemStatementBadge problemStatement={invite.team?.problemStatement} />
        <p className="invitation-leader">Invited by {invite.leaderId ? <Link to={`/students/${invite.leaderId}`}>{invite.leaderName}</Link> : invite.leaderName}</p>
        {invite.team?.projectDescription && <p className="invitation-description">{invite.team.projectDescription}</p>}
        <div className="invitation-skills" aria-label="Team required skills">{(invite.team?.requiredSkills || []).map((skill) => <span className={`event-chip ${matched.has(skill) ? "skill-chip" : "theme-chip"}`} key={skill}>{skill}</span>)}</div>
        <p className="invitation-members">{invite.team?.memberCount || 0} of {invite.team?.maxSize || 0} members</p>
        {invite.message && <blockquote className="invitation-message">“{invite.message}”</blockquote>}
        <div className="invitation-card-foot"><span>{pending ? expiryLabel(invite.expiresAt) : `Received ${dateLabel(invite.createdAt)}`}</span>{pending && <div className="invitation-actions"><button type="button" className="hackathon-action primary" disabled={busyId === invite.id} onClick={() => respond(invite, "accept")}>{busyId === invite.id ? "Saving…" : "Accept"}</button><button type="button" className="hackathon-action secondary" disabled={busyId === invite.id} onClick={() => respond(invite, "decline")}>Decline</button></div>}</div>
      </article>;
    })}</div>}
    </> : <>
      {requestError && <div className="invitation-error" role="alert">{requestError}<button type="button" className="hackathon-action secondary small" onClick={loadRequests}>Retry</button></div>}
      {requests === null ? <p className="invitation-state" role="status">Loading your requests…</p> : requests.length === 0 ? <section className="invitation-empty"><h2>No join requests yet.</h2><p>Requests you send to teams will appear here.</p><Link className="hackathon-action primary" to="/teams/find">Find a team</Link></section> : <div className="invitation-list">{requests.map((item) => <article className="invitation-card" key={item.id}><header className="invitation-card-head"><div><p className="hackathon-eyebrow">{item.eventName}</p><h2>{item.team?.name || "Team request"}</h2><ProblemStatementBadge problemStatement={item.problemStatement || item.team?.problemStatement} /></div><span className={`invitation-status ${item.status}`}>{statusLabel(item.status)}</span></header>{item.team?.leaderId && <p className="invitation-leader">Team leader: <Link to={`/students/${item.team.leaderId}`}>{item.team.leaderName}</Link></p>}{item.message && <blockquote className="invitation-message">“{item.message}”</blockquote>}<div className="invitation-card-foot"><span>{item.status === "pending" ? expiryLabel(item.expiresAt) : `Sent ${dateLabel(item.createdAt)}`}</span>{item.status === "pending" && <button type="button" className="hackathon-action secondary" disabled={busyId === item.id} onClick={() => cancelRequest(item.id)}>{busyId === item.id ? "Cancelling…" : "Cancel request"}</button>}</div></article>)}</div>}
    </>}
  </div></main>;
}
