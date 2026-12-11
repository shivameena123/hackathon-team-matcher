import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../auth/api";
import { useAuth } from "../auth/useAuth";
import "./dashboard.css";
import { ProblemStatementBadge } from "./ProblemStatements.jsx";
import CompletenessRing from "../theme/CompletenessRing";

const labels = { skills: "Add at least one skill", interests: "Add an interest", projects: "Add a project", availability: "Set availability to Available" };
const dateLabel = (value) => value ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Date not set";

function NextStepCard({ nextStep }) {
  return <section className="dashboard-next-step"><div><p className="dashboard-eyebrow">YOUR NEXT STEP</p><h2>{nextStep.message}</h2></div><Link className="dashboard-button dashboard-button-dark" to={nextStep.link}>{nextStep.key === "caught-up" || nextStep.key === "no-pending-hackathons" ? "View dashboard" : "Go there"}<span aria-hidden="true">→</span></Link></section>;
}

function NumberCard({ label, value, tone = "cyan" }) {
  return <article className={`dashboard-number-card tone-${tone}`}><span>{label}</span><strong>{value ?? 0}</strong></article>;
}

function StudentDashboard({ data, user }) {
  const missing = data.profile.missing || [];
  return <>
    <NextStepCard nextStep={data.nextStep} />
    <div className="dashboard-grid">
      <section className="dashboard-card dashboard-progress-card"><div className="dashboard-card-heading"><div><p className="dashboard-eyebrow">PROFILE</p><h2>Profile progress</h2></div><div className="dashboard-progress-summary"><CompletenessRing covered={Math.round(data.profile.completeness / 10)} total={10} caption="profile" label={`Profile is ${data.profile.completeness}% complete`} size={66} /><strong className="dashboard-percent">{data.profile.completeness}%</strong></div></div><div className="dashboard-progress-track" role="progressbar" aria-valuenow={data.profile.completeness} aria-valuemin="0" aria-valuemax="100" aria-label="Profile completeness"><span style={{ width: `${data.profile.completeness}%` }} /></div>{missing.length ? <><p className="dashboard-help">A few details help teams find you:</p><ul className="dashboard-missing">{missing.map((field) => <li key={field}>{labels[field] || field}</li>)}</ul></> : <p className="dashboard-help">Your profile has the basics teams need.</p>}<Link className="dashboard-text-link" to="/profile">View profile <span aria-hidden="true">→</span></Link></section>

      <section className="dashboard-card dashboard-teams-card"><div className="dashboard-card-heading"><div><p className="dashboard-eyebrow">YOUR HACKATHON CREWS</p><h2>My teams</h2></div><Link className="dashboard-small-link" to="/teams/mine">All teams</Link></div>{data.teams.length ? <div className="dashboard-team-list">{data.teams.map((team) => <article className="dashboard-team-row" key={team.id}><div className="dashboard-team-copy"><div className="dashboard-team-title"><Link to={`/teams/${team.id}`}>{team.name}</Link><span className={`dashboard-status status-${team.status}`}>{team.status}</span></div><p>{team.eventName} · {team.memberCount} of {team.maxSize} members</p><ProblemStatementBadge problemStatement={team.problemStatement} /><div className="dashboard-team-meta">{team.isLeader && <span className="dashboard-leader">Leader</span>}<span>{team.openTasks} open task{team.openTasks === 1 ? "" : "s"}</span><span>{team.missingSkillsCount} skill{team.missingSkillsCount === 1 ? "" : "s"} still needed</span></div></div></article>)}</div> : <div className="dashboard-empty"><p>You are not in a team yet.</p><Link className="dashboard-button dashboard-button-light" to="/teams/find">Find a team</Link></div>}</section>

      <section className="dashboard-card dashboard-count-card tone-pink"><p className="dashboard-eyebrow">TEAM INVITES</p><h2>Invitations</h2><strong className="dashboard-count">{data.invitations.pending}</strong><p>waiting for your reply</p><Link className="dashboard-text-link" to="/invitations">Review invitations <span aria-hidden="true">→</span></Link></section>
      <section className="dashboard-card dashboard-count-card tone-violet"><p className="dashboard-eyebrow">YOUR REQUESTS</p><h2>My requests</h2><strong className="dashboard-count">{data.myRequests.pending}</strong><p>join request{data.myRequests.pending === 1 ? "" : "s"} pending</p><Link className="dashboard-text-link" to="/teams/mine">View my teams <span aria-hidden="true">→</span></Link></section>
      {data.teams.some((team) => team.isLeader) && <section className="dashboard-card dashboard-count-card tone-cyan"><p className="dashboard-eyebrow">TEAM LEADER</p><h2>Join requests</h2><strong className="dashboard-count">{data.leaderRequests.pending}</strong><p>student{data.leaderRequests.pending === 1 ? "" : "s"} waiting</p><Link className="dashboard-text-link" to="/teams/mine">Review requests <span aria-hidden="true">→</span></Link></section>}

      <section className="dashboard-card dashboard-tasks-card"><div className="dashboard-card-heading"><div><p className="dashboard-eyebrow">YOUR WORK</p><h2>My tasks</h2></div><div className="dashboard-task-totals"><span>{data.tasks.open} open</span><span className={data.tasks.overdue ? "is-overdue" : ""}>{data.tasks.overdue} overdue</span></div></div>{data.tasks.next.length ? <ul className="dashboard-task-list">{data.tasks.next.map((task) => <li key={task.id}><div><strong>{task.title}</strong><span>{task.teamName} · Due {dateLabel(task.dueDate)}</span></div>{task.overdue && <span className="dashboard-overdue-chip">Overdue</span>}</li>)}</ul> : <div className="dashboard-empty"><p>No open tasks with due dates yet.</p></div>}</section>

      <section className="dashboard-card dashboard-rating-card"><p className="dashboard-eyebrow">TEAMWORK</p><h2>Teamwork rating</h2><p className="dashboard-rating-value">{data.rating.visible ? `${data.rating.average.toFixed(1)} stars from ${data.rating.count} ratings` : "Not enough ratings yet"}</p><Link className="dashboard-text-link" to={`/students/${user?.id || user?._id}`}>View your public profile <span aria-hidden="true">→</span></Link></section>
    </div>
    <section className="dashboard-quick-actions"><h2>Quick actions</h2><div><Link className="dashboard-button dashboard-button-yellow" to="/teams/new">＋ Create a team</Link><Link className="dashboard-button dashboard-button-light" to="/teams/find">Find a team</Link><Link className="dashboard-button dashboard-button-light" to="/hackathons/new">Add a hackathon</Link></div></section>
  </>;
}

function AdminDashboard({ data }) {
  return <>
    <NextStepCard nextStep={data.nextStep} />
    <div className="dashboard-admin-numbers">
      <NumberCard label="Pending hackathons" value={data.hackathons.pending} tone="yellow" />
      <NumberCard label="Approved hackathons" value={data.hackathons.approved} tone="mint" />
      <NumberCard label="Rejected hackathons" value={data.hackathons.rejected} tone="pink" />
      <NumberCard label="Students" value={data.students.total} tone="cyan" />
      <NumberCard label="All teams" value={data.teams.total} tone="violet" />
      <NumberCard label="Open teams" value={data.teams.open} tone="mint" />
      <NumberCard label="Full teams" value={data.teams.full} tone="cyan" />
      <NumberCard label="Closed teams" value={data.teams.closed} tone="pink" />
    </div>
    <section className="dashboard-card dashboard-admin-pending"><div className="dashboard-card-heading"><div><p className="dashboard-eyebrow">ADMIN REVIEW</p><h2>Recent pending hackathons</h2></div><Link className="dashboard-small-link" to="/admin/hackathons/pending">Open approval page</Link></div>{data.recentPending.length ? <div className="dashboard-pending-list">{data.recentPending.map((event) => <article key={event.id}><div><h3>{event.name}</h3><p>{event.organizer} · Submitted {dateLabel(event.createdAt)}</p></div><Link className="dashboard-button dashboard-button-light" to="/admin/hackathons/pending">Review</Link></article>)}</div> : <div className="dashboard-empty"><p>No hackathons are waiting for approval.</p></div>}</section>
  </>;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  async function retry() {
    setLoading(true); setError("");
    try { setData(await apiRequest("/api/dashboard")); }
    catch (err) { setError(err.message || "Could not load your dashboard."); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    apiRequest("/api/dashboard").then((result) => { if (active) setData(result); }).catch((err) => { if (active) setError(err.message || "Could not load your dashboard."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  return <main className="dashboard-page"><div className="dashboard-inner"><header className="dashboard-heading"><p className="dashboard-eyebrow">HACKMATCH OVERVIEW</p><h1>Welcome back, {user?.fullName?.split(/\s+/)[0] || "teammate"}.</h1><p>Here’s what is happening with your profile, teams and work.</p></header>{loading ? <div className="dashboard-loading" role="status">Loading your dashboard…</div> : error ? <div className="dashboard-error" role="alert"><p>{error}</p><button type="button" className="dashboard-button dashboard-button-light" onClick={retry}>Retry</button></div> : data?.role === "admin" ? <AdminDashboard data={data} /> : data?.role === "student" ? <StudentDashboard data={data} user={user} /> : <div className="dashboard-empty"><p>Dashboard data is unavailable.</p></div>}</div></main>;
}
