(() => {
  "use strict";

  const CFG = window.CAMPINA_CONFIG || {};
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const money = value => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value || 0));
  const number = value => new Intl.NumberFormat("id-ID").format(Number(value || 0));
  const initials = value => String(value || "U").split(/\s+/).slice(0,2).map(x => x[0] || "").join("").toUpperCase();
  const todayLabel = () => new Intl.DateTimeFormat("id-ID", { weekday:"long", day:"numeric", month:"long", year:"numeric" }).format(new Date());
  const ROLE_LABEL = { SPG:"Sales Promoter", TL:"Team Leader", ADMIN:"Admin", SUPERADMIN:"Super Admin", CLIENT:"Client" };
  const DEMO_USERS = [
    { username:"spg00123", password:"Campina2026", role:"SPG", name:"Nadia Putri", teamCode:"TL 1", assignedStoreIds:["ST-001"] },
    { username:"tl000123", password:"Campina2026", role:"TL", name:"Rizky Pratama", teamCode:"TL 1" },
    { username:"admin123", password:"Campina2026", role:"ADMIN", name:"Campina Operations" },
    { username:"superadmin1", password:"Campina2026", role:"SUPERADMIN", name:"System Owner" },
    { username:"client001", password:"Campina2026", role:"CLIENT", name:"Campina Client" }
  ];
  const DEMO_STORES = [
    { storeId:"ST-001", storeName:"AEON BSD Serpong", placeName:"AEON Mall BSD City", address:"Jl. BSD Raya Utama, Pagedangan, Kab. Tangerang", city:"Kab. Tangerang", province:"Banten", tlCode:"TL 1", latitude:-6.30452, longitude:106.64384, dateLabel:"24 Des - 1 Jan", workHours:"11.00 - 19.00 (8 jam)", hk:9 },
    { storeId:"ST-002", storeName:"Tip Top Ciputat", placeName:"Tip Top Ciputat", address:"Jl. RE Martadinata No.5, Ciputat, Tangerang Selatan", city:"Kota Tangerang Selatan", province:"Banten", tlCode:"TL 1", latitude:-6.31864, longitude:106.74682, dateLabel:"24 Des - 1 Jan", workHours:"11.00 - 19.00 (8 jam)", hk:9 },
    { storeId:"ST-003", storeName:"Hypermart Serang", placeName:"Mall of Serang", address:"Jl. Akses Tol Serang Timur, Kota Serang", city:"Kota Serang", province:"Banten", tlCode:"TL 1", latitude:-6.11863, longitude:106.18331, dateLabel:"24 Des - 1 Jan", workHours:"11.00 - 19.00 (8 jam)", hk:9 },
    { storeId:"ST-004", storeName:"AEON Sentul City", placeName:"AEON Mall Sentul City", address:"Jl. MH. Thamrin, Babakan Madang, Kab. Bogor", city:"Kab. Bogor", province:"Jawa Barat", tlCode:"TL 2", latitude:-6.56698, longitude:106.85787, dateLabel:"24 Des - 1 Jan", workHours:"11.00 - 19.00 (8 jam)", hk:9 }
  ];
  const DEMO_PRODUCTS = [
    { sku:"CMP-001", name:"Olympia Chocolate & Vanilla", price:0, packaging:"Stick", segment:"Impulse / Retail", active:true },
    { sku:"CMP-002", name:"Cashew Nut", price:0, packaging:"Stick", segment:"Impulse / Retail", active:true },
    { sku:"CMP-003", name:"Tropicana Choco Vanilla", price:0, packaging:"Stick", segment:"Impulse / Retail", active:true },
    { sku:"CMP-004", name:"Tropicana Double Crunch", price:0, packaging:"Stick", segment:"Impulse / Retail", active:true },
    { sku:"CMP-005", name:"Hula Hula Kacang Hijau", price:0, packaging:"Stick", segment:"Impulse / Retail", active:true },
    { sku:"CMP-030", name:"Happy Cow Cup", price:0, packaging:"Cup", segment:"Impulse / Retail", active:true }
  ];

  let session = readSession();
  let data = { stores:[], products:[], sales:[], team:[], audit:[], liveCheckIns:[], dashboard:null, activeCheckIn:null, profile:null };
  let view = "home";
  let installPrompt = null;
  let saleDraftItems = [{ sku:"CMP-001", qty:1 }];
  let receiptDataUrl = "";
  let selfieDataUrl = "";
  let geo = null;
  let pollTimer = null;
  let lastRefresh = null;
  let modalRoot = null;
  let demoCatalogCache = null;

  async function loadDemoCatalog() {
    if (demoCatalogCache) return demoCatalogCache;
    try {
      const [storeRes, productRes] = await Promise.all([
        fetch("seed/stores.json", { cache: "no-store" }),
        fetch("seed/products.json", { cache: "no-store" })
      ]);
      if (!storeRes.ok || !productRes.ok) throw new Error("Seed data not available");
      demoCatalogCache = { stores: await storeRes.json(), products: await productRes.json() };
    } catch (error) {
      console.warn("Using fallback demo catalog", error);
      demoCatalogCache = { stores: DEMO_STORES, products: DEMO_PRODUCTS };
    }
    return demoCatalogCache;
  }

  function readSession() {
    try { return JSON.parse(sessionStorage.getItem("campina_pos_session") || "null"); } catch { return null; }
  }
  function saveSession(value) {
    session = value;
    if (value) sessionStorage.setItem("campina_pos_session", JSON.stringify(value));
    else sessionStorage.removeItem("campina_pos_session");
  }
  function isDemo() { return !CFG.apiUrl && CFG.demoMode === true; }
  function toast(message, type = "") {
    const root = $("#toast-root");
    if (!root) return;
    const node = document.createElement("div");
    node.className = `toast ${type}`;
    node.textContent = message;
    root.appendChild(node);
    setTimeout(() => node.remove(), 3600);
  }
  async function api(action, payload = {}, auth = true) {
    if (!CFG.apiUrl) throw new Error("URL Google Apps Script belum diatur di config.js.");
    const body = { action, ...payload };
    if (auth && session?.token) body.token = session.token;
    const response = await fetch(CFG.apiUrl, {
      method:"POST",
      headers:{ "Content-Type":"text/plain;charset=utf-8" },
      body:JSON.stringify(body),
      redirect:"follow",
      cache:"no-store"
    });
    if (!response.ok) throw new Error(`Server merespons ${response.status}.`);
    const result = await response.json();
    if (!result.ok) throw new Error(result.message || "Permintaan tidak berhasil.");
    return result.data;
  }
  function demoState() {
    const raw = localStorage.getItem("campina_pos_demo_state");
    if (raw) { try { return JSON.parse(raw); } catch {} }
    const initial = {
      sales:[{
        saleId:"DEMO-0001", createdAt:new Date(Date.now()-3600*1000).toISOString(), username:"spg00123", spgName:"Nadia Putri", storeId:"ST-001", storeName:"AEON BSD Serpong", tlCode:"TL 1", totalQty:18, totalAmount:0, status:"PENDING_TL", receiptDataUrl:"", itemSummary:"CMP-001 × 10 · CMP-002 × 8"
      }],
      activeCheckIns:{}, audit:[]
    };
    localStorage.setItem("campina_pos_demo_state", JSON.stringify(initial));
    return initial;
  }
  function saveDemoState(state) { localStorage.setItem("campina_pos_demo_state", JSON.stringify(state)); }

  function loginScreen() {
    const connected = !!CFG.apiUrl;
    $("#app").innerHTML = `
      <main class="login-page">
        <section class="login-showcase">
          <div class="login-brand"><img src="assets/icons/icon-192.png" alt="Campina"><div><b>Campina POS</b><small>FIELD SALES & MONITORING</small></div></div>
          <div class="login-message"><div class="eyebrow">${esc(CFG.eventName || "Nataru 2026")} · FIELD OPERATION</div><h1>Sell good.<br>Feel good.</h1><p>Satu ruang kerja untuk aktivitas lapangan, pencatatan penjualan, kontrol tim, dan insight performa Campina.</p></div>
          <div class="login-bubbles"><span>Field Sales</span><span>GPS Attendance</span><span>Receipt Proof</span><span>Live Monitoring</span></div>
        </section>
        <section class="login-panel">
          <form class="login-form" id="login-form">
            <div class="eyebrow">WELCOME BACK</div><h2>Masuk ke workspace.</h2><p>Gunakan username dan password yang terdaftar.</p>
            <div class="field"><label for="username">USERNAME</label><input id="username" name="username" autocomplete="username" minlength="8" maxlength="60" placeholder="Minimal 8 karakter" required></div>
            <div class="field"><label for="password">PASSWORD</label><input id="password" name="password" type="password" autocomplete="current-password" minlength="8" placeholder="Minimal 8 karakter" required></div>
            <button class="btn btn-primary btn-block" id="login-submit" type="submit">Masuk ke Campina POS <span>↗</span></button>
            ${!connected && isDemo() ? `<div class="demo-note"><b>Mode demo / preview</b><br>Username: <code>spg00123</code> · <code>tl000123</code> · <code>admin123</code> · <code>superadmin1</code> · <code>client001</code><br>Password semua akun: <code>Campina2026</code></div>` : ""}
            ${!connected && !isDemo() ? `<div class="demo-note">Aplikasi belum terhubung. Isi <code>apiUrl</code> di <code>config.js</code> dengan URL Apps Script Web App.</div>` : ""}
            <div class="login-footer">Protected access · Activity is logged for operational audit<br>© Campina POS · Field Sales Monitoring</div>
          </form>
        </section>
      </main>`;
    $("#login-form").addEventListener("submit", doLogin);
  }

  async function doLogin(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const username = form.username.value.trim();
    const password = form.password.value;
    if (username.length < 8 || password.length < 8) return toast("Username dan password minimal 8 karakter.", "error");
    const button = $("#login-submit"); button.disabled = true; button.textContent = "Memverifikasi…";
    try {
      let auth;
      if (isDemo()) {
        const user = DEMO_USERS.find(x => x.username === username && x.password === password);
        if (!user) throw new Error("Username atau password tidak sesuai.");
        auth = { token:"demo-"+username, profile:{ userId:username, username:user.username, name:user.name, role:user.role, teamCode:user.teamCode || "", assignedStoreIds:user.assignedStoreIds || [] } };
        const state = demoState();
        if (state.activeCheckIns[username]) data.activeCheckIn = state.activeCheckIns[username];
      } else {
        auth = await api("login", { username, password }, false);
      }
      saveSession({ token:auth.token, profile:auth.profile, loggedInAt:new Date().toISOString() });
      view = "home";
      await refreshData(true);
      render();
      startPolling();
      toast(`Selamat datang, ${auth.profile.name || auth.profile.username}.`, "success");
    } catch (error) {
      toast(error.message || "Login gagal.", "error");
      button.disabled = false; button.innerHTML = 'Masuk ke Campina POS <span>↗</span>';
    }
  }

  async function logout() {
    try { if (!isDemo() && session?.token) await api("logout", {}); } catch {}
    stopPolling(); saveSession(null); data = { stores:[], products:[], sales:[], team:[], audit:[], dashboard:null, activeCheckIn:null, profile:null };
    view = "home"; loginScreen();
  }

  async function refreshData(first = false) {
    if (!session) return;
    try {
      if (isDemo()) {
        const profile = session.profile;
        const state = demoState();
        const catalog = await loadDemoCatalog();
        data.profile = profile;
        data.stores = catalog.stores.filter(s => profile.role === "TL" ? s.tlCode === profile.teamCode : (profile.role === "SPG" ? (profile.assignedStoreIds || []).includes(s.storeId) : true));
        if (!data.stores.length && profile.role === "TL") data.stores = catalog.stores.filter(s => s.tlCode === profile.teamCode);
        data.products = catalog.products;
        data.sales = state.sales.map(s => ({...s}));
        data.audit = state.audit || [];
        data.liveCheckIns = Object.entries(state.activeCheckIns || {}).map(([username,ci])=>({checkInId:"DEMO-CI-"+username,username,personName:DEMO_USERS.find(u=>u.username===username)?.name||username,role:DEMO_USERS.find(u=>u.username===username)?.role||"SPG",storeName:ci.storeName,tlCode:ci.tlCode||"TL 1",checkInAt:ci.checkInAt,lat:ci.lat,lng:ci.lng,accuracy:ci.accuracy,selfieDataUrl:ci.selfieDataUrl||""}));
        data.activeCheckIn = state.activeCheckIns[profile.username] || null;
        data.team = DEMO_USERS.filter(u => u.role === "SPG" && u.teamCode === profile.teamCode).map(u => ({ userId:u.username, name:u.name, username:u.username, teamCode:u.teamCode, status:state.activeCheckIns[u.username] ? "ON_DUTY" : "OFF_DUTY", storeName:state.activeCheckIns[u.username]?.storeName || "Belum check-in" }));
        if (!data.users?.length) data.users = DEMO_USERS.map(u=>({ username:u.username, name:u.name, role:u.role, teamCode:u.teamCode||"", active:true }));
        data.dashboard = makeDemoDashboard(state);
      } else {
        const result = await api("bootstrap", {});
        data = { ...data, ...result };
      }
      lastRefresh = new Date();
      if (!first && ["home","team","approvals","transactions","audit"].includes(view) && !modalRoot) updateMainView();
    } catch (error) {
      if (/sesi|session|token|login/i.test(error.message || "")) {
        toast("Sesi berakhir. Silakan login kembali.", "error");
        return logout();
      }
      if (first) throw error;
      console.warn("Background refresh failed", error);
    }
  }
  function makeDemoDashboard(state) {
    const sales = state.sales || [];
    const totalQty = sales.reduce((sum,x) => sum + Number(x.totalQty || 0),0);
    const totalAmount = sales.reduce((sum,x) => sum + Number(x.totalAmount || 0),0);
    const activeSpg = Object.keys(state.activeCheckIns || {}).filter(username=>DEMO_USERS.some(u=>u.username===username && u.role==="SPG")).length;
    const totalSpg = DEMO_USERS.filter(u=>u.role==="SPG").length;
    const confirmed = sales.filter(s=>s.status==="TL_CONFIRMED"||s.status==="ADMIN_CONFIRMED");
    const spgMap = {};
    const productMap = {};
    confirmed.forEach(s=>{
      const key=s.username;
      if(!spgMap[key])spgMap[key]={username:key,name:s.spgName||key,transactions:0,totalQty:0,totalAmount:0};
      spgMap[key].transactions++;spgMap[key].totalQty+=Number(s.totalQty||0);spgMap[key].totalAmount+=Number(s.totalAmount||0);
      (s.items||[]).forEach(item=>{
        const p=(data.products||[]).find(x=>x.sku===item.sku);
        if(!productMap[item.sku])productMap[item.sku]={sku:item.sku,name:p?.name||item.sku,qty:0,amount:0};
        productMap[item.sku].qty+=Number(item.qty||0);productMap[item.sku].amount+=Number(item.qty||0)*Number(p?.price||0);
      });
    });
    return { transactions:sales.length, totalQty, totalAmount, outletCount:80, activeSpg, totalSpg, pending:sales.filter(s=>s.status==="PENDING_TL").length, confirmed:sales.filter(s=>s.status==="TL_CONFIRMED").length, adminConfirmed:sales.filter(s=>s.status==="ADMIN_CONFIRMED").length, rejected:sales.filter(s=>s.status==="TL_REJECTED").length, priceMissing:(data.products||[]).filter(p=>Number(p.price||0)<=0).length, topSpg:Object.values(spgMap).sort((a,b)=>b.totalQty-a.totalQty).slice(0,10), topProducts:Object.values(productMap).sort((a,b)=>b.qty-a.qty).slice(0,10) };
  }

  function isToday(value) {
    if (!value) return false;
    const d = new Date(value), now = new Date();
    return d.getFullYear()===now.getFullYear() && d.getMonth()===now.getMonth() && d.getDate()===now.getDate();
  }
  function startPolling() {
    stopPolling();
    if (!session || ((session.profile.role === "SPG" || session.profile.role === "TL") && !data.activeCheckIn)) return;
    pollTimer = setInterval(() => { if (session && navigator.onLine) refreshData(false); }, Math.max(5000, Number(CFG.dashboardPollMs || 10000)));
  }
  function stopPolling() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }

  function navForRole(role) {
    if (role === "CLIENT") return [
      ["home","⌂","Executive"],["transactions","▤","Transaksi"],["products","❄","Produk"],["audit","◷","Audit"]
    ];
    if (role === "SPG") return [
      ["home","⌂","Ringkasan"],["sale","＋","Input Sales"],["history","▤","Riwayat"],["profile","◉","Akun"]
    ];
    if (role === "TL") return [
      ["home","⌂","Monitoring"],["team","♧","Tim SPG"],["approvals","✓","Approval"],["audit","◷","Aktivitas"]
    ];
    if (role === "ADMIN") return [
      ["home","⌂","Dashboard"],["transactions","▤","Transaksi"],["products","❄","Produk"],["users","♙","Pengguna"],["audit","◷","Audit"]
    ];
    return [
      ["home","⌂","Executive"],["transactions","▤","Transaksi"],["products","❄","Produk"],["users","♙","Pengguna"],["audit","◷","Audit"]
    ];
  }
  function appShell(content) {
    const profile = session.profile;
    const fieldLocked = (profile.role === "SPG" || profile.role === "TL") && !data.activeCheckIn;
    const nav = fieldLocked ? [] : navForRole(profile.role);
    const navHtml = nav.map(([key,ico,label]) => `<button class="nav-btn ${view===key?"active":""}" data-view="${key}"><span class="nav-ico">${ico}</span><span>${label}</span></button>`).join("");
    const userInitial = initials(profile.name || profile.username);
    return `<div class="app-shell">
      <aside class="sidebar">
        <div class="brand"><img src="assets/icons/icon-192.png" alt="Campina logo"><div class="brand-copy"><strong>Campina POS</strong><small>FIELD SALES HUB</small></div></div>
        <div class="sidebar-label">${fieldLocked ? "ACCESS LOCKED" : "Workspace"}</div><nav class="nav-list">${navHtml}</nav>
        <div class="sidebar-bottom"><div class="side-promo"><b>Goodness in every move.</b><span>One field. One team. One clear picture.</span></div>
          <div class="user-mini"><div class="avatar">${userInitial}</div><div class="user-mini-copy"><b>${esc(profile.name || profile.username)}</b><small>${esc(ROLE_LABEL[profile.role] || profile.role)}</small></div><button class="logout-icon" data-action="logout" title="Keluar">↗</button></div>
        </div>
      </aside>
      <main class="main">
        <header class="topbar"><div><div class="mobile-brand"><img src="assets/icons/icon-192.png" alt=""><b>Campina POS</b></div><div class="breadcrumb">${esc(ROLE_LABEL[profile.role] || profile.role)} / ${esc(CFG.eventName || "Nataru 2026")}</div><div class="top-title">${pageTitle()}</div></div><div class="top-actions"><div class="live-pill"><span class="live-dot"></span><span>${navigator.onLine ? "SYNC AKTIF" : "OFFLINE"}</span></div><div class="top-avatar"><div class="avatar">${userInitial}</div><small>${esc(profile.name || profile.username)}</small></div></div></header>
        ${isDemo() ? `<div class="offline-banner"><strong>DEMO MODE</strong> — data tersimpan lokal di browser ini dan tidak dikirim ke Google Sheets / Drive. Hubungkan Apps Script dan matikan demoMode sebelum operasional.</div>` : ""}
        ${!navigator.onLine ? `<div class="offline-banner">Koneksi terputus. Data belum dapat dikirim ke server. Periksa jaringan sebelum menyelesaikan transaksi.</div>` : ""}
        <div id="view-root">${content}</div>
        <div class="footer-note">Campina POS · Activity records are retained for audit · Last sync ${lastRefresh ? lastRefresh.toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}) : "—"}</div>
      </main>
      ${nav.length ? `<nav class="mobile-nav">${navHtml}</nav>` : ""}
    </div>`;
  }
  function pageTitle() {
    const map = { home:"Overview",sale:"New Sales Entry",history:"Sales History",profile:"My Account",team:"Team Monitoring",approvals:"Transaction Review",audit:"Audit Trail",transactions:"Sales Transactions",products:"Product Master",users:"User Management" };
    return map[view] || "Overview";
  }

  function render() {
    if (!session) return loginScreen();
    const role = session.profile.role;
    if ((role === "SPG" || role === "TL") && !data.activeCheckIn) {
      $("#app").innerHTML = appShell(checkinGate());
      bindAppEvents();
      return;
    }
    $("#app").innerHTML = appShell(viewContent());
    bindAppEvents();
  }
  function updateMainView() {
    if (!session) return;
    const role = session.profile.role;
    if ((role === "SPG" || role === "TL") && !data.activeCheckIn) {
      $("#app").innerHTML = appShell(checkinGate());
    } else {
      $("#app").innerHTML = appShell(viewContent());
    }
    bindAppEvents();
  }
  function viewContent() {
    switch(view) {
      case "sale": return salesEntryView();
      case "history": return historyView();
      case "profile": return profileView();
      case "team": return teamView();
      case "approvals": return approvalsView();
      case "transactions": return transactionsView();
      case "products": return productsView();
      case "users": return usersView();
      case "audit": return auditView();
      default: return homeView();
    }
  }

  function checkinGate() {
    const profile = session.profile;
    const stores = data.stores || [];
    const options = stores.map(s => `<option value="${esc(s.storeId)}">${esc(s.storeName)} — ${esc(s.city || "")}</option>`).join("");
    const isTL = profile.role === "TL";
    return `<div class="checkin-hero"><div class="checkin-top"><div class="eyebrow">FIELD ACCESS CONTROL</div><h1>Mulai aktivitas<br>di outlet, ${esc((profile.name||profile.username).split(" ")[0])}.</h1><p>Untuk keamanan data dan validasi kehadiran, check-in wajib dilakukan sebelum membuka menu operasional.</p></div>
      <div class="card checkin-body">
        <div class="field"><label>${isTL ? "PILIH OUTLET KUNJUNGAN" : "OUTLET PENUGASAN"}</label><select id="checkin-store">${options || `<option value="">Tidak ada outlet yang ditugaskan</option>`}</select><small>${isTL ? "TL dapat memilih outlet di dalam cluster yang menjadi tanggung jawabnya." : "Outlet diambil dari daftar penugasan pada master data."}</small></div>
        <div class="bento bento-2" style="margin-top:14px">
          <div class="photo-box" id="selfie-preview">${selfieDataUrl ? `<img src="${selfieDataUrl}" alt="Selfie check-in"><b>Selfie siap dikirim</b><small>Foto sudah dikompresi.</small>` : `<div class="photo-ico">📸</div><b>Selfie check-in</b><small>Gunakan kamera depan perangkat.</small>`}<label class="btn btn-light btn-sm">${selfieDataUrl ? "Ganti foto" : "Ambil selfie"}<input id="selfie-file" type="file" accept="image/*" capture="user" hidden></label></div>
          <div class="photo-box"><div class="photo-ico">📍</div><b>Lokasi perangkat</b><small id="geo-label">${geo ? `${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)} · ±${Math.round(geo.accuracy)} m` : "Belum mengambil koordinat GPS."}</small><button class="btn btn-light btn-sm" id="get-location">${geo ? "Perbarui lokasi" : "Ambil lokasi GPS"}</button></div>
        </div>
        <div class="check-step ${selfieDataUrl?"done":""}" style="margin-top:14px"><div class="step-ico">1</div><div><b>Foto selfie tersimpan</b><small>Foto menjadi bukti kehadiran di outlet.</small></div><span class="step-status">${selfieDataUrl?"SELESAI":"WAJIB"}</span></div>
        <div class="check-step ${geo?"done":""}"><div class="step-ico">2</div><div><b>GPS berhasil direkam</b><small>${geo?`${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)} · ±${Math.round(geo.accuracy)} m`:"Aktifkan izin lokasi pada browser."}</small></div><span class="step-status">${geo?"SELESAI":"WAJIB"}</span></div>
        <button class="btn btn-primary btn-block" id="submit-checkin" ${(!selfieDataUrl || !geo || !stores.length)?"disabled":""}>Konfirmasi check-in <span>→</span></button>
        <p class="card-note" style="margin:10px 0 0;text-align:center">Waktu, koordinat, dan foto akan tersimpan sebagai log aktivitas.</p>
      </div></div>`;
  }

  function homeView() {
    const profile = session.profile;
    if (profile.role === "SPG") return spgHome();
    if (profile.role === "TL") return tlHome();
    return executiveHome();
  }
  function spgHome() {
    const mineAll = data.sales.filter(s => s.username === session.profile.username);
    const mine = mineAll.filter(s=>isToday(s.createdAt));
    const qty = mine.reduce((n,s)=>n+Number(s.totalQty||0),0);
    const amount = mine.reduce((n,s)=>n+Number(s.totalAmount||0),0);
    const store = data.activeCheckIn?.storeName || "Outlet";
    return `<div class="welcome-banner"><div class="welcome-copy"><div class="eyebrow">YOUR FIELD WORKSPACE</div><h1>Good day, ${esc((session.profile.name||"SPG").split(" ")[0])}! 🍦</h1><p>Jaga momentum. Catat setiap penjualan dan pastikan bukti transaksi lengkap.</p></div><div class="banner-stat"><b>${esc(new Date().toLocaleDateString("id-ID",{day:"2-digit",month:"short"}))}</b><span>${esc(todayLabel())}</span></div></div>
      <div class="page-head"><div><div class="eyebrow">TODAY AT A GLANCE</div><h1>Aktivitas penjualan</h1><p class="subhead">${esc(store)} · ${esc(data.activeCheckIn?.checkInAt ? new Date(data.activeCheckIn.checkInAt).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}) : "Sedang bertugas")}</p></div><button class="btn btn-yellow" data-view="sale">＋ Input penjualan</button></div>
      <div class="bento bento-4">
        ${metric("▤",mine.length,"Transaksi hari ini","#e9f3ff","#126bb4")}
        ${metric("▣",number(qty),"Produk terjual","#fff4bf","#b28a0d")}
        ${metric("◷",money(amount),"Omzet tercatat","#e8f8f1","#16865f")}
        ${metric("✓",mine.filter(s=>s.status==="TL_CONFIRMED"||s.status==="ADMIN_CONFIRMED").length,"Terkonfirmasi","#ffecec","#d44b4b")}
      </div>
      <div class="bento bento-2" style="margin-top:16px">
        <section class="card"><div class="card-head"><div class="card-title">Transaksi terakhir</div><span class="soft-badge">Aktivitas saya</span></div>${simpleSalesList(mineAll.slice(0,5))}</section>
        <section class="card"><div class="card-head"><div class="card-title">Status shift</div><span class="status-badge status-ok">ON DUTY</span></div><div class="list"><div class="list-row"><div class="avatar">📍</div><div class="list-info"><b>${esc(store)}</b><small>${esc(data.activeCheckIn?.address || data.activeCheckIn?.checkInAt || "Outlet penugasan")}</small></div></div><div class="list-row"><div class="avatar">⏱</div><div class="list-info"><b>Check-in terekam</b><small>${data.activeCheckIn?.checkInAt ? new Date(data.activeCheckIn.checkInAt).toLocaleString("id-ID") : "Sesi aktif"}</small></div></div><div class="list-row"><div class="avatar">📸</div><div class="list-info"><b>Bukti selfie</b><small>Tersimpan pada log check-in</small></div></div></div><button class="btn btn-line btn-block" style="margin-top:18px" data-action="checkout">Selesaikan shift & check-out</button></section>
      </div>`;
  }
  function tlHome() {
    const team = data.team || [];
    const pending = data.sales.filter(s => s.tlCode === session.profile.teamCode && s.status === "PENDING_TL");
    const onDuty = team.filter(t=>t.status==="ON_DUTY").length;
    return `<div class="welcome-banner"><div class="welcome-copy"><div class="eyebrow">TEAM LEADER CONTROL</div><h1>Lead the field.<br>Own the result.</h1><p>Pantau kehadiran, produktivitas, dan validasi transaksi seluruh SPG di cluster ${esc(session.profile.teamCode || "Anda")}.</p></div><div class="banner-stat"><b>${onDuty}/${team.length}</b><span>SPG ON DUTY</span></div></div>
      <div class="page-head"><div><div class="eyebrow">TEAM SNAPSHOT</div><h1>Monitoring ${esc(session.profile.teamCode || "Tim")}</h1><p class="subhead">${esc(todayLabel())} · Pembaruan otomatis berkala</p></div><button class="btn btn-yellow" data-view="approvals">Review transaksi (${pending.length})</button></div>
      <div class="bento bento-4">${metric("♧",team.length,"SPG dalam tim","#e9f3ff","#126bb4")}${metric("●",onDuty,"Sedang bertugas","#e8f8f1","#16865f")}${metric("✓",team.length-onDuty,"Belum check-in","#fff4bf","#b28a0d")}${metric("!",pending.length,"Menunggu approval","#ffecec","#d44b4b")}</div>
      <div class="bento bento-2" style="margin-top:16px"><section class="card"><div class="card-head"><div class="card-title">Status kehadiran SPG</div><span class="soft-badge">${esc(session.profile.teamCode || "Cluster")}</span></div>${team.length?team.map(t=>`<div class="list-row" style="margin:12px 0"><div class="avatar">${initials(t.name)}</div><div class="list-info"><b>${esc(t.name)}</b><small>${esc(t.storeName || "Belum check-in")} · ${number(t.totalQty||0)} unit · ${number(t.transactions||0)} transaksi</small></div><span class="status-badge ${t.status==="ON_DUTY"?"status-ok":"status-pending"}">${t.status==="ON_DUTY"?"ON DUTY":"OFF DUTY"}</span></div>`).join(""):`<div class="empty-state">Belum ada data SPG pada cluster ini.</div>`}</section>
      <section class="card"><div class="card-head"><div class="card-title">Antrean approval</div><span class="status-badge status-pending">${pending.length} pending</span></div>${simpleSalesList(pending.slice(0,5))}<button class="btn btn-line btn-block" style="margin-top:14px" data-view="approvals">Buka approval center →</button></section></div>`;
  }
  function executiveHome() {
    const d = data.dashboard || {};
    const isClient = session.profile.role === "CLIENT";
    const sales = data.sales || [];
    const byTL = ["TL 1","TL 2","TL 3","TL 4","TL 5","TL 6"].map(code=>({code,qty:sales.filter(s=>s.tlCode===code).reduce((a,s)=>a+Number(s.totalQty||0),0)}));
    const max = Math.max(1,...byTL.map(x=>x.qty));
    const totalSku = (data.products || []).length || 61;
    const priceMissing = Number(d.priceMissing ?? (data.products || []).filter(p=>Number(p.price||0)<=0).length);
    const priceReady = Math.max(0,totalSku-priceMissing);
    const outletCount = Number(d.outletCount || data.stores?.length || 80);
    return `<div class="page-head"><div><div class="eyebrow">${isClient?"CLIENT VIEW · READ ONLY":"OPERATIONS COMMAND CENTER"}</div><h1>Executive dashboard.</h1><p class="subhead">Visibilitas aktivitas lapangan dan performa penjualan Campina · ${esc(todayLabel())}</p></div><button class="btn btn-line" data-action="refresh">↻ Sync data</button></div>
      <div class="bento bento-4">
        ${metric("▤",number(d.transactions ?? sales.length),"Total transaksi","#e9f3ff","#126bb4")}
        ${metric("▣",number(d.totalQty ?? sales.reduce((a,s)=>a+Number(s.totalQty||0),0)),"Unit terjual","#fff4bf","#b28a0d")}
        ${metric("◷",money(d.totalAmount ?? sales.reduce((a,s)=>a+Number(s.totalAmount||0),0)),"Omzet tervalidasi","#e8f8f1","#16865f")}
        ${metric("●",`${number(d.activeSpg ?? 0)}`,"SPG sedang bertugas","#ffecec","#d44b4b")}
      </div>
      <div class="bento bento-2" style="margin-top:16px">
        <section class="card"><div class="card-head"><div><div class="card-title">Volume penjualan per cluster</div><div class="card-note">Unit dari transaksi yang tercatat</div></div><span class="soft-badge">6 Cluster TL</span></div>
          <div class="chart-bars">${byTL.map(x=>`<div class="bar-col"><div class="bar-number">${number(x.qty)}</div><div class="bar" style="height:${Math.max(4,Math.round(x.qty/max*100))}%"></div><div class="bar-label">${x.code.replace("TL ","")}</div></div>`).join("")}</div>
        </section>
        <section class="card"><div class="card-head"><div class="card-title">Pipeline validasi</div><span class="card-note">Status transaksi</span></div>
          ${pipelineRow("Menunggu TL",d.pending ?? sales.filter(s=>s.status==="PENDING_TL").length,"#f1b83b")}
          ${pipelineRow("TL confirmed",d.confirmed ?? sales.filter(s=>s.status==="TL_CONFIRMED").length,"#208f69")}
          ${pipelineRow("Admin confirmed",d.adminConfirmed ?? sales.filter(s=>s.status==="ADMIN_CONFIRMED").length,"#1471bd")}
          ${pipelineRow("Ditolak",d.rejected ?? sales.filter(s=>s.status==="TL_REJECTED"||s.status==="ADMIN_REJECTED").length,"#dc5555")}
        </section>
      </div>
      <div class="bento bento-2" style="margin-top:16px">
        <section class="card"><div class="card-head"><div class="card-title">Aktivitas transaksi terkini</div><button class="btn btn-light btn-sm" data-view="transactions">Lihat semua</button></div>${simpleSalesList(sales.slice(0,6))}</section>
        <section class="card"><div class="card-head"><div class="card-title">Live field presence</div><span class="soft-badge">${(data.liveCheckIns||[]).filter(c=>c.role==="SPG").length} SPG aktif</span></div>${livePresenceList()}</section>
      </div>
      <div class="bento" style="margin-top:16px">
        <section class="card"><div class="card-head"><div class="card-title">Program readiness</div><span class="soft-badge">Workbook baseline</span></div>
          <div class="list-row" style="margin:13px 0"><div class="avatar">🏬</div><div class="list-info"><b>Outlet terplotting</b><small>${outletCount} outlet · 6 cluster TL</small><div class="progress" style="margin-top:7px"><span style="width:100%"></span></div></div><div class="list-trailing"><b>${outletCount}/${outletCount}</b><small>100%</small></div></div>
          <div class="list-row" style="margin:13px 0"><div class="avatar">❄</div><div class="list-info"><b>Master produk</b><small>${totalSku} SKU dari workbook</small><div class="progress" style="margin-top:7px"><span style="width:100%"></span></div></div><div class="list-trailing"><b>${totalSku}</b><small>SKU</small></div></div>
          <div class="list-row" style="margin:13px 0"><div class="avatar">💳</div><div class="list-info"><b>Kelengkapan harga SKU</b><small>${priceMissing ? `${priceMissing} harga perlu dilengkapi` : "Seluruh harga sudah tersedia"}</small><div class="progress" style="margin-top:7px"><span style="width:${totalSku?Math.round(priceReady/totalSku*100):0}%;background:#e7ac2b"></span></div></div><div class="list-trailing"><b>${priceReady}/${totalSku}</b><small>Siap jual</small></div></div>
          <div class="card-note" style="margin-top:15px">${priceMissing ? "SKU tanpa harga diblokir saat transaksi agar omzet tidak tercatat keliru." : "Master harga lengkap; omzet transaksi menggunakan harga SKU yang tersimpan."}</div>
        </section>
      </div>
      <div class="bento bento-2" style="margin-top:16px">
        <section class="card"><div class="card-head"><div class="card-title">Top SPG · unit tervalidasi</div><span class="soft-badge">TL / Admin confirmed</span></div>${rankingSpg(d.topSpg||[])}</section>
        <section class="card"><div class="card-head"><div class="card-title">Top SKU · unit terjual</div><span class="soft-badge">TL / Admin confirmed</span></div>${rankingProducts(d.topProducts||[])}</section>
      </div>`;
  }

  function rankingSpg(rows) {
    if (!rows.length) return `<div class="empty-state">Belum ada penjualan yang dikonfirmasi.</div>`;
    return `<div class="list">${rows.slice(0,5).map((r,i)=>`<div class="list-row"><div class="rank-pill">${i+1}</div><div class="list-info"><b>${esc(r.name||r.username)}</b><small>${number(r.transactions||0)} transaksi</small></div><div class="list-trailing"><b>${number(r.totalQty||0)} unit</b><small>${money(r.totalAmount||0)}</small></div></div>`).join("")}</div>`;
  }
  function rankingProducts(rows) {
    if (!rows.length) return `<div class="empty-state">Belum ada SKU dalam transaksi tervalidasi.</div>`;
    return `<div class="list">${rows.slice(0,5).map((r,i)=>`<div class="list-row"><div class="rank-pill">${i+1}</div><div class="list-info"><b>${esc(r.name||r.sku)}</b><small>${esc(r.sku)}</small></div><div class="list-trailing"><b>${number(r.qty||0)} unit</b><small>${money(r.amount||0)}</small></div></div>`).join("")}</div>`;
  }

  function livePresenceList() {
    const rows = (data.liveCheckIns || []).filter(c => c.role === "SPG" || c.role === "TL");
    if (!rows.length) return `<div class="empty-state"><div class="empty-ico">📍</div>Belum ada SPG/TL yang check-in aktif.</div>`;
    const names = new Map((data.users || []).map(u=>[u.username,u.name]));
    return `<div class="table-wrap"><table><thead><tr><th>Personel</th><th>Outlet</th><th>Check-in</th><th>Lokasi & bukti</th></tr></thead><tbody>${rows.slice(0,12).map(c=>{
      const coords = Number.isFinite(Number(c.lat)) && Number.isFinite(Number(c.lng)) ? `https://www.google.com/maps?q=${encodeURIComponent(c.lat+","+c.lng)}` : "";
      return `<tr><td><strong>${esc(names.get(c.username)||c.personName||c.username)}</strong><br><small>${esc(c.role)} · ${esc(c.tlCode||"")}</small></td><td>${esc(c.storeName||"—")}</td><td>${c.checkInAt?new Date(c.checkInAt).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):"—"}<br><small>±${number(c.accuracy||0)} m</small></td><td>${coords?`<a class="map-link" href="${coords}" target="_blank" rel="noopener">Buka peta ↗</a>`:"—"} ${c.checkInId?`<button class="btn btn-light btn-sm" data-action="view-selfie" data-id="${esc(c.checkInId)}">Selfie</button>`:""}</td></tr>`;
    }).join("")}</tbody></table></div>`;
  }
  function metric(icon,value,label,bg,color) {
    return `<article class="card metric-card" style="--orb:${bg};--icon-bg:${bg};--icon-color:${color}"><div class="metric-top"><div class="metric-icon">${icon}</div><span class="card-note">LIVE</span></div><div class="metric-value">${value}</div><div class="metric-label">${label}</div></article>`;
  }
  function pipelineRow(label,value,color) {
    return `<div style="margin:15px 0"><div class="row" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px"><span style="font-size:10px;font-weight:800;color:#6f8094">${label}</span><b style="font-size:11px;color:var(--navy)">${number(value)}</b></div><div class="progress"><span style="width:${Math.min(100,Number(value)*12)}%;background:${color}"></span></div></div>`;
  }
  function statusBadge(status) {
    const map = { PENDING_TL:["Menunggu TL","status-pending"],TL_CONFIRMED:["TL confirmed","status-ok"],ADMIN_CONFIRMED:["Admin confirmed","status-info"],TL_REJECTED:["Ditolak TL","status-reject"],ADMIN_REJECTED:["Ditolak Admin","status-reject"] };
    const item = map[status] || [status || "—","status-info"];
    return `<span class="status-badge ${item[1]}">${item[0]}</span>`;
  }
  function simpleSalesList(sales) {
    if (!sales?.length) return `<div class="empty-state"><div class="empty-ico">🧾</div>Belum ada transaksi.</div>`;
    return `<div class="list">${sales.map(s=>`<div class="list-row"><div class="avatar">🧾</div><div class="list-info"><b>${esc(s.storeName || s.spgName || s.username || "Transaksi")}</b><small>${esc(s.saleId)} · ${s.createdAt?new Date(s.createdAt).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):""} · ${number(s.totalQty)} unit</small></div><div class="list-trailing"><b>${money(s.totalAmount)}</b><small>${statusBadge(s.status)}</small></div></div>`).join("")}</div>`;
  }

  function salesEntryView() {
    const products = data.products.filter(p=>p.active !== false);
    const options = products.map(p=>`<option value="${esc(p.sku)}">${esc(p.sku)} · ${esc(p.name)}${Number(p.price||0)>0?` — ${money(p.price)}`:" — harga belum diatur"}</option>`).join("");
    return `<div class="page-head"><div><div class="eyebrow">POINT OF SALE</div><h1>Catat penjualan.</h1><p class="subhead">Satu transaksi wajib dilengkapi foto struk pembelian.</p></div><span class="status-badge status-ok">CHECK-IN AKTIF</span></div>
      <form id="sale-form" class="bento bento-2">
        <section class="card"><div class="card-head"><div class="card-title">Detail transaksi</div><span class="soft-badge">Step 01</span></div>
          <div class="field"><label>OUTLET</label><input value="${esc(data.activeCheckIn?.storeName || "Outlet check-in")}" readonly></div>
          <div class="field" style="margin-top:12px"><label>TANGGAL & WAKTU</label><input value="${esc(new Date().toLocaleString("id-ID"))}" readonly></div>
          <div class="card-head" style="margin-top:21px"><div class="card-title">Daftar produk</div><button type="button" class="btn btn-light btn-sm" id="add-product-line">＋ Tambah SKU</button></div>
          <div id="product-lines">${productLineMarkup(options)}</div>
          <div class="row" style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line);margin-top:17px;padding-top:15px"><span style="font-size:11px;color:#76869a;font-weight:800">TOTAL UNIT</span><b id="total-qty" style="font-size:22px;color:var(--navy)">1</b></div>
          <div class="card-note" style="margin-top:8px">Harga produk belum tersedia pada workbook. Nilai omzet dihitung setelah master harga dilengkapi Admin.</div>
        </section>
        <section class="card"><div class="card-head"><div class="card-title">Bukti pembelian</div><span class="soft-badge">Step 02</span></div>
          <div class="photo-box" id="receipt-preview"><div class="photo-ico">🧾</div><b>Foto struk pembelian</b><small>Pastikan nominal dan detail transaksi terbaca.</small><label class="btn btn-light btn-sm">Ambil / pilih foto<input id="receipt-file" type="file" accept="image/*" capture="environment" hidden></label></div>
          <div class="field" style="margin-top:15px"><label>CATATAN (OPSIONAL)</label><textarea id="sale-note" rows="3" placeholder="Contoh: transaksi promo bundling / catatan outlet"></textarea></div>
          <div style="margin-top:18px"><button class="btn btn-primary btn-block" id="save-sale" type="submit">Kirim transaksi untuk approval →</button></div>
          <p class="card-note" style="margin:10px 0 0">Transaksi akan masuk ke antrean TL dan tidak dihitung sebagai omzet tervalidasi sebelum dikonfirmasi.</p>
        </section>
      </form>`;
  }
  function productLineMarkup(options) {
    return saleDraftItems.map((item,index)=>`<div class="product-line"><select class="product-select" data-index="${index}">${options.replace(`value="${esc(item.sku)}"`,`value="${esc(item.sku)}" selected`)}</select><input class="qty-input" data-index="${index}" type="number" min="1" max="9999" value="${Number(item.qty||1)}" aria-label="Jumlah"><button type="button" class="remove-line" data-remove-line="${index}" ${saleDraftItems.length===1?"disabled":""}>×</button></div>`).join("");
  }
  function historyView() {
    const sales = data.sales.filter(s=>s.username===session.profile.username);
    return `<div class="page-head"><div><div class="eyebrow">MY PERFORMANCE</div><h1>Riwayat transaksi.</h1><p class="subhead">Semua penjualan yang sudah dikirim dari akun ini.</p></div><button class="btn btn-yellow" data-view="sale">＋ Input sales</button></div><section class="card"><div class="table-wrap"><table><thead><tr><th>ID Transaksi</th><th>Waktu</th><th>Outlet</th><th>Qty</th><th>Nilai</th><th>Status</th></tr></thead><tbody>${sales.length?sales.map(s=>`<tr><td><strong>${esc(s.saleId)}</strong></td><td>${s.createdAt?new Date(s.createdAt).toLocaleString("id-ID"):"—"}</td><td>${esc(s.storeName||"—")}</td><td>${number(s.totalQty)}</td><td>${money(s.totalAmount)}</td><td>${statusBadge(s.status)}</td></tr>`).join(""):`<tr><td colspan="6"><div class="empty-state">Belum ada data transaksi.</div></td></tr>`}</tbody></table></div></section>`;
  }
  function teamView() {
    const team = data.team || [];
    return `<div class="page-head"><div><div class="eyebrow">TEAM LEADER WORKSPACE</div><h1>Tim di bawah coverage.</h1><p class="subhead">Status kehadiran SPG sesuai cluster TL yang login.</p></div><span class="soft-badge">${esc(session.profile.teamCode||"Cluster")}</span></div><section class="card"><div class="table-wrap"><table><thead><tr><th>Nama SPG</th><th>Username</th><th>Outlet aktif</th><th>Status</th><th>Transaksi</th><th>Unit</th><th>Omzet tercatat</th><th>Update terakhir</th></tr></thead><tbody>${team.length?team.map(t=>`<tr><td><strong>${esc(t.name)}</strong></td><td>${esc(t.username)}</td><td>${esc(t.storeName||"—")}</td><td><span class="status-badge ${t.status==="ON_DUTY"?"status-ok":"status-pending"}">${t.status==="ON_DUTY"?"ON DUTY":"OFF DUTY"}</span></td><td>${number(t.transactions||0)}</td><td>${number(t.totalQty||0)}</td><td>${money(t.totalAmount||0)}</td><td>${t.lastUpdate?new Date(t.lastUpdate).toLocaleTimeString("id-ID"):"—"}</td></tr>`).join(""):`<tr><td colspan="8"><div class="empty-state">Belum ada SPG untuk cluster ini. Tambahkan akun dengan teamCode yang sesuai.</div></td></tr>`}</tbody></table></div></section>`;
  }
  function approvalsView() {
    const pending = data.sales.filter(s=>s.tlCode===session.profile.teamCode && s.status==="PENDING_TL");
    return `<div class="page-head"><div><div class="eyebrow">TL TRANSACTION CONTROL</div><h1>Approval center.</h1><p class="subhead">Periksa bukti struk dan kesesuaian transaksi sebelum konfirmasi.</p></div><span class="status-badge status-pending">${pending.length} menunggu</span></div><section class="card"><div class="table-wrap"><table><thead><tr><th>ID / Waktu</th><th>SPG</th><th>Outlet</th><th>Produk</th><th>Qty</th><th>Bukti</th><th>Aksi</th></tr></thead><tbody>${pending.length?pending.map(s=>`<tr><td><strong>${esc(s.saleId)}</strong><br><small>${s.createdAt?new Date(s.createdAt).toLocaleString("id-ID"):""}</small></td><td>${esc(s.spgName||s.username)}</td><td>${esc(s.storeName||"—")}</td><td>${esc(s.itemSummary||"—")}</td><td>${number(s.totalQty)}</td><td>${s.receiptFileId||s.receiptDataUrl?`<button class="btn btn-light btn-sm" data-action="view-receipt" data-id="${esc(s.saleId)}">Lihat struk</button>`:"Tidak ada"}</td><td><div style="display:flex;gap:5px"><button class="btn btn-primary btn-sm" data-action="review-sale" data-id="${esc(s.saleId)}" data-decision="approve">✓</button><button class="btn btn-danger btn-sm" data-action="review-sale" data-id="${esc(s.saleId)}" data-decision="reject">×</button></div></td></tr>`).join(""):`<tr><td colspan="7"><div class="empty-state">Tidak ada transaksi yang menunggu approval.</div></td></tr>`}</tbody></table></div></section>`;
  }
  function transactionsView() {
    const role = session.profile.role;
    const visible = role === "ADMIN" || role === "SUPERADMIN" || role === "CLIENT" ? data.sales : [];
    return `<div class="page-head"><div><div class="eyebrow">ALL AREA SALES</div><h1>Sales transactions.</h1><p class="subhead">${visible.length} transaksi tersedia pada scope akun ini.</p></div><button class="btn btn-line" data-action="export-csv">⇩ Export CSV</button></div><section class="card"><div class="table-wrap"><table><thead><tr><th>ID / Waktu</th><th>SPG</th><th>Outlet</th><th>Cluster</th><th>Qty</th><th>Nilai</th><th>Status</th><th>Bukti / Aksi</th></tr></thead><tbody>${visible.length?visible.map(s=>`<tr><td><strong>${esc(s.saleId)}</strong><br><small>${s.createdAt?new Date(s.createdAt).toLocaleString("id-ID"):""}</small></td><td>${esc(s.spgName||s.username)}</td><td>${esc(s.storeName||"—")}</td><td>${esc(s.tlCode||"—")}</td><td>${number(s.totalQty)}</td><td>${money(s.totalAmount)}</td><td>${statusBadge(s.status)}</td><td><div style="display:flex;gap:6px;flex-wrap:wrap">${s.receiptFileId||s.receiptDataUrl?`<button class="btn btn-light btn-sm" data-action="view-receipt" data-id="${esc(s.saleId)}">Lihat struk</button>`:"—"}${s.status==="TL_CONFIRMED" && (role==="ADMIN"||role==="SUPERADMIN")?`<button class="btn btn-primary btn-sm" data-action="admin-confirm" data-id="${esc(s.saleId)}">Confirm</button>`:""}</div></td></tr>`).join(""):`<tr><td colspan="8"><div class="empty-state">Belum ada transaksi yang masuk.</div></td></tr>`}</tbody></table></div></section>`;
  }
  function productsView() {
    const products = data.products || [];
    const canEdit = ["ADMIN","SUPERADMIN"].includes(session.profile.role);
    return `<div class="page-head"><div><div class="eyebrow">MASTER DATA</div><h1>Product catalog.</h1><p class="subhead">Katalog SKU hasil ekstraksi workbook Campina.</p></div><span class="soft-badge">${products.length} SKU</span></div>${products.some(p=>Number(p.price||0)===0)?`<div class="offline-banner">Masih ada SKU dengan harga Rp0. Lengkapi master harga untuk mengaktifkan perhitungan omzet yang akurat.</div>`:""}<section class="card"><div class="table-wrap"><table><thead><tr><th>SKU</th><th>Nama produk</th><th>Kemasan</th><th>Segmen</th><th>Harga jual</th><th>Status</th>${canEdit?"<th>Aksi</th>":""}</tr></thead><tbody>${products.map(p=>`<tr><td><strong>${esc(p.sku)}</strong></td><td>${esc(p.name)}</td><td>${esc(p.packaging||"—")}</td><td>${esc(p.segment||"—")}</td><td>${money(p.price)}</td><td>${Number(p.price||0)>0?`<span class="status-badge status-ok">READY</span>`:`<span class="status-badge status-pending">SET PRICE</span>`}</td>${canEdit?`<td><button class="btn btn-light btn-sm" data-action="edit-price" data-sku="${esc(p.sku)}">Atur harga</button></td>`:""}</tr>`).join("")}</tbody></table></div></section>`;
  }
  function usersView() {
    if (!["ADMIN","SUPERADMIN"].includes(session.profile.role)) return `<div class="card"><div class="empty-state">Menu ini hanya tersedia untuk Admin dan Super Admin.</div></div>`;
    const users = data.users || [];
    return `<div class="page-head"><div><div class="eyebrow">ACCESS CONTROL</div><h1>User management.</h1><p class="subhead">Kelola akun, role, dan mapping TL / outlet.</p></div><button class="btn btn-yellow" data-action="new-user">＋ Tambah user</button></div><section class="card"><div class="table-wrap"><table><thead><tr><th>Nama</th><th>Username</th><th>Role</th><th>Cluster</th><th>Status</th></tr></thead><tbody>${users.length?users.map(u=>`<tr><td><strong>${esc(u.name)}</strong></td><td>${esc(u.username)}</td><td>${esc(ROLE_LABEL[u.role]||u.role)}</td><td>${esc(u.teamCode||"—")}</td><td><span class="status-badge ${u.active?"status-ok":"status-reject"}">${u.active?"ACTIVE":"INACTIVE"}</span></td></tr>`).join(""):`<tr><td colspan="5"><div class="empty-state">Akun akan tampil setelah Admin membuat user melalui menu Tambah user.</div></td></tr>`}</tbody></table></div></section>`;
  }
  function auditView() {
    const rows = data.audit || [];
    return `<div class="page-head"><div><div class="eyebrow">TRACEABILITY</div><h1>Audit trail.</h1><p class="subhead">Jejak aktivitas login, check-in, transaksi, dan approval.</p></div><span class="soft-badge">Append-only log</span></div><section class="card"><div class="table-wrap"><table><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Objek</th><th>Detail</th></tr></thead><tbody>${rows.length?rows.map(a=>`<tr><td>${a.createdAt?new Date(a.createdAt).toLocaleString("id-ID"):"—"}</td><td><strong>${esc(a.username||"—")}</strong></td><td>${esc(a.action||"—")}</td><td>${esc(a.entityId||"—")}</td><td>${esc(a.detail||"—")}</td></tr>`).join(""):`<tr><td colspan="5"><div class="empty-state">Belum ada log yang tersedia di mode ini.</div></td></tr>`}</tbody></table></div></section>`;
  }
  function profileView() {
    const p = session.profile;
    return `<div class="page-head"><div><div class="eyebrow">ACCOUNT & SECURITY</div><h1>My account.</h1><p class="subhead">Identitas akun dan status sesi operasional.</p></div></div><section class="card" style="max-width:640px"><div class="list-row" style="margin-bottom:18px"><div class="avatar" style="width:52px;height:52px;border-radius:17px">${initials(p.name)}</div><div class="list-info"><b style="font-size:15px">${esc(p.name||p.username)}</b><small>${esc(ROLE_LABEL[p.role]||p.role)}</small></div><span class="status-badge status-ok">ACTIVE</span></div><div class="form-grid"><div class="field"><label>USERNAME</label><input value="${esc(p.username)}" readonly></div><div class="field"><label>ROLE</label><input value="${esc(ROLE_LABEL[p.role]||p.role)}" readonly></div><div class="field"><label>TEAM / CLUSTER</label><input value="${esc(p.teamCode||"—")}" readonly></div><div class="field"><label>SESSION SINCE</label><input value="${session.loggedInAt?new Date(session.loggedInAt).toLocaleString("id-ID"):"—"}" readonly></div></div><button class="btn btn-danger btn-block" style="margin-top:20px" data-action="logout">Keluar dari aplikasi</button></section>`;
  }

  async function getGeo() {
    if (!navigator.geolocation) throw new Error("Browser ini tidak mendukung GPS.");
    return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(pos=>resolve({lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy}),err=>reject(new Error(err.message || "Izin lokasi ditolak.")),{enableHighAccuracy:true,timeout:20000,maximumAge:0}));
  }
  async function compressImage(file, maxWidth = 1440, quality = .72) {
    if (!file || !file.type.startsWith("image/")) throw new Error("Pilih file gambar yang valid.");
    const data = await new Promise((resolve,reject)=>{ const r=new FileReader(); r.onload=()=>resolve(r.result); r.onerror=reject; r.readAsDataURL(file); });
    const img = await new Promise((resolve,reject)=>{ const i=new Image(); i.onload=()=>resolve(i); i.onerror=reject; i.src=data; });
    const scale = Math.min(1,maxWidth/img.width);
    const canvas = document.createElement("canvas"); canvas.width=Math.round(img.width*scale); canvas.height=Math.round(img.height*scale);
    canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
    return canvas.toDataURL("image/jpeg",quality);
  }
  async function submitCheckin() {
    const storeId = $("#checkin-store")?.value;
    if (!storeId) return toast("Pilih outlet terlebih dahulu.","error");
    if (!selfieDataUrl || !geo) return toast("Selfie dan GPS wajib dilengkapi.","error");
    const button=$("#submit-checkin"); button.disabled=true; button.textContent="Menyimpan check-in…";
    try {
      const store = data.stores.find(s=>s.storeId===storeId);
      if (isDemo()) {
        const st=demoState();
        st.activeCheckIns[session.profile.username]={storeId,storeName:store?.storeName||"Outlet",address:store?.address||"",tlCode:store?.tlCode||session.profile.teamCode||"TL 1",checkInAt:new Date().toISOString(),lat:geo.lat,lng:geo.lng,accuracy:geo.accuracy,selfieDataUrl};
        st.audit.unshift({createdAt:new Date().toISOString(),username:session.profile.username,action:"CHECK_IN",entityId:storeId,detail:"Demo check-in"}); saveDemoState(st);
        data.activeCheckIn=st.activeCheckIns[session.profile.username];
      } else {
        await api("checkin",{storeId,lat:geo.lat,lng:geo.lng,accuracy:geo.accuracy,selfieDataUrl});
        await refreshData(true);
      }
      selfieDataUrl=""; geo=null; toast("Check-in berhasil. Akses operasional dibuka.","success"); render(); startPolling();
    } catch (error) { toast(error.message||"Check-in gagal.","error"); button.disabled=false; button.textContent="Konfirmasi check-in →"; }
  }
  async function checkout() {
    if (!confirm("Akhiri shift dan lakukan check-out?")) return;
    try {
      if (isDemo()) { const st=demoState(); delete st.activeCheckIns[session.profile.username]; st.audit.unshift({createdAt:new Date().toISOString(),username:session.profile.username,action:"CHECK_OUT",entityId:data.activeCheckIn?.storeId,detail:"Demo checkout"}); saveDemoState(st); }
      else await api("checkout",{});
      data.activeCheckIn=null; stopPolling(); toast("Check-out berhasil. Menu operasional dikunci kembali.","success"); render();
    } catch (error) { toast(error.message||"Check-out gagal.","error"); }
  }

  function itemSummaryItems(items, products) {
    return items.map(item=>({sku:item.sku,qty:Number(item.qty||0),name:(products.find(p=>p.sku===item.sku)||{}).name||item.sku}));
  }

  async function submitSale(event) {
    event.preventDefault();
    const items = saleDraftItems.map(x=>({sku:x.sku,qty:Number(x.qty)})).filter(x=>x.sku && x.qty>0);
    if (!items.length) return toast("Tambahkan setidaknya satu SKU dan jumlahnya.","error");
    if (!isDemo()) {
      const unpriced = items.filter(item => {
        const product = data.products.find(p=>p.sku===item.sku);
        return !product || Number(product.price||0)<=0;
      });
      if (unpriced.length) return toast(`Harga belum diatur untuk ${unpriced.map(x=>x.sku).join(", ")}. Hubungi Admin.`,"error");
    }
    if (!receiptDataUrl) return toast("Foto struk pembelian wajib dilampirkan.","error");
    if (!navigator.onLine) return toast("Koneksi offline. Transaksi belum dapat dikirim.","error");
    const button=$("#save-sale"); button.disabled=true; button.textContent="Mengirim transaksi…";
    try {
      if (isDemo()) {
        const state=demoState();
        const totalQty=items.reduce((a,x)=>a+x.qty,0);
        const sale={saleId:"DEMO-"+String(Date.now()).slice(-7),createdAt:new Date().toISOString(),username:session.profile.username,spgName:session.profile.name,storeId:data.activeCheckIn.storeId,storeName:data.activeCheckIn.storeName,tlCode:session.profile.teamCode,totalQty,totalAmount:0,status:"PENDING_TL",receiptDataUrl,itemSummary:items.map(i=>`${i.sku} × ${i.qty}`).join(" · "),note:$("#sale-note")?.value||""};
        state.sales.unshift(sale); state.audit.unshift({createdAt:new Date().toISOString(),username:session.profile.username,action:"SALE_CREATE",entityId:sale.saleId,detail:`${totalQty} unit`}); saveDemoState(state);
      } else {
        await api("createSale",{items,receiptDataUrl,note:$("#sale-note")?.value||""});
      }
      receiptDataUrl=""; saleDraftItems=[{sku:data.products[0]?.sku||"",qty:1}]; await refreshData(true); view="history"; toast("Transaksi berhasil dikirim ke antrean TL.","success"); render();
    } catch (error) { toast(error.message||"Gagal menyimpan transaksi.","error"); button.disabled=false; button.textContent="Kirim transaksi untuk approval →"; }
  }

  async function reviewSale(saleId, decision) {
    const note = prompt(decision === "approve" ? "Catatan verifikasi TL (opsional):" : "Alasan penolakan wajib diisi:", "");
    if (note === null) return;
    if (decision === "reject" && !note.trim()) return toast("Alasan penolakan wajib diisi.","error");
    try {
      if (isDemo()) {
        const st=demoState(); const sale=st.sales.find(s=>s.saleId===saleId); if (!sale) throw new Error("Transaksi tidak ditemukan.");
        sale.status=decision==="approve"?"TL_CONFIRMED":"TL_REJECTED"; sale.reviewNote=note; sale.reviewedAt=new Date().toISOString();
        st.audit.unshift({createdAt:new Date().toISOString(),username:session.profile.username,action:decision==="approve"?"TL_CONFIRM":"TL_REJECT",entityId:saleId,detail:note}); saveDemoState(st);
      } else await api("tlReview",{saleId,decision,note});
      await refreshData(true); toast(decision==="approve"?"Transaksi dikonfirmasi TL.":"Transaksi ditolak.","success"); render();
    } catch(error) { toast(error.message||"Approval gagal.","error"); }
  }
  async function adminConfirm(saleId) {
    if (!confirm("Konfirmasi final transaksi ini sebagai Admin?")) return;
    try {
      if (isDemo()) { const st=demoState();const s=st.sales.find(x=>x.saleId===saleId);if(!s)throw new Error("Transaksi tidak ditemukan.");s.status="ADMIN_CONFIRMED";st.audit.unshift({createdAt:new Date().toISOString(),username:session.profile.username,action:"ADMIN_CONFIRM",entityId:saleId,detail:"Admin confirmation"});saveDemoState(st); }
      else await api("adminConfirm",{saleId});
      await refreshData(true); toast("Transaksi masuk final rekap.","success"); render();
    } catch(error) { toast(error.message||"Konfirmasi gagal.","error"); }
  }

  function openPriceModal(sku) {
    const p=data.products.find(x=>x.sku===sku); if(!p)return;
    showModal(`<h2>Atur harga SKU</h2><p>${esc(p.sku)} · ${esc(p.name)}</p><div class="field"><label>HARGA JUAL (RUPIAH)</label><input id="price-input" type="number" min="0" step="100" value="${Number(p.price||0)}"></div><div class="modal-actions"><button class="btn btn-light" data-modal-close>Batal</button><button class="btn btn-primary" id="save-price" data-sku="${esc(sku)}">Simpan harga</button></div>`);
    $("#save-price").addEventListener("click",async()=>{
      const price=Number($("#price-input").value);if(!price||price<0)return toast("Harga harus lebih dari 0.","error");
      try { if(isDemo()){p.price=price;} else await api("updateProductPrice",{sku,price}); hideModal(); await refreshData(true); render(); toast("Harga produk diperbarui.","success"); }
      catch(e){toast(e.message||"Gagal menyimpan harga.","error");}
    });
  }
  function newUserModal() {
    const roles = session.profile.role === "SUPERADMIN" ? ["SPG","TL","ADMIN","CLIENT","SUPERADMIN"] : ["SPG","TL","CLIENT"];
    showModal(`<h2>Tambah pengguna</h2><p>Buat akun akses dengan username dan password minimal 8 karakter.</p><form id="new-user-form" class="form-grid"><div class="field full"><label>NAMA LENGKAP</label><input name="name" required></div><div class="field"><label>USERNAME</label><input name="username" minlength="8" required></div><div class="field"><label>PASSWORD AWAL</label><input name="password" type="password" minlength="8" required></div><div class="field"><label>ROLE</label><select name="role">${roles.map(role=>`<option value="${role}">${esc(ROLE_LABEL[role]||role)}</option>`).join("")}</select></div><div class="field"><label>TEAM CODE (WAJIB UNTUK TL)</label><select name="teamCode"><option value="">—</option>${[1,2,3,4,5,6].map(i=>`<option>TL ${i}</option>`).join("")}</select></div><div class="field full"><label>ASSIGNED STORE ID (WAJIB UNTUK SPG)</label><input name="assignedStoreIds" placeholder="ST-001,ST-002"></div><div class="field full"><button class="btn btn-primary btn-block" type="submit">Buat akun</button></div></form>`);
    $("#new-user-form").addEventListener("submit",async e=>{
      e.preventDefault();const f=e.currentTarget;const payload={name:f.name.value.trim(),username:f.username.value.trim(),password:f.password.value,role:f.role.value,teamCode:f.teamCode.value,assignedStoreIds:f.assignedStoreIds.value.split(",").map(x=>x.trim()).filter(Boolean)};
      if(payload.username.length<8||payload.password.length<8)return toast("Username dan password minimal 8 karakter.","error");
      try { if(isDemo()){data.users=data.users||[];data.users.push({...payload,active:true});} else await api("userUpsert",payload);hideModal();await refreshData(true);render();toast("Akun berhasil dibuat.","success"); }
      catch(err){toast(err.message||"Gagal membuat akun.","error");}
    });
  }
  function showModal(content) {
    hideModal(); modalRoot=document.createElement("div");modalRoot.className="modal-backdrop";modalRoot.innerHTML=`<section class="modal">${content}</section>`;document.body.appendChild(modalRoot);
    modalRoot.addEventListener("click",e=>{if(e.target===modalRoot||e.target.closest("[data-modal-close]"))hideModal();});
  }
  function hideModal(){if(modalRoot)modalRoot.remove();modalRoot=null;}
  function viewReceipt(saleId) {
    const sale=data.sales.find(s=>s.saleId===saleId);if(!sale)return;
    if(sale.receiptDataUrl){showModal(`<h2>Bukti struk</h2><p>${esc(sale.saleId)} · ${esc(sale.storeName||"")}</p><img src="${sale.receiptDataUrl}" style="width:100%;max-height:65vh;object-fit:contain;border-radius:13px;background:#f5f8fc"><div class="modal-actions"><button class="btn btn-light" data-modal-close>Tutup</button></div>`);return;}
    if(sale.receiptFileId && !isDemo()) { api("getReceipt",{fileId:sale.receiptFileId}).then(r=>showModal(`<h2>Bukti struk</h2><p>${esc(sale.saleId)}</p><img src="${r.dataUrl}" style="width:100%;max-height:65vh;object-fit:contain;border-radius:13px;background:#f5f8fc"><div class="modal-actions"><button class="btn btn-light" data-modal-close>Tutup</button></div>`)).catch(e=>toast(e.message||"Struk tidak dapat dibuka.","error")); }
  }
  function viewCheckInPhoto(checkInId) {
    const local = (data.liveCheckIns||[]).find(c=>c.checkInId===checkInId);
    if(isDemo() && local?.selfieDataUrl) { showModal(`<h2>Selfie check-in</h2><p>${esc(local.username)} · ${esc(local.storeName||"")}</p><img src="${local.selfieDataUrl}" style="width:100%;max-height:65vh;object-fit:contain;border-radius:13px;background:#f5f8fc"><div class="modal-actions"><button class="btn btn-light" data-modal-close>Tutup</button></div>`); return; }
    if(isDemo()) return toast("Mode demo tidak menyimpan bukti selfie.");
    api("getCheckInPhoto",{checkInId}).then(r=>showModal(`<h2>Selfie check-in</h2><img src="${r.dataUrl}" style="width:100%;max-height:65vh;object-fit:contain;border-radius:13px;background:#f5f8fc"><div class="modal-actions"><button class="btn btn-light" data-modal-close>Tutup</button></div>`)).catch(e=>toast(e.message||"Foto check-in tidak dapat dibuka.","error"));
  }

  function exportCsv() {
    const rows=data.sales||[];const header=["saleId","createdAt","username","spgName","storeName","tlCode","totalQty","totalAmount","status"];
    const csv=[header.join(","),...rows.map(s=>header.map(k=>'"'+String(s[k]??"").replace(/"/g,'""')+'"').join(","))].join("\n");
    const link=document.createElement("a");link.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));link.download=`campina-pos-transactions-${new Date().toISOString().slice(0,10)}.csv`;link.click();URL.revokeObjectURL(link.href);
  }

  function bindAppEvents() {
    $$("[data-view]").forEach(button=>button.addEventListener("click",()=>{view=button.dataset.view;render();}));
    $$("[data-action]").forEach(button=>button.addEventListener("click",()=>handleAction(button)));
    $("#get-location")?.addEventListener("click",async()=>{const b=$("#get-location");b.disabled=true;b.textContent="Mengambil GPS…";try{geo=await getGeo();$("#geo-label").textContent=`${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)} · ±${Math.round(geo.accuracy)} m`;render();}catch(e){toast(`GPS gagal: ${e.message}`,"error");b.disabled=false;b.textContent="Ambil lokasi GPS";}});
    attachSelfieInput();
    $("#submit-checkin")?.addEventListener("click",submitCheckin);
    $("#add-product-line")?.addEventListener("click",()=>{saleDraftItems.push({sku:data.products[0]?.sku||"",qty:1});render();});
    $$(".product-select").forEach(el=>el.addEventListener("change",()=>{saleDraftItems[Number(el.dataset.index)].sku=el.value;}));
    $$(".qty-input").forEach(el=>el.addEventListener("input",()=>{saleDraftItems[Number(el.dataset.index)].qty=Math.max(1,Number(el.value||1));updateQtyTotal();}));
    $$("[data-remove-line]").forEach(el=>el.addEventListener("click",()=>{saleDraftItems.splice(Number(el.dataset.removeLine),1);render();}));
    attachReceiptInput();
    $("#sale-form")?.addEventListener("submit",submitSale);
  }
  function attachSelfieInput() {
    const input=$("#selfie-file");
    if(!input || input.dataset.bound) return;
    input.dataset.bound="1";
    input.addEventListener("change",async e=>{
      const file=e.target.files?.[0]; if(!file)return;
      try {
        selfieDataUrl=await compressImage(file,1280,.72);
        const preview=$("#selfie-preview");
        preview.innerHTML=`<img src="${selfieDataUrl}" alt="Selfie check-in"><b>Selfie siap dikirim</b><small>Foto sudah dikompresi.</small><label class="btn btn-light btn-sm">Ganti foto<input id="selfie-file" type="file" accept="image/*" capture="user" hidden></label>`;
        attachSelfieInput();
        const submit=$("#submit-checkin"); if(submit && geo) submit.disabled=false;
      } catch(err) { toast(err.message,"error"); }
    });
  }
  function attachReceiptInput() {
    const input=$("#receipt-file");
    if(!input || input.dataset.bound) return;
    input.dataset.bound="1";
    input.addEventListener("change",async e=>{
      const file=e.target.files?.[0]; if(!file)return;
      try {
        receiptDataUrl=await compressImage(file,1600,.72);
        const preview=$("#receipt-preview");
        preview.innerHTML=`<img src="${receiptDataUrl}" alt="Foto struk"><b>Bukti struk siap dikirim</b><small>Foto berhasil dikompresi.</small><label class="btn btn-light btn-sm">Ganti foto<input id="receipt-file" type="file" accept="image/*" capture="environment" hidden></label>`;
        attachReceiptInput();
      } catch(err) { toast(err.message,"error"); }
    });
  }
  function updateQtyTotal(){const el=$("#total-qty");if(el)el.textContent=number(saleDraftItems.reduce((a,x)=>a+Number(x.qty||0),0));}
  async function handleAction(button) {
    const action=button.dataset.action;
    if(action==="logout") return logout();
    if(action==="checkout") return checkout();
    if(action==="refresh") {button.disabled=true;try{await refreshData(true);render();toast("Data berhasil diperbarui.","success");}catch(e){toast(e.message||"Sync gagal.","error");}return;}
    if(action==="review-sale") return reviewSale(button.dataset.id,button.dataset.decision);
    if(action==="admin-confirm") return adminConfirm(button.dataset.id);
    if(action==="view-receipt") return viewReceipt(button.dataset.id);
    if(action==="view-selfie") return viewCheckInPhoto(button.dataset.id);
    if(action==="edit-price") return openPriceModal(button.dataset.sku);
    if(action==="new-user") return newUserModal();
    if(action==="export-csv") return exportCsv();
  }

  function bindGlobalEvents() {
    window.addEventListener("online",()=>{toast("Koneksi kembali aktif.","success");if(session)refreshData(false);});
    window.addEventListener("offline",()=>toast("Koneksi terputus. Periksa jaringan.","error"));
    window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event;});
    document.addEventListener("click",async event=>{
      if(event.target.closest("#install-app")){if(!installPrompt)return toast("Gunakan menu browser → Install app / Add to Home Screen.");installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;}
    });
  }
  function registerPwa() {
    if("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(err=>console.warn("Service worker registration failed",err));
  }

  bindGlobalEvents(); registerPwa();
  if(session) {
    refreshData(true).then(()=>{render();startPolling();}).catch(error=>{toast(error.message||"Tidak dapat memuat data.","error");saveSession(null);loginScreen();});
  } else loginScreen();
})();
