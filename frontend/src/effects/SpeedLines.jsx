function SpeedLines({ className = "" }) {
  return <span className={`speed-lines ${className}`} aria-hidden="true">{Array.from({ length: 5 }, (_, index) => <i key={index} />)}</span>;
}

export default SpeedLines;
