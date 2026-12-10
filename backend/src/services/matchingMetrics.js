export function evaluateRanking(rows) {
  const eligible = rows.filter((row) => Number.isInteger(row.expectedRank) && row.expectedRank > 0);
  if (!eligible.length) return { top1: 0, top3: 0, averageRank: null };
  return {
    top1: eligible.filter((row) => row.expectedRank === 1).length / eligible.length,
    top3: eligible.filter((row) => row.expectedRank <= 3).length / eligible.length,
    averageRank: eligible.reduce((sum, row) => sum + row.expectedRank, 0) / eligible.length,
  };
}
