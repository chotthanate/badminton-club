// Versioned, server-only credential derivation for Class accounts. The platform's
// password policy and all existing club credentials remain unchanged.
export async function classAuthPassword(password,email,secret){
 if(typeof secret!=="string" || secret.length<32)throw new Error("Account password service unavailable");
 if(!String(email).endsWith("@academy.invalid"))throw new Error("Not a Class-only account");
 if(Array.from(password).length<4 || password.length>72)throw new Error("รหัสผ่านต้องมี 4–72 ตัวอักษร");
 const encoder=new TextEncoder();const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const signature=await crypto.subtle.sign("HMAC",key,encoder.encode(JSON.stringify(["class-password-v1",email,password])));
 return "Ac1!"+Array.from(new Uint8Array(signature),(byte)=>byte.toString(16).padStart(2,"0")).join("");
}
