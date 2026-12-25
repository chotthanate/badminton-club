export function selectWorkingSession(sessions, selectedId, today) {
  if (selectedId) return sessions.find((session) => session.id === selectedId);
  return sessions.find((session) => session.date === today && session.status === "open")
    || sessions.find((session) => session.date > today && session.status === "open")
    || sessions.at(-1);
}

export function pendingBillingSessions(sessions, today) {
  return sessions.filter((session) => session.date <= today
    && !["finalized", "cancelled"].includes(session.status));
}
