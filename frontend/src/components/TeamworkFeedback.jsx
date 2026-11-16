import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../auth/api";

function ratingLine(summary) {
  return summary?.visible ? `${summary.average.toFixed(1)} stars from ${summary.count} ratings` : "Not enough ratings yet";
}

export default function TeamworkFeedback({ studentId }) {
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");
  const [feedbackLoading, setFeedbackLoading] = useState(true);
  const loadSummary = useCallback(async () => {
    setSummaryLoading(true); setSummaryError("");
    try { setSummary(await apiRequest(`/api/students/${encodeURIComponent(studentId)}/rating-summary`)); }
    catch (error) { setSummaryError(error.message || "Could not load your teamwork rating."); }
    finally { setSummaryLoading(false); }
  }, [studentId]);
  const loadFeedback = useCallback(async (nextPage = 1) => {
    setFeedbackLoading(true); setFeedbackError("");
    try {
      const result = await apiRequest(`/api/ratings/received?limit=20&page=${nextPage}`);
      setItems((current) => nextPage === 1 ? result.items || [] : [...current, ...(result.items || [])]);
      setPage(result.page || nextPage); setHasMore(Boolean(result.hasMore));
    } catch (error) { setFeedbackError(error.message || "Could not load received feedback."); }
    finally { setFeedbackLoading(false); }
  }, []);
  useEffect(() => {
    let active = true;
    apiRequest(`/api/students/${encodeURIComponent(studentId)}/rating-summary`).then((result) => { if (active) setSummary(result); }).catch((error) => { if (active) setSummaryError(error.message || "Could not load your teamwork rating."); }).finally(() => { if (active) setSummaryLoading(false); });
    apiRequest("/api/ratings/received?limit=20&page=1").then((result) => { if (active) { setItems(result.items || []); setPage(result.page || 1); setHasMore(Boolean(result.hasMore)); } }).catch((error) => { if (active) setFeedbackError(error.message || "Could not load received feedback."); }).finally(() => { if (active) setFeedbackLoading(false); });
    return () => { active = false; };
  }, [studentId]);
  return <>
    <section className="profile-card teamwork-rating-card" aria-labelledby="teamwork-rating-heading"><div className="profile-section-heading"><div><span className="profile-step">★</span><h2 id="teamwork-rating-heading">Teamwork rating</h2></div></div>
      {summaryLoading ? <p role="status">Loading teamwork rating…</p> : summaryError ? <div className="profile-error-banner" role="alert"><span>{summaryError}</span><button className="profile-button secondary small" type="button" onClick={loadSummary}>Retry</button></div> : <p className={summary?.visible ? "teamwork-rating-line is-visible" : "teamwork-rating-line"}>{ratingLine(summary)}</p>}
    </section>
    <section className="profile-card received-feedback-card" aria-labelledby="received-feedback-heading"><div className="profile-section-heading"><div><span className="profile-step interest-step">✉</span><h2 id="received-feedback-heading">Feedback I received</h2></div></div>
      {feedbackLoading && !items.length ? <p role="status">Loading received feedback…</p> : feedbackError ? <div className="profile-error-banner" role="alert"><span>{feedbackError}</span><button className="profile-button secondary small" type="button" onClick={() => loadFeedback(items.length ? page + 1 : 1)}>Retry</button></div> : items.length ? <><div className="received-feedback-list">{items.map((item, index) => <article className="received-feedback-item" key={`${item.createdAt}-${index}`}><div className="received-feedback-top"><strong aria-label={`${item.score} stars`}>{"★".repeat(item.score)}{"☆".repeat(5 - item.score)} <span>{item.score}/5</span></strong><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString()}</time></div><p>{item.comment || "No written comment."}</p><div><span>{item.teamName}</span><span>{item.eventName}</span></div></article>)}</div>{hasMore && <button className="profile-button secondary" type="button" disabled={feedbackLoading} onClick={() => loadFeedback(page + 1)}>{feedbackLoading ? "Loading…" : "Show older feedback"}</button>}</> : <p className="profile-empty-inline">No feedback received yet.</p>}
    </section>
  </>;
}
