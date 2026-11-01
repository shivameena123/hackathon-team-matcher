import { useEffect, useState } from "react";
import { apiRequest } from "../auth/api";
import "./hackathons.css";

const statusLabel = { pending: "Pending", approved: "Approved", rejected: "Rejected" };
const prettyDate = (value) => value ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value)) : "Date not set";

export default function MySubmissionsPage({ navigate, message = "" }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(message);

  useEffect(() => {
    let active = true;
    apiRequest("/api/hackathons/mine").then((data) => { if (active) setItems(data.items); })
      .catch((err) => { if (active) setError(err.message || "Could not load your submissions."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function remove(item) {
    if (!window.confirm(`Delete “${item.title}”? This cannot be undone.`)) return;
    setError(""); setNotice("");
    try { await apiRequest(`/api/hackathons/${item.id}`, { method: "DELETE" }); setItems((current) => current.filter((event) => event.id !== item.id)); setNotice("Submission deleted."); }
    catch (err) { setError(err.message || "Could not delete this submission."); }
  }

  return <main className="hackathon-page"><div className="hackathon-page-inner">
    <div className="hackathon-page-title"><div><p className="hackathon-eyebrow">YOUR EVENTS</p><h1>My Submissions</h1><p>Track admin review and update anything that is still pending.</p></div><button className="hackathon-action primary" type="button" onClick={() => navigate("/hackathons/new")}>＋ Add Hackathon</button></div>
    {notice && <p className="hackathon-success" role="status">{notice}</p>}{error && <p className="hackathon-error" role="alert">{error}</p>}
    {loading ? <div className="hackathon-grid" aria-busy="true">{[1,2,3].map((item) => <div className="hackathon-skeleton" key={item}><span /><span /><span /></div>)}</div> : !items.length ? <div className="hackathon-empty"><span aria-hidden="true">＋</span><h2>No submissions yet</h2><p>When you add a hackathon, its review status will show here.</p><button className="hackathon-action primary" type="button" onClick={() => navigate("/hackathons/new")}>Add a Hackathon</button></div> : <div className="submission-list">{items.map((item) => <article className="hackathon-card submission-card" key={item.id}>
      <div className="event-card-heading"><div><p className="event-organizer">{item.organizerName || "HackMatch event"}</p><h2>{item.title}</h2></div><span className={`status-badge ${item.status}`}>{statusLabel[item.status] || item.status}</span></div>
      <div className="submission-meta"><span>{prettyDate(item.startDate)} – {prettyDate(item.endDate)}</span><span>{item.mode === "in-person" ? "Offline" : item.mode}</span></div>
      {item.status === "rejected" && <p className="rejection-reason"><strong>Reason from admin:</strong> {item.rejectionReason || "No reason was provided."}</p>}
      {item.status === "pending" && <p className="submission-review-note">This submission is waiting for an admin to review it.</p>}
      <div className="submission-actions">{item.status === "pending" && <><button className="hackathon-action secondary small" type="button" onClick={() => navigate(`/hackathons/new?edit=${encodeURIComponent(item.id)}`)}>Edit</button><button className="hackathon-action reject small" type="button" onClick={() => remove(item)}>Delete</button></>}</div>
    </article>)}</div>}
  </div></main>;
}
