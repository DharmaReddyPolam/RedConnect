// server.js - RedConnect backend (ML integrated)
// Note: place ml_dataset_2500.json in same folder as this file.

import express from "express";
import cors from "cors";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import nodemailer from "nodemailer";

const app = express();
const PORT = process.env.PORT || 4000;
const DB_FILE = path.join(process.cwd(), "db.json");
const ML_FILE = path.join(process.cwd(), "ml_dataset_2500.json");

app.use(cors());
app.use(express.json());

/**
 * EMAIL CONFIG (Gmail SMTP)
 * Set env vars GMAIL_USER and GMAIL_PASS if you want real email sending.
 */
const GMAIL_USER = process.env.GMAIL_USER || "";
const GMAIL_PASS = process.env.GMAIL_PASS || "";

let mailer = null;
if (GMAIL_USER && GMAIL_PASS) {
  mailer = nodemailer.createTransport({
    service: "gmail",
    auth: { user: GMAIL_USER, pass: GMAIL_PASS }
  });
} else {
  console.warn("GMAIL_USER / GMAIL_PASS not set — emails will be simulated in console.");
}

// ---------------- DB helpers ----------------
async function readDB() {
  try {
    const txt = await fs.readFile(DB_FILE, "utf8");
    return JSON.parse(txt);
  } catch (e) {
    const initial = { users: [], donors: [], requests: [], activity: [] };
    await fs.writeFile(DB_FILE, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
}
async function writeDB(db) { await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2), "utf8"); }

function id() { return crypto.randomUUID(); }
function normalizeCity(city = "") { return (city || "").toString().trim().toLowerCase().replace(/\./g, "").replace(/\s+/g, " "); }
function normalizePincode(p = "") { return (p || "").toString().trim(); }

const CITY_GROUPS = { hyderabad: "hyderabad", secunderabad: "hyderabad", warangal: "warangal", hanamkonda: "warangal" };
function getCityGroup(city) { const c = normalizeCity(city); return CITY_GROUPS[c] || c; }

// ---------------- Levenshtein / similarity (kept in case) ----------------
function levenshtein(a = "", b = "") {
  a = a + ""; b = b + ""; const m = a.length, n = b.length;
  if (m === 0) return n; if (n === 0) return m;
  const dp = Array.from({length: m+1}, () => new Array(n+1));
  for (let i=0;i<=m;i++) dp[i][0]=i; for (let j=0;j<=n;j++) dp[0][j]=j;
  for (let i=1;i<=m;i++) for (let j=1;j<=n;j++){
    const cost = a[i-1] === b[j-1] ? 0 : 1;
    dp[i][j] = Math.min(dp[i-1][j]+1, dp[i][j-1]+1, dp[i-1][j-1]+cost);
  }
  return dp[m][n];
}
function similarityScore(a = "", b = "") {
  a = normalizeCity(a); b = normalizeCity(b);
  if (!a && !b) return 0; if (a === b) return 1.0;
  const maxLen = Math.max(a.length, b.length); if (maxLen === 0) return 0;
  const dist = levenshtein(a, b);
  return Math.max(0, 1 - (dist / maxLen));
}

// ---------------- Simple auth token helpers ----------------
function makeToken(user) { return Buffer.from(`${user.id}:${user.email}`).toString("base64"); }
function parseToken(token) { try { const dec = Buffer.from(token, "base64").toString("utf8"); const [uid, email] = dec.split(":"); return { id: uid, email }; } catch (e) { return null; } }
async function getUserFromReq(req) {
  try {
    const header = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!header) return null;
    const info = parseToken(header);
    if (!info) return null;
    const db = await readDB();
    return db.users.find(x => x.id === info.id && x.email === info.email) || null;
  } catch (e) { return null; }
}

// ---------------- Seed admin if missing ----------------
async function ensureAdmin() {
  const db = await readDB();
  if (!db.users.some(u => u.email === "admin@redconnect.local")) {
    db.users.push({ id: id(), name: "Admin", email: "admin@redconnect.local", password: "adminpass", role: "admin" });
    await writeDB(db);
    console.log("Seeded admin: admin@redconnect.local / adminpass");
  }
}
ensureAdmin();

// ---------------- Email helper ----------------
async function sendEmail(to, subject, htmlBody, textBody) {
  if (mailer) {
    const info = await mailer.sendMail({ from: GMAIL_USER, to, subject, text: textBody || subject, html: htmlBody });
    console.log("Email sent:", info.messageId, "to", to);
    return info;
  } else {
    console.log("=== EMAIL SIMULATED ===");
    console.log("To:", to);
    console.log("Subject:", subject);
    console.log("Body (text):", textBody || subject);
    console.log("=======================");
    return { simulated: true };
  }
}

// ---------------- ML dataset loader ----------------
let ML_DATASET = [];
async function loadMLDataset() {
  try {
    const txt = await fs.readFile(ML_FILE, "utf8");
    ML_DATASET = JSON.parse(txt);
    console.log("ML Dataset loaded:", ML_DATASET.length, "rows");
  } catch (e) {
    console.warn("ML dataset not found or unreadable:", e.message || e);
    ML_DATASET = [];
  }
}
loadMLDataset();

// ---------------- ML utilities ----------------
function detectTier(city) {
  if (!city) return "village";
  const c = city.toLowerCase();
  if (["hyderabad","delhi","mumbai","bangalore","chennai","pune","kolkata","ahmedabad","surat","jaipur"].includes(c)) return "metro";
  if (["warangal","visakhapatnam","nagpur","lucknow","kanpur","indore","bhopal","coimbatore","vijayawada","mysore"].includes(c)) return "tier2";
  if (["kadapa","kurnool","nizamabad","karimnagar","nalgonda","khammam","adilabad","mahbubnagar"].includes(c)) return "tier3";
  return "village";
}

// fallback rule-based urgency (keeps behavior if ML missing)
function computeUrgencyScoreRule(request, donorsCount) {
  let score = 0;
  const units = Number(request.units) || 1;
  score += Math.min(units * 10, 30);

  const city = (request.location || "").toLowerCase();
  if (["hyderabad","delhi","mumbai","bangalore","chennai","pune","kolkata","ahmedabad"].includes(city)) score += 20;
  else if (["warangal","visakhapatnam","nagpur","indore","bhopal","mysore","vijayawada"].includes(city)) score += 10;
  else score += 5;

  if ((donorsCount || 0) === 0) score += 30;
  else if (donorsCount <= 2) score += 15;
  else score += 5;

  const ageHours = (Date.now() - new Date(request.createdAt)) / (1000 * 60 * 60);
  if (ageHours >= 24) score += 20;
  else if (ageHours >= 6) score += 10;

  // clamp & round
  score = Math.max(0, Math.min(100, Math.round(score + (Math.random()*4 - 2))));
  return score;
}

// nearest-neighbor-ish predictor using ML_DATASET
function predictUrgency(request, donorsCount) {
  try {
    if (!ML_DATASET || ML_DATASET.length === 0) {
      // fallback to rule
      return computeUrgencyScoreRule(request, donorsCount);
    }

    const reqUnits = Number(request.units) || 1;
    const reqAge = Math.floor((Date.now() - new Date(request.createdAt)) / (1000 * 60 * 60));
    const reqTier = detectTier(request.location);

    // distance weighting: lower is better
    const tierOrder = { metro: 1, tier2: 2, tier3: 3, village: 4 };

    function dist(row) {
      let d = 0;
      d += Math.abs(row.unitsRequired - reqUnits) * 2.0;
      d += Math.abs(row.matchingDonors - donorsCount) * 1.3;
      d += Math.abs(row.requestAgeHours - reqAge) * 0.45;
      d += Math.abs((tierOrder[row.tier]||3) - (tierOrder[reqTier]||3)) * 3.0;
      // small city name similarity bonus (if same)
      if ((row.city || "").toLowerCase() === (request.location || "").toLowerCase()) d -= 1.5;
      return d;
    }

    // find 5 nearest neighbors and average their urgencyScore
    const sorted = ML_DATASET.slice().sort((a,b) => dist(a) - dist(b)).slice(0, 7);
    if (!sorted.length) return computeUrgencyScoreRule(request, donorsCount);

    const avg = Math.round(sorted.reduce((s,x) => s + (x.urgencyScore || 0), 0) / sorted.length);
    return Math.max(0, Math.min(100, avg));
  } catch (e) {
    console.error("predictUrgency error:", e);
    return computeUrgencyScoreRule(request, donorsCount);
  }
}

function classifyUrgencyLevel(score) {
  const s = Number(score) || 0;
  if (s >= 80) return "Critical";
  if (s >= 60) return "High";
  if (s >= 40) return "Medium";
  return "Low";
}

// ---------------- ROUTES ----------------

// auth
app.post("/auth/signup", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: "Missing fields" });
  const db = await readDB();
  if (db.users.find(u => u.email === email)) return res.status(400).json({ error: "Email exists" });
  const newUser = { id: id(), name, email, password, role: "user" };
  db.users.push(newUser); await writeDB(db);
  res.json({ ok:true, user: { id: newUser.id, name: newUser.name, email: newUser.email, role: newUser.role }});
});

app.post("/auth/login", async (req, res) => {
  const { email, password } = req.body;
  const db = await readDB();
  const user = db.users.find(u => u.email === email && u.password === password);
  if (!user) return res.status(401).json({ error: "Invalid credentials" });
  const token = makeToken(user);
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role }});
});

// donors
app.get("/donors", async (req, res) => {
  const db = await readDB();
  res.json(db.donors || []);
});

app.get("/my/donors/:uid", async (req, res) => {
  const db = await readDB();
  const items = (db.donors || []).filter(d => d.createdBy === req.params.uid);
  res.json(items);
});

app.post("/donors", async (req, res) => {
  const { name, blood, location, pincode, contact, units } = req.body;
  if (!name || !blood || !location) return res.status(400).json({ error: "Missing fields" });
  const user = await getUserFromReq(req);
  const db = await readDB();
  const donor = {
    id: id(), name, blood, location, pincode: pincode ? pincode.toString() : "", contact, units: Number(units) || 1,
    createdAt: new Date().toISOString(),
    createdBy: user ? user.id : null
  };
  db.donors.push(donor);
  db.activity = db.activity || [];
  db.activity.push({ id: id(), userId: user ? user.id : null, type: "donor-added", details: { donorId: donor.id, name: donor.name, blood: donor.blood, units: donor.units }, at: new Date().toISOString() });
  await writeDB(db);
  res.json({ ok:true, donor });
});

app.delete("/donors/:id", async (req, res) => {
  const db = await readDB();
  db.donors = db.donors.filter(d => d.id !== req.params.id);
  await writeDB(db);
  res.json({ ok:true });
});

// requests
app.get("/requests", async (req, res) => {
  const db = await readDB();
  const donors = db.donors || [];
  const enriched = (db.requests || []).map(r => {
    const donorCount = donors.filter(d => d.blood === r.blood && (d.units || 0) > 0).length;
    const score = predictUrgency(r, donorCount);
    return { ...r, mlUrgency: score, urgencyLevel: classifyUrgencyLevel(score) };
  });
  res.json(enriched);
});

app.get("/my/requests/:uid", async (req, res) => {
  const db = await readDB();
  const items = (db.requests || []).filter(r => r.createdBy === req.params.uid);
  const donors = db.donors || [];
  const enriched = items.map(r => {
    const donorCount = donors.filter(d => d.blood === r.blood && (d.units || 0) > 0).length;
    const score = predictUrgency(r, donorCount);
    return { ...r, mlUrgency: score, urgencyLevel: classifyUrgencyLevel(score) };
  });
  res.json(enriched);
});

// request detail
app.get("/requests/:id", async (req, res) => {
  const db = await readDB();
  const r = db.requests.find(x => x.id === req.params.id);
  if (!r) return res.status(404).json({ error: "Request not found" });
  const donors = db.donors || [];
  const donorCount = donors.filter(d => d.blood === r.blood && (d.units || 0) > 0).length;
  r.mlUrgency = predictUrgency(r, donorCount);
  r.urgencyLevel = classifyUrgencyLevel(r.mlUrgency);
  res.json(r);
});

// create request
app.post("/requests", async (req, res) => {
  const { patient, blood, units, location, pincode, contact } = req.body;
  if (!patient || !blood || !location) return res.status(400).json({ error: "Missing fields" });
  const user = await getUserFromReq(req);
  const db = await readDB();
  const request = {
    id: id(), patient, blood, units: Number(units) || 1, location, pincode: pincode ? pincode.toString() : "", contact,
    status: "pending", createdAt: new Date().toISOString(), createdBy: user ? user.id : null
  };
  db.requests.push(request);
  db.activity = db.activity || [];
  db.activity.push({ id: id(), userId: user ? user.id : null, type: "request-made", details: { requestId: request.id, patient: request.patient, blood: request.blood, units: request.units }, at: new Date().toISOString() });
  await writeDB(db);
  res.json({ ok:true, request });
});

app.delete("/requests/:id", async (req, res) => {
  const db = await readDB();
  db.requests = db.requests.filter(r => r.id !== req.params.id);
  await writeDB(db);
  res.json({ ok:true });
});

// cancel request
app.post("/requests/:id/cancel", async (req, res) => {
  const user = await getUserFromReq(req);
  const db = await readDB();
  const r = db.requests.find(x => x.id === req.params.id);
  if (!r) return res.status(404).json({ error: "Request not found" });
  if (user && (user.role === "admin" || user.id === r.createdBy)) {
    r.status = "cancelled";
    db.activity = db.activity || [];
    db.activity.push({ id: id(), userId: user ? user.id : null, type: "request-cancelled", details: { requestId: r.id }, at: new Date().toISOString() });
    await writeDB(db);
    return res.json({ ok:true, request: r });
  } else {
    return res.status(403).json({ error: "Not allowed" });
  }
});

// search-match (existing)
app.post("/search-match", async (req, res) => {
  const { requestId } = req.body;
  const db = await readDB();
  const request = db.requests.find(r => r.id === requestId);
  if (!request) return res.status(404).json([]);
  const reqCity = normalizeCity(request.location); const reqGroup = getCityGroup(reqCity); const reqPin = normalizePincode(request.pincode);
  const candidates = (db.donors || [])
    .filter(d => d.blood === request.blood && (d.units ?? 0) > 0)
    .map(d => {
      const donorCity = normalizeCity(d.location); const donorGroup = getCityGroup(donorCity);
      const donorPin = normalizePincode(d.pincode);
      let score = 100; let reason = "Other area";
      if (reqPin && donorPin && reqPin === donorPin) { score = 0; reason = `Exact pincode (${reqPin})`; }
      else if (donorCity === reqCity) { score = 1; reason = `Same city (${d.location})`; }
      else if (donorGroup === reqGroup) { score = 2; reason = `Nearby / same district (${donorGroup})`; }
      else {
        const sim = similarityScore(reqCity, donorCity);
        if (sim >= 0.75) { score = 3; reason = `Similar city name (score ${sim.toFixed(2)})`; }
        else if (sim >= 0.45) { score = 4; reason = `Fuzzy match (score ${sim.toFixed(2)})`; }
        else { if (donorCity.startsWith(reqCity.slice(0,3)) || reqCity.startsWith(donorCity.slice(0,3))) { score = 5; reason = `Prefix match`; } else { score = 6; reason = `Far (${d.location})`; } }
      }
      const tiebreak = - (d.units || 0) * 0.01;
      return { donor: d, score: score + tiebreak, reason };
    });
  candidates.sort((a,b) => a.score - b.score);
  res.json(candidates);
});

// accept-donor: update donor/request; send email to requester when request becomes accepted or succeeded
app.post("/accept-donor", async (req, res) => {
  const { donorId, requestId, acceptUnits } = req.body;
  const db = await readDB();
  const donor = db.donors.find(d => d.id === donorId);
  const request = db.requests.find(r => r.id === requestId);
  if (!donor || !request) return res.status(404).json({ error: "Not found" });
  const take = Math.min(Number(acceptUnits) || 1, donor.units || 0);
  donor.units = (donor.units || 0) - take;
  if (donor.units <= 0) db.donors = db.donors.filter(d => d.id !== donorId);
  request.units = (request.units || 0) - take;
  const prevStatus = request.status;
  if (request.units <= 0) request.status = "succeeded"; else request.status = "accepted";
  const user = await getUserFromReq(req);
  db.activity = db.activity || [];
  db.activity.push({ id: id(), userId: user ? user.id : null, type: "donor-accepted", details: { donorId, requestId, unitsTaken: take }, at: new Date().toISOString() });
  await writeDB(db);

  // send email to the requester (if we know who created the request)
  try {
    if (request.createdBy) {
      const creator = db.users.find(u => u.id === request.createdBy);
      if (creator && creator.email) {
        const subject = `Your blood request (${request.patient}) has an accepted donor`;
        const html = `
          <p>Hi ${creator.name || ""},</p>
          <p>Your blood request for <strong>${request.patient}</strong> (${request.blood}) has been updated.</p>
          <p><strong>Donor details:</strong><br/>
            Name: ${donor.name}<br/>
            Blood: ${donor.blood}<br/>
            City: ${donor.location}<br/>
            Contact: ${donor.contact || "N/A"}<br/>
            Units accepted: ${take}
          </p>
          <p>Request status: <strong>${request.status}</strong>.</p>
          <p>Regards,<br/>RedConnect</p>
        `;
        await sendEmail(creator.email, subject, html, `Donor ${donor.name} accepted for your request.`);
      } else {
        console.log("No creator email available to send notification.");
      }
    }
  } catch (err) {
    console.error("Failed sending email:", err);
  }

  res.json({ ok:true, taken: take, request });
});

// notify donor (simulated)
app.post("/notify-donor", async (req, res) => {
  const { donorId, message } = req.body;
  const db = await readDB();
  const donor = db.donors.find(d => d.id === donorId);
  if (!donor) return res.status(404).json({ error: "Donor not found" });
  console.log("Notify simulated:", donor.name, donor.contact, message);
  const user = await getUserFromReq(req);
  db.activity = db.activity || [];
  db.activity.push({ id: id(), userId: user ? user.id : null, type: "notify-sent", details: { donorId, message }, at: new Date().toISOString() });
  await writeDB(db);
  res.json({ ok:true, simulated:true });
});

// activity
app.get("/activity/:uid", async (req, res) => {
  const db = await readDB();
  const items = (db.activity || []).filter(a => a.userId === req.params.uid || a.userId === null);
  items.sort((a,b) => new Date(b.at) - new Date(a.at));
  res.json(items);
});

// pending search endpoint (global pending requests search)
app.get("/pending-search", async (req, res) => {
  const { blood, location, pincode, q } = req.query;
  const db = await readDB();
  let items = (db.requests || []).filter(r => (r.status || "").toLowerCase() === "pending");
  if (blood) items = items.filter(r => (r.blood || "").toLowerCase() === (blood || "").toLowerCase());
  if (pincode) items = items.filter(r => (r.pincode || "").toString().includes((pincode || "").toString()));
  if (location) items = items.filter(r => (r.location || "").toLowerCase().includes((location || "").toLowerCase()));
  if (q) {
    const ql = q.toLowerCase();
    items = items.filter(r => (r.patient||"").toLowerCase().includes(ql) || (r.location||"").toLowerCase().includes(ql) || (r.blood||"").toLowerCase().includes(ql));
  }

  const donors = db.donors || [];
  const enriched = items.map(r => {
    const donorCount = donors.filter(d => d.blood === r.blood && (d.units || 0) > 0).length;
    const score = predictUrgency(r, donorCount);
    return { ...r, mlUrgency: score, urgencyLevel: classifyUrgencyLevel(score) };
  });

  res.json(enriched);
});

// admin endpoints
app.get("/admin/users", async (req, res) => {
  const db = await readDB();
  res.json(db.users.map(u => ({ id: u.id, name: u.name, email: u.email, role: u.role })));
});
app.delete("/admin/users/:id", async (req, res) => {
  const db = await readDB();
  db.users = db.users.filter(u => u.id !== req.params.id);
  await writeDB(db);
  res.json({ ok:true });
});
app.get("/admin/analytics", async (req, res) => {
  const db = await readDB();
  const groups = ["A+","B+","O+","AB+","A-","B-","O-","AB-"];
  const donorsByType = {};
  for (const g of groups) donorsByType[g] = (db.donors.filter(d => d.blood === g).reduce((s,x)=>s + (x.units||0), 0));
  res.json({ donorsByType });
});

// ---------------- ML endpoint (optional) ----------------
app.post("/ml/predict", async (req, res) => {
  try {
    const { request } = req.body;
    if (!request) return res.status(400).json({ error: "Missing request" });

    const db = await readDB();
    const donorCount = db.donors.filter(d => d.blood === request.blood && (d.units || 0) > 0).length;
    const score = predictUrgency(request, donorCount);
    const level = classifyUrgencyLevel(score);
    res.json({ score, level });
  } catch (e) {
    console.error("ml/predict error:", e);
    res.status(500).json({ error: "Internal error" });
  }
});

// ---------------- listen ----------------
app.listen(PORT, () => console.log(`RedConnect server running on http://localhost:${PORT}`));
