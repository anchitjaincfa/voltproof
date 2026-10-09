import { validateVin, normalizeComp, priceGuidance, scanListing, offerLadder, formatUSD } from "./engine.js";

const STORE_KEY = "voltproof.cases.v1";
const VERSION = 1;
const $ = (id) => document.getElementById(id);
const now = () => new Date().toISOString();
const numeric = (v) => { const n = Number(String(v == null ? "" : v).replace(/[$,\s]/g, "")); return Number.isFinite(n) && String(v == null ? "" : v).trim() !== "" ? n : null; };
const uid = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : "vp-" + Date.now() + "-" + Math.random().toString(36).slice(2));
const blank = () => ({
  id: uid(), title: "New EV case", budget: "", askingPrice: "", vehicle: { vin: "", year: "", make: "", model: "", trim: "", mileage: "" },
  vehicleSource: "user-entered", vehicleFetchedAt: "", recalls: [], recallStatus: "", recallAvailable: false,
  comps: [], battery: { state: "unknown", soh: "", source: "", date: "", notes: "" },
  listingText: "", evidence: [], inspectionNotes: "",
  closing: { title: false, inspection: false, odometer: false, insurance: false, fees: false },
  createdAt: now(), updatedAt: now(), provenance: "user-entered"
});
function normalizeCase(input) {
  if (!input || typeof input !== "object" || Array.isArray(input) || typeof input.title !== "string" || !input.vehicle || typeof input.vehicle !== "object") throw new Error("Invalid case");
  const d = blank();
  const v = input.vehicle;
  return {
    ...d,
    id: typeof input.id === "string" && input.id.length < 100 ? input.id : uid(),
    title: input.title.slice(0, 100),
    budget: String(input.budget ?? "").slice(0, 30),
    askingPrice: String(input.askingPrice ?? "").slice(0, 30),
    vehicle: {
      vin: String(v.vin ?? "").slice(0, 17), year: String(v.year ?? "").slice(0, 4),
      make: String(v.make ?? "").slice(0, 80), model: String(v.model ?? "").slice(0, 80),
      trim: String(v.trim ?? "").slice(0, 80), mileage: String(v.mileage ?? "").slice(0, 20)
    },
    vehicleSource: input.vehicleSource === "nhtsa" ? "nhtsa" : input.vehicleSource === "synthetic example" ? "synthetic example" : "user-entered",
    vehicleFetchedAt: String(input.vehicleFetchedAt ?? "").slice(0, 40),
    recalls: Array.isArray(input.recalls) ? input.recalls.slice(0, 100).filter(r => r && typeof r === "object").map(r => ({
      component: String(r.component ?? "").slice(0, 200), summary: String(r.summary ?? "").slice(0, 1000)
    })) : [],
    recallStatus: String(input.recallStatus ?? "").slice(0, 300),
    recallAvailable: input.recallAvailable === true,
    comps: Array.isArray(input.comps) ? input.comps.slice(0, 1000).map(normalizeComp).filter(Boolean).map(x => ({ ...x, provenance: "user-entered" })) : [],
    battery: {
      state: ["unknown", "seller-claimed", "report-attached"].includes(input.battery?.state) ? input.battery.state : "unknown",
      soh: String(input.battery?.soh ?? "").slice(0, 8), source: String(input.battery?.source ?? "").slice(0, 200),
      date: String(input.battery?.date ?? "").slice(0, 30), notes: String(input.battery?.notes ?? "").slice(0, 2000)
    },
    listingText: String(input.listingText ?? "").slice(0, 10000),
    evidence: Array.isArray(input.evidence) ? input.evidence.slice(0, 1000).filter(e => e && typeof e === "object" && typeof e.claim === "string" && typeof e.source === "string").map(e => ({
      id: uid(), claim: e.claim.slice(0, 500), source: e.source.slice(0, 300), date: String(e.date ?? "").slice(0, 30), notes: String(e.notes ?? "").slice(0, 2000), provenance: "user-entered"
    })) : [],
    inspectionNotes: String(input.inspectionNotes ?? "").slice(0, 5000),
    closing: Object.fromEntries(Object.keys(d.closing).map(k => [k, input.closing?.[k] === true])),
    createdAt: String(input.createdAt ?? now()).slice(0, 40),
    updatedAt: String(input.updatedAt ?? now()).slice(0, 40),
    provenance: input.provenance === "synthetic" ? "synthetic" : "user-entered"
  };
}
let store = { version: VERSION, activeId: null, cases: [] };
let saveFailed = false;
let lastSavedRaw = null;
let externalChange = false;
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    lastSavedRaw = raw;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === VERSION && Array.isArray(parsed.cases) && parsed.cases.length <= 100) {
        store = { version: VERSION, activeId: parsed.activeId, cases: parsed.cases.map(normalizeCase) };
      } else throw new Error("Unsupported export");
    }
  } catch (_) {
    saveFailed = true;
    try { const original = localStorage.getItem(STORE_KEY); if (original) localStorage.setItem(STORE_KEY + ".bak", original); } catch (_) {}
  }
  if (!store.cases.length) { const c = blank(); store.cases.push(c); store.activeId = c.id; persist(); }
  if (!store.cases.some((c) => c.id === store.activeId)) store.activeId = store.cases[0].id;
}
function active() { return store.cases.find((c) => c.id === store.activeId); }
function persist() {
  const c = active(); if (c) c.updatedAt = now();
  try {
    if (externalChange || localStorage.getItem(STORE_KEY) !== lastSavedRaw) {
      externalChange = true; saveFailed = true;
    } else {
      const serialized = JSON.stringify(store);
      localStorage.setItem(STORE_KEY, serialized); lastSavedRaw = serialized; saveFailed = false;
    }
  } catch (_) { saveFailed = true; }
  const notice = $("storage-status");
  if (notice) notice.textContent = externalChange ? "Another tab changed these cases. Export this tab before reloading; new edits here cannot overwrite that tab." : saveFailed ? "Browser storage is unavailable. Export your case now to keep it." : "Case data is stored in this browser, unencrypted. Only a VIN you look up is sent to our server and NHTSA. Export before clearing site data.";
}
function value(id) { return $(id) ? $(id).value : ""; }
function setValue(id, v) { if ($(id)) $(id).value = v == null ? "" : String(v); }
function setText(id, v) { if ($(id)) $(id).textContent = v; }
function status(id, message, kind) {
  const el = $(id); if (!el) return;
  el.textContent = message; el.dataset.state = kind || "info"; el.classList.remove("error", "success"); if (kind === "error" || kind === "success") el.classList.add(kind);
}
function renderCases() {
  const box = $("case-list"); if (!box) return;
  box.replaceChildren();
  for (const c of store.cases) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "case-switch" + (c.id === store.activeId ? " active" : "");
    b.textContent = c.title || "Untitled case";
    b.setAttribute("aria-current", c.id === store.activeId ? "page" : "false");
    b.addEventListener("click", () => { store.activeId = c.id; persist(); populate(); });
    box.append(b);
  }
}
function populate() {
  const c = active(); if (!c) return;
  setValue("case-title", c.title); setValue("case-budget", c.budget); setValue("case-ask", c.askingPrice);
  setValue("case-mileage", c.vehicle.mileage); setValue("case-year", c.vehicle.year);
  setValue("case-make", c.vehicle.make); setValue("case-model", c.vehicle.model); setValue("vin-input", c.vehicle.vin);
  setValue("battery-state", c.battery.state); setValue("battery-soh", c.battery.soh);
  setValue("battery-source", c.battery.source); setValue("battery-date", c.battery.date);
  setValue("battery-notes", c.battery.notes); setValue("listing-text", c.listingText);
  setValue("inspection-notes", c.inspectionNotes);
  for (const k of Object.keys(c.closing)) if ($("closing-" + k)) $("closing-" + k).checked = !!c.closing[k];
  renderCases(); renderComputed();
}
function bindField(id, fn) {
  const el = $(id); if (!el) return;
  el.addEventListener("change", () => { fn(active(), el.value); persist(); renderComputed(); });
}
function addLine(parent, text, className) {
  const li = document.createElement("li"); li.textContent = text; if (className) li.className = className; parent.append(li);
}
function renderComputed() {
  const c = active(); if (!c) return;
  const vehicle = [c.vehicle.year, c.vehicle.make, c.vehicle.model, c.vehicle.trim].filter(Boolean).join(" ");
  setText("vehicle-summary", vehicle ? vehicle + (c.vehicle.vin ? " · VIN " + c.vehicle.vin : "") + " · " + (c.vehicleSource === "nhtsa" ? "NHTSA decode " + c.vehicleFetchedAt : c.vehicleSource) : "Enter a VIN or vehicle details to start.");
  const cl = $("comp-list");
  if (cl) {
    cl.replaceChildren();
    if (!c.comps.length) addLine(cl, "No buyer-entered comparable listings yet.");
    c.comps.forEach((x, i) => {
      const li = document.createElement("li");
      const label = document.createElement("span");
      label.textContent = formatUSD(x.price) + " · " + Number(x.mileage).toLocaleString() + " miles" + (x.year ? " · " + x.year : "") + (x.trim ? " · " + x.trim : "") + (x.sourceUrl ? " · " + x.sourceUrl : "") + " · buyer-entered";
      const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "Remove"; remove.className = "text-button";
      remove.addEventListener("click", () => { c.comps.splice(i, 1); persist(); renderComputed(); });
      li.append(label, remove); cl.append(li);
    });
  }
  const guidance = priceGuidance(c.comps, numeric(c.vehicle.mileage));
  const budget = numeric(c.budget); const ask = numeric(c.askingPrice);
  const budgetNote = budget > 0 && ask > 0 ? " Seller ask is " + formatUSD(Math.abs(ask - budget)) + (ask > budget ? " above" : " within") + " your entered budget before taxes and fees." : "";
  if (guidance.eligible) {
    setText("price-output", "Buyer-entered comps (" + guidance.count + "): middle " + formatUSD(guidance.median) + "; indicative range " + formatUSD(guidance.low) + "–" + formatUSD(guidance.high) + ". Check trim, condition, location and battery evidence before using this range." + budgetNote);
  } else {
    setText("price-output", (guidance.reason || "Add valid comparable listings.") + " No market appraisal or live listing feed is connected." + budgetNote);
  }
  const ladder = offerLadder(guidance, numeric(c.askingPrice));
  setText("offer-output", ladder.eligible ? "Draft offer ladder from your comps: open " + formatUSD(ladder.open) + " · target " + formatUSD(ladder.target) + " · walk-away " + formatUSD(ladder.walkAway) + ". You decide whether to make any offer; nothing is sent." : (guidance.eligible ? ladder.reason : guidance.reason) + " Nothing is sent.");
  const flags = scanListing(c.listingText || "");
  const scan = $("scan-results");
  if (scan) {
    scan.replaceChildren();
    if (!c.listingText.trim()) addLine(scan, "Paste listing text to scan for indicators.");
    else if (!flags.length) addLine(scan, "No configured indicators found. This does not verify the seller or vehicle.");
    flags.forEach((f) => addLine(scan, f.explanation + " — “" + f.snippet + "”"));
  }
  const ev = $("evidence-list");
  if (ev) {
    ev.replaceChildren();
    if (!c.evidence.length) addLine(ev, "No evidence recorded yet.");
    c.evidence.forEach((e, i) => {
      const li = document.createElement("li");
      const span = document.createElement("span");
      span.textContent = e.claim + " · " + e.source + " · " + e.date + " · buyer-entered";
      const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "Remove"; remove.className = "text-button";
      remove.addEventListener("click", () => { c.evidence.splice(i, 1); persist(); renderComputed(); });
      li.append(span, remove); ev.append(li);
    });
  }
  const done = Object.values(c.closing).filter(Boolean).length;
  setText("closing-status", done + " of 5 manual closing checks recorded. " + (done === 5 ? "Review every source and fee before deciding." : "Keep gathering evidence before closing.") + ((c.battery.state === "unknown" || c.battery.state === "seller-claimed") ? " Ask for a battery health report before any deposit." : ""));
  const rb = $("recall-results");
  if (rb) {
    rb.replaceChildren();
    if (c.recallStatus) addLine(rb, c.recallStatus);
    c.recalls.forEach((r) => addLine(rb, (r.component || "Campaign") + ": " + (r.summary || "See NHTSA for details.")));
  }
}
function saveFields() {
  const fields = {
    "case-title": (c, v) => { c.title = v.slice(0, 100); renderCases(); },
    "case-budget": (c, v) => { c.budget = v; },
    "case-ask": (c, v) => { c.askingPrice = v; },
    "case-mileage": (c, v) => { c.vehicle.mileage = v; },
    "case-year": (c, v) => { c.vehicle.year = v; c.vehicleSource = "user-entered"; c.vehicleFetchedAt = ""; c.vehicle.trim = ""; c.recalls = []; c.recallStatus = ""; c.recallAvailable = false; },
    "case-make": (c, v) => { c.vehicle.make = v.slice(0, 80); c.vehicleSource = "user-entered"; c.vehicleFetchedAt = ""; c.vehicle.trim = ""; c.recalls = []; c.recallStatus = ""; c.recallAvailable = false; },
    "case-model": (c, v) => { c.vehicle.model = v.slice(0, 80); c.vehicleSource = "user-entered"; c.vehicleFetchedAt = ""; c.vehicle.trim = ""; c.recalls = []; c.recallStatus = ""; c.recallAvailable = false; },
    "battery-state": (c, v) => { c.battery.state = ["unknown", "seller-claimed", "report-attached"].includes(v) ? v : "unknown"; },
    "battery-soh": (c, v) => { c.battery.soh = v; },
    "battery-source": (c, v) => { c.battery.source = v.slice(0, 200); },
    "battery-date": (c, v) => { c.battery.date = v; },
    "battery-notes": (c, v) => { c.battery.notes = v.slice(0, 2000); },
    "listing-text": (c, v) => { c.listingText = v.slice(0, 10000); },
    "inspection-notes": (c, v) => { c.inspectionNotes = v.slice(0, 5000); }
  };
  for (const [id, fn] of Object.entries(fields)) bindField(id, fn);
  bindField("vin-input", (c, v) => { const vin = v.trim().toUpperCase().slice(0, 17); if (vin !== c.vehicle.vin) { c.vehicleSource = "user-entered"; c.vehicleFetchedAt = ""; c.vehicle.trim = ""; } c.vehicle.vin = vin; c.recalls = []; c.recallStatus = ""; c.recallAvailable = false; });
  for (const k of ["title", "inspection", "odometer", "insurance", "fees"]) {
    const el = $("closing-" + k); if (!el) continue;
    el.addEventListener("change", () => { active().closing[k] = el.checked; persist(); renderComputed(); });
  }
}
async function decodeVin() {
  const checked = validateVin(value("vin-input"));
  if (!checked.valid) { status("vin-status", checked.error || "Enter a valid 17-character VIN.", "error"); return; }
  const c = active(); const selectedId = c.id;
  const button = $("vin-decode"); if (button) button.disabled = true;
  status("vin-status", "Looking up NHTSA vehicle data…", "loading");
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch("/api/vin?vin=" + encodeURIComponent(checked.normalized), { signal: controller.signal });
    const data = await response.json();
    if (!response.ok || !data.ok) { const error = new Error(data.error || "NHTSA lookup unavailable"); error.status = response.status; throw error; }
    if (active().id !== selectedId) return;
    const decoded = data.vehicle || {};
    c.vehicle.trim = "";
    for (const k of ["year", "make", "model", "trim"]) if (decoded[k] != null && String(decoded[k]).trim()) c.vehicle[k] = String(decoded[k]).slice(0, 80);
    c.vehicle.vin = checked.normalized;
    c.vehicleSource = "nhtsa"; c.vehicleFetchedAt = data.source && data.source.fetchedAt || now();
    c.recalls = Array.isArray(data.recalls) ? data.recalls : [];
    c.recallAvailable = data.source && data.source.recallsAvailable === true;
    c.recallStatus = c.recallAvailable ? "Campaigns for " + [c.vehicle.year, c.vehicle.make, c.vehicle.model].filter(Boolean).join(" ") + "; open status for this VIN is not confirmed." : "Model-year recall data is unavailable. Open status for this VIN is not confirmed.";
    status("vin-status", c.recallAvailable ? "Vehicle decoded from NHTSA. Model-year campaign data is shown below." : "Vehicle decoded from NHTSA. Recall campaigns are temporarily unavailable.", "success");
    persist(); populate();
  } catch (e) {
    status("vin-status", e.status === 422 ? e.message + " You can enter vehicle details manually." : "Decode unavailable. You can enter vehicle details manually and keep working.", "error");
  } finally { clearTimeout(timer); if (button) button.disabled = false; }
}
function addComp(event) {
  event.preventDefault();
  const c = active();
  const comp = normalizeComp({ price: value("comp-price"), mileage: value("comp-mileage"), year: value("comp-year"), trim: value("comp-trim"), sourceUrl: value("comp-source") });
  if (!comp) { status("comp-status", "Enter a positive price and nonnegative mileage.", "error"); return; }
  c.comps.push({ ...comp, id: uid(), provenance: "user-entered", createdAt: now() }); persist(); $("comp-form").reset(); status("comp-status", "Comparable added as buyer-entered evidence.", "success"); renderComputed();
}
function addEvidence(event) {
  event.preventDefault();
  const c = active(); const claim = value("evidence-claim").trim(); const source = value("evidence-source").trim();
  if (!claim || !source) { status("evidence-status", "Add both a claim and its source.", "error"); return; }
  c.evidence.push({ id: uid(), claim: claim.slice(0, 500), source: source.slice(0, 300), date: value("evidence-date") || new Date().toISOString().slice(0,10), notes: value("evidence-notes").slice(0, 2000), provenance: "user-entered" });
  persist(); $("evidence-form").reset(); status("evidence-status", "Evidence note added.", "success"); renderComputed();
}
function exportCases() {
  const blob = new Blob([JSON.stringify(store, null, 2)], { type: "application/json" });
  const link = document.createElement("a"); link.href = URL.createObjectURL(blob);
  link.download = "voltproof-cases-" + new Date().toISOString().slice(0,10) + ".json";
  link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function validImport(obj) {
  if (!obj || obj.version !== VERSION || !Array.isArray(obj.cases) || obj.cases.length > 100) return false;
  return obj.cases.every((c) => c && typeof c.id === "string" && c.id.length < 100 && typeof c.title === "string" && c.title.length < 101 && c.vehicle && typeof c.vehicle === "object" && Array.isArray(c.comps) && c.comps.length < 1000 && Array.isArray(c.evidence) && c.evidence.length < 1000 && c.battery && typeof c.battery === "object" && c.closing && typeof c.closing === "object");
}
async function importCases(event) {
  const file = event.target.files && event.target.files[0]; if (!file) return;
  if (file.size > 2 * 1024 * 1024) { status("import-status", "Import exceeds the 2 MB limit.", "error"); return; }
  try {
    const parsed = JSON.parse(await file.text());
    if (!validImport(parsed)) throw new Error("Invalid or unsupported case export.");
    const seen = new Set(store.cases.map((c) => c.id));
    if (store.cases.length + parsed.cases.length > 100) throw new Error("Too many cases");
    const incoming = parsed.cases.map((c) => {
      const copy = normalizeCase(c); if (seen.has(copy.id)) copy.id = uid(); seen.add(copy.id); return copy;
    });
    store.cases.push(...incoming); store.activeId = incoming[0] ? incoming[0].id : store.activeId;
    persist(); populate(); status("import-status", saveFailed ? "Import loaded in memory, but browser storage failed. Export now." : incoming.length + " case(s) imported.", saveFailed ? "error" : "success");
  } catch (_) { status("import-status", "Import rejected. No cases were added.", "error"); }
  event.target.value = "";
}
function printBrief() {
  const c = active(); if (!c) return;
  const guide = priceGuidance(c.comps, numeric(c.vehicle.mileage));
  const el = $("print-brief");
  if (el) {
    const lines = [
      "VoltProof · pre-inspection checklist",
      c.title,
      [c.vehicle.year, c.vehicle.make, c.vehicle.model].filter(Boolean).join(" ") + (c.vehicle.vin ? " · VIN " + c.vehicle.vin : ""),
      "As of " + new Date().toLocaleString(),
      "Vehicle details source: " + c.vehicleSource,
      "Asking price: " + (Number(c.askingPrice) ? formatUSD(Number(c.askingPrice)) : "not entered"),
      "Comparison range: " + (guide.eligible ? formatUSD(guide.low) + "–" + formatUSD(guide.high) + " (buyer-entered listings)" : "insufficient buyer-entered comps"),
      "Battery: " + c.battery.state + (c.battery.soh ? ", reported SOH " + c.battery.soh + "%" : ""),
      "Battery source: " + (c.battery.source || "not recorded"),
      "Inspection focus: battery report and method, charging behavior, thermal system, tires, brakes, underbody and recall status.",
      "Model-year recall campaigns: " + (c.recallAvailable ? c.recalls.length + " (VIN open status not confirmed)" : c.recallStatus ? "unavailable" : "not checked"),
      "Inspection notes: " + (c.inspectionNotes || "none"),
      "Closing checks: " + (Object.entries(c.closing).filter(([,v]) => v).map(([k]) => k).join(", ") || "none recorded"),
      "Informational tool only. Not an appraisal, dealer verification, legal advice or an inspection."
    ];
    el.textContent = lines.join("\n\n");
  }
  window.print();
}
function init() {
  load(); saveFields(); populate();
  window.addEventListener("storage", (event) => { if (event.key === STORE_KEY && event.newValue !== lastSavedRaw) { externalChange = true; const notice = $("storage-status"); if (notice) notice.textContent = "Another tab changed these cases. Export this tab before reloading; new edits here cannot overwrite that tab."; } });
  if ($("new-case")) $("new-case").addEventListener("click", () => { const c = blank(); store.cases.push(c); store.activeId = c.id; persist(); populate(); });
  if ($("demo-load")) $("demo-load").addEventListener("click", () => {
    const c = blank(); c.title = "Sample · 2022 Bolt EV"; c.vehicle = { vin: "", year: 2022, make: "Chevrolet", model: "Bolt EV", trim: "2LT", mileage: 34000 };
    c.vehicleSource = "synthetic example"; c.askingPrice = 17450; c.listingText = "2022 Bolt EV 2LT, 34k miles. Seller says battery is fine. Sold as-is.";
    c.inspectionNotes = "Ask for a dated high-voltage battery state-of-health report and verify recall status by VIN.";
    c.provenance = "synthetic"; store.cases.push(c); store.activeId = c.id; persist(); populate();
  });
  if ($("vin-decode")) $("vin-decode").addEventListener("click", decodeVin);
  if ($("comp-form")) $("comp-form").addEventListener("submit", addComp);
  if ($("evidence-form")) $("evidence-form").addEventListener("submit", addEvidence);
  if ($("scan-btn")) $("scan-btn").addEventListener("click", () => { active().listingText = value("listing-text"); persist(); renderComputed(); });
  if ($("export-btn")) $("export-btn").addEventListener("click", exportCases);
  if ($("import-input")) $("import-input").addEventListener("change", importCases);
  if ($("print-btn")) $("print-btn").addEventListener("click", printBrief);
  if ($("clear-btn")) $("clear-btn").addEventListener("click", () => {
    if (!confirm("Delete every VoltProof case saved in this browser? Export first if you need a copy.")) return;
    const c = blank(); store = { version: VERSION, activeId: c.id, cases: [c] }; persist(); populate();
  });
}
init();
