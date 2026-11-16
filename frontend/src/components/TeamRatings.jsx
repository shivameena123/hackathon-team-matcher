import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../auth/api";
import "./teamRatings.css";

function TeamRatingRow({ teamId, teammate }) {
  const [score, setScore] = useState(teammate.myRating?.score || 0);
  const [comment, setComment] = useState(teammate.myRating?.comment || "");
  const [saved, setSaved] = useState(Boolean(teammate.myRating));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setBusy(true); setError("");
    try {
      const result = await apiRequest(`/api/teams/${encodeURIComponent(teamId)}/ratings/${encodeURIComponent(teammate.studentId)}`, { method: "PUT", body: JSON.stringify({ score, comment }) });
      setScore(result.rating.score); setComment(result.rating.comment); setSaved(true);
    } catch (err) { setError(err.message || "Could not save this rating."); }
    finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true); setError("");
    try { await apiRequest(`/api/teams/${encodeURIComponent(teamId)}/ratings/${encodeURIComponent(teammate.studentId)}`, { method: "DELETE" }); setScore(0); setComment(""); setSaved(false); }
    catch (err) { setError(err.message || "Could not remove this rating."); }
    finally { setBusy(false); }
  }
  return <article className="team-rating-row">
    <div className="team-rating-person"><strong>{teammate.fullName}</strong><span>{teammate.year ? `Year ${teammate.year}` : "Year not set"}{teammate.branch ? ` · ${teammate.branch}` : ""}</span></div>
    <fieldset className="team-rating-stars"><legend>Choose a rating for {teammate.fullName}</legend>{[1, 2, 3, 4, 5].map((value) => <label className={score >= value ? "team-rating-star selected" : "team-rating-star"} key={value}><input type="radio" name={`rating-${teammate.studentId}`} value={value} checked={score === value} onChange={() => { setScore(value); setSaved(false); }} aria-label={`${value} star${value === 1 ? "" : "s"}`} /><span aria-hidden="true">★</span><span className="team-rating-sr-only">{value} star{value === 1 ? "" : "s"}</span></label>)}</fieldset>
    <label className="team-rating-comment">Comment (optional)<textarea value={comment} maxLength={300} onChange={(event) => { setComment(event.target.value); setSaved(false); }} placeholder="Share kind and helpful feedback…" /><span className="team-rating-counter">{comment.length}/300</span></label>
    <div className="team-rating-actions"><div>{saved && <p className="team-rating-saved" role="status">Your rating: {score} {score === 1 ? "star" : "stars"}</p>}{error && <p className="team-rating-error" role="alert">{error}</p>}</div><div><button type="button" className="hackathon-action primary" disabled={busy || score < 1} onClick={save}>{busy ? "Saving…" : "Save rating"}</button><button type="button" className="hackathon-action secondary" disabled={busy || !saved} onClick={remove}>Remove</button></div></div>
  </article>;
}

export default function TeamRatings({ teamId }) {
  const [items, setItems] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setItems(null); setError("");
    try { const result = await apiRequest(`/api/teams/${encodeURIComponent(teamId)}/ratings/mine`); setItems(result.items || []); setMessage(result.message || ""); }
    catch (err) { setError(err.message || "Could not load teammate ratings."); }
  }, [teamId]);
  useEffect(() => {
    let active = true;
    apiRequest(`/api/teams/${encodeURIComponent(teamId)}/ratings/mine`).then((result) => {
      if (active) { setItems(result.items || []); setMessage(result.message || ""); }
    }).catch((err) => { if (active) setError(err.message || "Could not load teammate ratings."); });
    return () => { active = false; };
  }, [teamId]);
  return <section className="team-ratings-card" aria-labelledby="team-ratings-title">
    <div className="team-ratings-heading"><div><p className="hackathon-eyebrow">TEAM FEEDBACK</p><h2 id="team-ratings-title">Rate your teammates</h2></div></div>
    {items === null && !error ? <p role="status">Loading teammate ratings…</p> : error ? <div className="team-ratings-error" role="alert"><span>{error}</span><button type="button" className="hackathon-action secondary" onClick={load}>Retry</button></div> : message ? <p className="team-rating-empty">{message}</p> : items.length === 0 ? <p className="team-rating-empty">Rate teammates once your team has more members.</p> : <div className="team-ratings-list">{items.map((teammate) => <TeamRatingRow key={teammate.studentId} teamId={teamId} teammate={teammate} />)}</div>}
  </section>;
}
