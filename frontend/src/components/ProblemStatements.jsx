import "./hackathons.css";

export function ProblemStatementBadge({ problemStatement }) {
  if (!problemStatement?.title) return null;
  return <span className="problem-statement-badge">{problemStatement.title}</span>;
}

export function ProblemStatementsDisclosure({ problemStatements = [] }) {
  if (!problemStatements.length) return null;
  return <details className="problem-statements-disclosure">
    <summary>{problemStatements.length} problem statement{problemStatements.length === 1 ? "" : "s"}</summary>
    <div className="problem-statements-list">
      {problemStatements.map((problem) => <article className="problem-statement-item" key={problem.id || problem._id || problem.title}>
        <h3>{problem.title}</h3>
        {problem.description && <p>{problem.description}</p>}
        {!!problem.suggestedSkills?.length && <div className="event-chips">{problem.suggestedSkills.map((skill) => <span className="event-chip skill-chip" key={skill}>{skill}</span>)}</div>}
      </article>)}
    </div>
  </details>;
}
