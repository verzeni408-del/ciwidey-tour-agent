"use strict";
/* Ciwidey Tour Agent runtime: runs the published agent network in the browser.
   OpenAI-compatible tool loop, sub-agent delegation, grounded site actions,
   visitor confirmation before the one irreversible action. MIT. */
const DESTINATIONS = [
  { id: "kawah_putih", name: "Kawah Putih", kind: "volcano lake", drive_min_from_soreang: 75, ticket_idr: 30000, photo_stop_idr: 20000, hours: "07:00-17:00", note: "Milky turquoise crater lake; fog often rolls in after 15:00, so visit before noon for photos." },
  { id: "ranca_upas", name: "Ranca Upas", kind: "deer park and hot spring", drive_min_from_soreang: 85, ticket_idr: 25000, photo_stop_idr: 0, hours: "08:00-17:00", note: "Feed tame deer, soak in the hot spring pool, big lawns for families." },
  { id: "situ_patenggang", name: "Situ Patenggang", kind: "lake", drive_min_from_soreang: 100, ticket_idr: 20000, photo_stop_idr: 15000, hours: "08:00-17:00", note: "Calm lake among tea hills, boat rides to the Love Stone island." },
  { id: "kebun_teh_rancabali", name: "Rancabali Tea Gardens", kind: "tea plantation", drive_min_from_soreang: 60, ticket_idr: 10000, photo_stop_idr: 20000, hours: "06:00-18:00", note: "Endless green tea terraces on the climb from Soreang; best photo stop on the way up." },
  { id: "kebun_stroberi", name: "Ciwidey Strawberry Farm", kind: "pick-your-own farm", drive_min_from_soreang: 70, ticket_idr: 15000, photo_stop_idr: 0, hours: "08:00-17:00", note: "Pick your own strawberries, pay by weight; kids love it." },
  { id: "ciwalini", name: "Ciwalini Hot Spring", kind: "hot spring", drive_min_from_soreang: 90, ticket_idr: 20000, photo_stop_idr: 0, hours: "07:00-18:00", note: "Warm mineral pools under pine trees; a relaxing last stop before driving down." }
];
const CAR_DAY_IDR = 450000, FUEL_IDR = 150000;
const state = { itinerary: [], booking: null };
const $ = (id) => document.getElementById(id);
const fmt = (n) => "Rp" + n.toLocaleString("id-ID");

function renderDestinations() {
  $("dest").innerHTML = DESTINATIONS.map((d) =>
    `<div class="d"><b>${d.name}</b> <span class="tag">${d.kind}</span>
     <p>${d.note}</p><p>${d.drive_min_from_soreang} min from Soreang · ${d.hours} · ticket ${fmt(d.ticket_idr)}</p></div>`).join("");
}
function renderItinerary() {
  const ul = $("itin");
  if (!state.itinerary.length) { ul.innerHTML = '<li style="color:var(--mut)">Nothing yet — ask the guide to add stops.</li>'; $("estimate").textContent = ""; return; }
  ul.innerHTML = state.itinerary.map((id) => `<li>${DESTINATIONS.find((d) => d.id === id).name}</li>`).join("");
  const e = estimate(state.itinerary, 4);
  $("estimate").textContent = `Estimate for 4 people: ${fmt(e.total_idr)} total, ${fmt(e.per_person_idr)} per person (demo prices).`;
}
function estimate(stops, people) {
  const chosen = stops.map((id) => DESTINATIONS.find((d) => d.id === id)).filter(Boolean);
  const tickets = chosen.reduce((s, d) => s + d.ticket_idr, 0) * people;
  const photos = chosen.reduce((s, d) => s + d.photo_stop_idr, 0);
  const total = tickets + photos + CAR_DAY_IDR + FUEL_IDR;
  return { stops: chosen.map((d) => d.name), people, tickets_idr: tickets, photo_stops_idr: photos, car_and_fuel_idr: CAR_DAY_IDR + FUEL_IDR, total_idr: total, per_person_idr: Math.round(total / people), note: "Demo estimate in Indonesian rupiah. Payment is not taken on this site." };
}
function askConfirm(title, body) {
  return new Promise((resolve) => {
    const dlg = $("confirm");
    $("confirm-title").textContent = title;
    $("confirm-body").textContent = body;
    const done = (v) => { dlg.close(); resolve(v); };
    $("confirm-yes").onclick = () => done(true);
    $("confirm-no").onclick = () => done(false);
    dlg.oncancel = () => resolve(false);
    dlg.showModal();
  });
}
const ACTIONS = {
  website_get_site_state: { description: "Read this site's current state: itinerary stops, any saved booking request, and the tour basics.", parameters: { type: "object", properties: {} },
    run: async () => ({ status: "succeeded", result: { ok: true, base: "Terminal Soreang, West Java", itinerary: state.itinerary, booking_request: state.booking, car_day_idr: CAR_DAY_IDR, fuel_idr: FUEL_IDR } }) },
  website_list_destinations: { description: "List the tour destinations this site offers, with drive time from Soreang, opening hours and ticket price.", parameters: { type: "object", properties: { interest: { type: "string", description: "Optional interest such as nature, photos, hot spring, family." } } },
    run: async () => ({ status: "succeeded", result: { ok: true, destinations: DESTINATIONS } }) },
  website_estimate_trip: { description: "Estimate the rupiah budget for a set of destination ids and a group size.", parameters: { type: "object", properties: { stops: { type: "array", items: { type: "string" }, description: "Destination ids, e.g. kawah_putih." }, people: { type: "integer", description: "Group size." } }, required: ["stops", "people"] },
    run: async (a) => ({ status: "succeeded", result: { ok: true, ...estimate(a.stops || [], Math.max(1, a.people || 1)) } }) },
  website_add_to_itinerary: { description: "Add one destination id to the visitor's itinerary shown on the page.", parameters: { type: "object", properties: { destination_id: { type: "string" } }, required: ["destination_id"] },
    run: async (a) => {
      const d = DESTINATIONS.find((x) => x.id === a.destination_id);
      if (!d) return { status: "succeeded", result: { ok: false, reason: "Unknown destination id: " + a.destination_id } };
      if (!state.itinerary.includes(d.id)) state.itinerary.push(d.id);
      renderItinerary();
      return { status: "succeeded", result: { ok: true, added: d.name, itinerary: state.itinerary } };
    } },
  website_save_booking_request: { description: "Save a booking request (name, date, people, current itinerary). Irreversible: the browser asks the visitor to confirm first. No payment is taken.", parameters: { type: "object", properties: { name: { type: "string" }, date: { type: "string", description: "Tour date, e.g. 2027-01-16." }, people: { type: "integer" } }, required: ["name", "date", "people"] },
    run: async (a) => {
      const ok = await askConfirm("Save this booking request?",
        `${a.name}, ${a.date}, ${a.people} people. Stops: ${state.itinerary.join(", ") || "to be agreed"}. This saves a request on this page; no payment is taken and the operator confirms later.`);
      if (!ok) return { status: "cancelled", result: { ok: false, reason: "The visitor declined. Nothing was saved." } };
      state.booking = { name: a.name, date: a.date, people: a.people, stops: [...state.itinerary], code: "CT-" + Math.random().toString(36).slice(2, 8).toUpperCase() };
      return { status: "succeeded", result: { ok: true, booking_request: state.booking } };
    } }
};

let network = null;
async function loadNetwork() {
  const manifest = await (await fetch("agent-manifest.json")).json();
  const entry = manifest.networks[0];
  network = await (await fetch(entry.hocon)).json();
  network.front = entry.front_man;
  return network;
}
function agentByName(name) { return network.tools.find((t) => t.name === name && t.instructions); }
function toolSchemas(agent) {
  return (agent.tools || []).map((name) => {
    if (ACTIONS[name]) return { type: "function", function: { name, description: ACTIONS[name].description, parameters: ACTIONS[name].parameters } };
    const sub = agentByName(name);
    if (sub) return { type: "function", function: { name, description: sub.function.description, parameters: sub.function.parameters } };
    return null;
  }).filter(Boolean);
}
const PRESETS = {
  otari: ["https://api.otari.ai/api/v1", "alibaba/qwen3.8-flash"],
  adaption: ["https://api.prod.adaptionlabs.ai/api/v1", "deepseek-v4.1-flash-1017"],
  openai: ["https://api.openai.com/v1", "gpt-5.2"],
  openrouter: ["https://openrouter.ai/api/v1", "qwen/qwen3.8-flash"]
};
function settings() {
  return { base: $("baseurl").value.replace(/\/$/, ""), model: $("model").value.trim(), key: $("ns-key").value.trim() };
}
async function modelCall(messages, tools) {
  const s = settings();
  if (!s.key) throw new Error("Add your API key in AI model settings first, then Save and start.");
  const res = await fetch(s.base + "/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + s.key },
    body: JSON.stringify({ model: s.model, messages, tools, tool_choice: "auto" })
  });
  if (!res.ok) throw new Error("Model router answered " + res.status + ". Check the key, model and provider URL.");
  const data = await res.json();
  return data.choices[0].message;
}
async function runAgent(agentName, userText, depth, trace) {
  const agent = agentByName(agentName);
  const messages = [{ role: "system", content: agent.instructions }, { role: "user", content: userText }];
  for (let step = 0; step < 8; step++) {
    const msg = await modelCall(messages, toolSchemas(agent));
    if (!msg.tool_calls || !msg.tool_calls.length) return msg.content || "";
    messages.push(msg);
    for (const call of msg.tool_calls) {
      const name = call.function.name;
      let args = {};
      try { args = JSON.parse(call.function.arguments || "{}"); } catch (e) { /* keep {} */ }
      trace(name);
      let result;
      if (ACTIONS[name]) result = await ACTIONS[name].run(args);
      else if (agentByName(name) && depth < 2) result = { status: "succeeded", result: { ok: true, answer: await runAgent(name, args.request || userText, depth + 1, trace) } };
      else result = { status: "succeeded", result: { ok: false, reason: "Unknown tool " + name } };
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
    }
  }
  return "I ran out of steps on that one — please ask again more simply.";
}
function addMsg(cls, text) {
  const p = document.createElement("p");
  p.className = "msg " + cls;
  const span = document.createElement("span");
  span.textContent = text;
  p.appendChild(span);
  $("chat").appendChild(p);
  $("chat").scrollTop = $("chat").scrollHeight;
  return span;
}
async function send() {
  const text = $("ns-input").value.trim();
  if (!text) return;
  $("ns-input").value = "";
  addMsg("me", text);
  const traceSpan = addMsg("ai", "…");
  const used = [];
  try {
    if (!network) await loadNetwork();
    const answer = await runAgent(network.front, text, 0, (n) => { used.push(n); traceSpan.textContent = "Working: " + used.join(" → "); });
    traceSpan.textContent = (used.length ? "[" + used.join(" → ") + "]\n" : "") + answer;
  } catch (err) {
    traceSpan.textContent = String(err.message || err);
  }
  $("chat").scrollTop = $("chat").scrollHeight;
}
$("ns-send").addEventListener("click", send);
$("ns-input").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
document.querySelectorAll("[data-q]").forEach((b) => b.addEventListener("click", () => { $("ns-input").value = b.dataset.q; send(); }));
$("provider").addEventListener("change", () => {
  const p = PRESETS[$("provider").value];
  if (p) { $("baseurl").value = p[0]; $("model").value = p[1]; }
});
$("ns-apply").addEventListener("click", () => {
  localStorage.setItem("ciwidey-agent-setup", JSON.stringify({ provider: $("provider").value, base: $("baseurl").value, model: $("model").value, key: $("ns-key").value }));
  $("setup-note").textContent = "Saved in this browser. Ask the guide anything.";
});
$("ns-delete").addEventListener("click", () => {
  localStorage.removeItem("ciwidey-agent-setup");
  $("ns-key").value = "";
  $("setup-note").textContent = "Setup deleted from this browser.";
});
try {
  const saved = JSON.parse(localStorage.getItem("ciwidey-agent-setup") || "null");
  if (saved) { $("provider").value = saved.provider || "otari"; $("baseurl").value = saved.base; $("model").value = saved.model; $("ns-key").value = saved.key || ""; }
} catch (e) { /* fresh visit */ }
renderDestinations();
renderItinerary();
loadNetwork().catch(() => {});
