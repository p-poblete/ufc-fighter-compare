// Remembers each module's last query string (per tab) so the top bar and the logo can restore it.
const MODULES = ["/", "/fighters/", "/groups/"];
const KEY = "fc-last:";

const norm = (p: string): string => {
  const q = p.replace(/(?:index)?\.html$/, "").replace(/\/+$/, "");
  return (q || "") + "/";
};

function save(): void {
  try {
    const p = norm(location.pathname);
    if (!MODULES.includes(p)) return;
    if (location.search.length > 1) sessionStorage.setItem(KEY + p, location.search);
    else sessionStorage.removeItem(KEY + p);
  } catch {
    /* sessionStorage unavailable */
  }
}

function restore(): void {
  const here = norm(location.pathname);
  document.querySelectorAll<HTMLAnchorElement>(".topbar .brand, .topbar .nav a").forEach((a) => {
    // The server-rendered href is kept so a bfcache restore can rewrite from it again.
    const base = (a.dataset.baseHref ??= a.getAttribute("href") ?? "");
    a.setAttribute("href", base);
    try {
      const u = new URL(base, location.href);
      if (u.origin !== location.origin) return;
      const p = norm(u.pathname);
      // The current module's own link keeps its plain href: its saved query may be older than the live URL.
      if (!MODULES.includes(p) || p === here) return;
      const q = sessionStorage.getItem(KEY + p);
      if (q && q.length > 1) a.setAttribute("href", p + q);
    } catch {
      /* sessionStorage unavailable */
    }
  });
}

restore();
addEventListener("pageshow", (e) => {
  if (e.persisted) restore();
});
addEventListener("pagehide", save);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") save();
});
