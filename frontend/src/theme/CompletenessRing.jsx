function pointAt(angle, radius, center) {
  const radians = (angle - 90) * Math.PI / 180;
  return [center + radius * Math.cos(radians), center + radius * Math.sin(radians)];
}

function segmentPath(startAngle, endAngle, radius, center) {
  const [x1, y1] = pointAt(startAngle, radius, center);
  const [x2, y2] = pointAt(endAngle, radius, center);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`;
}

function CompletenessRing({ covered = 0, total = 0, size = 78, caption = "skills", label }) {
  const safeTotal = Math.max(0, Math.min(20, Number(total) || 0));
  const safeCovered = Math.max(0, Math.min(safeTotal, Number(covered) || 0));
  const center = 40;
  const radius = 30;
  const gap = safeTotal > 1 ? Math.min(5, 140 / safeTotal) : 0;
  const segmentAngle = safeTotal ? 360 / safeTotal : 360;
  const accessibleLabel = label || `${safeCovered} of ${safeTotal} required ${caption} covered`;
  return <svg className="completeness-ring" width={size} height={size} viewBox="0 0 80 80" role="img" aria-label={accessibleLabel}>
    <title>{accessibleLabel}</title>
    {safeTotal === 0 ? <circle cx={center} cy={center} r={radius} className="completeness-ring-empty" /> : Array.from({ length: safeTotal }, (_, index) => {
      const start = index * segmentAngle + gap / 2;
      const end = (index + 1) * segmentAngle - gap / 2;
      return <path key={index} d={segmentPath(start, end, radius, center)} className={index < safeCovered ? "completeness-ring-covered" : "completeness-ring-missing"} />;
    })}
    <text x="40" y="38" className="completeness-ring-count">{safeCovered} of {safeTotal}</text>
    <text x="40" y="49" className="completeness-ring-caption">{caption}</text>
  </svg>;
}

export default CompletenessRing;
