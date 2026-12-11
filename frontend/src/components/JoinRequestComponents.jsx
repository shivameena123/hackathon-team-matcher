import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { normalizedSkillKey } from "../auth/profileSkills";
import { ProblemStatementBadge } from "./ProblemStatements.jsx";
import PuzzleChip from "../theme/PuzzleChip";

export function JoinRequestAction({ team, loggedIn = true, onRequest, onCancel }) {
  const detailPath = `/teams/${team.teamId || team.id}`;
  let unavailableReason = "";
  if (team.isMember) unavailableReason = "You are in this team";
  else if (team.requestStatus === "pending") unavailableReason = "Requested";
  else if (team.myTeamForProblem || team.myTeamForEvent) unavailableReason = "You already have a team for this hackathon";
  else if (team.eventEnded) unavailableReason = "This hackathon has ended";
  else if (team.availability && team.availability !== "available") unavailableReason = "Set yourself to Available to request";
  else if (team.status === "full" || team.memberCount >= team.maxSize) unavailableReason = "Team is full";
  else if (team.status === "closed" || !team.lookingForMembers) unavailableReason = "Team is closed";
  else if (team.isStudent === false) unavailableReason = "Student accounts can request to join";
  const unavailableExplanation = team.status === "full" || team.memberCount >= team.maxSize
    ? "There are no places left on this team."
    : team.status === "closed" || !team.lookingForMembers
      ? "The team is not accepting new members right now."
      : "";
  if (team.isMember) return <span className="join-team-status is-member">You are in this team</span>;
  if (!loggedIn) return <Link className="hackathon-action primary find-request-button join-request-login" to="/login" state={{ returnTo: detailPath }}>Log in to request</Link>;
  if (team.requestStatus === "pending" && team.requestId && onCancel) return <div className="join-team-request-state"><button className="hackathon-action secondary find-request-button" type="button" disabled>Requested</button><button className="join-request-cancel" type="button" onClick={() => onCancel(team)}>Cancel request</button></div>;
  if (unavailableReason) return <div className="join-team-request-state"><button className="hackathon-action secondary find-request-button" type="button" disabled>{unavailableReason}</button>{unavailableExplanation && <small className="join-request-explanation">{unavailableExplanation}</small>}{team.availability && team.availability !== "available" && <Link className="join-request-helper" to="/profile">Update your profile</Link>}</div>;
  return <button type="button" className="hackathon-action primary find-request-button" onClick={() => onRequest(team)}>Request to join</button>;
}

export function JoinRequestDialog({ team, onClose, onSend, sending, error }) {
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

export function FindTeamCard({ team, loggedIn = true, onRequest, onCancel, navigate }) {
  const detailPath = `/teams/${team.teamId || team.id}`;

  return <article className="find-team-card" key={team.teamId || team.id}>
    <div className="find-team-card-head"><div><p className="hackathon-eyebrow">{team.eventName || team.event?.name || team.hackathon?.title}</p><h2>{team.name}</h2></div><span className="find-fit-badge">{team.fit?.percent || 0}% fit</span></div>
    {team.projectDescription && <p className="find-project-description">{team.projectDescription}</p>}
    {team.leaderName && <p className="find-team-leader">Led by {team.leaderId ? <Link to={`/students/${team.leaderId}`}>{team.leaderName}</Link> : team.leaderName}</p>}
    {team.eventCompatibility && <p className={`candidate-compatibility compatibility-${team.eventCompatibility.status}`}>{team.eventCompatibility.label}{team.eventCompatibility.canShareCosts && <span className="can-share-costs-chip">Can share costs</span>}</p>}
    <ProblemStatementBadge problemStatement={team.problemStatement} />
    <p className="find-team-size">{team.memberCount} of {team.maxSize} members</p>
    <div className="find-chip-group"><strong>Skills needed</strong><div className="event-chips">{team.missingSkills?.length ? team.missingSkills.map((name) => <PuzzleChip status="missing" key={normalizedSkillKey(name)}>{name}</PuzzleChip>) : <span className="find-no-skills">No missing skills</span>}</div></div>
    <div className="find-chip-group"><strong>You match</strong><div className="event-chips">{team.fit?.matchedSkills?.length ? team.fit.matchedSkills.map((name) => <PuzzleChip status="covered" key={normalizedSkillKey(name)}>{name}</PuzzleChip>) : <span className="find-muted">No matching missing skills yet</span>}</div></div>
    <div className="find-team-card-actions"><JoinRequestAction team={team} loggedIn={loggedIn} onRequest={onRequest} onCancel={onCancel} />{navigate ? <button type="button" className="hackathon-action secondary find-request-button" onClick={() => navigate(detailPath)}>View team</button> : <Link className="hackathon-action secondary find-request-button" to={detailPath}>View team</Link>}</div>
  </article>;
}
