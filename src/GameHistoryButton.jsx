import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { gameHistory } from "./gameHistory.js";

export default function GameHistoryButton({ dashboard, memberId = "", children }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(memberId);
  const dialog = useRef(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus({ preventScroll: true });
    function keydown(e) {
      if (e.key === "Escape") { e.stopPropagation(); setOpen(false); }
      if (e.key !== "Tab") return;
      const controls = [...dialog.current.querySelectorAll("button,select")];
      if (e.shiftKey && (document.activeElement === controls[0] || document.activeElement === dialog.current)) { e.preventDefault(); controls.at(-1)?.focus({ preventScroll: true }); }
      else if (!e.shiftKey && document.activeElement === controls.at(-1)) { e.preventDefault(); controls[0]?.focus({ preventScroll: true }); }
    }
    document.addEventListener("keydown", keydown);
    return () => { document.body.style.overflow = overflow; document.removeEventListener("keydown", keydown); previous?.focus?.({ preventScroll: true }); };
  }, [open]);
  if (!dashboard) return children;
  // The queue clock ticks each second; only the open history needs aggregation.
  const members = open ? new Map((dashboard.members || []).map((m) => [m.id, m.nickname || m.display_name])) : new Map();
  const matches = open ? gameHistory(dashboard, selected) : [];
  return <>
    <button className="game-history-name" type="button" title="ดูประวัติการเล่น" onClick={() => { setSelected(memberId); setOpen(true); }}>{children}</button>
    {open ? createPortal(<div className="badminton-modal-backdrop" onClick={() => setOpen(false)}>
      <section ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="ประวัติการเล่น" className="badminton-custom-charge-modal game-history-modal" onClick={(e) => e.stopPropagation()}>
        <header><h2>ประวัติการเล่น</h2><button type="button" onClick={() => setOpen(false)}>ปิด</button></header>
        <select aria-label="ดูประวัติผู้เล่น" value={selected} onChange={(e) => setSelected(e.target.value)}><option value="">ทุกคน</option>{[...members].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
        <p>{selected ? members.get(selected) : "เกมที่จบแล้ว"} · {matches.length} รอบ</p>
        <div className="game-history-list">{matches.map((match) => <article key={match.id}>
          <strong>{(dashboard.courts || []).find((c) => c.id === match.court_id)?.court_name || "คอร์ทเดิม"} · เกม {match.sequence}</strong>
          <small>{match.ended_at ? new Date(match.ended_at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }) : ""}</small>
          {["A", "B"].map((team) => <p key={team}>ทีม {team}: {match.players.filter((p) => p.team === team).map((p, i) => <React.Fragment key={p.member_id}>{i ? " / " : ""}<button className="game-history-name" type="button" onClick={() => setSelected((current) => current === p.member_id ? "" : p.member_id)}>{p.member_id === selected ? <b>{members.get(p.member_id) || "ผู้เล่นเดิม"}</b> : members.get(p.member_id) || "ผู้เล่นเดิม"}</button></React.Fragment>)}</p>)}
        </article>)}{!matches.length ? <p>ยังไม่มีเกมที่จบแล้วในรอบนี้</p> : null}</div>
      </section>
    </div>, document.body) : null}
  </>;
}
