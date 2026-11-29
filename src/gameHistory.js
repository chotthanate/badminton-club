export function gameHistory(dashboard, memberId = "") {
  const playersByMatch = new Map();
  for (const player of dashboard.queueMatchPlayers || []) {
    const list = playersByMatch.get(player.match_id) || [];
    list.push(player); playersByMatch.set(player.match_id, list);
  }
  return (dashboard.queueMatches || []).filter((match) => match.status === "completed")
    .map((match) => ({ ...match, players: (playersByMatch.get(match.id) || []).slice().sort((a, b) => String(a.team).localeCompare(String(b.team)) || a.position - b.position) }))
    .filter((match) => !memberId || match.players.some((p) => p.member_id === memberId))
    .sort((a, b) => String(b.ended_at || b.created_at || "").localeCompare(String(a.ended_at || a.created_at || "")) || b.sequence - a.sequence);
}
