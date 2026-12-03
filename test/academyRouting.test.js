import test from "node:test";
import assert from "node:assert/strict";
import { academyRoute } from "../supabase/functions/_shared/academyRouting.js";
const config={clubGroupId:"club",academyGroupIds:["academy"]};
const message=(text,groupId)=>({type:"message",message:{type:"text",text},source:groupId?{type:"group",groupId}:{type:"user"}});
test("club commands and mixed-up settings never enter Academy",()=>{
 for(const groupId of ["club","stranger"]) for(const text of ["ลงชื่อ","เปิดลงชื่อ","ชำระเงิน","คิว","ลงชื่อเรียน"]) assert.equal(academyRoute(message(text,groupId),config),false);
 assert.equal(academyRoute(message("ลงชื่อเรียน","club"),{...config,academyGroupIds:["club"]}),false);
});
test("Academy group aliases route explicitly while conversation is ignored",()=>{
 for(const text of ["ลงชื่อ","เปิดลงชื่อ","ชำระเงิน","ลงชื่อเรียน","รายชื่อเรียนวันนี้"]) assert.equal(academyRoute(message(text,"academy"),config),true);
 assert.equal(academyRoute(message("คุยกันปกติ","academy"),config),false);
 assert.equal(academyRoute(message("ลงชื่อ","academy"),{clubGroupId:"club"}),false);
});
test("private generic commands retain legacy behavior and explicit learning commands route to Academy",()=>{
 for(const text of ["ลงชื่อ","ชำระเงิน","คิว","ยกเลิก"]) assert.equal(academyRoute(message(text),config),false);
 for(const text of ["ลงชื่อเรียน","ชำระค่าเรียน","ดูคลาส"]) assert.equal(academyRoute(message(text),config),true);
 assert.equal(academyRoute({...message("ลงชื่อเรียน","academy"),type:"postback"},config),false);
});
test("private service menu keeps legacy signup and Class entry separate",async()=>{
 const {serviceMenu}=await import('../supabase/functions/_shared/academyRouting.js');
 const menu=serviceMenu('123-Test');const buttons=menu.contents.footer.contents;
 assert.equal(buttons[0].action.uri,'https://liff.line.me/123-Test?latest=1');
 assert.equal(buttons[1].action.uri,'https://liff.line.me/123-Test?app=academy');
 assert.equal(serviceMenu(''),null);
});
