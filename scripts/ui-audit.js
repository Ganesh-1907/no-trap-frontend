/**
 * UI regression audit. Paste this whole file into the browser console on the running app (e.g. http://localhost:8080)
 * while signed in, then call:
 *
 *   await runUiAudit({ width: 1280 })   // desktop
 *   await runUiAudit({ width: 390 })    // phone
 *   await runUiAudit({ width: 390, paths: ["/projects", "/projects/NT0000004/agreement"] })
 *
 * Each page is loaded in a hidden same-origin iframe of that width and checked for: horizontal overflow, <title> and
 * <html lang>, exactly one <h1>, unlabeled controls, undersized targets (WCAG 2.2: 24px, inline text links exempt),
 * images without alt, text contrast below WCAG AA (4.5:1, 3:1 for large text), error alerts, and where the URL ended up
 * (redirects). Returns one line per page; "ISSUE" lines are
 * regressions (the baseline for every page is: no issues).
 *
 * Pass real agreement ids via `agreements` so the view/edit pages are exercised in several states.
 */
window.UI_AUDIT_PUBLIC = ["/", "/auth/signin", "/auth/signup", "/auth/forgot-password", "/faq", "/privacy", "/terms", "/contact", "/does-not-exist"];
window.UI_AUDIT_APP = ["/projects", "/projects/new", "/provider/clients", "/provider/clients/new", "/client/providers"];

// WCAG contrast of a text element against the first opaque background behind it. Colours (oklch, color-mix ...) are
// normalised to sRGB through a canvas pixel, so any CSS colour the browser understands works.
const __rgba = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 1;
  const x = c.getContext("2d", { willReadFrequently: true });
  return (css) => { x.clearRect(0, 0, 1, 1); x.fillStyle = "#000"; x.fillStyle = css; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
})();
const __lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
window.__contrastIssues = (d, w, vis) => {
  const out = [];
  const walker = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!el || seen.has(el) || !n.textContent.trim() || !vis(el) || el.closest("script,style,[aria-hidden=true]")) continue;
    seen.add(el);
    const cs = w.getComputedStyle(el);
    let fg = __rgba(cs.color); if (fg[3] === 0) continue;
    // Background: composite translucent layers up the tree until an opaque one (or white).
    const layers = [];
    for (let a = el; a; a = a.parentElement) { const bg = __rgba(w.getComputedStyle(a).backgroundColor); if (bg[3] > 0) layers.push(bg); if (bg[3] >= 1) break; }
    let base = [255, 255, 255];
    for (const bg of layers.reverse()) base = base.map((v, i) => bg[i] * bg[3] + v * (1 - bg[3]));
    const text = fg.slice(0, 3).map((v, i) => fg[3] * v + (1 - fg[3]) * base[i]);
    const [l1, l2] = [__lum(text), __lum(base)].sort((a, b) => b - a);
    const ratio = (l1 + 0.05) / (l2 + 0.05);
    const px = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700;
    const need = px >= 24 || (px >= 18.66 && bold) ? 3 : 4.5;
    if (ratio < need) out.push(`${ratio.toFixed(2)}:1 "${n.textContent.trim().slice(0, 24)}" (${el.tagName.toLowerCase()} ${px}px)`);
  }
  return out;
};

window.__uiAudit = async (paths, width) => {
  const out = [];
  for (const p of paths) {
    const f = document.createElement("iframe");
    f.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:900px;border:0;visibility:hidden`;
    document.body.appendChild(f);
    await new Promise((res) => { f.onload = res; f.src = p; });
    await new Promise((r) => setTimeout(r, 2400)); // let the app hydrate and load its data
    const d = f.contentDocument, w = f.contentWindow;
    const vis = (el) => { const r = el.getBoundingClientRect(); const s = w.getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && !el.closest(".sr-only") && !(el.closest("details:not([open])") && !el.closest("summary")); };
    const name = (el) => (el.getAttribute("aria-label") || el.getAttribute("title") || el.innerText || el.value || el.querySelector("img[alt]")?.alt || el.getAttribute("placeholder") || (el.labels && el.labels[0]?.innerText) || el.closest("label")?.innerText || "").trim();
    const inter = [...d.querySelectorAll("a[href],button,input:not([type=hidden]),select,textarea,[role=button]")].filter(vis);
    const small = inter.filter((el) => {
      if (el.tagName === "A" && w.getComputedStyle(el).display === "inline") return false;
      if (el.type === "checkbox" || el.type === "radio") return false;
      const r = el.getBoundingClientRect(); return r.width < 24 || r.height < 24;
    });
    const unlabeled = inter.filter((el) => !name(el));
    const scroller = (el) => { for (let a = el.parentElement; a && a !== d.body; a = a.parentElement) { const o = w.getComputedStyle(a).overflowX; if (o === "auto" || o === "scroll" || o === "hidden") return true; } return false; };
    const offenders = [...d.body.querySelectorAll("*")].filter((el) => vis(el) && el.getBoundingClientRect().right > w.innerWidth + 1 && !scroller(el)).slice(0, 2).map((el) => el.tagName.toLowerCase() + "." + String(el.className).slice(0, 40));
    out.push({
      p, final: w.location.pathname + w.location.search, title: d.title, ovf: d.documentElement.scrollWidth - w.innerWidth,
      h1: d.querySelectorAll("h1").length, lang: d.documentElement.lang, small: small.length,
      smallEx: small.slice(0, 3).map((e) => (name(e).slice(0, 16) || e.tagName) + "@" + Math.round(e.getBoundingClientRect().width) + "x" + Math.round(e.getBoundingClientRect().height)),
      unl: unlabeled.length, unlEx: unlabeled.slice(0, 2).map((e) => e.tagName + ":" + String(e.className).slice(0, 30)),
      contrast: window.__contrastIssues(d, w, vis),
      noAlt: [...d.querySelectorAll("img")].filter((i) => !i.hasAttribute("alt")).length,
      alerts: [...d.querySelectorAll("[role=alert]")].map((e) => e.innerText.slice(0, 70)), offenders,
      text: d.body.innerText.replace(/\s+/g, " ").slice(0, 110),
    });
    f.remove();
  }
  return out;
};

window.__uiSummary = (r) => {
  const issues = [];
  if (r.ovf > 1 || r.offenders.length) issues.push(`OVERFLOW ${r.ovf}px ${r.offenders.join(" ")}`);
  if (r.h1 !== 1) issues.push(`h1=${r.h1}`);
  if (r.unl) issues.push(`unlabeled=${r.unl} [${r.unlEx.join(" | ")}]`);
  if (r.small) issues.push(`tiny-targets=${r.small} [${r.smallEx.join(" | ")}]`);
  if (r.noAlt) issues.push(`img-no-alt=${r.noAlt}`);
  if (r.contrast.length) issues.push(`low-contrast=${r.contrast.length} [${r.contrast.slice(0, 3).join(" | ")}]`);
  if (r.alerts.length) issues.push(`ALERT: ${r.alerts.join(" / ")}`);
  if (!r.lang) issues.push("no html lang");
  return `${issues.length ? "ISSUE" : "ok   "} ${r.p} -> ${r.final} | ${issues.join("; ") || r.text.slice(0, 50)}`;
};

window.runUiAudit = async ({ width = 1280, paths, agreements = [] } = {}) => {
  const list = paths ?? [
    ...window.UI_AUDIT_PUBLIC, ...window.UI_AUDIT_APP,
    ...agreements.flatMap((id) => [
      ...["", "/agreement", "/scope", "/documents", "/team", "/chat"].map((tab) => `/projects/${id}${tab}`),
      `/agreements/${id}/edit`,
    ]),
    "/projects/NT9999999/agreement",
  ];
  const lines = (await window.__uiAudit(list, width)).map(window.__uiSummary);
  const issues = lines.filter((l) => l.startsWith("ISSUE")).length;
  return `width ${width}: ${lines.length - issues}/${lines.length} pages clean\n` + lines.join("\n");
};
"ui-audit ready: await runUiAudit({ width: 1280 })";
