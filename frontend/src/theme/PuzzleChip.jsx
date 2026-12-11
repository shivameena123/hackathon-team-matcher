function PuzzleChip({ children, status = "neutral", className = "", ...props }) {
  const mark = status === "covered" ? "✓" : status === "missing" ? "–" : "";
  return <span className={`puzzle-chip puzzle-chip-${status} ${className}`.trim()} {...props}>
    {mark && <span className="puzzle-chip-mark" aria-hidden="true">{mark}</span>}
    <span>{children}</span>
  </span>;
}

export default PuzzleChip;
