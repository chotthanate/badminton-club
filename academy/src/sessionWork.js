const byStart = (a,b) => (a.date + a.startTime).localeCompare(b.date + b.startTime);

export function classHistory(sessions, today, clock = new Date().toLocaleTimeString("en-GB", {timeZone:"Asia/Bangkok",hour:"2-digit",minute:"2-digit"})) {
  const ordered = [...sessions].sort(byStart);
  const active = ordered.filter(s => !["finalized","cancelled"].includes(s.status));
  const current = active.find(s => s.date === today && s.startTime <= clock && clock < s.endTime)
    || active.find(s => s.date === today && s.startTime >= clock)
    || active.findLast(s => s.date === today)
    || active.find(s => s.date > today);
  const latest = ordered.findLast(s => s.date <= today && s.status !== "cancelled");
  const first = current || latest || ordered[0];
  const rest = ordered.filter(s => s !== first);
  return {first, current, history:rest.filter(s => s.date <= today).reverse(), future:rest.filter(s => s.date > today)};
}

export function selectWorkingSession(sessions, selectedId, today) {
  if (selectedId) return sessions.find((session) => session.id === selectedId);
  return classHistory(sessions,today).first;
}

export function pendingBillingSessions(sessions, today) {
  return sessions.filter((session) => session.date <= today
    && !["draft", "finalized", "cancelled"].includes(session.status));
}
