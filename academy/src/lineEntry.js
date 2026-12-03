// Only service navigation is copied from LIFF state. Tokens stay with the SDK.
export function academyEntryParameters(search) {
  const direct=new URLSearchParams(search);
  const state=direct.get("liff.state") || "";
  const nested=new URLSearchParams(state.includes("?")?state.slice(state.indexOf("?")+1):state.replace(/^\//,""));
  const params=new URLSearchParams();
  for(const key of ["app","session","view"]) {
    const value=key==="app" && nested.get("app")==="academy" ? "academy" : direct.get(key) || nested.get(key);
    if(value)params.set(key,value);
  }
  return params;
}
