(() => {
  "use strict";

  const CFG = window.CAMPINA_CONFIG || {};
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const money = value => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value || 0));
  const number = value => new Intl.NumberFormat("id-ID").format(Number(value || 0));
  const initials = value => esc(String(value || "U").split(/\s+/).slice(0,2).map(x => x[0] || "").join("").toUpperCase());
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
  const emptyData = () => ({ stores:[], products:[], sales:[], team:[], users:[], audit:[], liveCheckIns:[], dashboard:null, activeCheckIn:null, profile:null });
  let data = emptyData();
  let view = "home";
  let installPrompt = null;
  let saleDraftItems = [{ sku:"", qty:1 }];
  let saleNote = "";
  let pendingSale = null;
  let savingSale = false;
  let readingReceipt = false;
  let checkinStoreId = "";
  let checkingIn = false;
  let checkingOut = false;
  let readingSelfie = false;
  let locating = false;
  let refreshSequence = 0;
  let refreshCount = 0;
  let syncError = false;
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
    const requestSession = session;
    const body = { action, ...payload };
    if (auth && requestSession?.token) body.token = requestSession.token;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 40000);
    let result;
    try {
      const response = await fetch(CFG.apiUrl, {
        method:"POST",
        headers:{ "Content-Type":"text/plain;charset=utf-8" },
        body:JSON.stringify(body),
        redirect:"follow",
        cache:"no-store",
        signal:controller.signal
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      result = await response.json();
    } catch {
      const error = new Error("Server belum dapat dihubungi. Periksa koneksi lalu coba kembali.");
      error.code = "NETWORK";
      throw error;
    } finally {
      clearTimeout(timer);
    }
    if (auth && session !== requestSession) {
      const error = new Error("Sesi telah berganti.");
      error.code = "SESSION_CHANGED";
      throw error;
    }
    if (!result.ok) {
      const error = new Error(result.message || "Permintaan tidak berhasil.");
      error.code = result.code || "REQUEST_FAILED";
      if (auth && action !== "logout" && (error.code === "SESSION_EXPIRED" || (!result.code && /^Sesi .+login kembali/i.test(error.message)))) {
        clearSession();
      }
      throw error;
    }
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
      if (session) clearSession();
      toast(error.message || "Login gagal.", "error");
      button.disabled = false; button.innerHTML = 'Masuk ke Campina POS <span>↗</span>';
    }
  }

  function resetSaleDraft() {
    saleDraftItems = [{ sku:"", qty:1 }];
    saleNote = "";
    receiptDataUrl = "";
    pendingSale = null;
    savingSale = false;
    readingReceipt = false;
  }

  function clearSession() {
    stopPolling();
    saveSession(null);
    refreshSequence++;
    data = emptyData();
    resetSaleDraft();
    checkinStoreId = "";
    selfieDataUrl = "";
    geo = null;
    checkingIn = checkingOut = readingSelfie = locating = false;
    lastRefresh = null;
    syncError = false;
    view = "home";
    hideModal();
    loginScreen();
  }

  function logout() {
    if (!isDemo() && session?.token) api("logout").catch(() => {});
    clearSession();
  }

  async function refreshData(first = false) {
    if (!session) return;
    const requestSession = session;
    const sequence = ++refreshSequence;
    const previousCheckIn = data.activeCheckIn?.checkInId;
    refreshCount++;
    try {
      if (isDemo()) {
        const profile = session.profile;
        const state = demoState();
        const catalog = await loadDemoCatalog();
        if (sequence !== refreshSequence || requestSession !== session) return;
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
        const result = await api("bootstrap");
        if (sequence !== refreshSequence || requestSession !== session) return;
        requestSession.profile = result.profile;
        data = { ...emptyData(), ...result };
      }
      lastRefresh = new Date();
      syncError = false;
      if (previousCheckIn && previousCheckIn !== data.activeCheckIn?.checkInId && !savingSale && !pendingSale) {
        resetSaleDraft();
        view = "home";
      }
      if (!first && !modalRoot && (!document.activeElement?.closest("#view-root") || (previousCheckIn && !data.activeCheckIn)) &&
          (pollableView() || previousCheckIn !== data.activeCheckIn?.checkInId)) render();
      updateSyncStatus();
    } catch (error) {
      if (first) throw error;
      if (requestSession === session && sequence === refreshSequence) {
        syncError = true;
        updateSyncStatus();
      }
    } finally {
      refreshCount--;
    }
  }

  function makeDemoDashboard(state) {
    const sales = state.sales || [];

    const activeSpg = Object.keys(state.activeCheckIns || {}).filter(username=>DEMO_USERS.some(u=>u.username===username && u.role==="SPG")).length;
    const totalSpg = DEMO_USERS.filter(u=>u.role==="SPG").length;
    const confirmed = sales.filter(s=>s.status==="TL_CONFIRMED"||s.status==="ADMIN_CONFIRMED");
    const totalQty = confirmed.reduce((sum, x) => sum + Number(x.totalQty || 0), 0);
    const totalAmount = confirmed.reduce((sum, x) => sum + Number(x.totalAmount || 0), 0);
    const finalAmount = confirmed.filter(s => s.status === "ADMIN_CONFIRMED").reduce((sum, x) => sum + Number(x.totalAmount || 0), 0);
    const clusterQty = {};
    const spgMap = {};
    const productMap = {};
    confirmed.forEach(s=>{
      clusterQty[s.tlCode] = (clusterQty[s.tlCode] || 0) + Number(s.totalQty || 0);
      const key=s.username;
      if(!spgMap[key])spgMap[key]={username:key,name:s.spgName||key,transactions:0,totalQty:0,totalAmount:0};
      spgMap[key].transactions++;spgMap[key].totalQty+=Number(s.totalQty||0);spgMap[key].totalAmount+=Number(s.totalAmount||0);
      (s.items||[]).forEach(item=>{
        const p=(data.products||[]).find(x=>x.sku===item.sku);
        if(!productMap[item.sku])productMap[item.sku]={sku:item.sku,name:p?.name||item.sku,qty:0,amount:0};
        productMap[item.sku].qty+=Number(item.qty||0);productMap[item.sku].amount+=Number(item.qty||0)*Number(p?.price||0);
      });
    });
    return { transactions:sales.length, totalQty, totalAmount, clusterQty, finalAmount, outletCount:data.stores.length, activeSpg, totalSpg, pending:sales.filter(s=>s.status==="PENDING_TL").length, confirmed:sales.filter(s=>s.status==="TL_CONFIRMED").length, adminConfirmed:sales.filter(s=>s.status==="ADMIN_CONFIRMED").length, rejected:sales.filter(s=>s.status==="TL_REJECTED").length, priceMissing:(data.products||[]).filter(p=>Number(p.price||0)<=0).length, topSpg:Object.values(spgMap).sort((a,b)=>b.totalQty-a.totalQty).slice(0,10), topProducts:Object.values(productMap).sort((a,b)=>b.qty-a.qty).slice(0,10) };
  }

  function isToday(value) {
    if (!value) return false;
    const d = new Date(value), now = new Date();
    return d.getFullYear()===now.getFullYear() && d.getMonth()===now.getMonth() && d.getDate()===now.getDate();
  }
  function pollableView() {
    return ["home", "team", "approvals", "transactions", "audit", "history"].includes(view);
  }

  function poll() {
    if (!session || refreshCount || document.hidden || !navigator.onLine || modalRoot || savingSale || checkingIn || checkingOut) return;
    if (["SPG", "TL"].includes(session.profile.role) && !data.activeCheckIn && !syncError) return;
    if (pollableView()) refreshData();
  }

  function startPolling() {
    stopPolling();
    if (!session) return;
    const interval = Number(CFG.dashboardPollMs);
    pollTimer = setInterval(poll, Number.isFinite(interval) && interval > 0 ? Math.max(5000, interval) : 10000);
  }

  function stopPolling() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }

  function syncLabel() {
    if (!navigator.onLine) return "OFFLINE";
    if (syncError) return "SYNC TERTUNDA";
    return lastRefresh ? "SYNC AKTIF" : "MENUNGGU SYNC";
  }

  function updateSyncStatus() {
    const pill = $("#sync-label");
    if (pill) pill.textContent = syncLabel();
    const timestamp = $("#last-sync");
    if (timestamp) timestamp.textContent = lastRefresh ? lastRefresh.toLocaleTimeString("id-ID", { hour:"2-digit", minute:"2-digit" }) : "—";
    const banner = $("#connection-banner");
    if (banner) banner.hidden = navigator.onLine;
  }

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
        <header class="topbar"><div><div class="mobile-brand"><img src="assets/icons/icon-192.png" alt=""><b>Campina POS</b></div><div class="breadcrumb">${esc(ROLE_LABEL[profile.role] || profile.role)} / ${esc(CFG.eventName || "Nataru 2026")}</div><div class="top-title">${pageTitle()}</div></div><div class="top-actions"><div class="live-pill"><span class="live-dot"></span><span id="sync-label">${syncLabel()}</span></div><div class="top-avatar"><div class="avatar">${userInitial}</div><small>${esc(profile.name || profile.username)}</small></div><button class="btn btn-light btn-sm mobile-logout" data-action="logout">Keluar</button></div></header>
        ${isDemo() ? `<div class="offline-banner"><strong>DEMO MODE</strong> — data tersimpan lokal di browser ini dan tidak dikirim ke Google Sheets / Drive. Hubungkan Apps Script dan matikan demoMode sebelum operasional.</div>` : ""}
        <div class="offline-banner" id="connection-banner" ${navigator.onLine ? "hidden" : ""}>Koneksi terputus. Periksa jaringan sebelum mengirim transaksi.</div>
        <div id="view-root">${content}</div>
        <div class="footer-note">Campina POS · Activity records are retained for audit · Last sync <span id="last-sync">${lastRefresh ? lastRefresh.toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}) : "—"}</span></div>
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
    const fieldLocked = ["SPG", "TL"].includes(role) && !data.activeCheckIn;
    const previousPresence = $("#live-presence-scroll");
    const scrollTop = previousPresence?.scrollTop || 0;
    const scrollLeft = previousPresence?.scrollLeft || 0;
    $("#app").innerHTML = appShell(fieldLocked ? checkinGate() : viewContent());
    const presence = $("#live-presence-scroll");
    if (presence) {
      presence.scrollTop = scrollTop;
      presence.scrollLeft = scrollLeft;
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
    const options = stores.map(s => `<option value="${esc(s.storeId)}" ${s.storeId === checkinStoreId ? "selected" : ""}>${esc(s.storeName)} — ${esc(s.city || "")}</option>`).join("");
    const isTL = profile.role === "TL";
    return `<div class="checkin-hero"><div class="checkin-top"><div class="eyebrow">FIELD ACCESS CONTROL</div><h1>Mulai aktivitas<br>di outlet, ${esc((profile.name||profile.username).split(" ")[0])}.</h1><p>Untuk keamanan data dan validasi kehadiran, check-in wajib dilakukan sebelum membuka menu operasional.</p></div>
      <div class="card checkin-body">
        <div class="field"><label for="checkin-store">${isTL ? "PILIH OUTLET KUNJUNGAN" : "OUTLET PENUGASAN"}</label><select id="checkin-store" ${checkingIn ? "disabled" : ""}>${options || `<option value="">Tidak ada outlet yang ditugaskan</option>`}</select><small>${isTL ? "TL dapat memilih outlet di dalam cluster yang menjadi tanggung jawabnya." : "Outlet diambil dari daftar penugasan pada master data."}</small></div>
        <div class="bento bento-2" style="margin-top:14px">
          <div class="photo-box" id="selfie-preview">${selfieDataUrl ? `<img src="${selfieDataUrl}" alt="Selfie check-in"><b>Selfie siap dikirim</b><small>Foto sudah dikompresi.</small>` : `<div class="photo-ico">📸</div><b>Selfie check-in</b><small>Gunakan kamera depan perangkat.</small>`}<label class="btn btn-light btn-sm">${selfieDataUrl ? "Ganti foto" : "Ambil selfie"}<input id="selfie-file" type="file" accept="image/*" capture="user" hidden></label></div>
          <div class="photo-box"><div class="photo-ico">📍</div><b>Lokasi perangkat</b><small id="geo-label">${geo ? `${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)} · ±${Math.round(geo.accuracy)} m` : "Belum mengambil koordinat GPS."}</small><button class="btn btn-light btn-sm" id="get-location" ${locating || checkingIn ? "disabled" : ""}>${locating ? "Mengambil GPS…" : geo ? "Perbarui lokasi" : "Ambil lokasi GPS"}</button></div>
        </div>
        <div class="check-step ${selfieDataUrl?"done":""}" style="margin-top:14px"><div class="step-ico">1</div><div><b>Foto selfie tersimpan</b><small>Foto menjadi bukti kehadiran di outlet.</small></div><span class="step-status">${selfieDataUrl?"SELESAI":"WAJIB"}</span></div>
        <div class="check-step ${geo?"done":""}"><div class="step-ico">2</div><div><b>GPS berhasil direkam</b><small>${geo?`${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)} · ±${Math.round(geo.accuracy)} m`:"Aktifkan izin lokasi pada browser."}</small></div><span class="step-status">${geo?"SELESAI":"WAJIB"}</span></div>
        <button class="btn btn-primary btn-block" id="submit-checkin" ${(!selfieDataUrl || !geo || !stores.length || readingSelfie || locating || checkingIn)?"disabled":""}>${checkingIn ? "Menyimpan check-in…" : "Konfirmasi check-in →"}</button>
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
      <div class="page-head"><div><div class="eyebrow">TEAM SNAPSHOT</div><h1>Monitoring ${esc(session.profile.teamCode || "Tim")}</h1><p class="subhead">${esc(todayLabel())} · Check-in di ${esc(data.activeCheckIn?.storeName || "outlet")}</p></div><div class="tl-actions"><button class="btn btn-yellow" data-view="approvals">Review transaksi (${pending.length})</button><button class="btn btn-line" data-action="checkout">Check-out TL</button></div></div>
      <div class="bento bento-4">${metric("♧",team.length,"SPG dalam tim","#e9f3ff","#126bb4")}${metric("●",onDuty,"Sedang bertugas","#e8f8f1","#16865f")}${metric("✓",team.length-onDuty,"Belum check-in","#fff4bf","#b28a0d")}${metric("!",pending.length,"Menunggu approval","#ffecec","#d44b4b")}</div>
      <div class="bento bento-2" style="margin-top:16px"><section class="card"><div class="card-head"><div class="card-title">Status kehadiran SPG</div><span class="soft-badge">${esc(session.profile.teamCode || "Cluster")}</span></div>${team.length?team.map(t=>`<div class="list-row" style="margin:12px 0"><div class="avatar">${initials(t.name)}</div><div class="list-info"><b>${esc(t.name)}</b><small>${esc(t.storeName || "Belum check-in")} · ${number(t.totalQty||0)} unit · ${number(t.transactions||0)} transaksi</small></div><span class="status-badge ${t.status==="ON_DUTY"?"status-ok":"status-pending"}">${t.status==="ON_DUTY"?"ON DUTY":"OFF DUTY"}</span></div>`).join(""):`<div class="empty-state">Belum ada data SPG pada cluster ini.</div>`}</section>
      <section class="card"><div class="card-head"><div class="card-title">Antrean approval</div><span class="status-badge status-pending">${pending.length} pending</span></div>${simpleSalesList(pending.slice(0,5))}<button class="btn btn-line btn-block" style="margin-top:14px" data-view="approvals">Buka approval center →</button></section></div>`;
  }
  function executiveHome() {
    const d = data.dashboard || {};
    const isClient = session.profile.role === "CLIENT";
    const sales = data.sales || [];
    const byTL = ["TL 1","TL 2","TL 3","TL 4","TL 5","TL 6"].map(code => ({ code, qty:Number(d.clusterQty?.[code] || 0) }));
    const max = Math.max(1,...byTL.map(x=>x.qty));
    const totalSku = data.products.length;
    const priceMissing = Number(d.priceMissing ?? (data.products || []).filter(p=>Number(p.price||0)<=0).length);
    const priceReady = Math.max(0,totalSku-priceMissing);
    const outletCount = Number(d.outletCount ?? data.stores.length);
    return `<div class="page-head"><div><div class="eyebrow">${isClient?"CLIENT VIEW · READ ONLY":"OPERATIONS COMMAND CENTER"}</div><h1>Executive dashboard.</h1><p class="subhead">Visibilitas aktivitas lapangan dan performa penjualan Campina · ${esc(todayLabel())}</p></div><button class="btn btn-line" data-action="refresh">↻ Sync data</button></div>
      <div class="bento bento-4">
        ${metric("▤",number(d.transactions ?? sales.length),"Total transaksi","#e9f3ff","#126bb4")}
        ${metric("▣",number(d.totalQty ?? sales.reduce((a,s)=>a+Number(s.totalQty||0),0)),"Unit tervalidasi","#fff4bf","#b28a0d")}
        ${metric("◷",money(d.totalAmount ?? sales.reduce((a,s)=>a+Number(s.totalAmount||0),0)),"Omzet tervalidasi","#e8f8f1","#16865f")}
        ${metric("●",`${number(d.activeSpg ?? 0)}`,"SPG sedang bertugas","#ffecec","#d44b4b")}
      </div>
      <div class="bento bento-2" style="margin-top:16px">
        <section class="card"><div class="card-head"><div><div class="card-title">Volume penjualan per cluster</div><div class="card-note">Unit dari transaksi TL / Admin confirmed</div></div><span class="soft-badge">6 Cluster TL</span></div>
          <div class="chart-bars">${byTL.map(x=>`<div class="bar-col"><div class="bar-number">${number(x.qty)}</div><div class="bar" style="height:${Math.max(4,Math.round(x.qty/max*100))}%"></div><div class="bar-label">${x.code.replace("TL ","")}</div></div>`).join("")}</div>
        </section>
        <section class="card"><div class="card-head"><div class="card-title">Pipeline validasi</div><span class="card-note">Status transaksi</span></div>
          ${pipelineRow("Menunggu TL",d.pending ?? sales.filter(s=>s.status==="PENDING_TL").length,"#f1b83b")}
          ${pipelineRow("TL confirmed",d.confirmed ?? sales.filter(s=>s.status==="TL_CONFIRMED").length,"#208f69")}
          ${pipelineRow("Admin confirmed",d.adminConfirmed ?? sales.filter(s=>s.status==="ADMIN_CONFIRMED").length,"#1471bd")}
          <div class="card-note">Omzet final Admin <strong>${money(d.finalAmount)}</strong></div>
          ${pipelineRow("Ditolak",d.rejected ?? sales.filter(s=>s.status==="TL_REJECTED"||s.status==="ADMIN_REJECTED").length,"#dc5555")}
        </section>
      </div>
      <div class="bento bento-2" style="margin-top:16px">
        <section class="card"><div class="card-head"><div class="card-title">Aktivitas transaksi terkini</div><button class="btn btn-light btn-sm" data-view="transactions">Lihat semua</button></div>${simpleSalesList(sales.slice(0,6))}</section>
        <section class="card"><div class="card-head"><div class="card-title">Live field presence</div><span class="soft-badge">${number(d.activeSpg ?? 0)} SPG aktif</span></div>${livePresenceList()}</section>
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
    return `<div class="table-wrap" id="live-presence-scroll"><table><thead><tr><th>Personel</th><th>Outlet</th><th>Check-in</th><th>Lokasi & bukti</th></tr></thead><tbody>${rows.map(c=>{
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
    const products = data.products.filter(p => p.active !== false);
    const locked = savingSale || Boolean(pendingSale);
    const { qty, amount } = draftTotals();
    return `<div class="page-head"><div><div class="eyebrow">POINT OF SALE</div><h1>Catat penjualan.</h1><p class="subhead">Satu transaksi wajib dilengkapi foto struk pembelian.</p></div><span class="status-badge status-ok">CHECK-IN AKTIF</span></div>
      <form id="sale-form" class="bento bento-2">
        <section class="card"><div class="card-head"><div class="card-title">Detail transaksi</div><span class="soft-badge">Step 01</span></div>
          <div class="field"><label>OUTLET</label><input value="${esc(data.activeCheckIn?.storeName || "Outlet check-in")}" readonly></div>
          <div class="field" style="margin-top:12px"><label>TANGGAL & WAKTU</label><input value="${esc(new Date().toLocaleString("id-ID"))}" readonly></div>
          <div class="card-head" style="margin-top:21px"><div class="card-title">Daftar produk</div><button type="button" class="btn btn-light btn-sm" id="add-product-line" ${locked || saleDraftItems.length >= 100 ? "disabled" : ""}>＋ Tambah SKU</button></div>
          <div id="product-lines">${productLineMarkup(products, locked)}</div>
          <div class="row" style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line);margin-top:17px;padding-top:15px"><span style="font-size:11px;color:#76869a;font-weight:800">TOTAL UNIT</span><b id="total-qty" style="font-size:22px;color:var(--navy)">${number(qty)}</b></div>
          <div class="card-note">Estimasi subtotal <strong id="total-amount">${money(amount)}</strong></div>
          <div class="card-note" style="margin-top:8px">Subtotal mengikuti master harga. Harga final dicatat saat transaksi tersimpan.</div>
        </section>
        <section class="card"><div class="card-head"><div class="card-title">Bukti pembelian</div><span class="soft-badge">Step 02</span></div>
          <div class="photo-box" id="receipt-preview">${receiptDataUrl ? `<img src="${esc(receiptDataUrl)}" alt="Foto struk"><b>Bukti struk siap dikirim</b>` : `<div class="photo-ico">🧾</div><b>Foto struk pembelian</b><small>Pastikan nominal dan detail transaksi terbaca.</small>`}
            ${readingReceipt ? "<small>Memproses foto…</small>" : ""}
            ${locked ? "" : `<label class="btn btn-light btn-sm">${receiptDataUrl ? "Ganti foto" : "Ambil / pilih foto"}<input id="receipt-file" type="file" accept="image/*" capture="environment" hidden></label>`}</div>
          <div class="field" style="margin-top:15px"><label for="sale-note">CATATAN (OPSIONAL)</label><textarea id="sale-note" rows="3" maxlength="500" ${locked ? "disabled" : ""} placeholder="Contoh: transaksi promo bundling / catatan outlet">${esc(saleNote)}</textarea></div>
          <div style="margin-top:18px"><button class="btn btn-primary btn-block" id="save-sale" type="submit" ${savingSale || readingReceipt || checkingOut ? "disabled" : ""}>${savingSale ? "Mengirim transaksi…" : pendingSale ? "Coba kirim ulang" : "Kirim transaksi untuk approval →"}</button></div>
          ${pendingSale && !savingSale ? `<p class="card-note" role="status">Status pengiriman belum pasti. Kirim ulang draft yang sama untuk memeriksa hasil tanpa membuat duplikat.</p>` : ""}
          <p class="card-note" style="margin:10px 0 0">Omzet masuk rekap tervalidasi setelah dikonfirmasi TL.</p>
        </section>
      </form>`;
  }
  function productLineMarkup(products, locked) {
    return saleDraftItems.map((item, index) => {
      const options = products.map(p => {
        const priced = Number(p.price) > 0;
        const label = priced ? money(p.price) : "harga belum diatur";
        return `<option value="${esc(p.sku)}" ${p.sku === item.sku ? "selected" : ""} ${!priced && !isDemo() ? "disabled" : ""}>${esc(p.sku)} · ${esc(p.name)} — ${label}</option>`;
      }).join("");
      return `<div class="product-line"><select class="product-select" aria-label="Produk ${index + 1}" data-index="${index}" required ${locked ? "disabled" : ""}><option value="">Pilih SKU</option>${options}</select><input class="qty-input" data-index="${index}" type="number" min="1" max="9999" value="${esc(item.qty)}" aria-label="Jumlah produk ${index + 1}" required ${locked ? "disabled" : ""}><button type="button" class="remove-line" aria-label="Hapus produk ${index + 1}" data-remove-line="${index}" ${locked || saleDraftItems.length === 1 ? "disabled" : ""}>×</button></div>`;
    }).join("");
  }

  function draftTotals() {
    const prices = new Map(data.products.map(product => [product.sku, Number(product.price) || 0]));
    return saleDraftItems.reduce((totals, item) => {
      if (item.sku) {
        const qty = Number(item.qty) || 0;
        totals.qty += qty;
        totals.amount += qty * (prices.get(item.sku) || 0);
      }
      return totals;
    }, { qty:0, amount:0 });
  }

  function historyView() {
    const sales = data.sales.filter(s=>s.username===session.profile.username);
    return `<div class="page-head"><div><div class="eyebrow">MY PERFORMANCE</div><h1>Riwayat transaksi.</h1><p class="subhead">Transaksi terbaru dari akun ini.</p></div><button class="btn btn-yellow" data-view="sale">＋ Input sales</button></div><section class="card"><div class="table-wrap"><table><thead><tr><th>ID Transaksi</th><th>Waktu</th><th>Outlet</th><th>Qty</th><th>Nilai</th><th>Status</th></tr></thead><tbody>${sales.length?sales.map(s=>`<tr><td><strong>${esc(s.saleId)}</strong></td><td>${s.createdAt?new Date(s.createdAt).toLocaleString("id-ID"):"—"}</td><td>${esc(s.storeName||"—")}</td><td>${number(s.totalQty)}</td><td>${money(s.totalAmount)}</td><td>${statusBadge(s.status)}${s.tlReviewNote || s.reviewNote ? `<br><small>${esc(s.tlReviewNote || s.reviewNote)}</small>` : ""}</td></tr>`).join(""):`<tr><td colspan="6"><div class="empty-state">Belum ada data transaksi.</div></td></tr>`}</tbody></table></div></section>`;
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
    return `<div class="page-head"><div><div class="eyebrow">ALL AREA SALES</div><h1>Sales transactions.</h1><p class="subhead">${visible.length} transaksi ditampilkan. Export CSV mencakup seluruh transaksi.</p></div><button class="btn btn-line" data-action="export-csv">⇩ Export CSV</button></div><section class="card"><div class="table-wrap"><table><thead><tr><th>ID / Waktu</th><th>SPG</th><th>Outlet</th><th>Cluster</th><th>Qty</th><th>Nilai</th><th>Status</th><th>Bukti / Aksi</th></tr></thead><tbody>${visible.length?visible.map(s=>`<tr><td><strong>${esc(s.saleId)}</strong><br><small>${s.createdAt?new Date(s.createdAt).toLocaleString("id-ID"):""}</small></td><td>${esc(s.spgName||s.username)}</td><td>${esc(s.storeName||"—")}</td><td>${esc(s.tlCode||"—")}</td><td>${number(s.totalQty)}</td><td>${money(s.totalAmount)}</td><td>${statusBadge(s.status)}</td><td><div style="display:flex;gap:6px;flex-wrap:wrap">${s.receiptFileId||s.receiptDataUrl?`<button class="btn btn-light btn-sm" data-action="view-receipt" data-id="${esc(s.saleId)}">Lihat struk</button>`:"—"}${s.status==="TL_CONFIRMED" && (role==="ADMIN"||role==="SUPERADMIN")?`<button class="btn btn-primary btn-sm" data-action="admin-confirm" data-id="${esc(s.saleId)}">Confirm</button>`:""}</div></td></tr>`).join(""):`<tr><td colspan="8"><div class="empty-state">Belum ada transaksi yang masuk.</div></td></tr>`}</tbody></table></div></section>`;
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
  async function compressImage(file, maxSize) {
    if (!file || (file.type && !file.type.startsWith("image/"))) throw new Error("Pilih file foto yang valid.");
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode().catch(() => { throw new Error("Foto tidak dapat dibaca. Ambil foto baru atau pilih JPG, PNG, atau WebP."); });
      const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const quality of [.82, .68, .5]) {
        const photo = canvas.toDataURL("image/jpeg", quality);
        if (photo.startsWith("data:image/jpeg;base64,") && photo.length < 2 * 1024 * 1024 * 4 / 3) return photo;
      }
      throw new Error("Foto terlalu besar. Ambil ulang dengan resolusi lebih rendah.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function submitCheckin() {
    if (checkingIn || readingSelfie || locating) return;
    const storeId = $("#checkin-store")?.value;
    if (!storeId) return toast("Pilih outlet terlebih dahulu.", "error");
    if (!selfieDataUrl || !geo) return toast("Selfie dan GPS wajib dilengkapi.", "error");
    const requestSession = session;
    checkingIn = true;
    $("#submit-checkin").disabled = true;
    $("#submit-checkin").textContent = "Menyimpan check-in…";
    try {
      if (isDemo()) {
        const store = data.stores.find(s => s.storeId === storeId);
        const st = demoState();
        st.activeCheckIns[session.profile.username] = { checkInId:"DEMO-CI-" + Date.now(), storeId, storeName:store.storeName, address:store.address, tlCode:store.tlCode, checkInAt:new Date().toISOString(), ...geo, selfieDataUrl };
        st.audit.unshift({ createdAt:new Date().toISOString(), username:session.profile.username, action:"CHECK_IN", entityId:storeId, detail:"Demo check-in" });
        saveDemoState(st);
      } else {
        try {
          await api("checkin", { storeId, ...geo, selfieDataUrl });
        } catch (error) {
          // The request can commit before the response reaches the device.
          if (session !== requestSession || !["NETWORK", "RETRY_SALE"].includes(error.code)) throw error;
          await refreshData(true);
          if (!data.activeCheckIn) throw error;
        }
      }
      checkinStoreId = "";
      selfieDataUrl = "";
      geo = null;
      view = "home";
      toast("Check-in berhasil.", "success");
      await refreshAfterWrite();
    } catch (error) {
      if (session === requestSession || error.code === "SESSION_EXPIRED") toast(error.message, "error");
    } finally {
      if (session === requestSession) {
        checkingIn = false;
        render();
        startPolling();
      }
    }
  }

  async function checkout() {
    if (checkingOut || savingSale) return;
    if (pendingSale) {
      view = "sale";
      render();
      return toast("Selesaikan pengiriman transaksi sebelum check-out.", "error");
    }
    const hasDraft = receiptDataUrl || saleNote || saleDraftItems.some(item => item.sku);
    const question = hasDraft ? "Akhiri shift? Draft transaksi yang belum dikirim akan dihapus." : "Akhiri shift dan lakukan check-out?";
    if (!confirm(question)) return;
    const requestSession = session;
    checkingOut = true;
    try {
      if (isDemo()) {
        const st = demoState();
        delete st.activeCheckIns[session.profile.username];
        st.audit.unshift({ createdAt:new Date().toISOString(), username:session.profile.username, action:"CHECK_OUT", entityId:data.activeCheckIn?.storeId, detail:"Demo checkout" });
        saveDemoState(st);
      } else {
        const checkInId = data.activeCheckIn?.checkInId;
        try {
          await api("checkout", { checkInId });
        } catch (error) {
          if (session !== requestSession || !["NETWORK", "RETRY_SALE"].includes(error.code)) throw error;
          await refreshData(true);
          if (data.activeCheckIn) throw error;
        }
      }
      if (session !== requestSession) return;
      resetSaleDraft();
      data = { ...emptyData(), stores:data.stores };
      view = "home";
      toast("Check-out berhasil.", "success");
      await refreshAfterWrite();
    } catch (error) {
      if (session === requestSession || error.code === "SESSION_EXPIRED") toast(error.message, "error");
    } finally {
      if (session === requestSession) {
        checkingOut = false;
        render();
      }
    }
  }

  async function refreshAfterWrite() {
    try {
      await refreshData(true);
    } catch (error) {
      if (session) {
        syncError = true;
        toast("Perubahan tersimpan. Pembaruan tampilan tertunda.", "error");
      }
    }
  }

  async function submitSale(event) {
    event.preventDefault();
    if (savingSale || readingReceipt || checkingOut) return;
    if (!navigator.onLine) return toast("Koneksi offline. Transaksi belum dapat dikirim.", "error");
    let payload = pendingSale;
    if (!payload) {
      const items = saleDraftItems.map(item => ({ sku:item.sku, qty:Number(item.qty) }));
      if (items.some(item => !item.sku || !Number.isInteger(item.qty) || item.qty <= 0 || item.qty > 9999)) {
        return toast("Pilih SKU dan isi jumlah 1–9.999 di setiap baris.", "error");
      }
      if (items.reduce((sum, item) => sum + item.qty, 0) > 10000) return toast("Maksimal 10.000 unit per transaksi.", "error");
      if (!receiptDataUrl) return toast("Foto struk pembelian wajib dilampirkan.", "error");
      payload = { requestId:crypto.randomUUID(), checkInId:data.activeCheckIn?.checkInId, items, receiptDataUrl, note:saleNote };
      if (!isDemo()) pendingSale = payload;
    }

    const requestSession = session;
    savingSale = true;
    render();
    try {
      if (isDemo()) {
        const state = demoState();
        const totalQty = payload.items.reduce((total, item) => total + item.qty, 0);
        const sale = {
          saleId:"DEMO-" + payload.requestId.slice(0, 8), createdAt:new Date().toISOString(),
          username:session.profile.username, spgName:session.profile.name, storeId:data.activeCheckIn.storeId,
          storeName:data.activeCheckIn.storeName, tlCode:data.activeCheckIn.tlCode, totalQty, totalAmount:draftTotals().amount,
          status:"PENDING_TL", receiptDataUrl:payload.receiptDataUrl, note:payload.note, items:payload.items,
          itemSummary:payload.items.map(item => `${item.sku} × ${item.qty}`).join(" · ")
        };
        state.sales.unshift(sale);
        state.audit.unshift({ createdAt:sale.createdAt, username:session.profile.username, action:"SALE_CREATE", entityId:sale.saleId, detail:`${totalQty} unit` });
        saveDemoState(state);
      } else {
        await api("createSale", payload);
      }
      resetSaleDraft();
      view = "history";
      toast("Transaksi berhasil dikirim ke antrean TL.", "success");
      await refreshAfterWrite();
    } catch (error) {
      if (session !== requestSession && error.code !== "SESSION_EXPIRED") return;
      if (!["NETWORK", "RETRY_SALE"].includes(error.code)) pendingSale = null;
      toast(error.code === "NETWORK" ? "Status transaksi belum pasti. Gunakan Coba kirim ulang saat koneksi stabil." : error.message, "error");
    } finally {
      if (session === requestSession) {
        savingSale = false;
        render();
      }
    }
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
      await refreshAfterWrite(); toast(decision==="approve"?"Transaksi dikonfirmasi TL.":"Transaksi ditolak.","success"); render();
    } catch(error) { toast(error.message||"Approval gagal.","error"); }
  }
  async function adminConfirm(saleId) {
    if (!confirm("Konfirmasi final transaksi ini sebagai Admin?")) return;
    try {
      if (isDemo()) { const st=demoState();const s=st.sales.find(x=>x.saleId===saleId);if(!s)throw new Error("Transaksi tidak ditemukan.");s.status="ADMIN_CONFIRMED";st.audit.unshift({createdAt:new Date().toISOString(),username:session.profile.username,action:"ADMIN_CONFIRM",entityId:saleId,detail:"Admin confirmation"});saveDemoState(st); }
      else await api("adminConfirm",{saleId});
      await refreshAfterWrite(); toast("Transaksi masuk final rekap.","success"); render();
    } catch(error) { toast(error.message||"Konfirmasi gagal.","error"); }
  }

  function openPriceModal(sku) {
    const p=data.products.find(x=>x.sku===sku); if(!p)return;
    showModal(`<h2>Atur harga SKU</h2><p>${esc(p.sku)} · ${esc(p.name)}</p><div class="field"><label>HARGA JUAL (RUPIAH)</label><input id="price-input" type="number" min="1" max="1000000000" step="any" value="${Number(p.price||0)}"></div><div class="modal-actions"><button class="btn btn-light" data-modal-close>Batal</button><button class="btn btn-primary" id="save-price" data-sku="${esc(sku)}">Simpan harga</button></div>`);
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
  function showEvidence(title, subtitle, dataUrl) {
    if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
      return toast("Format bukti foto tidak valid.", "error");
    }
    showModal(`<h2>${esc(title)}</h2><p>${esc(subtitle)}</p><img src="${esc(dataUrl)}" alt="${esc(title)}" style="width:100%;max-height:65vh;object-fit:contain;border-radius:13px;background:#f5f8fc"><div class="modal-actions"><button class="btn btn-light" data-modal-close>Tutup</button></div>`);
  }

  async function viewReceipt(saleId) {
    const sale = data.sales.find(s => s.saleId === saleId);
    if (!sale) return;
    try {
      const photo = isDemo() ? sale.receiptDataUrl : (await api("getReceipt", { fileId:sale.receiptFileId })).dataUrl;
      showEvidence("Bukti struk", sale.saleId, photo);
    } catch (error) {
      if (error.code !== "SESSION_CHANGED") toast(error.message, "error");
    }
  }

  async function viewCheckInPhoto(checkInId) {
    const checkIn = data.liveCheckIns.find(ci => ci.checkInId === checkInId);
    try {
      const photo = isDemo() ? checkIn?.selfieDataUrl : (await api("getCheckInPhoto", { checkInId })).dataUrl;
      showEvidence("Selfie check-in", checkIn?.storeName || "", photo);
    } catch (error) {
      if (error.code !== "SESSION_CHANGED") toast(error.message, "error");
    }
  }

  async function exportCsv(button) {
    const header = ["saleId","createdAt","username","spgName","storeName","tlCode","totalQty","totalAmount","status"];
    button.disabled = true;
    try {
      const rows = isDemo() ? data.sales.map(sale => header.map(key => sale[key])) : await api("exportSales");
      const field = value => {
        const input = String(value ?? "");
        const safe = typeof value === "string" && /^(?:[\t\r\n]|[\s\u0000-\u001f]*[=+@-])/.test(input) ? "'" + input : input;
        return '"' + safe.replace(/"/g, '""') + '"';
      };
      const csv = [header, ...rows].map(row => row.map(field).join(",")).join("\r\n");
      const link = document.createElement("a");
      const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type:"text/csv;charset=utf-8" }));
      link.href = url;
      link.download = `campina-pos-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      if (error.code !== "SESSION_CHANGED") toast(error.message, "error");
    } finally {
      button.disabled = false;
    }
  }

  function bindAppEvents() {
    $$("[data-view]").forEach(button => button.addEventListener("click", () => {
      if (savingSale || checkingOut) return;
      view = button.dataset.view;
      render();
    }));
    $$("[data-action]").forEach(button => button.addEventListener("click", () => handleAction(button)));
    $("#checkin-store")?.addEventListener("change", event => { checkinStoreId = event.target.value; });
    $("#get-location")?.addEventListener("click", async () => {
      if (checkingIn || locating) return;
      const requestSession = session;
      locating = true;
      geo = null;
      render();
      try {
        const location = await getGeo();
        if (session === requestSession) geo = location;
      } catch (error) {
        if (session === requestSession) toast("GPS gagal. Periksa izin lokasi dan coba kembali.", "error");
      } finally {
        if (session === requestSession) {
          locating = false;
          render();
        }
      }
    });
    $("#selfie-file")?.addEventListener("change", event => selectPhoto(event, "selfie"));
    $("#receipt-file")?.addEventListener("change", event => selectPhoto(event, "receipt"));
    $("#submit-checkin")?.addEventListener("click", submitCheckin);
    $("#add-product-line")?.addEventListener("click", () => {
      saleDraftItems.push({ sku:"", qty:1 });
      render();
      $$(".product-select").at(-1)?.focus();
    });
    $$(".product-select").forEach(el => el.addEventListener("change", () => {
      saleDraftItems[Number(el.dataset.index)].sku = el.value;
      updateDraftTotals();
    }));
    $$(".qty-input").forEach(el => el.addEventListener("input", () => {
      saleDraftItems[Number(el.dataset.index)].qty = el.value;
      updateDraftTotals();
    }));
    $$("[data-remove-line]").forEach(el => el.addEventListener("click", () => {
      saleDraftItems.splice(Number(el.dataset.removeLine), 1);
      render();
    }));
    $("#sale-note")?.addEventListener("input", event => { saleNote = event.target.value; });
    $("#sale-form")?.addEventListener("submit", submitSale);
  }

  async function selectPhoto(event, kind) {
    const file = event.target.files?.[0];
    const isSelfie = kind === "selfie";
    if (!file || (isSelfie ? readingSelfie || checkingIn : readingReceipt || savingSale || pendingSale)) return;
    const requestSession = session;
    const requestCheckIn = data.activeCheckIn?.checkInId;
    if (isSelfie) {
      readingSelfie = true;
      selfieDataUrl = "";
    } else {
      readingReceipt = true;
      receiptDataUrl = "";
    }
    render();
    try {
      const photo = await compressImage(file, isSelfie ? 1280 : 1920);
      if (session === requestSession && data.activeCheckIn?.checkInId === requestCheckIn) {
        if (isSelfie) selfieDataUrl = photo;
        else receiptDataUrl = photo;
      }
    } catch (error) {
      if (session === requestSession) toast(error.message, "error");
    } finally {
      if (session === requestSession) {
        if (isSelfie) readingSelfie = false;
        else readingReceipt = false;
        render();
      }
    }
  }

  function updateDraftTotals() {
    const { qty, amount } = draftTotals();
    $("#total-qty").textContent = number(qty);
    $("#total-amount").textContent = money(amount);
  }

  async function handleAction(button) {
    const action=button.dataset.action;
    if(action==="logout") return logout();
    if(action==="checkout") return checkout();
    if (action === "refresh") {
      button.disabled = true;
      try {
        await refreshData(true);
        render();
        toast("Data berhasil diperbarui.", "success");
      } catch (error) {
        if (error.code !== "SESSION_CHANGED") toast(error.message || "Sync gagal.", "error");
      } finally {
        button.disabled = false;
      }
      return;
    }
    if(action==="review-sale") return reviewSale(button.dataset.id,button.dataset.decision);
    if(action==="admin-confirm") return adminConfirm(button.dataset.id);
    if(action==="view-receipt") return viewReceipt(button.dataset.id);
    if(action==="view-selfie") return viewCheckInPhoto(button.dataset.id);
    if(action==="edit-price") return openPriceModal(button.dataset.sku);
    if(action==="new-user") return newUserModal();
    if(action==="export-csv") return exportCsv(button);
  }

  function bindGlobalEvents() {
    window.addEventListener("online", () => { updateSyncStatus(); poll(); });
    window.addEventListener("offline", () => { updateSyncStatus(); toast("Koneksi terputus. Periksa jaringan.", "error"); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });
    window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event;});
    document.addEventListener("click",async event=>{
      if(event.target.closest("#install-app")){if(!installPrompt)return toast("Gunakan menu browser → Install app / Add to Home Screen.");installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;}
    });
  }
  function registerPwa() {
    if("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register("sw.js").catch(err=>console.warn("Service worker registration failed",err));
  }

  bindGlobalEvents(); registerPwa();
  if(session) {
    refreshData(true).then(()=>{render();startPolling();}).catch(error=>{toast(error.message||"Tidak dapat memuat data.","error");clearSession();});
  } else loginScreen();
})();
