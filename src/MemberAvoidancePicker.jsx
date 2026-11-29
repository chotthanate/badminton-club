import React, { useState } from "react";
import { normalizeMemberSearch } from "./memberSearch.js";

export default function MemberAvoidancePicker({ members = [], memberId, value = [], onChange }) {
  const [query, setQuery] = useState("");
  const options = members.filter((m) => m.id !== memberId && m.active !== false && m.role === "member")
    .filter((m) => normalizeMemberSearch(`${m.nickname || ""} ${m.display_name || ""}`).includes(normalizeMemberSearch(query)));
  return <details className="member-avoidances"><summary>คนที่ไม่อยากเล่นด้วย ({value.length})</summary>
    <input aria-label="ค้นหาคนที่ไม่อยากเล่นด้วย" type="search" placeholder="ค้นหาชื่อ" value={query} onChange={(e) => setQuery(e.target.value)} />
    <div>{options.map((m) => <label key={m.id}><input type="checkbox" checked={value.includes(m.id)} onChange={(e) => onChange(e.target.checked ? [...value, m.id] : value.filter((id) => id !== m.id))} />{m.nickname || m.display_name}</label>)}</div>
  </details>;
}
