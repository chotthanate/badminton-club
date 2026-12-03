export function ageAtBirthday(birthDate,today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Bangkok'})){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(birthDate || ''))return null;
 const [year,month,day]=birthDate.split('-').map(Number);const [ty,tm,td]=today.split('-').map(Number);
 const date=new Date(Date.UTC(year,month-1,day));
 if(date.getUTCFullYear()!==year || date.getUTCMonth()!==month-1 || date.getUTCDate()!==day || birthDate>today)return null;
 const age=ty-year-(tm<month || tm===month&&td<day?1:0);return age>=1&&age<=120?age:null;
}
export function initialRegistration(user,details){
 const blood=details?.blood_group || 'ไม่ทราบ';
 return {nickname:user.displayName || '',fullName:details?.full_name || '',birthDate:details?.birth_date || '',gender:details?.gender || '',phone:details?.phone || '',bloodGroup:['A','B','AB','O','ไม่ทราบ'].includes(blood)?blood:'อื่นๆ',bloodGroupOther:details?.blood_group_other || '',emergencyPhone:details?.emergency_phone || '',emergencyRelationship:details?.emergency_relationship || '',emergencyPhone2:details?.emergency_phone_2 || '',emergencyRelationship2:details?.emergency_relationship_2 || ''};
}
