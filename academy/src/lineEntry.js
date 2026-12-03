// Read navigation only; OAuth credentials remain exclusively with the LINE SDK.
export const ACADEMY_LOGIN_INTENT = "academy:line:return";
export function academyEntryParameters(search) {
  const states=[];let params=new URLSearchParams(search);
  for(let depth=0;depth<4;depth++){
    states.push(params);let state=params.get("liff.state");if(!state)break;
    for(let pass=0;pass<2 && /%[0-9a-f]{2}/i.test(state);pass++){
      try{state=decodeURIComponent(state);}catch{break;}
    }
    params=new URLSearchParams(state.includes("?")?state.slice(state.indexOf("?")+1):state.replace(/^\//,""));
  }
  const result=new URLSearchParams();
  // The innermost explicit Class link wins over the shared endpoint's defaults.
  const academy=states.slice().reverse().find((item)=>item.get("app")==="academy");
  const source=academy || states[0];
  for(const key of ["app","session","view"]){
    const value=source.get(key) || states.slice().reverse().map((item)=>item.get(key)).find(Boolean);
    if(value)result.set(key,value);
  }
  return result;
}
export function academyReturnUrl(href){
  const url=new URL(href);const params=academyEntryParameters(url.search);
  params.set("app","academy");url.search=params.toString();url.hash="";
  return url.href;
}
export function rememberAcademyLogin(storage,href,now=Date.now()){
  const current=new URL(href);
  current.search=resolveAcademyEntry(current.search,current.hash,storage,now).toString();
  const url=academyReturnUrl(current.href);
  try{storage.setItem(ACADEMY_LOGIN_INTENT,JSON.stringify({createdAt:now,search:new URL(url).search}));}catch{/* URL routing still works if storage is unavailable. */}
  return url;
}
export function resolveAcademyEntry(search,hash,storage,now=Date.now()){
  const params=academyEntryParameters(search);
  if(params.get("app")==="academy")return params;
  const direct=new URLSearchParams(search);const fragment=new URLSearchParams(String(hash || "").replace(/^#/,""));
  const callback=(direct.has("code")&&direct.has("state")) || direct.has("liffClientId") || fragment.has("access_token") || fragment.has("id_token");
  if(direct.has("liff") || direct.get("mode")==="payment" || params.get("app")==="tournament-live")return params;
  if(!callback)return params; // A stale attempt must never hijack an ordinary club visit.
  try{
    const intent=JSON.parse((typeof storage==="function"?storage():storage).getItem(ACADEMY_LOGIN_INTENT) || "null");
    if(intent && Number.isFinite(intent.createdAt) && now>=intent.createdAt && now-intent.createdAt<10*60*1000){
      const saved=academyEntryParameters(intent.search);if(saved.get("app")==="academy")return saved;
    }
  }catch{/* Ignore unavailable storage or invalid/expired state. */}
  return params;
}
export function clearAcademyLogin(storage){try{storage.removeItem(ACADEMY_LOGIN_INTENT);}catch{}}
