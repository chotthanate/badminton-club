const bangkokDate = new Intl.DateTimeFormat("en", {
  timeZone: "Asia/Bangkok", calendar: "gregory", numberingSystem: "latn",
  year: "numeric", month: "2-digit", day: "2-digit",
});

export function todayIso(now = new Date()) {
  const parts = Object.fromEntries(bangkokDate.formatToParts(now).map(({type,value}) => [type,value]));
  return [parts.year, parts.month, parts.day].join("-");
}

export function buildSessionSchedule({date,startTime,endTime}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("กรุณาเลือกวันที่เรียน");
  const day = new Date(date + "T00:00:00Z");
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0,10) !== date) throw new Error("วันที่เรียนไม่ถูกต้อง");
  const validTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (!validTime.test(startTime) || !validTime.test(endTime)) throw new Error("กรุณาเลือกเวลาเริ่มและเวลาจบ");
  if (endTime <= startTime) throw new Error("เวลาจบต้องอยู่หลังเวลาเริ่ม");
  return { startsAt: date + "T" + startTime + ":00+07:00", endsAt: date + "T" + endTime + ":00+07:00" };
}
