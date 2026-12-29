import { demoInvoices, demoProducts, demoProfiles, demoSessions, demoVenues } from "./demoData.js";

const clone = (value) => structuredClone(value);

export function createDemoRepository() {
  let sessions = clone(demoSessions);
  const library=[];
  function snapshots(ids=[]) {
    return ids.map(id=>{
      const topic=library.find(t=>t.id===id) || sessions.flatMap(s=>s.lessons||[]).find(t=>t.id===id);
      if(!topic)throw new Error("ไม่พบหัวข้อ");
      return {id:crypto.randomUUID(),sourceTopic:id,title:topic.title,description:topic.description,
        kpis:topic.kpis.map(({name,maximum})=>({id:crypto.randomUUID(),name,maximum,scores:{}}))};
    });
  }
  let profiles = clone(demoProfiles);
  let products = clone(demoProducts);
  let invoices = clone(demoInvoices);
  let venues = clone(demoVenues);
  let feedback=[]; let fund=[];

  let demoPaymentChannel={bank_name:"ธนาคารจำลอง",account_number:"0000000000",account_name:"บัญชีทดลอง ห้ามโอน",qr_image:null};
  let reviews = [];
  const photos=new Map();
  function queueReview(items) {
    const amount = items.reduce((sum,item)=>sum+item.totalSatang,0);
    reviews.push({id:crypto.randomUUID(), invoiceIds:items.map(item=>item.id),
      payer:{display_name:demoProfiles.find(p=>p.id==="student-1").displayName},
      amount_satang:amount, ocr_amount_satang:amount});
  }
  for(const item of invoices.filter(item=>item.status==="slip_pending")) queueReview([item]);
  return {
    async getPhoto(id){return photos.get(id) || null;},
    async savePhoto(id,jpeg){if(jpeg) photos.set(id,jpeg); else photos.delete(id);},
    async openSession(id){
      const session = sessions.find(item=>item.id===id && item.status==="draft");
      if(!session) throw new Error("ไม่พบคลาสที่รอเปิดลงชื่อ");
      session.status="open";
    },
    async getStudentDetails(id){return {age:25,gender:"ไม่ระบุ",full_name:"ข้อมูลตัวอย่าง"};},
    async listFeedback(){return clone(feedback);},
    async assignHomework(sessionId,text,ids,author){
      const assignment_id=crypto.randomUUID();
      feedback=[...ids.map(student_id=>({id:crypto.randomUUID(),assignment_id,session_id:sessionId,
        student_id,improvements:text,created_by:author,homework_completed:false})),...feedback];
    },
    async completeHomework(id,done){const row=feedback.find((r)=>r.id===id);if(row)row.homework_completed=done;},
    async updateStudentSkill(id,skill){const row=profiles.find((p)=>p.id===id);if(row)row.skillLevel=skill;},
    async listFundEntries(){return clone(fund);},
    async recordFundMovement(kind,amount,description){fund.unshift({id:crypto.randomUUID(),kind,amount_satang:kind==='withdrawal'?-amount:amount,description,created_at:new Date().toISOString()});},
    async listPaymentReviews(){return clone(reviews);},
    async reviewPayment(id,approved){
      const review = reviews.find(row=>row.id===id);
      if(!review) throw new Error("ตรวจรายการนี้แล้ว");
      invoices = invoices.map(item=>review.invoiceIds.includes(item.id)
        ? {...item,status:approved?"paid":"unpaid",paidAt:approved?new Date().toISOString():null} : item);
      reviews = reviews.filter(row=>row.id!==id);
    },
    mode: "demo",
    async getCurrentUser(role = "admin") {
      return clone(profiles.find((profile) => profile.role === role) || profiles[0]);
    },
    async listProfiles() { return clone(profiles); },
    async listLibrary(){return clone(library);},
    async createTopic(value){const topic={...clone(value),id:crypto.randomUUID()};library.unshift(topic);return clone(topic);},
    async createClassTopic(sessionId,value){
      const topic=await this.createTopic(value);
      await this.copyTopics(sessionId,[topic.id]);
    },
    async copyTopics(id,ids){
      const session=sessions.find(s=>s.id===id);
      if(!session || session.lessons.some(t=>ids.includes(t.sourceTopic||t.id)))throw new Error("กรุณาตรวจหัวข้ออีกครั้ง");
      session.lessons.push(...snapshots(ids));
    },
    async listSessions() { return clone(sessions); },
    async listProducts() { return clone(products); },
    async listVenues() { return clone(venues); },
    async listInvoices(studentId = null) {
      return clone(studentId ? invoices.filter((invoice) => invoice.studentId === studentId) : invoices);
    },
    async listPaymentOptions() {
      return clone(invoices.filter((invoice) => invoice.status !== "paid").map((invoice) => ({
        ...invoice,
        studentName: profiles.find((profile) => profile.id === invoice.studentId)?.displayName || "นักเรียน",
      })));
    },
    async createSession(input) {
      const session = { ...input, id: crypto.randomUUID(), teacherIds: input.teacherIds ?? (input.teacherId ? [input.teacherId] : []), status: input.draft ? "draft" : "open", registrations: [], purchases: [], lessons: snapshots(input.topicIds) };
      sessions = [session, ...sessions];
      return clone(session);
    },
    async updateSessionCosts(sessionId, input) {
      const currentDate = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
      const session = sessions.find((entry) => entry.id === sessionId);
      if (!session || session.date !== currentDate || ["finalized", "cancelled"].includes(session.status)) throw new Error("แก้ค่าใช้จ่ายได้เฉพาะคลาสปัจจุบันก่อนสรุปยอด");
      sessions = sessions.map((entry) => entry.id === sessionId ? { ...entry, teacherWaterSatang: input.teacherWaterSatang, serviceFeeSatang: input.serviceFeeSatang, courtCostSatang: input.courtCostSatang } : entry);
    },
    async register(sessionId, student, arrivalTime = null,participationRole="student") {
      const tuitionWaived=Boolean(student.roles?.includes("teacher") && student.roles.includes("student"));
      if(participationRole==="teacher"&&!tuitionWaived)throw new Error("ไม่มีสิทธิลงชื่อผู้สอน");
      sessions = sessions.map((session) => session.id !== sessionId ? session : {
        ...session,
        registrations: session.registrations.some((entry) => entry.studentId === student.id)
          ? session.registrations.map((entry) => entry.studentId === student.id ? { ...entry, status: "registered", arrivalTime,participationRole,tuitionWaived } : entry)
          : [...session.registrations, { studentId: student.id, name: student.displayName, status: "registered", attendance: null, source: "student", arrivalTime,participationRole,tuitionWaived }],
      });
    },
    async cancelRegistration(sessionId, studentId) {
      sessions = sessions.map((session) => session.id !== sessionId ? session : {
        ...session,
        registrations: session.registrations.map((entry) => entry.studentId === studentId ? { ...entry, status: "cancelled" } : entry),
      });
    },
    async addWalkIn(sessionId, student) {
      await this.register(sessionId, student);
      sessions = sessions.map((session) => session.id !== sessionId ? session : {
        ...session,
        registrations: session.registrations.map((entry) => entry.studentId === student.id ? { ...entry, source: "walk_in", attendance: "present" } : entry),
      });
    },
    async setAttendance(sessionId, studentId, attendance) {
      sessions = sessions.map((session) => session.id !== sessionId ? session : {
        ...session,
        registrations: session.registrations.map((entry) => entry.studentId === studentId ? { ...entry, attendance } : entry),
      });
    },
    async checkInTeacher(sessionId, teacherId) {
      sessions = sessions.map((session) => session.id !== sessionId ? session : {
        ...session,
        teacherIds: [...new Set([...(session.teacherIds || []), teacherId])],
        teachers: [...(session.teachers || []).filter((teacher) => teacher.id !== teacherId), { id: teacherId, checkedAt: new Date().toISOString() }],
      });
    },
    async addTeacherDrink(sessionId,teacherId,productId,quantity){
      const teacher=profiles.find((item)=>item.id===teacherId);
      const product=products.find((item)=>item.id===productId);
      if(!teacher||!product)throw new Error("กรุณาเลือกผู้สอนและรายการสินค้า");
      const drink={id:crypto.randomUUID(),teacher_name:teacher.displayName,product_name:product.name,unit_price_satang:product.priceSatang,quantity};
      sessions=sessions.map((session)=>session.id===sessionId?{...session,teacherDrinks:[...(session.teacherDrinks||[]),drink]}:session);
    },
    async addPurchase(sessionId, purchase) {
      sessions = sessions.map((session) => session.id !== sessionId ? session : { ...session, purchases: [...session.purchases, { ...purchase, id: crypto.randomUUID() }] });
    },
    async addLesson(sessionId, lesson) {
      const created = { ...lesson, id: crypto.randomUUID(), kpis: lesson.kpis.map((kpi) => ({ ...kpi, id: crypto.randomUUID(), scores: {} })) };
      sessions = sessions.map((session) => session.id !== sessionId ? session : { ...session, lessons: [...(session.lessons || []), created] });
      return clone(created);
    },
    async saveLessonScores(sessionId, lessonId, kpis) {
      sessions = sessions.map((session) => session.id !== sessionId ? session : {
        ...session,
        lessons: session.lessons.map((lesson) => lesson.id === lessonId ? { ...lesson, kpis: clone(kpis) } : lesson),
      });
    },
    async finalizeSession(sessionId, preview) {
      const session = sessions.find((entry) => entry.id === sessionId);
      if (session.status === "finalized") return;
      invoices = [...invoices, ...preview.rows.map((row) => ({
        id: crypto.randomUUID(), studentId: row.studentId, sessionId, date: session.date,
        totalSatang: row.totalSatang, status: "unpaid", details: "ค่าบริการ + ค่าสนาม + รายการส่วนตัว",
      }))];
      sessions = sessions.map((entry) => entry.id === sessionId ? { ...entry, status: "finalized" } : entry);
    },
    async submitPayment(invoiceIds) {
      const items = invoices.filter(row=>invoiceIds.includes(row.id) && row.status==="unpaid");
      if (!items.length || items.length!==invoiceIds.length) throw new Error("กรุณาเลือกยอดที่ยังไม่ได้ส่ง");
      queueReview(items);
      invoices = invoices.map((invoice) => invoiceIds.includes(invoice.id) ? { ...invoice, status: "slip_pending" } : invoice);
    },
    async markInvoicePaid(invoiceId) {
      const invoice = invoices.find((entry) => entry.id === invoiceId);
      if (!invoice || invoice.status !== "unpaid") throw new Error("รายการนี้รับเงินไม่ได้");
      invoices = invoices.map((entry) => entry.id === invoiceId ? { ...entry, status: "paid", paidAt: new Date().toISOString() } : entry);
    },
    async getPaymentChannel(){return {...demoPaymentChannel};},
    async savePaymentChannel(channel){demoPaymentChannel={...channel,updated_at:new Date().toISOString()};return {...demoPaymentChannel};},
    async updateAccountRoles(account){profiles=profiles.map((profile)=>profile.id===account.id?{...profile,...account}:profile);},
    async saveAccount({userId,username}) {
      profiles=profiles.map((profile)=>profile.id===userId?{...profile,username}:profile);
      return {username,needsSignIn:false};
    },
    async saveRegistration() {return {ok:true};},
    async createProfile(input) {
      const { password: _password, ...safeInput } = input;
      const profile = { ...safeInput, id: crypto.randomUUID(), lineConnected: false };
      profiles = [...profiles, profile];
      return clone(profile);
    },
    async saveProduct(input) {
      const product = { ...input, id: crypto.randomUUID(), active: true };
      products = [...products, product];
      return clone(product);
    },
    async createVenue(input) {
      const venue = { id: crypto.randomUUID(), name: input.name, active: true, isDefault: false };
      venues = [...venues, venue];
      return clone(venue);
    },
  };
}
