import {topicCatalog} from "./lessonLibrary.js";
import { demo, demoBuild, classHome } from "./demoMode.js";
import { classHistory, pendingBillingSessions, selectWorkingSession } from "./sessionWork.js";
import { buildSessionSchedule, todayIso } from "./sessionSchedule.js";
import {ROLE_LABELS} from "./AdminSettings.jsx";
import AccountSettings from "./AccountSettings.jsx";
import {skillLabel} from "../../src/skillLevels.js";
import StudentPaymentPage from "./StudentPaymentPage.jsx";
import PaymentReviews from "./PaymentReviews.jsx";
import StudentRegistration from "./StudentRegistration.jsx";
import StudentOverview from "./StudentOverview.jsx";
import HomeworkPage from "./HomeworkPage.jsx";
import FundPage from "./FundPage.jsx";
import {studentRecords} from "./studentMetrics.js";
import { resolveAcademyEntry } from "./lineEntry.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, CalendarDays, Check, ChevronDown, ChevronUp, CreditCard, GraduationCap, ChevronRight, LogOut, Minus, PackagePlus, Plus, Save, Settings, Star, UserRound, Users, Wallet, X } from "lucide-react";
import { createAcademyRepository } from "./academyRepository.js";
import { teacherWaterCost, buildBillingPreview, formatBaht, validateScore } from "./billing.js";
import { createDemoRepository } from "./demoRepository.js";
import { academySupabase, isAcademySupabaseConfigured, linkCurrentLineAccount, resumeLinkedLineAccount, signOutAcademy, signInWithLine, signInWithUsername } from "./supabase.js";

const entryParams = resolveAcademyEntry(window.location.search,window.location.hash,()=>window.sessionStorage);
const DEFAULT_VENUE = "สนามแบดมินตันเขาน้อย (สนามใหม่)";
const isDemo = demo.enabled;
const repository = isDemo ? createDemoRepository() : createAcademyRepository();
const NAV = {
  admin: [["dashboard", "คลาส", CalendarDays], ["players", "เช็กชื่อ", Users], ["library", "เนื้อหา", BookOpen], ["students", "นักเรียน", GraduationCap], ["finance", "การเงิน", Wallet]],
  teacher: [["dashboard", "คลาส", CalendarDays], ["library", "เนื้อหา", BookOpen], ["players", "เช็กชื่อ", Users], ["students", "นักเรียน", GraduationCap]],
  student: [["classes", "คลาส", CalendarDays], ["payments", "ชำระเงิน", CreditCard], ["profile", "โปรไฟล์", UserRound]],
};

function useAcademyData(user) {
  const [data, setData] = useState({ sessions: [], profiles: [], products: [], invoices: [], paymentOptions: [], venues: [], feedback: [] });
  const [state, setState] = useState({ loading: true, errors: {} });
  const revision = useRef(0);
  const reload = async () => {
    const currentRevision = ++revision.current;
    const requests = {
      sessions: repository.listSessions(),
      library: user.role==="student" ? Promise.resolve([]) : repository.listLibrary(),
      profiles: repository.listProfiles(),
      products: repository.listProducts(),
      invoices: user.role === "student" ? repository.listInvoices(user.id) : Promise.resolve([]),
      paymentOptions: user.role === "teacher" ? Promise.resolve([]) : repository.listPaymentOptions(),
      venues: repository.listVenues(),
      feedback: repository.listFeedback(),
    };
    const results = await Promise.allSettled(Object.values(requests));
    const fresh = {};
    const errors = {};
    Object.keys(requests).forEach((key, index) => {
      const result = results[index];
      if (result.status === "fulfilled") fresh[key] = result.value;
      else errors[key] = result.reason?.message || "โหลดข้อมูลไม่สำเร็จ";
    });
    if (revision.current === currentRevision) {
      setData((previous) => ({ ...previous, ...fresh }));
      setState({ loading: false, errors });
    }
    return Object.keys(errors).length === 0;
  };
  useEffect(() => {
    void reload();
    return () => { revision.current += 1; };
  }, [user.id]);
  return { ...data, ...state, reload };
}

export default function AppV2() {
  const [user, setUser] = useState(null);
  const [starting,setStarting]=useState(true);
  const [viewRole,setViewRole]=useState(entryParams.get("view")==="payments"||entryParams.has("session")?"student":null);
  const [tab, setTab] = useState(entryParams.get("view") === "payments" ? "payments" : entryParams.has("session") ? "classes" : "");
  const [notice, setNotice] = useState("");
  const [loginNotice,setLoginNotice]=useState("");
  useEffect(() => {
    document.title="Badminton Class";
    (async()=>{try{let current=isDemo?await repository.getCurrentUser(demo.role):await repository.getCurrentUser().catch(()=>null);
      if(!current && !isDemo && entryParams.get("app")==="academy" && await resumeLinkedLineAccount().catch(()=>false)){
        current=await repository.getCurrentUser();
      }
      setUser(current);
      if(current&&!isDemo&&sessionStorage.getItem("academy:line:link")==="1"){try{const result=await linkCurrentLineAccount();if(!result.redirecting)setUser(await repository.getCurrentUser());}catch(caught){setNotice(caught.message);}}
    }catch{setUser(null);}finally{setStarting(false);}})();
  }, []);
  if(starting)return <main className="loading-card">กำลังโหลดบัญชี…</main>;
  if (!user) return <Login notice={loginNotice} onLogin={(account)=>{setLoginNotice("");setUser(account);}}/>;
  const roles=user.roles || [user.role];
  const currentRole=roles.includes(viewRole)?viewRole:user.role;
  const activeUser={...user,role:currentRole};
  const needsRegistration = !isDemo && currentRole === "student" && !user.registrationComplete;
  const registration = needsRegistration && (
    <StudentRegistration user={user} repository={repository} onSaved={async () => setUser(await repository.getCurrentUser())}/>
  );
  if (needsRegistration && roles.length === 1) return registration;
  const nav = NAV[currentRole] || NAV.student;
  const activeTab = tab === "classes" ? "classes" : tab === "settings" ? "settings" : currentRole === "admin" && ["payments", "fund"].includes(tab) ? tab : nav.some(([key]) => key === tab) ? tab : nav[0][0];
  const notify = (message) => { setNotice(message); window.setTimeout(() => setNotice(""), 3200); };
  const returnToLogin=async(message)=>{
    setLoginNotice(message);
    await academySupabase.auth.signOut({scope:"local"}).catch(()=>{});
    setUser(null);
  };
  const onAccountSaved=async(result)=>{
    if(result?.needsSignIn){
      await returnToLogin("บันทึกรหัสผ่านแล้ว กรุณาเข้าสู่ระบบด้วย LINE หรือรหัสผ่านใหม่");
    }else if(result){
      setUser((previous)=>({...previous,username:result.username}));
    }else if(!isDemo){
      setUser(await repository.getCurrentUser());
    }
  };
  const switchRole = async (role) => {
    if (isDemo) { if(role==="student" && user.role==="teacher")setViewRole("student"); else {setViewRole(null); setUser(await repository.getCurrentUser(role));} }
    else if (roles.includes(role)) setViewRole(role);
    else return;
    setTab(NAV[role][0][0]);
  };
  const availableRoles = isDemo ? Object.keys(NAV) : roles;
  const linkLine = async () => {
    try {
      const result = await linkCurrentLineAccount();
      if (!result.redirecting) setUser(await repository.getCurrentUser());
    } catch (caught) {
      notify(caught.message);
    }
  };
  const leaveDemo = () => {
    if (window.confirm("ออกจากโหมดทดลอง? ข้อมูลที่ลองทำในหน้านี้จะถูกล้าง")) {
      window.location.replace(classHome(window.location.pathname));
    }
  };
  return <div className="academy-shell">
    <header className={isDemo ? "topbar demo-topbar" : "topbar"}>
      <div><span className="eyebrow">HEADSHOT</span><h1>Badminton Class</h1></div>
      <div className="top-actions">
        <span className="user-chip">{user.displayName}</span>
        {availableRoles.length > 1 && (
          <label className="class-role-picker">
            <span>{isDemo ? "บทบาททดลอง" : "ใช้งานในฐานะ"}</span>
            <select value={currentRole} onChange={(event) => void switchRole(event.target.value)}>
              {availableRoles.map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
            </select>
            <ChevronDown aria-hidden="true"/>
          </label>
        )}
        {!needsRegistration && <button className="icon-button" aria-label="ตั้งค่า" onClick={() => setTab("settings")}><Settings/></button>}
        {!isDemo && !user.lineConnected && <button className="small" onClick={linkLine}>เชื่อม LINE</button>}
        {!isDemo && <button className="icon-button" aria-label="ออกจากระบบ" onClick={() => signOutAcademy().then(() => setUser(null)).catch((error)=>notify(error.message))}><LogOut/></button>}
      </div>
      {isDemo && <div className="demo-banner">
        <strong>โหมดทดลอง</strong><span>รีเฟรชแล้วเริ่มใหม่</span>
        {!demoBuild && <button type="button" onClick={leaveDemo}>ออกจากโหมดทดลอง</button>}
      </div>}
    </header>
    {needsRegistration ? registration : <>
      <main><AcademyPage key={`${user.id}:${currentRole}`} tab={activeTab} onTab={setTab} user={activeUser} notify={notify} onAccountSaved={onAccountSaved} onSessionExpired={()=>returnToLogin("เซสชันหมดอายุ กรุณาเข้าสู่ระบบแล้วเปิดคลาสอีกครั้ง")}/></main>
      <nav className="bottom-nav detailed-nav" style={{gridTemplateColumns:`repeat(${nav.length}, minmax(0,1fr))`}}>{nav.map(([key, label, Icon]) => <button key={key} className={activeTab === key || (key==="dashboard" && activeTab==="classes") || (key === "finance" && ["payments", "fund"].includes(activeTab)) ? "active" : ""} onClick={() => setTab(key)}><Icon/><span>{label}</span></button>)}</nav>
    </>}
    {notice && <div className="toast"><Check/> {notice}</div>}
  </div>;
}

function AcademyPage({ tab, user, notify, onAccountSaved, onSessionExpired, onTab }) {
  const data = useAcademyData(user);
  const [selectedId, setSelectedId] = useState(() => user.role === "student" ? entryParams.get("session") || "" : "");
  const sessions = user.role === "teacher"
    ? data.sessions.filter((item) => assignedTeacher(item, user.id))
    : user.role === "student" ? data.sessions.filter(item=>item.status!=="draft") : data.sessions;
  const session = selectWorkingSession(sessions, selectedId, todayIso());
  useEffect(() => {
    if (!selectedId && session) setSelectedId(session.id);
  }, [session?.id, selectedId]);
  const openSession = (id, nextTab) => {
    setSelectedId(id);
    onTab(nextTab);
  };
  if(tab === "settings")return <AccountSettings user={user} repository={repository} onSaved={onAccountSaved} notify={notify}/>;
  if (data.loading) return <section className="loading-card">กำลังโหลดข้อมูล Badminton Class…</section>;
  const needed = {
    library:["sessions","library"], dashboard: ["sessions"], players: ["sessions"], classes: ["sessions"],
    finance: ["sessions", "profiles", "products"], payments: ["paymentOptions"],
    students: ["profiles"], profile: ["sessions", "feedback"],
  };
  const failure = needed[tab]?.find((key) => data.errors[key]);
  const feedback = data.feedback.map((item) => ({
    ...item, authorName: data.profiles.find((profile) => profile.id === item.created_by)?.displayName,
  }));
  const catalog=topicCatalog(data.library || [],sessions);
  const props = { ...data, catalog, feedback, sessions, user, notify, session, selectedId, setSelectedId, openSession };
  let content;
  if (failure) content = <section className="empty-state"><h2>โหลดข้อมูลหน้านี้ไม่สำเร็จ</h2><p>{data.errors[failure]}</p><button onClick={data.reload}>ลองอีกครั้ง</button></section>;
  else if (tab === "fund") content = <FundPage repository={repository} notify={notify}/>;
  else if (tab==="library" && user.role!=="student") content=<Library {...props}/>;
  else if (tab === "dashboard") content = <ClassList {...props} onSessionExpired={onSessionExpired}/>;
  else if (tab === "players") content = <TodayPlayers {...props}/>;
  else if (tab === "classes") content = <Classes {...props}/>;
  else if (tab === "payments") content = <Payments {...props}/>;
  else if (tab === "finance") content = <Expenses {...props}/>;
  else if (tab === "students") content = <Students {...props}/>;
  else content = <StudentProfile {...props}/>;
  if (!failure && Object.keys(data.errors).length) {
    content = <><button type="button" onClick={data.reload}>ข้อมูลบางส่วนโหลดไม่ครบ · ลองอีกครั้ง</button>{content}</>;
  }
  if (user.role !== "admin" || !["finance", "payments", "fund"].includes(tab)) return content;
  return <><nav className="finance-tabs" aria-label="การเงิน">
    {[["finance", "ค่าใช้จ่าย"], ["payments", "รับเงิน"], ["fund", "กองกลาง"]].map(([key, label]) =>
      <button type="button" key={key} aria-current={tab === key ? "page" : undefined} onClick={() => onTab(key)}>{label}</button>)}
  </nav>{content}</>;
}

export function Login({ onLogin, notice }) {
  const [value, setValue] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event) => { event.preventDefault(); setBusy(true); setError(""); try { await signInWithUsername(value.username, value.password); onLogin(await repository.getCurrentUser()); } catch (caught) { setError(caught.message); } finally { setBusy(false); } };
  const loginLine = async () => {
    if (busy) return;
    setBusy(true); setError("");
    try { const result = await signInWithLine(); if (!result.redirecting) onLogin(await repository.getCurrentUser()); }
    catch (caught) { setError(caught.message); }
    finally { setBusy(false); }
  };
  useEffect(() => { if (sessionStorage.getItem("academy:line:signin") === "1") void loginLine(); }, []);
  return <main className="login-page"><section className="login-card"><GraduationCap/><p className="eyebrow">HEADSHOT</p><h1>Badminton Class</h1>{notice&&<p role="status">{notice}</p>}<button type="button" className="primary academy-line-login" disabled={busy} onClick={loginLine}>{busy ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบด้วย LINE"}</button>{error && <p className="error-text" role="alert">{error}</p>}<details className="login-alternative"><summary>Login ด้วย ID / Password</summary><form onSubmit={submit}><label>Username<input autoComplete="username" value={value.username} onChange={(event) => setValue({ ...value, username: event.target.value })} required/></label><label>Password<input autoComplete="current-password" type="password" value={value.password} onChange={(event) => setValue({ ...value, password: event.target.value })} required/></label><button className="primary" disabled={busy}>เข้าสู่ระบบบัญชีเดิม</button></form><small>หากมีบัญชีเดิม ให้เข้าบัญชีเดิมแล้วกดเชื่อม LINE เพื่อเก็บประวัติไว้ในบัญชีเดียวกัน</small></details><a className="demo-entry" href={classHome(window.location.pathname)+"?demo=1"}>เข้าโหมดทดลอง</a></section></main>;
}

const classStatus = {draft:"ยังไม่เปิดลงชื่อ", open:"เปิดลงชื่อแล้ว", in_progress:"กำลังเรียน", awaiting_summary:"รอสรุปยอด", finalized:"สรุปยอดแล้ว", cancelled:"ยกเลิกแล้ว"};

function classStatusLabel(item) {
  if (item.status === "open" && item.date < todayIso()) return "รอสรุปยอด";
  return classStatus[item.status];
}

function ClassList({catalog,sessions, openSession, user, venues, profiles, reload, notify, onSessionExpired}) {
  const [showCreate, setShowCreate] = useState(false);
  const {first,current,history,future} = classHistory(sessions,todayIso());
  const card = (item) => {
    const count = item.registrations.filter(row => row.status === "registered").length;
    return <button type="button" key={item.id} className={item===first?"class-record featured":"class-record"}
      onClick={()=>openSession(item.id,"classes")}>
      <span className="record-info">
        {item===first && <strong className="record-label">{current?"คลาสปัจจุบัน":"คลาสล่าสุด"}</strong>}
        <strong>{formatDate(item.date)} · {item.startTime}–{item.endTime}</strong>
        <span>{item.venue}</span>
        <small>{classStatusLabel(item)} · {count} คน · {item.lessons?.length || 0} หัวข้อ</small>
      </span><ChevronRight size={19}/>
    </button>;
  };
  return <section className="page class-list">
    <div className="lesson-toolbar"><h2>คลาส</h2>{user.role==="admin" && <button className="primary small" onClick={()=>setShowCreate(true)}><Plus/> สร้างคลาส</button>}</div>
    {first ? card(first) : <div className="empty-state">ยังไม่มีคลาส</div>}
    {future.length>0 && <><h3>คลาสถัดไป</h3>{future.map(card)}</>}
    {history.length>0 && <><h3>ประวัติคลาส</h3>{history.map(card)}</>}
    {showCreate && <CreateSessionModal reload={reload} catalog={catalog} onSessionExpired={onSessionExpired} venues={venues} teachers={profiles.filter((profile) => (profile.roles||[profile.role]).includes("teacher"))} onClose={() => setShowCreate(false)} onCreateVenue={async (name) => { const created = await repository.createVenue({ name }); await reload(); return created; }} onCreated={async (value) => { const created = await repository.createSession(value); setShowCreate(false); await reload(); openSession(created.id,"classes"); notify(created.teacherAssignmentFailed ? "สร้างคลาสแล้ว แต่บันทึกผู้สอนไม่สำเร็จ" : created.status==="draft"?"สร้างคลาสแล้ว ยังไม่เปิดลงชื่อ":"สร้างคลาสและเปิดลงชื่อแล้ว"); }}/>}
  </section>;
}

function assignedTeacher(session, userId) {
  return session.teachers?.some((teacher) => teacher.id === userId) || session.teacherIds?.includes(userId);
}

function TodayPlayers({ sessions, session, selectedId, setSelectedId, profiles, products, reload, notify }) {
  const [busy, setBusy] = useState(false);
  const locked = ["finalized", "cancelled", "draft"].includes(session?.status);
  const students = profiles.filter((profile) => (profile.roles||[profile.role]).includes("student"));
  async function mutate(action, message) {
    if (busy || locked) return;
    setBusy(true);
    try {
      await action();
      const refreshed = await reload();
      notify(refreshed ? message : "บันทึกแล้ว แต่โหลดข้อมูลล่าสุดไม่ครบ");
    } catch (error) { window.alert(error.message); }
    finally { setBusy(false); }
  }
  if (!session) return <section className="page"><SessionContext sessions={sessions} value={selectedId} onChange={setSelectedId}/><div className="empty-state">ไม่พบคลาสที่เลือก</div></section>;
  const active = session.registrations.filter((entry) => entry.status === "registered");
  return <section className="page compact-page checkin-page">
    <div className="checkin-session"><SessionContext sessions={sessions} value={session.id} onChange={setSelectedId}/></div>
    <div className="today-layout">
      <Card title={`มาแล้ว ${active.filter((entry) => entry.attendance === "present").length}/${active.length} คน`}>
        <div className="checkin-list">{active.map((entry) => {
          const present = entry.attendance === "present";
          return <div className="attendance-line" key={entry.studentId}>
            <label className={`checkin-row ${present ? "is-present" : ""}`}>
              <input type="checkbox" checked={entry.attendance === "present"} disabled={locked || busy}
                onChange={(event) => {
                  const checked = event.target.checked;
                  mutate(() => repository.setAttendance(session.id, entry.studentId, checked ? "present" : "absent"),
                    checked ? `เช็กชื่อ ${entry.name} แล้ว` : `ยกเลิกเช็กชื่อ ${entry.name} แล้ว`);
                }}/>
              <strong>{entry.name}{entry.participationRole==="teacher"?" · ผู้สอน":entry.tuitionWaived?" · ยกเว้นค่าเรียน":""}</strong>
              <small>{present ? entry.participationRole==="teacher" ? "มาสอน" : entry.source === "walk_in" ? "หน้างาน" : "มาเรียน" : locked ? "ขาด" : "ยังไม่เช็ก"}</small>
            </label>
          </div>;
        })}</div>
        {!locked && <fieldset disabled={busy} className="walkin-field"><WalkIn key={session.id} students={students} session={session} onAdd={(student) => mutate(() => repository.addWalkIn(session.id, student), `เพิ่ม ${student.displayName} แล้ว`)}/></fieldset>}
        {busy && <small role="status">กำลังบันทึก…</small>}
      </Card>
      {!locked && <Purchases key={session.id} busy={busy} session={session} products={products} onAdd={(purchase) => mutate(() => repository.addPurchase(session.id, purchase), "เพิ่มน้ำ/ขนมแล้ว")}/>}
    </div>
  </section>;
}

function Classes({ openSession, profiles, catalog, sessions, session, selectedId, setSelectedId, feedback, user, reload, notify }) {
  const [pick,setPick]=useState(false);

  const [showHomework,setShowHomework] = useState(false);
  const isStaff = user.role === "admin" || (user.role === "teacher" && session && assignedTeacher(session, user.id));
  const mutate = async (action, message) => { try { await action(); const refreshed = await reload(); notify(refreshed ? message : "บันทึกแล้ว แต่โหลดข้อมูลล่าสุดไม่ครบ"); return refreshed; } catch (error) { window.alert(error.message); } };
  if (showHomework && isStaff && session) return <>
    <button className="class-back" onClick={()=>setShowHomework(false)}>← กลับหน้าคลาส · {formatDate(session.date)}</button>
    <HomeworkPage session={session} profiles={profiles} feedback={feedback} user={user} repository={repository} reload={reload} notify={notify} Modal={Modal}/>
  </>;
  async function copySignup() {
    const liff = import.meta.env.VITE_ACADEMY_LINE_LIFF_ID;
    const url = new URL(liff && !isDemo ? "https://liff.line.me/" + liff : window.location.origin + window.location.pathname);
    url.searchParams.set("app", "academy");
    url.searchParams.set("session", session.id);
    try { await navigator.clipboard.writeText(url.href); notify("คัดลอกลิงก์ลงชื่อแล้ว"); }
    catch { window.prompt("คัดลอกลิงก์ลงชื่อ", url.href); }
  }
  const teacherNames=isStaff && session ? profiles.filter(t=>assignedTeacher(session,t.id)).map(t=>t.displayName).join(" · ") : "";
  const action = <SessionContext sessions={sessions} value={session?.id || selectedId} onChange={setSelectedId}/>;
  return <section className="page compact-page">
    {user.role!=="student" && <button className="class-back" onClick={()=>openSession(session?.id || "","dashboard")}>← กลับรายการคลาส</button>}
    {action}
    {teacherNames && <small className="muted">ผู้สอน · {teacherNames}</small>}
    {pick && session && <ImportTopics session={session} catalog={catalog} close={()=>setPick(false)} reload={reload} notify={notify}/>}{session ? <>{user.role==="admin" && session.status==="draft" && <button className="primary" onClick={()=>{if(window.confirm("เปิดลงชื่อคลาส "+formatDate(session.date)+" ใช่ไหม?")) void mutate(()=>repository.openSession(session.id),"เปิดลงชื่อแล้ว");}}>เปิดลงชื่อ</button>}{!isDemo && user.role === "admin" && session.status === "open" && session.date >= todayIso() && <button onClick={copySignup}>คัดลอกลิงก์ลงชื่อ</button>}{(user.role==="student" || (session.status==="open" && user.roles?.includes("teacher") && user.roles.includes("student") && (isDemo || user.registrationComplete))) && <StudentSignup session={session} user={user} onDone={reload}/>}<div className="lesson-toolbar topic-actions"><div><strong>เนื้อหาในคลาสนี้</strong><span>{session.lessons?.length || 0} หัวข้อ</span></div>{isStaff && <button className="secondary small" onClick={()=>setShowHomework(true)}>การบ้าน</button>}{isStaff && !["finalized","cancelled"].includes(session.status) && <button className="primary small" onClick={() => setPick(true)}><Plus/> เพิ่มหัวข้อเรียน</button>}</div><div className="lesson-grid">{(session.lessons || []).map((lesson) => <LessonCard key={lesson.id} lesson={lesson} students={session.registrations.filter((entry) => entry.participationRole!=="teacher" && entry.status === "registered" && entry.attendance === "present")} editable={isStaff} onSave={(kpis) => mutate(() => repository.saveLessonScores(session.id, lesson.id, kpis), "บันทึกคะแนนแล้ว")}/>)}{!session.lessons?.length && <div className="empty-state lesson-empty">ยังไม่มีหัวข้อเรียนในคลาสนี้</div>}</div></> : <div className="empty-state">ยังไม่มีคลาส</div>}</section>;
}

function LessonCard({ lesson, students, editable, onSave }) {
  const [open, setOpen] = useState(false);
  const [kpis, setKpis] = useState(() => structuredClone(lesson.kpis || []));
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  async function saveScores() {
    setSaving(true);
    try {
      if (await onSave(kpis)) setDirty(false);
    } finally { setSaving(false); }
  }
  useEffect(() => { if (!dirty) setKpis(structuredClone(lesson.kpis || [])); }, [lesson, dirty]);
  const valid = kpis.every((kpi) => Object.values(kpi.scores || {}).every((score) => score === "" || validateScore(score, kpi.maximum)));
  return <article className={`lesson-card ${open ? "open" : ""}`}><button className="lesson-card-head" aria-expanded={open} onClick={() => setOpen(!open)}><div><h2>{lesson.title}</h2><p>{lesson.kpis?.map((kpi) => kpi.maximum).join(" / ")}{lesson.kpis?.length ? " คะแนนเต็ม" : "ฝึกทั่วไป"}{editable && kpis.length && students.length ? ` · กรอกแล้ว ${students.filter((student) => lesson.kpis?.length && lesson.kpis.every((kpi) => kpi.scores?.[student.studentId] != null)).length}/${students.length} คน` : ""}</p></div>{open ? <ChevronUp/> : <ChevronDown/>}</button>{open && <div className="lesson-body">{lesson.description && <p>{lesson.description}</p>}{kpis.length>0 && !students.length && <p className="muted">ยังไม่มีผู้เรียนที่เช็กชื่อมา</p>}{kpis.map((kpi, index) => <div className="lesson-kpi" key={kpi.id}><div className="lesson-kpi-title"><strong>{kpi.name}</strong><span>คะแนนเต็ม {kpi.maximum}</span></div>{students.map((student) => <label className="lesson-score" key={student.studentId}><span>{student.name}</span><input disabled={!editable || saving} type="number" min="0" max={kpi.maximum} value={kpi.scores?.[student.studentId] ?? ""} onChange={(event) => { setDirty(true); setKpis(kpis.map((item, itemIndex) => itemIndex === index ? { ...item, scores: { ...item.scores, [student.studentId]: event.target.value } } : item)); }}/><small>/ {kpi.maximum}</small></label>)}</div>)}{!kpis.length && <p className="muted">ฝึกทั่วไป · ไม่มีการสอบ</p>}{editable && kpis.length > 0 && <button className="primary save-scores" disabled={!valid || saving || !dirty} onClick={saveScores}><Save/> {saving ? "กำลังบันทึก…" : dirty ? "บันทึกคะแนน · ยังไม่บันทึก" : "บันทึกคะแนน"}</button>}</div>}</article>;
}

function Payments({ paymentOptions, user, reload, notify }) {
  return user.role === "admin" ? <AdminPayments paymentOptions={paymentOptions} reload={reload} notify={notify}/> : <StudentPaymentPage paymentOptions={paymentOptions} user={user} repository={repository} reload={reload} notify={notify} isDemo={isDemo}/>;
}

function AdminPayments({ paymentOptions, reload, notify }) {
  const [openId, setOpenId] = useState("");
  const groups = [...paymentOptions.reduce((map, invoice) => { const group = map.get(invoice.studentId) || { id: invoice.studentId, name: invoice.studentName, invoices: [] }; group.invoices.push(invoice); map.set(invoice.studentId, group); return map; }, new Map()).values()];
  const total = paymentOptions.reduce((sum, item) => sum + item.totalSatang, 0);
  const markPaid = async (invoice) => { if (!window.confirm(`ยืนยันรับเงิน ${invoice.studentName} วันที่ ${formatDate(invoice.date)} จำนวน ${formatBaht(invoice.totalSatang)} ใช่ไหม?`)) return; try { await repository.markInvoicePaid(invoice.id); await reload(); notify("บันทึกรับเงินแล้ว"); } catch (error) { window.alert(error.message); } };
  return <section className="page payment-page"><PageTitle title="ชำระเงิน" subtitle="ดูยอดค้างรวมและรับเงินแบบ Manual แยกรายวัน"/><PaymentReviews repository={repository} onDone={reload} notify={notify}/><div className="payment-overview"><Metric label="ยอดค้างรวม" value={formatBaht(total)}/><Metric label="ผู้เรียนที่มียอดค้าง" value={new Set(paymentOptions.map((item) => item.studentId)).size}/></div><div className="debtor-list">{groups.map((group) => { const isOpen = openId === group.id; const due = group.invoices.reduce((sum, item) => sum + item.totalSatang, 0); return <article className="debtor-card" key={group.id}><button className="debtor-head" onClick={() => setOpenId(isOpen ? "" : group.id)}><span><strong>{group.name}</strong><small>{group.invoices.length} รายการค้าง</small></span><b>{formatBaht(due)}</b>{isOpen ? <ChevronUp/> : <ChevronDown/>}</button>{isOpen && <div className="debtor-detail">{group.invoices.map((invoice) => <div className="manual-payment-row" key={invoice.id}><div><strong>{formatDate(invoice.date)}</strong><small>{invoice.details}</small><span className={`payment-state is-${invoice.status}`}>{statusLabel(invoice.status)}</span></div><b>{formatBaht(invoice.totalSatang)}</b><button disabled={invoice.status !== "unpaid"} onClick={() => markPaid(invoice)}>{invoice.status === "unpaid" ? "รับเงิน" : "รอตรวจ"}</button></div>)}</div>}</article>; })}{!groups.length && <div className="empty-state">ไม่มียอดค้างชำระ</div>}</div></section>;
}

function Expenses({ sessions, session, selectedId, setSelectedId, products, reload, notify }) {
  const [dirtyCostId, setDirtyCostId] = useState("");
  const today = todayIso();
  const canFinalize = pendingBillingSessions(sessions, today).some((item) => item.id === session?.id);
  const canEdit = canFinalize && session.date === today;
  return <section className="page">
    <PageTitle title="ค่าใช้จ่าย" action={sessions.length > 0 && <SessionContext sessions={sessions} value={session?.id || selectedId} onChange={setSelectedId}/>}/>
    {canEdit && <>
      <SessionCosts key={session.id} session={session} onDirty={(dirty) => setDirtyCostId(dirty ? session.id : "")} onSave={async (value) => {
        await repository.updateSessionCosts(session.id, value); const ok=await reload(); notify(ok?"บันทึกค่าใช้จ่ายแล้ว":"บันทึกแล้ว แต่โหลดข้อมูลล่าสุดไม่ครบ");
      }}/>
    </>}
    {canEdit && dirtyCostId === session.id ? <p role="status">บันทึกค่าใช้จ่ายก่อนสรุปยอด</p> : canFinalize && <BillingCard key={session.id} session={session} onFinalize={async (preview) => {
      await repository.finalizeSession(session.id, preview);
      const refreshed = await reload();
      notify(refreshed === false ? "สรุปยอดแล้ว แต่โหลดข้อมูลล่าสุดไม่สำเร็จ" : `สรุปยอดแล้ว ${preview.attendeeCount} คน`);
    }}/>}
    {!canFinalize && <div className="empty-state">{session?.status === "finalized" ? "คลาสนี้สรุปยอดและล็อกแล้ว" : "คลาสที่เลือกยังไม่มีงานสรุปยอด"}</div>}
    <ProductManager products={products} onCreate={async (value) => { await repository.saveProduct(value); await reload(); notify("เพิ่มสินค้าแล้ว"); }}/>
  </section>;
}

function Students({ profiles, sessions, paymentOptions, feedback, user, reload, notify }) {
  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const students = profiles.filter((item) => (item.roles || [item.role]).includes("student")
    && [item.displayName, item.username, item.lineName].some((name) => name?.toLowerCase().includes(search.trim().toLowerCase())));
  return <section className="page students-page"><PageTitle title="รายชื่อนักเรียน" subtitle="กดชื่อนักเรียนเพื่อดูโปรไฟล์ สถิติ คะแนน และยอดค้าง" action={user.role === "admin" && <button className="primary small" onClick={() => setShowCreate(true)}><Plus/> เพิ่มบัญชี</button>}/><input type="search" placeholder="ค้นหาชื่อหรือ Username" value={search} onChange={(event) => setSearch(event.target.value)}/><div className="student-grid">{students.map((student) => { return <button className="student-profile-card" key={student.id} onClick={() => setSelected(student)}><span className="student-avatar">{student.displayName.slice(0, 1)}</span><span><strong>{student.displayName}</strong><small>@{student.username}</small></span><span>{skillLabel(student.skillLevel || "Rookie-")} · <b>{studentRecords(sessions,student.id).reduce((sum,item)=>sum+item.hours,0).toFixed(1)}</b> ชม.</span><ChevronDown/></button>; })}</div>{selected && <StudentDetailModal student={selected} sessions={sessions} paymentOptions={paymentOptions} feedback={feedback} user={user} reload={reload} onClose={() => setSelected(null)}/>} {showCreate && <AccountModal onClose={() => setShowCreate(false)} onSave={async (value) => { await repository.createProfile(value); setShowCreate(false); await reload(); notify("สร้างบัญชีแล้ว"); }}/>}</section>;
}

function StudentDetailModal({student,sessions,paymentOptions,feedback,user,reload,onClose}) {
 return <Modal title="โปรไฟล์นักเรียน" onClose={onClose}><StudentOverview student={student} sessions={sessions} paymentOptions={paymentOptions} feedback={feedback} repository={repository} editable={user.role!=='student'} canEditPhoto={user.role==="admin"} onReload={reload}/></Modal>;
}
function StudentProfile({sessions,invoices,user,feedback,reload,paymentOptions}) {
 const [lineError,setLineError]=useState("");
 const connect=async()=>{try{const result=await linkCurrentLineAccount();if(!result?.redirecting)window.location.reload();}catch(caught){setLineError(caught.message);}};
 return <section className="page"><h1>โปรไฟล์ของฉัน</h1><StudentOverview student={user} sessions={sessions} paymentOptions={paymentOptions} feedback={feedback} repository={repository} self onReload={reload}/>{!user.lineConnected&&!isDemo&&<button className="line-connect" onClick={connect}>เชื่อม LINE</button>}{lineError&&<p className="error-text">{lineError}</p>}</section>;
}

function StudentSignup({session,user,onDone}) {
  const registration=session.registrations.find((entry)=>entry.studentId===user.id && entry.status==="registered");
  const dual=user.roles?.includes("teacher") && user.roles.includes("student");
  const [participation,setParticipation]=useState("");
  const [choosing,setChoosing]=useState(false);
  const [arrival,setArrival]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const saving=useRef(false);
  useEffect(()=>{setChoosing(false);setArrival("");setError("");},[session.id]);
  const points=(time)=>{const [hour,minute]=time.split(":").map(Number);return hour*60+minute;};
  const start=points(session.startTime);
  const finish=points(session.endTime);
  const end=finish<start?finish+1440:finish;
  const options=[];
  for(let minute=start;minute<end;minute+=15){
    options.push(String(Math.floor(minute/60)%24).padStart(2,"0")+":"+String(minute%60).padStart(2,"0"));
  }
  const closed=session.status!=="open" || (!isDemo && Date.now()>=Date.parse(session.date+"T"+session.startTime+":00+07:00"));
  const save=async(event)=>{
    event?.preventDefault();
    if(saving.current || closed || (!registration && !options.includes(arrival)))return;
    if(registration && !window.confirm(`ยืนยันยกเลิกการลงชื่อคลาสวันที่ ${formatDate(session.date)} ใช่ไหม?`))return;
    saving.current=true;setBusy(true);setError("");
    try{
      if(registration)await repository.cancelRegistration(session.id,user.id);
      else await repository.register(session.id,user,arrival,dual?participation:"student");
      setChoosing(false);
      await onDone();
    }catch(caught){setError(caught.message);}
    finally{saving.current=false;setBusy(false);}
  };
  return <div className="student-signup">
    {registration && dual && <strong>{registration.participationRole==="teacher"?"ผู้สอน":registration.tuitionWaived?"นักเรียน · ยกเว้นค่าเรียน":"นักเรียน"}</strong>}
    {registration?.arrivalTime && <span>เวลาที่มา {registration.arrivalTime} น.</span>}
    <button disabled={closed||busy} className={registration?"signup-action registered":"signup-action"} onClick={()=>{
      if(registration)void save();
      else {setParticipation("");setArrival("");setError("");setChoosing(true);}
    }}>{closed?"ปิดลงชื่อแล้ว":registration?"ยกเลิกการลงชื่อ":"ลงชื่อเรียน"}</button>
    {!choosing && error && <p className="error-text" role="alert">{error}</p>}
    {choosing && <Modal title={dual?"เลือกบทบาทและเวลา":"เลือกเวลาที่จะมาเรียน"} eyebrow={formatDate(session.date)} onClose={()=>{if(!saving.current)setChoosing(false);}}>
      <form onSubmit={save}>
        {dual && <fieldset className="role-choice" disabled={busy}><legend>มาร่วมคลาสในฐานะ</legend>
          {[["teacher","ผู้สอน","ไม่ร่วมหารค่าใช้จ่าย"],["student","นักเรียน","หารค่าสนามและค่าน้ำครู ยกเว้นค่าเรียน"]].map(([role,name,hint])=>
            <label key={role}><input type="radio" required name="participation" value={role} checked={participation===role} onChange={()=>setParticipation(role)}/><span>{name}<small>{hint}</small></span></label>)}
        </fieldset>}
        <label>เวลาที่มาเรียน<select required value={arrival} disabled={busy} onChange={(event)=>setArrival(event.target.value)}>
          <option value="">เลือกเวลา</option>
          {options.map((time)=><option key={time}>{time}</option>)}
        </select></label>
        {error && <p className="error-text" role="alert">{error}</p>}
        <button className="primary full" disabled={!arrival||busy||(dual&&!participation)}>{busy?"กำลังบันทึก…":"ยืนยันลงชื่อเรียน"}</button>
      </form>
    </Modal>}
  </div>;
}

function WalkIn({ students, session, onAdd }) {
  const available = students.filter((student) => !session.registrations.some((entry) => entry.studentId === student.id && entry.status === "registered"));
  const [id, setId] = useState(available[0]?.id || "");
  useEffect(() => { if (!available.some((item) => item.id === id)) setId(available[0]?.id || ""); }, [session.id, available.length]);
  return <div className="inline-form"><select value={id} onChange={(event) => setId(event.target.value)}><option value="">เลือกคนเพิ่มหน้างาน</option>{available.map((student) => <option value={student.id} key={student.id}>{student.displayName}</option>)}</select><button disabled={!id} onClick={() => onAdd(available.find((student) => student.id === id))}><Plus/> เพิ่มและเช็กชื่อ</button></div>;
}

function Purchases({ session, products, onAdd, busy }) {
  const present = session.registrations.filter((item) => item.participationRole!=="teacher" && item.status === "registered" && item.attendance === "present");
  const [value, setValue] = useState({ studentId: present[0]?.studentId || "", productId: products[0]?.id || "", quantity: 1 });
  useEffect(() => { if ((!value.studentId || !present.some((item) => item.studentId === value.studentId)) && value.studentId !== (present[0]?.studentId || "")) setValue((current) => ({ ...current, studentId: present[0]?.studentId || "" })); }, [session.id, present.length, session.registrations]);
  const changeQuantity = (next) => setValue({ ...value, quantity: Math.max(1, Number(next) || 1) });
  const add = () => { const product = products.find((item) => item.id === value.productId); if (product && value.studentId) onAdd({ studentId: value.studentId, productId: product.id, name: product.name, unitPriceSatang: product.priceSatang, quantity: value.quantity }); };
  return <Card title="น้ำและขนม" subtitle="เลือกชื่อ รายการ และจำนวนในแถวเดียว"><div className="purchase-one-row"><select aria-label="ผู้เรียน" value={value.studentId} onChange={(event) => setValue({ ...value, studentId: event.target.value })}><option value="">เลือกผู้เรียน</option>{present.map((item) => <option key={item.studentId} value={item.studentId}>{item.name}</option>)}</select><select aria-label="รายการ" value={value.productId} onChange={(event) => setValue({ ...value, productId: event.target.value })}>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {formatBaht(product.priceSatang)}</option>)}</select><div className="quantity-stepper"><button aria-label="ลดจำนวน" onClick={() => changeQuantity(value.quantity - 1)}><Minus/></button><input aria-label="จำนวน" type="number" min="1" value={value.quantity} onChange={(event) => changeQuantity(event.target.value)}/><button aria-label="เพิ่มจำนวน" onClick={() => changeQuantity(value.quantity + 1)}><Plus/></button></div><button className="purchase-add" disabled={busy || !value.studentId || !value.productId || !Number.isInteger(value.quantity)} onClick={add}><PackagePlus/> เพิ่ม</button></div><div className="purchase-history">{session.purchases.map((item) => <span key={item.id}>{session.registrations.find((entry) => entry.studentId === item.studentId)?.name} · {item.name} × {item.quantity} <strong>{formatBaht(item.unitPriceSatang * item.quantity)}</strong></span>)}</div></Card>;
}

function BillingCard({ session, onFinalize }) {
  const preview = useMemo(() => buildBillingPreview({ serviceFeeSatang: session.serviceFeeSatang, courtCostSatang: session.courtCostSatang, attendees: session.registrations, purchases: session.purchases, teacherWaterSatang:teacherWaterCost(session) }), [session]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submitted = useRef(false);
  async function confirmBilling() {
    if (submitted.current || !preview.attendeeCount) return;
    const amount = preview.rows.reduce((sum, row) => sum + row.totalSatang, 0);
    if (!window.confirm(`สรุปยอดวันที่ ${formatDate(session.date)} · ${session.startTime}–${session.endTime} · ${session.venue}\n${preview.attendeeCount} คน รวม ${formatBaht(amount)} และล็อกค่าใช้จ่ายใช่ไหม?`)) return;
    submitted.current = true;
    setSaving(true);
    setError("");
    try { await onFinalize(preview); }
    catch (caught) {
      submitted.current = false;
      setSaving(false);
      setError(caught.message || "สรุปยอดไม่สำเร็จ กรุณาลองอีกครั้ง");
    }
  }
  return <Card title="สรุปยอดคลาส" subtitle={`ค่าเรียน ${formatBaht(session.serviceFeeSatang)} + ค่าสนามหาร ${preview.attendeeCount} คน + น้ำ/ขนม`}><div className="billing-summary"><span>ค่าสนามรวม<strong>{formatBaht(session.courtCostSatang)}</strong></span><span>สนามต่อคน<strong>{formatBaht(preview.court.perPersonSatang)}</strong></span><span>ส่วนเกินปัดขึ้น<strong>{formatBaht(preview.court.surplusSatang)}</strong></span>{preview.teacherTotalSatang>0&&<span>ค่าน้ำครูรวม<strong>{formatBaht(preview.teacherTotalSatang)}</strong></span>}</div>{preview.rows.map((row) => <div className="invoice-preview" key={row.studentId}><strong>{row.name}</strong><span>{formatBaht(row.totalSatang)}</span><small>เรียน {formatBaht(row.serviceFeeSatang)} · สนาม {formatBaht(row.courtShareSatang)} · ส่วนตัว {formatBaht(row.productsSatang)}{row.teacherShareSatang>0&&<> · ค่าน้ำครู {formatBaht(row.teacherShareSatang)}</>}</small></div>)}{error && <p className="error-text" role="alert">{error}</p>}<button className="primary full" disabled={!preview.attendeeCount || saving} onClick={confirmBilling}>{saving ? "กำลังสรุปยอด…" : "ยืนยันและล็อกยอด"}</button></Card>;
}

function SessionCosts({ session, onSave, onDirty }) {
  const water = teacherWaterCost(session);
  const [value, setValue] = useState({ serviceFeeSatang: session.serviceFeeSatang, courtCostSatang: session.courtCostSatang, teacherWaterSatang:water });
  useEffect(() => {
    onDirty(value.serviceFeeSatang !== session.serviceFeeSatang || value.courtCostSatang !== session.courtCostSatang || value.teacherWaterSatang !== water);
  }, [value, session, water]);
  const [busy, setBusy] = useState(false);
  async function save() {
    if(Object.values(value).some(amount=>!Number.isSafeInteger(amount)||amount<0)) return window.alert("กรุณาตรวจสอบจำนวนเงิน");
    setBusy(true);
    try { await onSave(value); }
    catch (error) { window.alert(error.message); }
    finally { setBusy(false); }
  }
  return <Card title="ค่าใช้จ่ายของคลาสปัจจุบัน" subtitle="ค่าใช้จ่ายของวันก่อนหน้าถูกล็อกและแก้ย้อนหลังไม่ได้"><div className="form-grid"><label>ค่าเรียนต่อคน (บาท)<input type="number" min="0" value={value.serviceFeeSatang / 100} onChange={(event) => setValue({ ...value, serviceFeeSatang: Math.round(Number(event.target.value) * 100) })}/></label><label>ค่าสนามรวม (บาท)<input type="number" min="0" value={value.courtCostSatang / 100} onChange={(event) => setValue({ ...value, courtCostSatang: Math.round(Number(event.target.value) * 100) })}/></label>
    <label>ค่าน้ำของผู้สอน (บาท)<input type="number" min="0" step="0.01" inputMode="decimal" value={value.teacherWaterSatang/100} onChange={(event)=>setValue({...value,teacherWaterSatang:Math.round(Number(event.target.value)*100)})}/></label>
    </div><button className="secondary full" disabled={busy} onClick={save}><Save/> บันทึกค่าใช้จ่าย</button></Card>;
}

function CreateSessionModal({ reload, catalog, venues, teachers, onClose, onCreated, onCreateVenue, onSessionExpired }) {
  const [topicIds,setTopicIds]=useState([]);
  const [teacherIds,setTeacherIds]=useState([]);
  const [editor,setEditor]=useState("");
  const [newTopics,setNewTopics]=useState([]);
  const [newTeachers,setNewTeachers]=useState([]);
  const allTeachers=[...teachers,...newTeachers.filter(t=>!teachers.some(row=>row.id===t.id))];
  const allTopics=[...newTopics.filter(t=>!catalog.some(row=>row.id===t.id)),...catalog];
  const defaultVenue = venues.find((item) => item.isDefault) || venues[0];
  const [value, setValue] = useState({ date: todayIso(), venueId: defaultVenue?.id || "", venue: defaultVenue?.name || DEFAULT_VENUE, startTime: "21:00", endTime: "23:00", serviceFeeSatang: 5000, courtCostSatang: 0 });
  const [addingVenue, setAddingVenue] = useState(false);
  const [newVenue, setNewVenue] = useState("");
  const [pending,setPending]=useState(false);
  const [error,setError]=useState(null);
  const saving=useRef(false);
  const run=async(action)=>{
    if(saving.current)return;
    saving.current=true;
    setPending(true);
    setError(null);
    try{
      await action();
    }catch(caught){
      setError(caught);
    }finally{
      saving.current=false;
      setPending(false);
    }
  };
  const addVenue=()=>run(async()=>{
    if(!newVenue.trim())throw new Error("กรุณาระบุชื่อสนาม");
    const created=await onCreateVenue(newVenue.trim());
    setValue((current)=>({...current,venueId:created.id,venue:created.name}));
    setAddingVenue(false);
  });
  const submit=(event)=>{
    event.preventDefault();
    void run(async()=>{
      if(addingVenue)throw new Error("กรุณาบันทึกสนามใหม่ก่อน");
      if(!value.venueId)throw new Error("กรุณาเลือกสนาม");
      buildSessionSchedule(value);
      if(![value.serviceFeeSatang,value.courtCostSatang].every((amount)=>Number.isSafeInteger(amount)&&amount>=0))throw new Error("กรุณาระบุค่าเรียนและค่าสนามเป็นจำนวนที่ถูกต้อง");
      await onCreated({...value, teacherIds, topicIds, draft:event.nativeEvent.submitter?.value==="draft"});
    });
  };
  return <><div hidden={!!editor}><Modal title="สร้างคลาส" eyebrow="ข้อมูลคลาส" onClose={()=>{if(!saving.current)onClose();}}><form noValidate onSubmit={submit}><fieldset className="class-session-fields" disabled={pending}><div className="venue-first"><label>สนาม<select value={value.venueId} onChange={(event) => { if (event.target.value === "__new") { setAddingVenue(true); return; } const venue = venues.find((item) => item.id === event.target.value); setValue({ ...value, venueId: venue?.id || "", venue: venue?.name || DEFAULT_VENUE }); }}><option value="">เลือกสนาม</option>{venues.map((venue) => <option value={venue.id} key={venue.id}>{venue.name}</option>)}<option value="__new">+ เพิ่มสนามใหม่</option></select></label>{addingVenue && <div className="add-venue"><input value={newVenue} onChange={(event) => setNewVenue(event.target.value)} placeholder="ชื่อสนามใหม่"/><button type="button" onClick={addVenue}>บันทึกสนาม</button></div>}</div><div className="form-grid"><label>วันที่<input type="date" value={value.date} onChange={(event) => setValue({ ...value, date: event.target.value })} required/></label><label>เวลาเริ่ม<input type="time" value={value.startTime} onChange={(event) => setValue({ ...value, startTime: event.target.value })} required/></label><label>เวลาจบ<input type="time" value={value.endTime} onChange={(event) => setValue({ ...value, endTime: event.target.value })} required/></label><label>ค่าเรียนต่อคน (บาท)<input type="number" min="0" value={value.serviceFeeSatang / 100} onChange={(event) => setValue({ ...value, serviceFeeSatang: Math.round(Number(event.target.value) * 100) })}/></label><label>ค่าสนามรวม (ใส่ทีหลังได้)<input type="number" min="0" value={value.courtCostSatang / 100} onChange={(event) => setValue({ ...value, courtCostSatang: Math.round(Number(event.target.value) * 100) })}/></label></div><section className="topic-picker">
      <strong>ครูผู้สอน · {teacherIds.length} คน</strong>
      <div className="check-grid">{allTeachers.map(t=><label key={t.id}>
        <input type="checkbox" checked={teacherIds.includes(t.id)} onChange={e=>setTeacherIds(e.target.checked?[...teacherIds,t.id]:teacherIds.filter(id=>id!==t.id))}/>
        {t.displayName}
      </label>)}</div>
      <button type="button" className="secondary" onClick={()=>setEditor("teacher")}>+ เพิ่มผู้สอนใหม่</button>
    </section>
    <TopicPicker catalog={allTopics} ids={topicIds} change={setTopicIds}/>
    <button type="button" className="secondary full" onClick={()=>setEditor("topic")}>+ สร้างเนื้อหาใหม่</button></fieldset>
  {error&&<p className="error-text" role="alert">{error.message || "สร้างคลาสไม่สำเร็จ กรุณาลองอีกครั้ง"}</p>}
  {error?.code==="CLASS_SESSION_EXPIRED" ? <button className="primary full" type="button" onClick={onSessionExpired}>เข้าสู่ระบบใหม่</button>
    : <><button className="primary full" disabled={pending}><CalendarDays/> {pending?"กำลังบันทึก…":"สร้างและเปิดลงชื่อ"}</button><button className="full" value="draft" type="submit" disabled={pending}>สร้างไว้ก่อน ยังไม่เปิดลงชื่อ</button></>}
  </form></Modal></div>
    {editor==="teacher" && <AccountModal teacherOnly onClose={()=>setEditor("")} onSave={async input=>{
      const teacher=await repository.createProfile(input);
      setNewTeachers(list=>[...list,teacher]);
      setTeacherIds(ids=>[...ids,teacher.id]);
      setEditor("");await reload();
    }}/>}
    {editor==="topic" && <LessonModal library onClose={()=>setEditor("")} onSave={async input=>{
      const topic=await repository.createTopic(input);
      setNewTopics(list=>[{...topic,dates:[]},...list]);
      setTopicIds(ids=>[...ids,topic.id]);
      setEditor("");await reload();
    }}/>}
  </>;
}

function LessonModal({ onClose, onSave, library=false }) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function submit(event){
    event.preventDefault();
    if(busy)return;
    if(!value.title.trim()||(exam&&value.kpis.some(k=>!k.name.trim())))return setError("ระบุหัวข้อและตัวชี้วัดให้ครบ");
    setBusy(true);
    try{await onSave({...value,kpis:exam?value.kpis:[]});}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  const [exam,setExam]=useState(true);
  const [value, setValue] = useState({ title: "", description: "", kpis: [{ name: "", maximum: 10 }] });
  return <Modal title="เพิ่มหัวข้อเรียน" eyebrow={library?"คลังเนื้อหา":"คลาสนี้"} onClose={()=>!busy&&onClose()}><form onSubmit={submit}><label>ชื่อหัวข้อหลัก<input value={value.title} onChange={(event) => setValue({ ...value, title: event.target.value })} placeholder="เช่น ฝึกเซฟหน้าเน็ต" required/></label><label>รายละเอียดที่ต้องทำ<textarea value={value.description} onChange={(event) => setValue({ ...value, description: event.target.value })} placeholder="อธิบายขั้นตอนและเป้าหมายของหัวข้อนี้" rows="4"/></label><label>ประเภทเนื้อหา<select value={exam?"exam":"practice"} onChange={e=>setExam(e.target.value==="exam")}>
    <option value="practice">ฝึกทั่วไป · ไม่สอบ</option><option value="exam">มีตัวชี้วัด / ข้อสอบ</option>
    </select></label>{exam&&<><h3>ตัวชี้วัด / ข้อสอบ และคะแนนเต็ม</h3>{value.kpis.map((kpi, index) => <div className="kpi-create" key={index}><input value={kpi.name} onChange={(event) => setValue({ ...value, kpis: value.kpis.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item) })} placeholder="ตัวชี้วัดหรือคำถาม" required/><input type="number" min="1" value={kpi.maximum} onChange={(event) => setValue({ ...value, kpis: value.kpis.map((item, itemIndex) => itemIndex === index ? { ...item, maximum: Number(event.target.value) } : item) })} required/>{value.kpis.length > 1 && <button type="button" onClick={() => setValue({ ...value, kpis: value.kpis.filter((_, itemIndex) => itemIndex !== index) })}><X/></button>}</div>)}<button type="button" className="secondary full" onClick={() => setValue({ ...value, kpis: [...value.kpis, { name: "", maximum: 10 }] })}><Plus/> เพิ่มตัวชี้วัด / ข้อสอบ</button></>}{error&&<p role="alert">{error}</p>}<button disabled={busy} className="primary full">{library?"บันทึกในคลัง":"บันทึกในคลังและเพิ่มในคลาส"}</button></form></Modal>;
}

function AccountModal({ onClose, onSave,teacherOnly=false }) {
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  async function submit(e){
    e.preventDefault();if(pending)return;
    setPending(true);
    try{await onSave(value);}catch(err){setError(err.message);}finally{setPending(false);}
  }
  const [value, setValue] = useState({ displayName: "", username: "", password: "", role: teacherOnly?"teacher":"student" });
  return <Modal title={teacherOnly?"เพิ่มผู้สอนใหม่":"เพิ่มบัญชี"} eyebrow={teacherOnly?"บัญชีนี้จะถูกสร้างทันที แม้ยังไม่บันทึกคลาส":"นักเรียนหรือครู"} onClose={()=>!pending&&onClose()}><form onSubmit={submit}><div className="form-grid"><label>ชื่อแสดง<input value={value.displayName} onChange={(event) => setValue({ ...value, displayName: event.target.value })} required/></label>{!teacherOnly&&<label>ประเภท<select value={value.role} onChange={(event) => setValue({ ...value, role: event.target.value })}><option value="student">นักเรียน</option><option value="teacher">ครู</option></select></label>}<label>Username<input value={value.username} onChange={(event) => setValue({ ...value, username: event.target.value.toLowerCase() })} pattern="[a-zA-Z0-9._-]{3,40}" required/></label><label>รหัสผ่านเริ่มต้น<input type="password" minLength="4" value={value.password} onChange={(event) => setValue({ ...value, password: event.target.value })} required/></label></div>{error&&<p role="alert">{error}</p>}<button disabled={pending} className="primary full">สร้างบัญชี</button></form></Modal>;
}

function ProductManager({ products, onCreate }) {
  const [value, setValue] = useState({ name: "", price: 10 });
  return <Card title="รายการน้ำและขนม"><div className="product-list">{products.map((item) => <span key={item.id}>{item.name}<strong>{formatBaht(item.priceSatang)}</strong></span>)}</div><form className="inline-form" onSubmit={(event) => { event.preventDefault(); onCreate({ name: value.name, priceSatang: Math.round(Number(value.price) * 100) }); setValue({ ...value, name: "" }); }}><input value={value.name} onChange={(event) => setValue({ ...value, name: event.target.value })} placeholder="ชื่อสินค้า" required/><div className="price-add"><input type="number" min="0" value={value.price} onChange={(event) => setValue({ ...value, price: event.target.value })}/><button><Plus/> เพิ่ม</button></div></form></Card>;
}

function SessionContext({ sessions, value, onChange }) {
  const session = sessions.find((item) => item.id === value);
  if (!sessions.length) return null;
  return <div className="session-context"><label className="session-select-card"><select aria-label="เลือกวันที่เรียน" value={session?.id || ""} onChange={(event) => onChange(event.target.value)}>{!session && <option value="" disabled>เลือกคลาส</option>}{sessions.map((item) => <option key={item.id} value={item.id}>{item.date===todayIso()?"วันนี้ · ":""}{formatDate(item.date)} · {item.startTime}–{item.endTime}</option>)}</select>{session && <span>{session.venue} · {classStatusLabel(session)}</span>}</label></div>;
}
function Modal({ title, eyebrow, onClose, children }) { return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><div className="modal"><div className="modal-head"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div><button type="button" className="icon-button" aria-label="ปิด" onClick={onClose}><X/></button></div>{children}</div></div>; }
function PageTitle({ title, subtitle, action }) { return <div className="page-title"><div><h2>{title}</h2><p>{subtitle}</p></div>{action}</div>; }
function Card({ title, subtitle, children }) { return <article className="card"><header><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div></header>{children}</article>; }
function Metric({ label, value }) { return <article className="metric"><span>{label}</span><strong>{value}</strong></article>; }
function formatDate(value) { return value ? new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "2-digit" }).format(new Date(`${value}T12:00:00+07:00`)) : "ไม่ระบุวัน"; }
function statusLabel(status) { return ({ unpaid: "ยังไม่ชำระ", slip_pending: "ส่งแล้วรอตรวจ", manual_review: "ตรวจด้วยมือ", paid: "ชำระแล้ว" })[status] || status; }

function historyText(topic) {
  return topic.dates.length ? "เคยใช้ในคลาสวันที่ "+[...topic.dates].sort().reverse().map(formatDate).join(", ") : "";
}

function Library({catalog,reload,notify}) {
  const [kind,setKind]=useState("all");
  const [adding,setAdding]=useState(false);
  const [search,setSearch]=useState("");
  const list=catalog.filter(t=>(kind==="all"||(kind==="exam")===Boolean(t.kpis.length))&&t.title.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="page compact-page">
    <PageTitle title="คลังเนื้อหา" action={<button className="primary small" onClick={()=>setAdding(true)}><Plus/> สร้างหัวข้อ</button>}/>
    <div className="topic-kinds">{[["all","ทั้งหมด"],["practice","ฝึกทั่วไป"],["exam","มีข้อสอบ"]].map(([key,label])=><button key={key} aria-pressed={kind===key} onClick={()=>setKind(key)}>{label}</button>)}</div>
    <input type="search" placeholder="ค้นหาหัวข้อ" value={search} onChange={e=>setSearch(e.target.value)}/>
    {!list.length && <p>ไม่พบหัวข้อ</p>}
    {list.map(t=><details className="library-item" key={t.id}>
      <summary>{t.title} · {t.kpis.length?t.kpis.length+" ข้อ":"ฝึกทั่วไป"}<small>{historyText(t)}</small></summary>
      <p>{t.description}</p>
      <ol>{t.kpis.map((k,i)=><li key={i}>{k.name} · {k.maximum} คะแนน</li>)}</ol>
    </details>)}
    {adding && <LessonModal library onClose={()=>setAdding(false)} onSave={async value=>{
      await repository.createTopic(value);
      setAdding(false);setSearch("");setKind("all");
      notify(await reload()?"บันทึกในคลังแล้ว":"บันทึกแล้ว แต่โหลดข้อมูลล่าสุดไม่ครบ");
    }}/>}
  </section>;
}

function TopicPicker({catalog,ids,change}) {
  const [query,setQuery]=useState("");
  function toggle(topic,checked){
    if(checked && topic.dates.length && !window.confirm(topic.title+" "+historyText(topic)+" ต้องการใช้ซ้ำไหม?"))return;
    change(checked?[...ids,topic.id]:ids.filter(id=>id!==topic.id));
  }
  const list=catalog.filter(t=>t.title.toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="topic-picker">
    <strong>เลือกจากคลังเนื้อหา · {ids.length} หัวข้อ</strong>
    {catalog.length>5 && <input type="search" placeholder="ค้นหาหัวข้อ" value={query} onChange={e=>setQuery(e.target.value)}/>}
    <div>{list.map(t=><label key={t.id}>
      <input type="checkbox" checked={ids.includes(t.id)} onChange={e=>toggle(t,e.target.checked)}/>
      <span>{t.title} · {t.kpis.length?t.kpis.length+" ข้อ":"ฝึกทั่วไป"}<small>{historyText(t)}</small></span>
    </label>)}</div>
    {!list.length && <small>ไม่มีหัวข้อให้เลือก สร้างเพิ่มได้ที่เมนูเนื้อหา</small>}
  </div>;
}

function ImportTopics({session,catalog,close,reload,notify}){
  const [creating,setCreating]=useState(false);
  const [ids,change]=useState([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const used=new Set((session.lessons||[]).map(t=>t.sourceTopic||t.id));
  async function save(){
    if(busy||!ids.length)return;
    setBusy(true);
    try{
      await repository.copyTopics(session.id,ids);
      close();
      notify(await reload()?"เพิ่มหัวข้อแล้ว":"บันทึกแล้ว แต่โหลดข้อมูลล่าสุดไม่ครบ");
    }catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  if(creating)return <LessonModal onClose={()=>setCreating(false)} onSave={async input=>{
    await repository.createClassTopic(session.id,input);
    close();
    notify(await reload()?"เพิ่มในคลาสและคลังแล้ว":"บันทึกแล้ว แต่โหลดข้อมูลล่าสุดไม่ครบ");
  }}/>;
  return <Modal title="เพิ่มหัวข้อเรียน" eyebrow={formatDate(session.date)} onClose={()=>!busy&&close()}>
    <button className="secondary full" disabled={busy||ids.length>0} onClick={()=>setCreating(true)}>+ สร้างเนื้อหาใหม่</button>
    <TopicPicker catalog={catalog.filter(t=>!used.has(t.id))} ids={ids} change={change}/>
    {error&&<p role="alert">{error}</p>}
    <button className="primary full" disabled={busy||!ids.length} onClick={save}>เพิ่มในคลาส</button>
  </Modal>;
}
