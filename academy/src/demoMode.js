// Read only the direct Class URL. Never recover demo mode from OAuth state.
export function demoEntry(search, demoBuild) {
  const params = new URLSearchParams(search);
  const enabled = demoBuild || params.get("demo") === "1";
  const student = enabled && (params.has("session") || params.get("view") === "payments");
  return { enabled, role: student ? "student" : "admin" };
}

export const demoBuild = import.meta.env?.VITE_ACADEMY_DEMO_MODE !== "false";
export const demo = demoEntry(globalThis.location?.search || "", demoBuild);

// Class also runs at the shared LINE endpoint one directory above /academy/.
export function classHome(pathname) {
  const path = pathname.replace(/index\.html$/, "").replace(/\/?$/, "/");
  return path.endsWith("/academy/") || path === "/" ? path : path + "academy/";
}
