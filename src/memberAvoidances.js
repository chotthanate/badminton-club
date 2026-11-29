// A preference on either side warns for the entire court, across both teams.
export function avoidedPairs(memberIds = [], members = []) {
  const selected = new Set(memberIds);
  const byId = new Map(members.map((m) => [m.id, m]));
  const pairs = new Map();
  for (const id of selected) {
    const member = byId.get(id);
    for (const otherId of member?.avoided_member_ids || []) {
      if (id === otherId || !selected.has(otherId)) continue;
      const key = [id, otherId].sort().join(":");
      const name = (m) => m?.nickname || m?.display_name || "ผู้เล่นเดิม";
      pairs.set(key, `${name(member)} ↔ ${name(byId.get(otherId))}`);
    }
  }
  return [...pairs.values()];
}
