import { buildSessionSchedule } from "./sessionSchedule.js";
import { saveAcademyAccount } from "./accountSave.js";
import { prepareSlipFile } from "./slipFile.js";
import {defaultPaymentChannel} from "./paymentChannel.js";
import { academySupabase, invokeAcademy, signInWithUsername } from "./supabase.js";

function assertClient() {
  if (!academySupabase) throw new Error("ยังไม่ได้เชื่อมต่อ Supabase ของ Academy");
  return academySupabase;
}

export function mapAcademyUser(row){
  const roles=row.roles || [row.role];
  const role=["admin","teacher","student"].find((item)=>roles.includes(item));
  const line=row.academy_line_accounts;
  return {id:row.user_id,username:row.username,displayName:row.display_name,role,roles,
    skillLevel:row.skill_level,registrationComplete:Boolean(row.registration_completed_at),
    age:row.details?.age,gender:row.details?.gender,
    lineConnected:Array.isArray(line)?line.length>0:Boolean(line?.id)};
}

function mapSession(row) {
  const water = Array.isArray(row.water) ? row.water[0] : row.water;
  return {
    id: row.id,
    teacherDrinks: row.teacherDrinks || [],
    teacherWaterSatang: water?.amount_satang == null ? null : Number(water.amount_satang),
    date: row.session_date,
    startTime: new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Bangkok"}).format(new Date(row.starts_at)),
    endTime: new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Bangkok"}).format(new Date(row.ends_at)),
    venue: row.venue,
    serviceFeeSatang: Number(row.service_fee_satang),
    courtCostSatang: Number(row.court_cost_satang),
    status: row.status,
    venueId: row.venue_id,
    registrations: (row.registrations || []).map((registration) => ({
      studentId: registration.student_id,
      participationRole: registration.participation_role,
      tuitionWaived: registration.tuition_waived,
      name: registration.student?.display_name || "ผู้เรียน",
      status: registration.status,
      source: registration.source,
      attendance: registration.attendance?.status || null,
      arrivalTime: registration.arrival_time?.slice(0,5) || null,
      attendedMinutes: registration.attendance?.attended_minutes ?? null,
    })),
    purchases: (row.registrations || []).flatMap((registration)=>registration.purchases || []).map((purchase) => ({
      id: purchase.id,
      studentId: purchase.student_id,
      productId: purchase.product_id,
      name: purchase.product_name_snapshot,
      quantity: purchase.quantity,
      unitPriceSatang: Number(purchase.unit_price_satang),
    })),
    teachers: (row.teachers || []).map((teacher) => ({ id: teacher.teacher_id, checkedAt: teacher.checked_at })),
    lessons: (row.lesson_topics || []).map((lesson) => ({
      id: lesson.id, sourceTopic: lesson.source_topic,
      title: lesson.title,
      description: lesson.description || "",
      kpis: (lesson.kpis || []).map((kpi) => ({
        id: kpi.id,
        name: kpi.name,
        maximum: Number(kpi.maximum_score),
        scores: Object.fromEntries((kpi.scores || []).map((score) => [score.student_id, Number(score.score)])),
      })),
    })),
  };
}

export function createAcademyRepository() {
  return {
    async getPhoto(studentId) {
      const {data,error}=await assertClient().from("academy_profile_thumbnails").select("jpeg").eq("student_id",studentId).maybeSingle();
      if(error) throw error;
      return data?.jpeg || null;
    },
    async savePhoto(studentId,jpeg) {
      const photos=assertClient().from("academy_profile_thumbnails");
      const {error}=await (jpeg ? photos.upsert({student_id:studentId,jpeg}) : photos.delete().eq("student_id",studentId));
      if(error) throw error;
    },
    async openSession(id) {
      const {error}=await assertClient().from("academy_sessions").update({status:"open"}).eq("id",id).eq("status","draft").select("id").single();
      if(error) throw new Error("เปิดลงชื่อไม่ได้ กรุณาโหลดคลาสล่าสุดอีกครั้ง");
    },
    async getStudentDetails(studentId) { const {data,error}=await assertClient().from("academy_student_details").select("*").eq("student_id",studentId).maybeSingle(); if(error)throw error;return data; },
    async saveAccount(input) {
      return saveAcademyAccount(input, {
        save: ({username,password}) => invokeAcademy("academy-registration", {action:"account",username,password}, {authenticated:true}),
        signIn: signInWithUsername,
      });
    },
    async saveRegistration(input) {return invokeAcademy("academy-registration",input,{authenticated:true});},
    async getPaymentChannel(){
      const {data,error}=await assertClient().from("academy_payment_channels").select("*").maybeSingle();
      if(error)throw error;
      return data || {...defaultPaymentChannel};
    },
    async savePaymentChannel(channel,revision){
      const client=assertClient();
      const {data:auth,error:authError}=await client.auth.getUser();
      if(authError || !auth?.user)throw new Error("กรุณาเข้าสู่ระบบอีกครั้งก่อนบันทึกช่องทางชำระเงิน");
      const {data,error}=await client.rpc("academy_save_payment_channel",{
        p_bank_name:channel.bank_name,p_account_number:channel.account_number,p_account_name:channel.account_name,
        p_qr_image:channel.qr_image,p_expected_updated_at:revision,
      });
      if(error)throw error;
      const {data:confirmed,error:readError}=await client.from("academy_payment_channels").select("*").eq("id",true).single();
      const written=Array.isArray(data)?data[0]:data;
      if(readError || !confirmed?.updated_at || confirmed.updated_at!==written?.updated_at){
        throw new Error("ยืนยันข้อมูลที่บันทึกบนเซิร์ฟเวอร์ไม่ได้ กรุณาโหลดข้อมูลล่าสุดก่อนลองอีกครั้ง");
      }
      return confirmed;
    },
    async updateAccountRoles(account){
      const {error}=await assertClient().rpc("academy_update_account_roles",{p_user_id:account.id,p_display_name:account.displayName,p_roles:account.roles});
      if(error)throw error;
    },
    async listFeedback(){
      const [old,tasks]=await Promise.all([
        assertClient().from("academy_feedback").select("*").order("updated_at",{ascending:false}),
        assertClient().from("academy_homework").select("*").order("created_at",{ascending:false})
      ]);
      if(old.error||tasks.error)throw old.error||tasks.error;
      return [...tasks.data,...old.data];
    },
    async assignHomework(sessionId,text,ids){
      const assignment_id=crypto.randomUUID();
      const rows=ids.map(student_id=>({assignment_id,student_id,session_id:sessionId,improvements:text}));
      const {error}=await assertClient().from("academy_homework").insert(rows);
      if(error)throw error;
    },
    async completeHomework(id,completed,assignmentId) {
      const {error}=assignmentId
        ? await assertClient().from("academy_homework").update({homework_completed:completed}).eq("id",id).select("id").single()
        : await assertClient().rpc("academy_complete_homework",{p_feedback_id:id,p_completed:completed});
      if(error)throw error;
    },
    async updateStudentSkill(id,skill) {const {error}=await assertClient().rpc("academy_update_student_skill",{p_student_id:id,p_skill:skill});if(error)throw error;},
    async listFundEntries() {const {data,error}=await assertClient().from("academy_fund_entries").select("*,invoice:academy_invoices(student_id,student:academy_profiles(display_name),session:academy_sessions(session_date))").order("created_at",{ascending:false});if(error)throw error;return data;},
    async recordFundMovement(kind,amount,description) {const {error}=await assertClient().rpc("academy_record_fund_movement",{p_kind:kind,p_amount_satang:amount,p_description:description});if(error)throw error;},
    async listPaymentReviews() {const {data,error}=await assertClient().from("academy_payments").select("*,payer:academy_profiles!academy_payments_payer_id_fkey(display_name)").in("status",["slip_pending","manual_review"]).order("submitted_at");if(error)throw error;return data;},
    async reviewPayment(id,approved,note) {const {error}=await assertClient().rpc("academy_review_payment",{p_payment_id:id,p_approved:approved,p_note:note});if(error)throw error;},
    async paymentImageUrl(path) {const {data,error}=await assertClient().storage.from("academy-payment-slips").createSignedUrl(path,120);if(error)throw error;return data.signedUrl;},
    mode: "supabase",
    async getCurrentUser() {
      const client = assertClient();
      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!user) return null;
      const { data, error } = await client.from("academy_profiles").select("*, academy_line_accounts(id)").eq("user_id", user.id).eq("active",true).single();
      if (error) throw error;
      return mapAcademyUser(data);
    },
    async listProfiles() {
      const { data, error } = await assertClient().from("academy_profiles").select("user_id, username, display_name, role, roles, skill_level, registration_completed_at, academy_line_accounts(id), details:academy_student_details(age,gender)").eq("active",true).order("display_name");
      if (error) throw error;
      return data.map(mapAcademyUser);
    },
    async listSessions() {
      const { data, error } = await assertClient().from("academy_sessions").select(`
        *, water:academy_teacher_water_totals(amount_satang), teacherDrinks:academy_teacher_drinks(*), teachers:academy_session_teachers(teacher_id, checked_at), registrations:academy_registrations(*, student:academy_profiles(display_name), attendance:academy_attendance(status,attended_minutes), purchases:academy_purchases(*)),
        lesson_topics:academy_lesson_topics(*, kpis:academy_kpis(*, scores:academy_scores(student_id, score)))
      `).order("starts_at", { ascending: true });
      if (error) throw error;
      return data.map(mapSession);
    },
    async listLibrary() {
      const {data,error}=await assertClient().from("academy_lesson_library").select("id,title,description,kpis").order("title");
      if(error)throw error;
      return data;
    },
    async createTopic({title,description,kpis}) {
      const {data,error}=await assertClient().from("academy_lesson_library").insert({title,description,kpis}).select("id,title,description,kpis").single();
      if(error)throw error;
      return data;
    },
    async createClassTopic(sessionId,{title,description,kpis}){
      const {error}=await assertClient().rpc("academy_create_class_topic",{p_session:sessionId,p_title:title,p_description:description,p_kpis:kpis});
      if(error)throw error;
    },
    async copyTopics(sessionId, ids) {
      const {error}=await assertClient().rpc("academy_copy_topics",{p_session:sessionId,p_topics:ids});
      if(error)throw error;
    },
    async listProducts() {
      const { data, error } = await assertClient().from("academy_products").select("*").eq("active", true).order("name");
      if (error) throw error;
      return data.map((row) => ({ id: row.id, name: row.name, priceSatang: Number(row.price_satang), active: row.active }));
    },
    async listVenues() {
      const { data, error } = await assertClient().from("academy_venues").select("*").eq("active", true).order("is_default", { ascending: false }).order("name");
      if (error) throw error;
      return data.map((row) => ({ id: row.id, name: row.name, active: row.active, isDefault: row.is_default }));
    },
    async listInvoices(studentId = null) {
      let query = assertClient().from("academy_invoices").select("*, session:academy_sessions(session_date), items:academy_invoice_items(description)").order("created_at", { ascending: false });
      if (studentId) query = query.eq("student_id", studentId);
      const { data, error } = await query;
      if (error) throw error;
      return data.map((row) => ({
        id: row.id, studentId: row.student_id, sessionId: row.session_id, date: row.session?.session_date,
        totalSatang: Number(row.total_satang), status: row.status, details: row.items?.map((item) => item.description).join(" · ") || "",
      }));
    },
    async listPaymentOptions() {
      const { data, error } = await assertClient().rpc("academy_list_payable_invoices");
      if (error) throw error;
      return data.map((row) => ({
        id: row.invoice_id,
        studentId: row.student_id,
        studentName: row.student_name,
        sessionId: row.session_id,
        date: row.session_date,
        totalSatang: Number(row.total_satang),
        status: row.status,
        details: row.details || "",
      }));
    },
    async createSession(input) {
      const client = assertClient();
      const {startsAt,endsAt}=buildSessionSchedule(input);
      const {data:auth,error:authError}=await client.auth.getUser();
      if(authError || !auth?.user){
        if(!authError || authError.name==="AuthSessionMissingError" || authError.code==="session_not_found" || authError.status===401 || authError.status===403){
          throw Object.assign(new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่"),{code:"CLASS_SESSION_EXPIRED"});
        }
        throw new Error("ตรวจการเข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง");
      }
      const { data, error } = await client.from("academy_sessions").insert({
        initial_teachers:input.teacherIds ?? (input.teacherId?[input.teacherId]:[]), initial_topics:input.topicIds || [], session_date: input.date, starts_at: startsAt, ends_at: endsAt, venue_id: input.venueId, venue: input.venue,
        service_fee_satang: input.serviceFeeSatang, court_cost_satang: input.courtCostSatang, status: input.draft ? "draft" : "open",
      }).select().single();
      if(error?.code==="42501")throw new Error("บัญชีนี้ไม่มีสิทธิเปิดคลาส กรุณาตรวจบทบาทแอดมินแล้วลองใหม่");
      if(error)throw error;
      return mapSession(data);
    },
    async updateSessionCosts(sessionId, input) {
      const { error } = await assertClient().rpc("academy_save_class_costs", {
        p_teacher_water_satang: input.teacherWaterSatang,
        p_session_id: sessionId,
        p_service_fee_satang: input.serviceFeeSatang,
        p_court_cost_satang: input.courtCostSatang,
      });
      if (error) throw error;
    },
    async register(sessionId, student, arrivalTime = null, participationRole="student") {
      const { error } = await assertClient().from("academy_registrations").upsert({ session_id: sessionId, student_id: student.id, status: "registered", source: "student", arrival_time: arrivalTime, participation_role:participationRole, cancelled_at: null }, { onConflict: "session_id,student_id" });
      if (error) throw error;
    },
    async cancelRegistration(sessionId, studentId) {
      const { error } = await assertClient().from("academy_registrations").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("session_id", sessionId).eq("student_id", studentId);
      if (error) throw error;
    },
    async addWalkIn(sessionId, student) {
      const { error: registrationError } = await assertClient().from("academy_registrations").upsert({ session_id: sessionId, student_id: student.id, status: "registered", source: "walk_in", participation_role:"student" }, { onConflict: "session_id,student_id" });
      if (registrationError) throw registrationError;
      return this.setAttendance(sessionId, student.id, "present");
    },
    async setAttendance(sessionId, studentId, status) {
      const { error } = await assertClient().from("academy_attendance").upsert({ session_id: sessionId, student_id: studentId, status, checked_at: new Date().toISOString() }, { onConflict: "session_id,student_id" });
      if (error) throw error;
    },
    async checkInTeacher(sessionId, teacherId) {
      const { error } = await assertClient().rpc("academy_check_in_teacher", { p_session_id: sessionId });
      if (error) throw error;
    },
    async addTeacherDrink(sessionId,teacherId,productId,quantity){
      const {error}=await assertClient().rpc("academy_add_teacher_drink",{p_session:sessionId,p_teacher:teacherId,p_product:productId,p_quantity:quantity});
      if(error)throw error;
    },
    async addPurchase(sessionId, purchase) {
      const { error } = await assertClient().from("academy_purchases").insert({
        session_id: sessionId, student_id: purchase.studentId, product_id: purchase.productId,
        product_name_snapshot: purchase.name, quantity: purchase.quantity, unit_price_satang: purchase.unitPriceSatang,
      });
      if (error) throw error;
    },
    async addLesson(sessionId, lesson) {
      const client = assertClient();
      const { data: topicRow, error: topicError } = await client.from("academy_lesson_topics").insert({ session_id: sessionId, title: lesson.title, description: lesson.description }).select().single();
      if (topicError) throw topicError;
      for (const [index, kpi] of lesson.kpis.entries()) {
        const result = await client.from("academy_kpis").insert({ lesson_topic_id: topicRow.id, name: kpi.name, maximum_score: kpi.maximum, display_order: index }).select().single();
        if (result.error) throw result.error;
      }
      return topicRow;
    },
    async saveLessonScores(sessionId, lessonId, kpis) {
      const client = assertClient();
      const rows = kpis.flatMap((kpi) => Object.entries(kpi.scores || {}).filter(([, score]) => score !== "" && score !== null).map(([studentId, score]) => ({ kpi_id: kpi.id, student_id: studentId, score: Number(score) })));
      if (!rows.length) return;
      const { error } = await client.from("academy_scores").upsert(rows, { onConflict: "kpi_id,student_id" });
      if (error) throw error;
    },
    async finalizeSession(sessionId) {
      const { error } = await assertClient().rpc("academy_finalize_session_billing", { p_session_id: sessionId });
      if (error) throw error;
    },
    async submitPayment(invoiceIds, file, ocr = {}) {
      file = await prepareSlipFile(file);
      const client = assertClient();
      const { data: { user } } = await client.auth.getUser();
      const path = `${user.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const { error: uploadError } = await client.storage.from("academy-payment-slips").upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      const { error } = await client.rpc("academy_submit_payment_with_ocr", { p_invoice_ids: invoiceIds, p_slip_path: path, p_ocr:{text:ocr.text || "",amountSatang:ocr.amount == null ? null : Math.round(Number(ocr.amount)*100),confidence:Number(ocr.confidence)||0,reference:ocr.reference || null,hash:ocr.hash || null} });
      if (error) {
        await client.storage.from("academy-payment-slips").remove([path]);
        throw error;
      }
    },
    async markInvoicePaid(invoiceId) {
      const { error } = await assertClient().rpc("academy_mark_invoice_paid", { p_invoice_id: invoiceId });
      if (error) throw error;
    },
    async saveProduct(input) {
      const { data, error } = await assertClient().from("academy_products").insert({ name: input.name, price_satang: input.priceSatang }).select().single();
      if (error) throw error;
      return { id: data.id, name: data.name, priceSatang: Number(data.price_satang), active: data.active };
    },
    async createVenue(input) {
      const { data, error } = await assertClient().from("academy_venues").insert({ name: input.name }).select().single();
      if (error) throw error;
      return { id: data.id, name: data.name, active: data.active, isDefault: data.is_default };
    },
    async createProfile(input) {
      const data=await invokeAcademy("academy-username-auth",{action:"create_user",...input},{authenticated:true});
      if(!data?.userId)throw new Error("สร้างบัญชีไม่สำเร็จ");
      const {password,...profile}=input;
      return {id:data.userId,...profile,lineConnected:false};
    },
  };
}
