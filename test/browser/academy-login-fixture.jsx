// Local visual fixture. No real login or external messages are submitted.
import React from "react";
import { createRoot } from "react-dom/client";
import { Login } from "../../academy/src/AppV2.jsx";
import AccountSettings from "../../academy/src/AccountSettings.jsx";
import StudentRegistration from "../../academy/src/StudentRegistration.jsx";
import "../../academy/src/styles.css";
const params=new URLSearchParams(window.location.search);
createRoot(document.getElementById("root")).render(params.get("account")==="1" ? <AccountSettings user={{username:"line_fixture"}} repository={{saveAccount:async({username})=>({username,needsSignIn:false})}} onSaved={async()=>{}} notify={()=>{}}/> : params.get("onboarding")==="1" ? <StudentRegistration user={{id:"fixture",displayName:"ผู้เรียนทดสอบ",username:"line_fixture",registrationComplete:false}} repository={{saveRegistration:async()=>{}}} onSaved={()=>{document.getElementById("root").textContent="บันทึกแบบจำลองสำเร็จ ไม่ส่งข้อมูลจริง";}}/> : <Login onLogin={() => {}} />);
