document.addEventListener("DOMContentLoaded", () => {
  const API_BASE = "http://localhost:4000";
  let token = localStorage.getItem("rc_token") || null;
  let user = JSON.parse(localStorage.getItem("rc_user") || "null");
  let loginRole = "user";

  // Elements
  const entryPage = document.getElementById("entry-page");
  const auth = document.getElementById("auth");
  const app = document.getElementById("app");
  const enterApp = document.getElementById("enter-app");
  const adminLoginBtn = document.getElementById("admin-login-btn");
  const userLoginBtn = document.getElementById("user-login-btn");
  const registerUserBtn = document.getElementById("register-user-btn");
  const backRole = document.getElementById("back-role");

  const loginForm = document.getElementById("login-form");
  const signupForm = document.getElementById("signup-form");
  const toSignupInline = document.getElementById("to-signup-inline");
  const toLoginInline = document.getElementById("to-login-inline");
  const loginError = document.getElementById("login-error");
  const signupSuccess = document.getElementById("signup-success");

  const roleBadge = document.getElementById("role-badge");
  const logoutBtn = document.getElementById("logout-btn");

  const navLinks = document.querySelectorAll(".nav-link");
  const pages = document.querySelectorAll(".page");

  // modals
  const donorModal = document.getElementById("donor-modal");
  const requestModal = document.getElementById("request-modal");
  const analyticsModal = document.getElementById("analytics-modal");
  const matchesModal = document.getElementById("matches-modal");
  const requestDetailModal = document.getElementById("request-detail-modal");

  // page-specific lists
  const myDonorsList = document.getElementById("my-donors-list");
  const myRequestsList = document.getElementById("my-requests-list");
  const activityList = document.getElementById("activity-list");

  const matchModalTable = document.getElementById("match-modal-table");
  const closeMatchesModal = document.getElementById("close-matches-modal");

  const requestDetailBody = document.getElementById("request-detail-body");
  const cancelRequestBtn = document.getElementById("cancel-request-btn");
  const searchAgainBtn = document.getElementById("search-again-btn");

  const closeRequestDetailBtn = document.getElementById("close-request-detail");

  const pendingSearchBtn = document.getElementById("pending-search-btn");
  const pendingTable = document.getElementById("pending-table");
  const openPendingSearch = document.getElementById("open-pending-search");

  const analyticsCanvas = document.getElementById("analytics-chart");
  searchAgainBtn.addEventListener("click", async () => {
    const requestId = cancelRequestBtn.dataset.id;  // reuse the same ID
    if (!requestId) return;

    hide(requestDetailModal);      // close preview
    await showMatchesForRequest(requestId);  // open matching modal again
  });

  // helpers
  function show(el) { if (!el) return; el.classList.add("show"); }
  function hide(el) { if (!el) return; el.classList.remove("show"); }

  function transition(hideEl, showEl) {
    hideEl.classList.remove("active");
    setTimeout(() => showEl.classList.add("active"), 140);
  }

  // Entry / auth wiring
  adminLoginBtn.addEventListener("click", () => { loginRole = "admin"; document.getElementById("auth-title").textContent = "Admin Login"; signupForm.style.display = "none"; loginForm.style.display = "flex"; transition(entryPage, auth); });
  userLoginBtn.addEventListener("click", () => { loginRole = "user"; document.getElementById("auth-title").textContent = "User Login"; signupForm.style.display = "none"; loginForm.style.display = "flex"; transition(entryPage, auth); });
  registerUserBtn.addEventListener("click", () => { loginRole = "user"; document.getElementById("auth-title").textContent = "Register"; loginForm.style.display = "none"; signupForm.style.display = "flex"; transition(entryPage, auth); });
  toSignupInline && toSignupInline.addEventListener("click", (e) => { e.preventDefault(); document.getElementById("auth-title").textContent = "Register"; loginForm.style.display = "none"; signupForm.style.display = "flex"; });
  toLoginInline && toLoginInline.addEventListener("click", (e) => { e.preventDefault(); document.getElementById("auth-title").textContent = "Login"; signupForm.style.display = "none"; loginForm.style.display = "flex"; });
  backRole.addEventListener("click", () => transition(auth, entryPage));
  enterApp.addEventListener("click", () => { transition(entryPage, app); setupRoleUI(); refreshAll(); });

  function authHeaders() { return token ? { "Content-Type":"application/json", Authorization: `Bearer ${token}` } : { "Content-Type":"application/json" }; }

  // signup
  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("signup-name").value.trim();
    const email = document.getElementById("signup-email").value.trim();
    const password = document.getElementById("signup-password").value;
    if (!name || !email || !password) return alert("Please fill all fields.");
    const res = await fetch(`${API_BASE}/auth/signup`, { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({ name, email, password }) });
    const j = await res.json().catch(()=>({}));
    if (res.ok) { signupSuccess.textContent = "Account created. Login now."; signupForm.reset(); setTimeout(()=>{ signupSuccess.textContent=""; document.getElementById("auth-title").textContent="Login"; signupForm.style.display="none"; loginForm.style.display="flex"; }, 900); }
    else { alert(j.error || "Signup failed"); }
  });

  // login
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.textContent = "";
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;
    if (!email || !password) { loginError.textContent = "Fill both fields."; return; }
    const res = await fetch(`${API_BASE}/auth/login`, { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({ email, password }) });
    const j = await res.json().catch(()=>({}));
    if (!res.ok || !j.user || j.user.role !== loginRole) { loginError.textContent = "Invalid credentials or role mismatch."; return; }
    token = j.token; user = j.user; localStorage.setItem("rc_token", token); localStorage.setItem("rc_user", JSON.stringify(user));
    transition(auth, app);

    roleBadge.textContent = user.role.toUpperCase();
    logoutBtn.style.display = "inline-block";
    setupRoleUI();

    // Force dashboard to become the active page
    document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
    document.getElementById("dashboard").classList.add("active");

    // Also highlight dashboard in sidebar
    document.querySelectorAll(".nav-link").forEach(n => n.classList.remove("active"));
    document.querySelector('.nav-link[data-page="dashboard"]').classList.add("active");

    await refreshAll();
  });

  logoutBtn.addEventListener("click", () => {
    token = null;
    user = null;
    localStorage.removeItem("rc_token");
    localStorage.removeItem("rc_user");

    document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
    document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
    app.classList.remove("active");
    entryPage.classList.add("active");
    roleBadge.textContent = "Guest";
    logoutBtn.style.display = "none";
  });

  function setupRoleUI() {
    document.querySelectorAll(".admin-only").forEach(el => el.style.display = user && user.role === "admin" ? "block" : "none");
    document.querySelectorAll(".user-only").forEach(el => el.style.display = user && user.role === "user" ? "block" : "none");
  }

  // nav prevention for add/request
  navLinks.forEach(a => a.addEventListener("click", (e) => {
    const page = a.dataset.page;
    if (page === "add-donor" || page === "request-blood") { e.preventDefault(); return; }
    e.preventDefault();
    pages.forEach(p => p.id === page ? p.classList.add("active") : p.classList.remove("active"));
    navLinks.forEach(n => n.classList.remove("active"));
    a.classList.add("active");
    if (page === "pending-search") { loadPendingSearch(); }
  }));

  // override add-donor / request-blood to open modal
  const adLink = document.querySelector('a[data-page="add-donor"]');
  if (adLink) adLink.addEventListener("click", (e) => { e.preventDefault(); if (!requireLogin("Add Donor")) return; show(donorModal); });
  const rbLink = document.querySelector('a[data-page="request-blood"]');
  if (rbLink) rbLink.addEventListener("click", (e) => { e.preventDefault(); if (!requireLogin("Request Blood")) return; show(requestModal); });

  function requireLogin(name) {
    if (!token || !user) {
      alert(`${name} requires login. Please login or register.`);
      document.getElementById("auth-title").textContent = "User Login";
      signupForm.style.display = "none"; loginForm.style.display = "flex";
      transition(app, auth);
      return false;
    }
    return true;
  }

  // quick actions
  document.getElementById("open-add-donor") && document.getElementById("open-add-donor").addEventListener("click", () => { if (!requireLogin("Add Donor")) return; show(donorModal); });
  document.getElementById("open-request-blood") && document.getElementById("open-request-blood").addEventListener("click", () => { if (!requireLogin("Request Blood")) return; show(requestModal); });

  // modal backdrop close
  [donorModal, requestModal, analyticsModal, matchesModal, requestDetailModal].forEach(m => m && m.addEventListener("click", (e) => { if (e.target === m) hide(m); }));

  // donor submit
  const donorModalForm = document.getElementById("donor-modal-form");
  donorModalForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!requireLogin("Add Donor")) return;
    const body = {
      name: document.getElementById("modal-donor-name").value.trim(),
      blood: document.getElementById("modal-donor-blood").value,
      location: document.getElementById("modal-donor-location").value.trim(),
      pincode: document.getElementById("modal-donor-pincode").value.trim(),
      contact: document.getElementById("modal-donor-contact").value.trim(),
      units: Number(document.getElementById("modal-donor-units").value) || 1
    };
    const btn = donorModalForm.querySelector("button[type='submit']");
    btn.classList.add("loading");
    try {
      const res = await fetch(`${API_BASE}/donors`, { method: "POST", headers: authHeaders(), body: JSON.stringify(body) });
      const j = await res.json().catch(()=>({}));
      if (res.ok) { donorModalForm.reset(); hide(donorModal); await refreshAll(); } else alert(j.error || "Failed to add donor");
    } catch (err) { console.error(err); alert("Network error"); }
    btn.classList.remove("loading");
  });

  // request submit -> open matches modal automatically
  const requestModalForm = document.getElementById("request-modal-form");
  requestModalForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!requireLogin("Request Blood")) return;
    const body = {
      patient: document.getElementById("modal-patient-name").value.trim(),
      blood: document.getElementById("modal-blood-type").value,
      units: Number(document.getElementById("modal-units").value) || 1,
      location: document.getElementById("modal-location").value.trim(),
      pincode: document.getElementById("modal-pincode").value.trim(),
      contact: document.getElementById("modal-contact").value.trim()
    };
    const btn = requestModalForm.querySelector("button[type='submit']");
    btn.classList.add("loading");
    try {
      const res = await fetch(`${API_BASE}/requests`, { method: "POST", headers: authHeaders(), body: JSON.stringify(body) });
      const j = await res.json().catch(()=>({}));
      if (res.ok) {
        requestModalForm.reset();
        hide(requestModal);
        if (j.request && j.request.id) {
          await showMatchesForRequest(j.request.id);
        } else {
          await refreshAll();
        }
      } else alert(j.error || "Failed to create request");
    } catch (err) { console.error(err); alert("Network error"); }
    btn.classList.remove("loading");
  });

  // show matches routine (populates match-modal-table and opens modal)
  async function showMatchesForRequest(requestId) {
    matchModalTable.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:22px"><div class="loader"></div><div style="margin-top:8px;color:#666">Finding best matches...</div></td></tr>`;
    show(matchesModal);
    try {
      const res = await fetch(`${API_BASE}/search-match`, { method: "POST", headers: authHeaders(), body: JSON.stringify({ requestId }) });
      const data = await res.json().catch(()=>[]);
      matchModalTable.innerHTML = "";
      if (!data || data.length === 0) {
        matchModalTable.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:20px;color:#666">No matches found</td></tr>`;
        await refreshAll(); // ensure the request appears in My Requests
        return;
      }
      data.forEach(m => {
        const d = m.donor;
        const tr = document.createElement("tr");
        tr.innerHTML = `<td>${d.name}</td><td>${d.blood}</td><td>${d.location}</td><td>${d.pincode||""}</td><td>${d.contact||""}</td><td>${d.units}</td><td>${m.reason||'Match'}</td>
          <td>
            <button class="btn small red modal-accept" data-did="${d.id}" data-rid="${requestId}">Accept</button>
            <button class="btn small white modal-notify" data-did="${d.id}" data-rid="${requestId}">Notify</button>
          </td>`;
        matchModalTable.appendChild(tr);
      });

      matchModalTable.querySelectorAll(".modal-accept").forEach(btn => btn.addEventListener("click", async (e) => {
        const donorId = e.target.dataset.did; const rid = e.target.dataset.rid;
        const units = prompt("Units to accept", "1"); if (!units) return;
        e.target.classList.add("loading");
        try {
          const res = await fetch(`${API_BASE}/accept-donor`, { method: "POST", headers: authHeaders(), body: JSON.stringify({ donorId, requestId: rid, acceptUnits: Number(units) }) });
          const j = await res.json().catch(()=>({}));
          if (!res.ok) { alert(j.error || "Failed"); e.target.classList.remove("loading"); return; }
          const row = e.target.closest("tr");
          row.animate([{ background: "rgba(15,157,88,0.12)" }, { background: "#ffffff00" }], { duration: 650, easing: "ease-out" });
          setTimeout(() => { row.style.transition = "opacity 400ms"; row.style.opacity = 0; setTimeout(()=>row.remove(),420); }, 420);
          await refreshAll();
        } catch (err) { console.error(err); alert("Network error"); }
        e.target.classList.remove("loading");
      }));

      matchModalTable.querySelectorAll(".modal-notify").forEach(btn => btn.addEventListener("click", async (e) => {
        const donorId = e.target.dataset.did; const msg = prompt("Message to donor", "We need your help. Please respond if available."); if (!msg) return;
        e.target.classList.add("loading");
        try {
          const res = await fetch(`${API_BASE}/notify-donor`, { method: "POST", headers: authHeaders(), body: JSON.stringify({ donorId, message: msg }) });
          if (res.ok) alert("Notification simulated"); else alert("Failed to notify");
        } catch (err) { console.error(err); alert("Network error"); }
        e.target.classList.remove("loading");
      }));

    } catch (err) { console.error(err); matchModalTable.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:20px;color:#666">Error loading matches</td></tr>`; }
  }
  closeMatchesModal.addEventListener("click", () => hide(matchesModal));

  // utils: render urgency badge
  function renderUrgencyBadge(score, level) {
    const s = Number(score) || 0;
    const lvl = level || (s >= 80 ? "Critical" : s >= 60 ? "High" : s >= 40 ? "Medium" : "Low");
    let cls = "urgency-low";
    if (lvl === "Critical") cls = "urgency-critical";
    else if (lvl === "High") cls = "urgency-high";
    else if (lvl === "Medium") cls = "urgency-medium";
    return `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;">
      <div class="ml-score">${s}</div>
      <div class="urgency-badge ${cls}" title="Urgency level">${lvl}</div>
    </div>`;
  }

  // load donors/requests
  async function loadDonors() {
    const res = await fetch(`${API_BASE}/donors`, { headers: authHeaders() });
    const donors = await res.json().catch(()=>[]);
    const search = (document.getElementById("donor-search").value || "").toLowerCase();
    const filtered = donors.filter(d => (d.name||"").toLowerCase().includes(search) || (d.blood||"").toLowerCase().includes(search) || (d.location||"").toLowerCase().includes(search) || ((d.pincode||"")+"").includes(search));
    const tb = document.getElementById("donor-table"); tb.innerHTML = "";
    filtered.forEach(d => {
      tb.insertAdjacentHTML("beforeend", `<tr><td>${d.name}</td><td>${d.blood}</td><td>${d.location}</td><td>${d.pincode||""}</td><td>${d.contact||""}</td><td>${d.units}</td><td><button class="btn small red delete-donor" data-id="${d.id}">Delete</button></td></tr>`);
    });
    tb.querySelectorAll(".delete-donor").forEach(btn => btn.addEventListener("click", async (e) => {
      const id = e.target.dataset.id; if (!confirm("Delete donor?")) return; e.target.classList.add("loading"); await fetch(`${API_BASE}/donors/${id}`, { method: "DELETE", headers: authHeaders() }); await loadDonors();
    }));
  }

  async function loadRequests() {
    const res = await fetch(`${API_BASE}/requests`, { headers: authHeaders() });
    const rows = await res.json().catch(()=>[]);
    const search = (document.getElementById("request-search").value || "").toLowerCase();
    const filtered = rows.filter(r => (r.patient||"").toLowerCase().includes(search) || (r.blood||"").toLowerCase().includes(search) || (r.location||"").toLowerCase().includes(search) || ((r.pincode||"")+"").includes(search));
    const tb = document.getElementById("request-table"); tb.innerHTML = "";
    filtered.forEach(r => {
      const status = (r.status || "pending").toLowerCase();
      const mlCell = renderUrgencyBadge(r.mlUrgency || 0, r.urgencyLevel || "");
      tb.insertAdjacentHTML("beforeend", `<tr>
        <td>${r.patient}</td><td>${r.blood}</td><td>${r.units}</td><td>${r.location}</td><td>${r.pincode||""}</td><td>${r.contact||""}</td>
        <td><span class="status-badge status-${status}">${(status || "pending").toUpperCase()}</span></td>
        <td class="ml-col">${mlCell}</td>
        <td style="text-align:center"><span class="urgency-badge ${r.urgencyLevel === 'Critical' ? 'urgency-critical' : r.urgencyLevel === 'High' ? 'urgency-high' : r.urgencyLevel === 'Medium' ? 'urgency-medium' : 'urgency-low'}">${r.urgencyLevel || 'Low'}</span></td>
        <td>
          <button class="btn small white view-request" data-id="${r.id}">View</button>
          <button class="btn small red delete-request" data-id="${r.id}">Delete</button>
        </td></tr>`);
    });
    tb.querySelectorAll(".delete-request").forEach(btn => btn.addEventListener("click", async (e) => {
      const id = e.target.dataset.id; if (!confirm("Delete request?")) return; e.target.classList.add("loading"); await fetch(`${API_BASE}/requests/${id}`, { method: "DELETE", headers: authHeaders() }); await loadRequests();
    }));
    tb.querySelectorAll(".view-request").forEach(btn => btn.addEventListener("click", (e) => {
      const id = e.target.dataset.id; openRequestDetail(id);
    }));
  }

  // open request detail modal and populate
  async function openRequestDetail(requestId) {
    try {
      const res = await fetch(`${API_BASE}/requests/${requestId}`, { headers: authHeaders() });
      if (!res.ok) { alert("Request not found"); return; }
      const r = await res.json();
      const urgencyHtml = renderUrgencyBadge(r.mlUrgency || 0, r.urgencyLevel || "");
      requestDetailBody.innerHTML = `
        <div style="text-align:left">
          <p><strong>Patient:</strong> ${r.patient}</p>
          <p><strong>Blood:</strong> ${r.blood}</p>
          <p><strong>Units required:</strong> ${r.units}</p>
          <p><strong>Location:</strong> ${r.location} ${r.pincode ? "(" + r.pincode + ")" : ""}</p>
          <p><strong>Contact:</strong> ${r.contact || "N/A"}</p>
          <p><strong>Status:</strong> <span class="status-badge status-${(r.status||"pending")}">${(r.status||"PENDING").toUpperCase()}</span></p>
          <p><strong>Created At:</strong> ${new Date(r.createdAt).toLocaleString()}</p>
          <p><strong>ML Urgency:</strong> ${urgencyHtml}</p>
        </div>
      `;
      // attach cancel action
      cancelRequestBtn.dataset.id = requestId;
      show(requestDetailModal);
    } catch (err) { console.error(err); alert("Network error"); }
  }

  // cancel request action
  cancelRequestBtn.addEventListener("click", async () => {
    const id = cancelRequestBtn.dataset.id;
    if (!id) return;
    if (!confirm("Cancel this request?")) return;
    cancelRequestBtn.classList.add("loading");
    try {
      const res = await fetch(`${API_BASE}/requests/${id}/cancel`, { method: "POST", headers: authHeaders() });
      const j = await res.json().catch(()=>({}));
      if (res.ok) {
        alert("Request cancelled.");
        hide(requestDetailModal);
        await refreshAll();
      } else alert(j.error || "Failed to cancel");
    } catch (err) { console.error(err); alert("Network error"); }
    cancelRequestBtn.classList.remove("loading");
  });
  closeRequestDetailBtn.addEventListener("click", () => hide(requestDetailModal));

  // pending search
  async function loadPendingSearch() {
    const b = document.getElementById("pending-blood").value.trim();
    const loc = document.getElementById("pending-location").value.trim();
    const pin = document.getElementById("pending-pincode").value.trim();
    try {
      const qs = new URLSearchParams();
      if (b) qs.set("blood", b);
      if (loc) qs.set("location", loc);
      if (pin) qs.set("pincode", pin);
      const res = await fetch(`${API_BASE}/pending-search?${qs.toString()}`, { headers: authHeaders() });
      const items = await res.json().catch(()=>[]);
      pendingTable.innerHTML = "";
      if (!items || items.length === 0) { pendingTable.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:18px;color:#666">No pending requests</td></tr>`; return; }
      items.forEach(r => {
        const tr = document.createElement("tr");
        const mlCell = renderUrgencyBadge(r.mlUrgency || 0, r.urgencyLevel || "");
        tr.innerHTML = `<td>${r.patient}</td><td>${r.blood}</td><td>${r.units}</td><td>${r.location}</td><td>${r.pincode||""}</td><td>${r.contact||""}</td>
          <td class="ml-col">${mlCell}</td>
          <td style="text-align:center"><div class="urgency-badge ${r.urgencyLevel === 'Critical' ? 'urgency-critical' : r.urgencyLevel === 'High' ? 'urgency-high' : r.urgencyLevel === 'Medium' ? 'urgency-medium' : 'urgency-low'}">${r.urgencyLevel || 'Low'}</div></td>
          <td><button class="btn small white view-request" data-id="${r.id}">View</button></td>`;
        pendingTable.appendChild(tr);
      });
      pendingTable.querySelectorAll(".view-request").forEach(btn => btn.addEventListener("click", (e) => openRequestDetail(e.target.dataset.id)));
    } catch (err) { console.error(err); pendingTable.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:18px;color:#666">Error</td></tr>`; }
  }
  pendingSearchBtn && pendingSearchBtn.addEventListener("click", loadPendingSearch);
  openPendingSearch && openPendingSearch.addEventListener("click", (e) => { e.preventDefault(); pages.forEach(p => p.id === "pending-search" ? p.classList.add("active") : p.classList.remove("active")); navLinks.forEach(n => n.classList.remove("active")); e.target.classList.add("active"); loadPendingSearch(); });

  // users/admin
  async function loadUsers() {
    const res = await fetch(`${API_BASE}/admin/users`, { headers: authHeaders() });
    const users = await res.json().catch(()=>[]);
    const tb = document.getElementById("user-table"); tb.innerHTML = "";
    users.forEach(u => tb.insertAdjacentHTML("beforeend", `<tr><td>${u.name}</td><td>${u.email}</td><td>${u.role}</td><td><button class="btn small red delete-user" data-id="${u.id}">Delete</button></td></tr>`));
    tb.querySelectorAll(".delete-user").forEach(btn => btn.addEventListener("click", async (e)=>{ const id=e.target.dataset.id; if(!confirm("Delete user?"))return; e.target.classList.add("loading"); await fetch(`${API_BASE}/admin/users/${id}`,{method:"DELETE",headers:authHeaders()}); await loadUsers(); }));
  }

  // my donors & requests
  async function loadMyDonors() {
    if (!user) return;
    const res = await fetch(`${API_BASE}/my/donors/${user.id}`, { headers: authHeaders() });
    const items = await res.json().catch(()=>[]);
    myDonorsList.innerHTML = items.length ? items.map(d => `<li style="padding:8px 0;"><strong>${d.name}</strong> — ${d.blood} · units:${d.units} <div style="margin-top:6px;"><small style="color:#666">${new Date(d.createdAt).toLocaleString()}</small></div></li>`).join('') : '<li style="opacity:.7">No donors added</li>';
  }

  async function loadMyRequests() {
    if (!user) return;
    const res = await fetch(`${API_BASE}/my/requests/${user.id}`, { headers: authHeaders() });
    const items = await res.json().catch(()=>[]);
    myRequestsList.innerHTML = items.length ? items.map(r => `<li style="padding:8px 0;"><strong>${r.patient}</strong> — ${r.blood} · units:${r.units} <div style="margin-top:6px;"><span class="status-badge status-${(r.status||'pending')}">${(r.status||'PENDING').toUpperCase()}</span> <small style="color:#666;margin-left:8px">${new Date(r.createdAt).toLocaleString()}</small> <button class="btn small white view-request" data-id="${r.id}" style="margin-left:8px">View</button></div></li>`).join('') : '<li style="opacity:.7">No requests</li>';
    myRequestsList.querySelectorAll(".view-request").forEach(btn => btn.addEventListener("click", (e) => openRequestDetail(e.target.dataset.id)));
  }

  // analytics (same as before)
  let analyticsChart = null;
  async function loadAnalytics() {
    const res = await fetch(`${API_BASE}/admin/analytics`, { headers: authHeaders() });
    const d = await res.json().catch(()=>({ donorsByType:{} }));
    const groups = ["A+","B+","O+","AB+","A-","B-","O-","AB-"];
    const data = groups.map(g => d.donorsByType[g] || 0);
    if (analyticsChart) analyticsChart.destroy();
    const ctx = analyticsCanvas && analyticsCanvas.getContext("2d");
    if (!ctx) return;
    analyticsChart = new Chart(ctx, { type:"bar", data:{ labels:groups, datasets:[{ label:"Units", data, backgroundColor:groups.map(()=> "#b31217") }] }, options:{ responsive:true, maintainAspectRatio:false } });
    setTimeout(()=>analyticsChart && analyticsChart.resize(), 160);
  }
  document.getElementById("open-analytics-modal") && document.getElementById("open-analytics-modal").addEventListener("click", ()=>{ show(analyticsModal); loadAnalytics(); });
  document.getElementById("open-analytics-modal-btn") && document.getElementById("open-analytics-modal-btn").addEventListener("click", ()=>{ show(analyticsModal); loadAnalytics(); });
  document.getElementById("close-analytics-modal") && document.getElementById("close-analytics-modal").addEventListener("click", ()=> hide(analyticsModal));

  // activity & history
  async function loadActivity() {
    if (!user) return;
    const res = await fetch(`${API_BASE}/activity/${user.id}`, { headers: authHeaders() });
    const items = await res.json().catch(()=>[]);
    activityList.innerHTML = items.slice(0,5).map(a => `<li>${formatActivity(a)}</li>`).join('') || '<li style="opacity:.7">No recent activity</li>';
    document.getElementById("view-history-btn").onclick = () => { document.getElementById("history-popup").style.display = "block"; document.getElementById("history-list").innerHTML = items.map(a => `<li>${formatActivity(a)}</li>`).join('') || '<li style="opacity:.7">No history</li>'; };
    document.getElementById("close-history").onclick = () => document.getElementById("history-popup").style.display = "none";
  }
  function formatActivity(a) { const at = new Date(a.at).toLocaleString(); if (a.type==="donor-added") return `${at} — Added donor ${a.details.name} (${a.details.blood}) units:${a.details.units}`; if (a.type==="request-made") return `${at} — Requested ${a.details.patient} (${a.details.blood}) units:${a.details.units}`; if (a.type==="donor-accepted") return `${at} — Accepted ${a.details.unitsTaken} unit(s) from donor ${a.details.donorId} for request ${a.details.requestId}`; if (a.type==="notify-sent") return `${at} — Sent notification to donor ${a.details.donorId}`; if (a.type==="request-cancelled") return `${at} — Cancelled request ${a.details.requestId}`; return `${at} — ${a.type}`; }

  async function refreshAll() {
    if (!user || !token) return;
    setupRoleUI();
    await loadDonors(); await loadRequests();
    await loadMyDonors(); await loadMyRequests();
    if (user.role === "admin") await loadUsers();
    await loadActivity();
  }

  // search listeners
  document.getElementById("donor-search") && document.getElementById("donor-search").addEventListener("input", loadDonors);
  document.getElementById("request-search") && document.getElementById("request-search").addEventListener("input", loadRequests);

  // auto-login if token present
  if (token && user) {
    transition(entryPage, app);
    roleBadge.textContent = user.role ? user.role.toUpperCase() : "GUEST";
    logoutBtn.style.display = "inline-block";
    setupRoleUI();
    refreshAll();
  }

  // expose fetchMatches (optional)
  window.fetchMatches = showMatchesForRequest;
});
