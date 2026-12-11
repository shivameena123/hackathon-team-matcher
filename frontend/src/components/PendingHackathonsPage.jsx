import { useEffect, useState } from "react";
import { apiRequest } from "../auth/api";
import "./hackathons.css";
import { ProblemStatementsDisclosure } from "./ProblemStatements.jsx";

const date = (value) => value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value)) : "Date not available";
const submittedAt = (value) => value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Date not available";

function PendingCard({ event, onAction }) {
  const [expanded, setExpanded] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState("");
  async function review(status) {
    let rejectionReason = "";
    if (status === "rejected") {
      rejectionReason = window.prompt("Why are you rejecting this hackathon? (Required, up to 300 characters)", "") || "";
      if (!rejectionReason.trim()) { setError("Enter a reason before rejecting this hackathon."); return; }
      if (rejectionReason.length > 300) { setError("Keep the rejection reason within 300 characters."); return; }
    }
    setReviewing(true); setError("");
    try { await onAction(event.id, status, rejectionReason); }
    catch (err) { setError(err.message || "Could not update this submission."); }
    finally { setReviewing(false); }
  }
  return <article className="hackathon-card pending-card">
    <div className="event-card-heading"><div><p className="event-organizer">Submitted by {event.createdBy?.name || "Student account"}</p><h2>{event.title}</h2></div><span className={`source-tag ${event.source}`}>{event.source === "email" ? "Email" : "Manual"}</span></div>
    <div className="submission-meta"><span>Submitted {submittedAt(event.createdAt)}</span><span>{event.mode === "in-person" ? "Offline" : event.mode}</span></div>
    {event.description && <p className="event-description">{event.description}</p>}
    <dl className="event-meta"><div><dt>Dates</dt><dd>{date(event.startDate)} – {date(event.endDate)}</dd></div>{event.registrationDeadline && <div><dt>Deadline</dt><dd>{date(event.registrationDeadline)}</dd></div>}<div><dt>Location</dt><dd>{event.mode === "online" ? "Online" : event.location}</dd></div><div><dt>Team size</dt><dd>{event.teamSizeMin}–{event.teamSizeMax} people</dd></div><div><dt>Official link</dt><dd>{event.registrationLink || "Not provided"}</dd></div></dl>
    {!!event.themes?.length && <div className="event-chip-group"><span className="event-chip-label">Themes</span><div className="event-chips">{event.themes.map((theme) => <span className="event-chip theme-chip" key={theme}>{theme}</span>)}</div></div>}
    {!!event.requiredSkills?.length && <div className="event-chip-group"><span className="event-chip-label">Required skills</span><div className="event-chips">{event.requiredSkills.map((skill) => <span className="event-chip skill-chip" key={skill}>{skill}</span>)}</div></div>}
    <ProblemStatementsDisclosure problemStatements={event.problemStatements} />
    {event.source === "email" && <div className="original-email-section"><button className="hackathon-back" type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>{expanded ? "Hide original email" : "View original email"}</button>{expanded && <pre>{event.originalEmailText || "No original email was saved."}</pre>}</div>}
    {error && <p className="hackathon-error" role="alert">{error}</p>}
    <div className="review-actions"><button className="hackathon-action approve" type="button" disabled={reviewing} onClick={() => review("approved")}>{reviewing ? "Saving…" : "Approve"}</button><button className="hackathon-action reject" type="button" disabled={reviewing} onClick={() => review("rejected")}>Reject</button></div>
  </article>;
}

export default function PendingHackathonsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    apiRequest("/api/hackathons/pending").then((result) => { if (active) setItems(result.items); })
      .catch((err) => { if (active) setError(err.message || "Could not load pending hackathons."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function act(id, status, rejectionReason) {
    await apiRequest(`/api/hackathons/${encodeURIComponent(id)}/status`, { method: "PATCH", body: JSON.stringify({ status, ...(rejectionReason ? { rejectionReason } : {}) }) });
    setItems((current) => current.filter((event) => event.id !== id));
    setNotice(status === "approved" ? "Hackathon approved and published." : "Hackathon rejected. The student can now see your reason.");
  }

  return <main className="hackathon-page"><div className="hackathon-page-inner">
    <div className="hackathon-page-title"><div><p className="hackathon-eyebrow">ADMIN REVIEW</p><h1>Pending Hackathons</h1><p>Check each submission before it appears in the public listing.</p></div></div>
    {notice && <p className="hackathon-success" role="status">{notice}</p>}{error && <p className="hackathon-error" role="alert">{error}</p>}
    {loading ? <div className="hackathon-grid" aria-busy="true">{[1,2,3].map((item) => <div className="hackathon-skeleton" key={item}><span /><span /><span /></div>)}</div> : !items.length ? <div className="hackathon-empty"><span aria-hidden="true">✓</span><h2>No pending hackathons</h2><p>New student submissions will show up here for review.</p></div> : <div className="submission-list">{items.map((event) => <PendingCard event={event} onAction={act} key={event.id} />)}</div>}
  </div></main>;
}
