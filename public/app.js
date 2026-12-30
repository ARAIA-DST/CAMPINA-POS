(() => {
  "use strict";

  const CFG = window.CAMPINA_CONFIG || {};
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const currency = new Intl.NumberFormat("id-ID", { style:"currency", currency:"IDR", maximumFractionDigits:0 });
  const numeric = new Intl.NumberFormat("id-ID");
  const money = value => currency.format(Number(value || 0));
  const number = value => numeric.format(Number(value || 0));
  const initials = value => esc(String(value || "U").split(/\s+/).slice(0,2).map(x => x[0] || "").join("").toUpperCase());
  const todayLabel = () => new Intl.DateTimeFormat("id-ID", { weekday:"long", day:"numeric", month:"long", year:"numeric" }).format(new Date());
  const ROLE_LABEL = { SPG:"Sales Promoter", TL:"Team Leader", ADMIN:"Admin", SUPERADMIN:"Super Admin", CLIENT:"Client" };
  // Inline Lucide line art. The icon license is bundled in assets/icons.
  const ICONS = {
    home:'<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
    receipt:'<path d="M4 3v18l4-2 4 2 4-2 4 2V3l-4 2-4-2-4 2z"/><path d="M8 10h8m-8 4h6"/>',
    package:'<path d="m3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4m-9 4v10M7.5 5l9 4"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>',
    users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 3.2a4 4 0 0 1 0 7.6"/><circle cx="9" cy="7" r="4"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    search:'<circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/>',
    basket:'<path d="m4 12 2 7a1 1 0 0 0 1 .8h10a1 1 0 0 0 1-.8l2-7M3 12h18M7 12l4-7m6 7-4-7"/>',
    minus:'<path d="M5 12h14"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    x:'<path d="m6 6 12 12M18 6 6 18"/>',
    arrow:'<path d="M5 12h14m-7-7 7 7-7 7"/>',
    external:'<path d="M7 17 17 7M7 7h10v10"/>',
    pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    camera:'<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
    wallet:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M21 10h-5a2 2 0 0 0 0 4h5m-5-2h.01"/>',
    store:'<path d="m3 9 2-5h14l2 5M3 9h18v3a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-2-2V9Zm2 5v6h14v-6m-9 6v-4h4v4"/>',
    logout:'<path d="M10 17l5-5-5-5m5 5H3m9-9h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
    refresh:'<path d="M20 8a8 8 0 0 0-14-2L3 9m0-5v5h5m-4 7a8 8 0 0 0 14 2l3-3m0 5v-5h-5"/>',
    shield:'<path d="M12 22c5-2.5 8-5.5 8-10V5l-8-3-8 3v7c0 4.5 3 7.5 8 10Z"/><path d="m9 12 2 2 4-4"/>',
    download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    inbox:'<path d="m22 12-3-7H5l-3 7v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2z"/><path d="M2 12h6l2 3h4l2-3h6"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    activity:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  };
  const glyph = name => `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;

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
    { sku:"CMP-001", name:"Olympia Chocolate & Vanilla", price:0, packaging:"Stick", segment:"Impulse / Retail", sourceUrl:"https://www.campina.co.id/products/olympia-choco-fudge-2", active:true },
    { sku:"CMP-002", name:"Cashew Nut", price:0, packaging:"Stick", segment:"Impulse / Retail", sourceUrl:"https://www.campina.co.id/products/cashew-nut", active:true },
    { sku:"CMP-003", name:"Tropicana Choco Vanilla", price:0, packaging:"Stick", segment:"Impulse / Retail", sourceUrl:"https://www.campina.co.id/products/tropicana-choco-vanilla", active:true },
    { sku:"CMP-004", name:"Tropicana Double Crunch", price:0, packaging:"Stick", segment:"Impulse / Retail", sourceUrl:"https://www.campina.co.id/products/tropicana-double-crunch", active:true },
    { sku:"CMP-005", name:"Hula Hula Kacang Hijau", price:0, packaging:"Stick", segment:"Impulse / Retail", sourceUrl:"https://www.campina.co.id/products/hula-hula-kacang-hijau", active:true },
    { sku:"CMP-030", name:"Happy Cow Cup", price:0, packaging:"Cup", segment:"Impulse / Retail", sourceUrl:"https://www.campina.co.id/products/happy-cow-cup", active:true }
  ];

  const DESK_ENTRY = document.body.dataset.campinaEntry === "desk";
  const DESK_ROLES = ["TL","CLIENT","ADMIN","SUPERADMIN"];
  const OUTLET_SESSION_KEY = "campina_pos_session";
  const DESK_SESSION_KEY = "campina_pos_desk_session";
  const SESSION_KEY = DESK_ENTRY ? DESK_SESSION_KEY : OUTLET_SESSION_KEY;

  const outletCredentialKey = "campina_outlet_device";
  const OUTLET_WINDOW_KEY = "campina_outlet_window";
  const OUTLET_WINDOW_MS = 12 * 3600000;
  let session = readSession();
  const emptyData = () => ({ stores:[], products:[], sales:[], team:[], users:[], audit:[], liveCheckIns:[], dashboard:null, activeCheckIn:null, profile:null });
  let data = emptyData();
  let view = "home";
  let renderedSession;
  let deskViewLoad;
  let fullDeskData = false;
  const tablePages = new Map();
  let installPrompt = null;
  let outletExpiryTimer;
  let outletRolloverTimer;
  let releasingOutlet = false;
  let outletResetBusy = false;
  let checkingOutletReset = false;
  let restoredCartScope = "";
  let saleDraftItems = [];
  let posCategory = "";
  let posSearch = "";
  let saleNote = "";
  let saleReceiptTime = "";
  let saleReceiptNumber = "";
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
  const outletRenewals = new WeakMap();
  let syncError = false;
  let receiptDataUrl = "";
  let selfieDataUrl = "";
  let geo = null;
  let pollTimer = null;
  let lastRefresh = null;
  let modalRoot = null;
  let modalReturnFocus = null;
  let teamCameraStream = null;
  let teamPreviewUrl = "";
  let demoCatalogCache = null;
  const NATARU_TABS = [["Lucky Dip","basket"],["Sales","receipt"],["Sales Summary per KP","activity"],["Link Foto Evidence","camera"]];
  let nataruPage = { name:"Sales" };

  function usesField() { return session?.profile.role === "SPG" && !isDemo(); }

  const field = createCampinaField({
    api, sessionReady:() => Boolean(session?.token), redraw:render, resetSale:resetSaleDraft, notify:toast, escape:esc, format:number, icon:glyph,
    config:CFG, showModal, hideModal,
    project:account => {
      const shift = account.state;
      rememberShift(account);
      data = { ...emptyData(), profile:session.profile, stores:account.stores, products:field.sellingProducts(),
        activeCheckIn:shift && shift.phase !== "CLOSED" ? { checkInId:shift.shiftId, storeId:shift.config.storeId,
          storeName:shift.config.storeName, address:shift.config.address, checkInAt:new Date(shift.startedAt).toISOString() } : null };
    }
  });

  async function loadDemoCatalog() {
    if (demoCatalogCache) return demoCatalogCache;
    try {
      const [storeRes, productRes] = await Promise.all([
        fetch("seed/stores.json", { cache: "no-store" }),
        fetch("seed/products.json", { cache: "no-store" })
      ]);
      if (!storeRes.ok || !productRes.ok) throw new Error("Seed data not available");
      demoCatalogCache = { stores: await storeRes.json(), products: await productRes.json() };
    } catch {
      demoCatalogCache = { stores: DEMO_STORES, products: DEMO_PRODUCTS };
    }
    return demoCatalogCache;
  }

  function localRecord(key) {
    try { return JSON.parse(localStorage.getItem(key) || "null"); }
    catch { return null; }
  }

  function setLocalRecord(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch {
      console.warn("Campina POS: local storage write failed.");
    }
  }

  function outletWindow(credential = storedOutletCredential()) {
    const saved = localRecord(OUTLET_WINDOW_KEY);
    return credential && saved?.claimId === credential.claimId ? saved : null;
  }

  function outletWindowExpired(saved = outletWindow()) {
    return Number.isFinite(saved?.startedAt) && Date.now() - saved.startedAt >= OUTLET_WINDOW_MS;
  }

  function expireOutletWindow() {
    if (!DESK_ENTRY && resetOutletIfDue()) return true;
    if (!session?.credential || !outletWindowExpired(outletWindow(session.credential))) return false;
    clearSession();
    loginScreen("Sesi 12 jam berakhir. Lanjutkan sesi outlet untuk memulihkan check-in dan antrean yang tersimpan.");
    return true;
  }

  function rememberShift(account) {
    const credential = session?.credential;
    if (!credential) return;
    const saved = outletWindow(credential);
    if (!saved) return;
    const shift = account.state;
    const checkIn = shift ? { id:shift.shiftId, phase:shift.phase, outlet:shift.config.storeName } : null;
    if (JSON.stringify(saved.checkIn) !== JSON.stringify(checkIn)) {
      setLocalRecord(OUTLET_WINDOW_KEY,{...saved,checkIn});
    }
    if (!shift || shift.phase !== "ACTIVE") return;
    const scope = shift.shiftId;
    if (restoredCartScope === scope) {
      if (saleDraftItems.length) saveFieldCart(shift);
      return;
    }
    restoredCartScope = scope;
    const cart = localRecord("campina_field_cart/" + scope);
    if (cart?.seq === shift.seq && Array.isArray(cart.items)) {
      saleDraftItems = cart.items.filter(item => typeof item?.sku === "string" && Number.isInteger(item.qty) &&
        item.qty > 0 && item.qty <= shift.stock?.selling[item.sku]);
      saleReceiptNumber = String(cart.number || "").slice(0,80);
      saleReceiptTime = String(cart.time || "");
      saleNote = String(cart.note || "").slice(0,500);
    }
  }

  function saveFieldCart(shift = field.state()) {
    if (!usesField() || !shift || shift.phase !== "ACTIVE") return;
    setLocalRecord("campina_field_cart/" + shift.shiftId, {
      seq:shift.seq, items:saleDraftItems, number:saleReceiptNumber, time:saleReceiptTime, note:saleNote
    });
  }

  function readSession() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
      if (!DESK_ENTRY) {
        if (saved?.profile?.role !== "SPG" || !saved.credential || !hasOutletCredential(saved.credential) || outletWindow(saved.credential)?.paused ||
            outletWindowExpired(outletWindow(saved.credential))) return null;
        return saved;
      }
      if (DESK_ROLES.includes(saved?.profile?.role)) return saved;
      // Move an existing desk login from the shared session key used by older releases.
      const previous = JSON.parse(sessionStorage.getItem(OUTLET_SESSION_KEY) || "null");
      if (DESK_ROLES.includes(previous?.profile?.role)) {
        sessionStorage.setItem(DESK_SESSION_KEY, JSON.stringify(previous));
        sessionStorage.removeItem(OUTLET_SESSION_KEY);
        return previous;
      }
      return null;
    } catch { return null; }
  }
  function saveSession(value) {
    session = value;
    try {
      if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch {
      console.warn("Campina POS: session storage write failed.");
    }
    clearTimeout(outletExpiryTimer);
    const saved = value?.credential && outletWindow(value.credential);
    if (saved) outletExpiryTimer = setTimeout(expireOutletWindow, Math.max(0, saved.startedAt + OUTLET_WINDOW_MS - Date.now()));
    armOutletRollover();
  }
  function allowedView(key) {
    if (!session || usesField()) return "home";
    const role = session.profile.role;
    if (DESK_ENTRY && role !== "TL" && key === "nataru") return key;
    return navForRole(role).some(([name]) => name === key) ? key : "home";
  }

  function setHistory(method = "replaceState") {
    const hash = session ? "#" + (usesField() ? "shift" : view) : "";
    if (window.location.hash === hash) return;
    history[method](null, "", window.location.pathname + window.location.search + hash);
  }

  function restoreHistory() {
    const stored = readSession();
    if (!stored) {
      if (session) clearSession();
      else setHistory();
      return;
    }
    if (!session || session.token !== stored.token) {
      session = stored;
      view = allowedView(window.location.hash.slice(1));
      setHistory();
      if (usesField()) { render(); field.start(stored.profile); }
      else enterDesk();
      return;
    }
    if (usesField()) { if (modalRoot) hideModal(); setHistory(); return; }
    const key = window.location.hash.slice(1);
    if (!key) { if (modalRoot) hideModal(); setHistory(); return; }
    $("#nataru-detail[open]")?.close();
    if (view !== allowedView(key)) openView(key, false);
    else setHistory();
  }

  function needsFullDeskData() {
    return DESK_ENTRY && session?.profile.role !== "TL" && ["transactions","audit"].includes(view);
  }

  function refreshDeskView() {
    if (!session || (lastRefresh && (!needsFullDeskData() || fullDeskData))) return;
    const requestSession = session;
    if (deskViewLoad?.session === requestSession) return;
    const load = deskViewLoad = { session:requestSession, overview:view === "home" };
    refreshData(true).then(() => {
      if (session !== requestSession) return;
      if (deskViewLoad === load) deskViewLoad = null;
      if (view !== "nataru" && !modalRoot) render();
      if (load.overview && needsFullDeskData() && !fullDeskData) refreshDeskView();
    }).catch(() => {
      if (deskViewLoad === load) deskViewLoad = null;
      if (session === requestSession && view !== "nataru" && !modalRoot) render();
    });
  }

  function openView(key, push = true) {
    const next = allowedView(key);
    if (next !== view) hideModal();
    view = next;
    setHistory(push ? "pushState" : "replaceState");
    render();
    if (view === "nataru") {
      $("#nataru-title")?.focus({preventScroll:true});
      if (!nataruPage.report && !nataruPage.loading) loadNataru(nataruPage.name,nataruPage.page);
    } else if (DESK_ENTRY && session?.profile.role !== "TL") refreshDeskView();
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
  function gasTimeoutMs(action) {
    if (action.startsWith("field") || action.startsWith("outlet")) return 30000;
    if (action === "teamPhotoUpload") return 300000;
    if (["exportNataru","reportNataru","teamDaily"].includes(action)) return 120000;
    return 40000;
  }

  async function postGasRequest(body, timeout) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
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
      const result = await response.json();
      if (typeof result?.ok !== "boolean") throw new Error("Respons server tidak valid.");
      return result;
    } catch {
      const error = new Error("Server belum dapat dihubungi. Periksa koneksi lalu coba kembali.");
      error.code = "NETWORK";
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function api(action, payload = {}, auth = true, retrySession = true) {
    if (!CFG.apiUrl) throw new Error("URL Google Apps Script belum diatur di config.js.");
    const requestSession = session;
    if (auth && requestSession?.credential && !requestSession.token) await renewOutletSession(requestSession);
    const body = { action, ...payload };
    if (auth && requestSession?.token) body.token = requestSession.token;
    const result = await postGasRequest(body, gasTimeoutMs(action));
    if (auth && session !== requestSession) {
      const error = new Error("Sesi telah berganti.");
      error.code = "SESSION_CHANGED";
      throw error;
    }
    if (!result.ok) {
      const error = new Error(result.message || "Permintaan tidak berhasil.");
      error.code = result.code || "REQUEST_FAILED";
      error.photoSlot = result.photoSlot;
      error.photoOptional = result.photoOptional === true;
      if (auth && error.code === "OUTLET_DAY_ROLLED" && requestSession?.credential) {
        void finishExpiredOutlet(requestSession.credential);
      }
      if (auth && retrySession && requestSession?.credential &&
          (error.code === "SESSION_EXPIRED" || error.code === "OUTLET_EXPIRED")) {
        if (requestSession.token === body.token) await renewOutletSession(requestSession);
        return api(action,payload,true,false);
      }
      if (auth && !usesField() && action !== "logout" && (error.code === "SESSION_EXPIRED" || (!result.code && /^Sesi .+login kembali/i.test(error.message)))) {
        clearSession();
      }
      throw error;
    }
    return result.data;
  }

  function renewOutletSession(requestSession) {
    let renewal = outletRenewals.get(requestSession);
    if (!renewal) {
      renewal = api("outletResume",requestSession.credential,false).then(({token,profile,rolloverAt,rolloverPolicy}) => {
        if (session !== requestSession || !hasOutletCredential(requestSession.credential)) {
          throw Object.assign(new Error("Sesi telah berganti."),{code:"SESSION_CHANGED"});
        }
        if (!token || profile?.userId !== requestSession.credential.claimId || profile.role !== "SPG") {
          throw Object.assign(new Error("Server belum mengonfirmasi sesi outlet."),{code:"NETWORK"});
        }
        requestSession.token = token;
        requestSession.profile = profile;
        rememberOutletDeadline(requestSession.credential,rolloverAt,rolloverPolicy);
        saveSession(requestSession);
      }).catch(error => {
        if (error.code === "OUTLET_DAY_ROLLED") void finishExpiredOutlet(requestSession.credential);
        throw outletRecoveryError(error);
      })
        .finally(() => outletRenewals.delete(requestSession));
      outletRenewals.set(requestSession,renewal);
    }
    return renewal;
  }

  function outletRecoveryError(error) {
    if (error.code !== "SESSION_EXPIRED") return error;
    return Object.assign(new Error("Server tidak dapat memulihkan sesi outlet ini. Antrean perangkat tetap tersimpan. Hubungi Admin dengan Ref sesi."),{
      code:"OUTLET_AUTH_UNAVAILABLE"
    });
  }

  async function recoverActiveOutlet(button) {
    if (field.canAbandonClaim() && !field.pending()) return logout();
    const requestSession = session;
    if (!requestSession?.credential || button.disabled) return;
    if (!navigator.onLine) return toast("Sambungkan internet untuk memvalidasi sesi outlet.","error");
    button.disabled = true;
    const text = button.textContent;
    button.textContent = "Memvalidasi sesi…";
    try {
      await renewOutletSession(requestSession);
      if (session === requestSession) field.retrySync();
    } catch (error) {
      if (session === requestSession) field.showAuthFailure(error);
    } finally {
      if (button.isConnected) { button.disabled = false; button.textContent = text; }
    }
  }

  function demoState() {
    const raw = localStorage.getItem("campina_pos_demo_state");
    if (raw) {
      try { return JSON.parse(raw); }
      catch { console.warn("Campina POS: demo state could not be read."); }
    }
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

  let outletTimer;
  let selectedAvailability = 0;
  let outletLookup;

  function storedOutletCredential() {
    try { return JSON.parse(localStorage.getItem(outletCredentialKey) || "null"); }
    catch { return null; }
  }

  function hasOutletCredential(credential) {
    return storedOutletCredential()?.claimId === credential.claimId;
  }

  function removeOutletCredential(credential) {
    if (hasOutletCredential(credential)) localStorage.removeItem(outletCredentialKey);
  }

  function stopOutletChoices() {
    clearInterval(outletTimer);
    ++selectedAvailability;
  }

  async function loadOutletGroups() {
    const form = $("#outlet-form");
    if (!form || !CFG.apiUrl) return;
    try {
      const result = await api("outletChoices", {}, false);
      if (!form.isConnected) return;
      form.kp.replaceChildren(new Option("Pilih KP", ""), ...result.groups.map(kp => new Option(kp,kp)));
    } catch (error) {
      if (form.isConnected) $("#outlet-status").textContent = error.message;
    }
  }

  async function loadAvailableOutlets(form, clear = false) {
    if (!form?.isConnected || !CFG.apiUrl || (!clear && (form.dataset.busy || document.activeElement === form.outlet))) return;
    const kp = form.kp.value;
    if (!clear && outletLookup?.form === form && outletLookup.kp === kp) return;
    const sequence = ++selectedAvailability;
    if (clear || !kp) {
      form.outlet.replaceChildren(new Option(kp ? "Memuat outlet…" : "Pilih KP terlebih dahulu",""));
      form.outlet.disabled = true;
    }
    if (!kp) { $("#outlet-status").textContent = ""; return; }
    const lookup = outletLookup = { form, kp };
    try {
      const result = await api("outletChoices", { kp }, false);
      if (!form.isConnected || sequence !== selectedAvailability || form.kp.value !== kp) return;
      if (!clear && (form.dataset.busy || document.activeElement === form.outlet)) return;
      const selected = form.outlet.value;
      const options = [...form.outlet.options];
      const unchanged = options.length === result.outlets.length + 1 && options[0].text === "Pilih outlet" &&
        result.outlets.every((outlet,i) => options[i+1].value === outlet.id && options[i+1].text === outlet.name);
      if (!unchanged) form.outlet.replaceChildren(new Option("Pilih outlet",""), ...result.outlets.map(outlet => new Option(outlet.name,outlet.id)));
      form.outlet.value = result.outlets.some(outlet => outlet.id === selected) ? selected : "";
      form.outlet.disabled = !result.outlets.length;
      $("#outlet-status").textContent = result.outlets.length ? "" : "Semua outlet di KP ini sedang digunakan.";
    } catch (error) {
      if (form.isConnected && sequence === selectedAvailability) $("#outlet-status").textContent = error.message;
    } finally {
      if (outletLookup === lookup) outletLookup = null;
    }
  }

  async function startOutlet(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (form.dataset.busy === "true") return;
    if (storedOutletCredential()) {
      loginScreen();
      restoreOutlet();
      return;
    }
    const selection = { kp:form.kp.value, storeId:form.outlet.value, name:form.spgName.value.trim() };
    if (!selection.kp || !selection.storeId || !selection.name) return toast("Lengkapi KP, outlet, dan nama.", "error");
    const button = $("#outlet-submit");
    form.dataset.busy = "true";
    button.disabled = true;
    button.textContent = "Memeriksa lokasi dan outlet…";
    let credential;
    try {
      const geo = await getGeo().catch(() => ({lat:null,lng:null,accuracy:null,locationSource:"unavailable"}));
      if (geo.locationSource === "unavailable") toast("GPS belum tersedia. Izinkan lokasi di pengaturan browser. Check-in akan tetap meminta lokasi dan mencatat alamat outlet.");
      if (!form.isConnected) return;
      if (storedOutletCredential()) {
        loginScreen();
        restoreOutlet();
        return;
      }
      credential = { claimId:crypto.randomUUID(), deviceSecret:(crypto.randomUUID()+crypto.randomUUID()).replaceAll("-","") };
      localStorage.setItem(outletCredentialKey,JSON.stringify(credential));
      const auth = await api("outletClaim", { ...selection, ...credential, geo }, false);
      if (form.isConnected && hasOutletCredential(credential)) await enterOutlet(auth, credential);
    } catch (error) {
      if (!form.isConnected) return;
      if (credential && error.code === "OUTLET_DAY_ROLLED") {
        await finishExpiredOutlet(credential);
        return;
      }
      if (credential && ["OUTLET_TAKEN","REQUEST_FAILED","OUTLET_EXPIRED","FIELD_PHOTO_LOCATION"].includes(error.code)) removeOutletCredential(credential);
      if (storedOutletCredential()) {
        loginScreen(error.message);
        return;
      }
      $("#outlet-status").textContent = error.message;
      button.disabled = false;
      button.textContent = "Lanjut foto check-in";
      delete form.dataset.busy;
      if (error.code === "OUTLET_TAKEN") {
        await loadAvailableOutlets(form,true);
        if (form.isConnected) $("#outlet-status").textContent = error.message;
      }
    }
  }

  async function enterOutlet(auth, credential) {
    stopOutletChoices();
    let saved = outletWindow(credential);
    if (!saved || saved.paused || outletWindowExpired(saved)) {
      const now = Date.now();
      saved = { ...saved, claimId:credential.claimId, openedAt:saved?.openedAt ?? saved?.startedAt ?? now, startedAt:now, paused:false };
      setLocalRecord(OUTLET_WINDOW_KEY,saved);
    }
    rememberOutletDeadline(credential,auth.rolloverAt,auth.rolloverPolicy);
    saveSession({token:auth.token, profile:auth.profile, credential, loggedInAt:new Date(saved.startedAt).toISOString()});
    view = "home";
    setHistory("pushState");
    render();
    await field.start(auth.profile);
  }

  function restoreOutlet() {
    if (resetOutletIfDue()) return;
    const button = $("#outlet-resume");
    if (!session && button && !button.disabled && !outletWindow()?.paused && !outletWindowExpired()) resumeOutlet(button);
  }

  async function resumeOutlet(button, interactive = false) {
    const credential = storedOutletCredential();
    if (!credential || button.disabled || resetOutletIfDue(credential)) return;
    const status = $("#outlet-status");
    button.disabled = true;
    button.textContent = "Memulihkan sesi…";
    status.textContent = "Memuat kembali outlet dan draft foto.";
    const needsResume = () => button.isConnected && !session && hasOutletCredential(credential);
    try {
      const saved = outletWindow(credential);
      const needsOnline = saved?.paused || outletWindowExpired(saved);
      if (needsOnline && !navigator.onLine) {
        status.textContent = "Sambungkan internet untuk melanjutkan sesi outlet yang tersimpan.";
        return;
      }
      const cached = needsOnline || (interactive && navigator.onLine)
        ? null : await field.cachedProfile(credential.claimId).catch(() => null);
      if (!needsResume()) return;
      if (cached) {
        await enterOutlet({token:"",profile:cached},credential);
        return;
      }
      if (!navigator.onLine) {
        status.textContent = "Sesi tersimpan. Sambungkan internet untuk melanjutkan.";
        return;
      }
      const auth = await api("outletResume",credential,false);
      if (needsResume()) await enterOutlet(auth,credential);
    } catch (error) {
      if (!button.isConnected || !hasOutletCredential(credential)) return;
      const failure = outletRecoveryError(error);
      if (error.code === "OUTLET_DAY_ROLLED") {
        await finishExpiredOutlet(credential);
        return;
      }
      status.textContent = failure.code === "NETWORK"
        ? "Server belum merespons. Sesi tetap tersimpan. Coba lanjutkan kembali."
        : failure.message + " · Ref " + credential.claimId.slice(0,8);
    } finally {
      if (button.isConnected) {
        button.disabled = false;
        button.textContent = "Coba lanjutkan sesi";
      }
    }
  }

  function nextOutletMorning(start) {
    const hour = 3600000, day = 24 * hour;
    return (Math.floor((start + hour) / day) + 1) * day - hour;
  }

  function outletRolloverDeadline(saved) {
    if (saved?.rolloverPolicy === "WIB_0600" && Number.isFinite(saved.rolloverAt)) return saved.rolloverAt;
    const start = saved?.openedAt ?? saved?.startedAt;
    const localDeadline = Number.isFinite(start) ? nextOutletMorning(start) : Infinity;
    return Math.min(Number.isFinite(saved?.rolloverAt) ? saved.rolloverAt : Infinity,localDeadline);
  }

  function resetOutletIfDue(credential = storedOutletCredential()) {
    if (!credential || (session && session.credential?.claimId !== credential.claimId)) return false;
    if (Date.now() < outletRolloverDeadline(outletWindow(credential))) return false;
    void finishExpiredOutlet(credential);
    return true;
  }

  function armOutletRollover() {
    clearTimeout(outletRolloverTimer);
    if (DESK_ENTRY) return;
    const credential = storedOutletCredential();
    const remaining = outletRolloverDeadline(outletWindow(credential)) - Date.now();
    if (credential && Number.isFinite(remaining) && remaining > 0) {
      outletRolloverTimer = setTimeout(() => resetOutletIfDue(credential),remaining);
    }
  }

  function rememberOutletDeadline(credential, rolloverAt, rolloverPolicy) {
    const saved = outletWindow(credential);
    if (saved && Number.isFinite(rolloverAt) &&
        (saved.rolloverAt !== rolloverAt || saved.rolloverPolicy !== rolloverPolicy)) {
      setLocalRecord(OUTLET_WINDOW_KEY,{...saved,rolloverAt,rolloverPolicy});
      armOutletRollover();
    }
  }

  async function localOutletSummary(credential) {
    const snapshot = await field.inspectLocalOutlet(credential.claimId);
    const cached = outletWindow(credential)?.checkIn;
    const shiftId = snapshot.shiftId || cached?.id;
    const textDrafts = {};
    if (shiftId) {
      const cart = localStorage.getItem("campina_field_cart/" + shiftId);
      if (cart) textDrafts.POS = cart;
    }
    const luckyPrefix = "campina_lucky/" + credential.claimId + "/";
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(luckyPrefix)) textDrafts["Lucky Dip " + key.slice(luckyPrefix.length)] = localStorage.getItem(key);
    }
    if (session?.credential?.claimId === credential.claimId) {
      if (saleDraftItems.length || saleNote || saleReceiptNumber || saleReceiptTime || pendingSale) {
        textDrafts["POS di layar"] = JSON.stringify({items:saleDraftItems,note:saleNote,
          number:saleReceiptNumber,time:saleReceiptTime,pendingSale},archiveSafeValue);
      }
    }
    return {details:{...snapshot,shiftId,outlet:snapshot.outlet || cached?.outlet,
      phase:snapshot.phase || cached?.phase},textDrafts};
  }

  function archiveSafeValue(key, value) {
    return ["clock","proof","token","deviceSecret","photoUploads"].includes(key) ? undefined : value;
  }

  async function inspectOldOutlet(button) {
    const credential = storedOutletCredential();
    if (!credential || button.disabled) return;
    button.disabled = true;
    try {
      const {details,textDrafts} = await localOutletSummary(credential);
      if (!button.isConnected || !hasOutletCredential(credential)) return;
      showModal(`<h2>Reset Sesi Outlet</h2>
        <p>${esc([details.name,details.storeId,details.outlet].filter(Boolean).join(" · "))} · Ref ${esc(credential.claimId.slice(0,8))}</p>
        <p>${details.queued} aktivitas antre · ${details.drafts} draft foto · ${Object.keys(textDrafts).length} draft teks</p>
        <p>Data tetap tersedia di Arsip Sesi pada browser ini. Jika shift masih aktif, gunakan Lanjutkan dari arsip untuk menyinkronkan sebelum batas sesi.</p>
        <p id="local-reset-status" role="status"></p>
        <div class="modal-actions"><button type="button" data-modal-close class="btn btn-light">Tutup</button>
          <button type="button" id="confirm-outlet-reset" class="btn btn-primary">Reset sesi</button></div>`);
      $("#confirm-outlet-reset",modalRoot)?.addEventListener("click",event => resetOldOutlet(credential,event.currentTarget));
    } catch {
      toast("Data lokal belum bisa dibaca. Coba lagi sebelum melepas sesi ini.","error");
    } finally {
      if (button.isConnected) button.disabled = false;
    }
  }

  async function archiveAndDetachOutlet(credential, reason) {
    if (outletResetBusy || releasingOutlet) return false;
    outletResetBusy = true;
    try {
      const savedWindow = outletWindow(credential);
      const {details,textDrafts} = await localOutletSummary(credential);
      if (!hasOutletCredential(credential) || (session && session.credential?.claimId !== credential.claimId)) return false;
      await field.archiveOutlet(credential,savedWindow,{...details,reason},textDrafts);
      if (!hasOutletCredential(credential) || (session && session.credential?.claimId !== credential.claimId)) return false;
      removeOutletCredential(credential);
      setLocalRecord(OUTLET_WINDOW_KEY,null);
      clearSession();
      toast(reason === "morning" ? "Sesi sebelumnya berakhir pukul 06.00 WIB. Data tersedia di Arsip Sesi."
        : "Sesi direset. Data lama tersedia di Arsip Sesi.","success");
      return true;
    } finally {
      outletResetBusy = false;
    }
  }

  async function resetOldOutlet(credential, button) {
    const status = $("#local-reset-status",modalRoot);
    if (outletResetBusy || releasingOutlet) {
      status.textContent = "Pemulihan sesi sedang diproses. Coba lagi sebentar.";
      return;
    }
    button.disabled = true;
    status.textContent = "Menyimpan sesi ke arsip perangkat…";
    try {
      await archiveAndDetachOutlet(credential,"manual");
    } catch (error) {
      if (status.isConnected) status.textContent = error.message || "Arsip belum tersimpan. Coba lagi.";
    } finally {
      if (button.isConnected) button.disabled = false;
    }
  }

  async function finishExpiredOutlet(credential) {
    if (modalRoot) return;
    try {
      if (hasOutletCredential(credential)) await archiveAndDetachOutlet(credential,"morning");
    } catch {
      const status = $("#outlet-status");
      if (status) status.textContent = "Sesi berakhir. Gunakan Reset sesi ketika penyimpanan perangkat siap.";
      console.warn("Campina POS: arsip pergantian hari belum tersimpan.");
    }
  }

  async function checkRequestedOutletReset(checkActiveSession = false) {
    if (DESK_ENTRY || !CFG.apiUrl || document.hidden || outletResetBusy || modalRoot) return;
    const credential = storedOutletCredential();
    if (!credential || (session && session.credential?.claimId !== credential.claimId)) return;
    const saved = outletWindow(credential);
    if (Date.now() >= outletRolloverDeadline(saved)) {
      await finishExpiredOutlet(credential);
      return;
    }
    const phase = field.state()?.phase || saved?.checkIn?.phase;
    if (saved?.skipAdminReset || !navigator.onLine || checkingOutletReset ||
        (!checkActiveSession && phase && phase !== "CLOSED")) return;
    checkingOutletReset = true;
    try {
      const result = await api("outletResetStatus",credential,false);
      if (Number.isFinite(result.rolloverAt)) rememberOutletDeadline(credential,result.rolloverAt,result.rolloverPolicy);
      if (modalRoot || !hasOutletCredential(credential)) return;
      if (result.expired) await archiveAndDetachOutlet(credential,"morning");
      else if (result.requested && result.shiftId && (!saved?.checkIn?.id || saved.checkIn.id === result.shiftId)) {
        await archiveAndDetachOutlet(credential,"admin");
      }
    } catch (error) {
      if (!["NETWORK","SESSION_EXPIRED"].includes(error.code)) console.warn("Campina POS: pemeriksaan reset sesi tertahan.");
    } finally {
      checkingOutletReset = false;
    }
  }

  async function showArchivedOutlets() {
    const archives = await field.listResetArchives();
    showModal(`<h2>Arsip Sesi</h2><p>Data sesi lama tersimpan di browser ini.</p>
      <div class="list" id="outlet-archive-list">${archives.map((entry,index) => `<div class="list-row">
        <div class="list-info"><b>${esc(entry.details.name || entry.details.outlet || "Sesi outlet")}</b>
        <small>${esc(entry.details.outlet || entry.details.storeId || "")} · Ref ${esc(entry.credential.claimId.slice(0,8))}</small>
        <small>${esc(new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Jakarta",dateStyle:"medium",timeStyle:"short"})
          .format(new Date(entry.savedAt)))} WIB</small></div>
        <button type="button" class="btn btn-light btn-sm" data-archive-index="${index}">Buka arsip</button>
      </div>`).join("") || "<p>Belum ada sesi tersimpan.</p>"}</div>
      <p id="archive-status" role="status"></p>
      <div class="modal-actions"><button type="button" data-modal-close class="btn btn-light">Tutup</button></div>`);
    const list = $("#outlet-archive-list",modalRoot);
    const status = $("#archive-status",modalRoot);
    list.addEventListener("click",async event => {
      const button = event.target.closest("[data-archive-index]");
      const entry = button && archives[Number(button.dataset.archiveIndex)];
      if (!entry) return;
      button.disabled = true;
      try { await showArchivedOutlet(entry,button); }
      catch { if (status.isConnected) status.textContent = "Arsip belum bisa dibaca. Coba lagi."; }
      finally { button.disabled = false; }
    });
  }

  async function showArchivedOutlet(entry, button) {
    const {credential,details,drafts} = entry;
    const saved = await field.archivedOutletActivity(credential.claimId);
    if (!button.isConnected) return;
    const display = value => esc(JSON.stringify(value,archiveSafeValue,2) ?? "");
    showModal(`<h2>Data sesi tersimpan</h2>
      <p>${esc(details.outlet || details.storeId || "Outlet")} · Ref ${esc(credential.claimId.slice(0,8))}</p>
      <p>${saved.queue.length} aktivitas antre · ${Object.keys(saved.drafts).length} draft foto · ${Object.keys(drafts).length} draft teks</p>
      ${saved.queue.map(item => `<details><summary>${esc(item.type)} · Ref ${esc(item.id)}</summary>
        <pre class="field-report">${display(item.payload)}</pre></details>`).join("")}
      ${Object.entries(drafts).map(([name,value]) => `<details><summary>${esc(name)}</summary>
        <pre class="field-report">${esc(value)}</pre></details>`).join("")}
      <div id="archived-photo-list">${saved.photos.map((photo,index) =>
        `<button type="button" class="btn btn-light btn-sm" data-archive-photo="${index}">${esc(photo.label || "Bukti foto")}</button>`).join("")}</div>
      <div id="archived-photo-preview"></div>
      <p id="archive-status" role="status"></p>
      <div class="modal-actions"><button type="button" data-modal-close class="btn btn-light">Tutup</button>
        ${!storedOutletCredential() && !session ?
          '<button type="button" id="resume-archive" class="btn btn-primary">Lanjutkan sesi</button>' : ""}</div>`);
    const status = $("#archive-status",modalRoot);
    const preview = $("#archived-photo-preview",modalRoot);
    $("#archived-photo-list",modalRoot).addEventListener("click",async event => {
      const index = event.target.closest("[data-archive-photo]")?.dataset.archivePhoto;
      const photo = index !== undefined && saved.photos[Number(index)];
      if (!photo) return;
      try {
        const image = await field.archivedOutletPhoto(credential.claimId,photo.id);
        if (!preview.isConnected || !isEvidenceDataUrl(image.dataUrl)) return;
        const element = document.createElement("img");
        element.className = "team-photo-image";
        element.alt = image.label || "Bukti foto";
        element.src = image.dataUrl;
        preview.replaceChildren(element);
      } catch (error) {
        if (status.isConnected) status.textContent = error.message || "Foto belum bisa dibuka.";
      }
    });
    $("#resume-archive",modalRoot)?.addEventListener("click",async event => {
      const resume = event.currentTarget;
      if (resume.disabled || storedOutletCredential() || session) return;
      resume.disabled = true;
      try {
        const auth = await api("outletResume",credential,false);
        if (!resume.isConnected || storedOutletCredential() || session) return;
        setLocalRecord(outletCredentialKey,credential);
        if (!hasOutletCredential(credential)) throw new Error("Sesi belum bisa disimpan di browser.");
        setLocalRecord(OUTLET_WINDOW_KEY,{...entry.savedWindow,claimId:credential.claimId,skipAdminReset:true,paused:true});
        hideModal();
        await enterOutlet(auth,credential);
      } catch (error) {
        if (status.isConnected) status.textContent = error.code === "SESSION_EXPIRED" || error.code === "OUTLET_DAY_ROLLED"
          ? "Sesi ini sudah berakhir. Data antrean, draft dan foto tetap bisa dilihat di arsip."
          : error.message || "Sesi belum bisa dilanjutkan.";
      } finally {
        resume.disabled = false;
      }
    });
  }

  function showAdminOutletReset() {
    if (!["ADMIN","SUPERADMIN"].includes(session?.profile.role) || isDemo()) return;
    showModal(`<h2>Reset Sesi SPG</h2>
      <p>Cari sesi yang sudah check-out. Perangkat SPG menyimpan sesi ke arsip sebelum menjalankan reset saat online.</p>
      <form id="admin-outlet-reset-search">
        <label class="field">Nama SPG, outlet, atau Ref
          <input name="query" type="search" required minlength="3" maxlength="100" autocomplete="off">
        </label>
        <button type="submit" class="btn btn-primary">Cari sesi</button>
      </form>
      <p id="admin-outlet-reset-status" role="status"></p>
      <div id="admin-outlet-reset-results" class="list"></div>
      <div class="modal-actions"><button type="button" data-modal-close class="btn btn-light">Tutup</button></div>`);
    const form = $("#admin-outlet-reset-search",modalRoot);
    const status = $("#admin-outlet-reset-status",modalRoot);
    const results = $("#admin-outlet-reset-results",modalRoot);
    let matches = [];
    form.addEventListener("submit",async event => {
      event.preventDefault();
      const submit = $("button[type=submit]",form);
      submit.disabled = true;
      status.textContent = "Mencari sesi yang sudah check-out…";
      results.replaceChildren();
      try {
        const response = await api("adminOutletResetList",{query:new FormData(form).get("query")});
        if (!form.isConnected) return;
        matches = response.sessions;
        const date = new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Jakarta",dateStyle:"medium",timeStyle:"short"});
        results.innerHTML = matches.map((row,index) => `<div class="list-row">
          <div class="list-info"><b>${esc(row.name)}</b><small>${esc(row.storeId)} · ${esc(row.outlet)}</small>
            <small>Check-out ${esc(date.format(new Date(row.checkOutAt)))} WIB · Ref ${esc(row.claimId.slice(0,8))}</small></div>
          <button type="button" class="btn btn-light btn-sm" data-request-reset="${index}" ${row.requested ? "disabled" : ""}>
            ${row.requested ? "Dijadwalkan" : "Jadwalkan reset"}
          </button></div>`).join("");
        status.textContent = matches.length ? "" : "Tidak ada sesi dengan check-out terkonfirmasi untuk pencarian ini.";
      } catch (error) {
        if (status.isConnected) status.textContent = error.message || "Pencarian sesi gagal.";
      } finally {
        submit.disabled = false;
      }
    });
    results.addEventListener("click",async event => {
      const button = event.target.closest("[data-request-reset]");
      const row = button && matches[Number(button.dataset.requestReset)];
      if (!row || button.disabled) return;
      button.disabled = true;
      try {
        const response = await api("adminRequestOutletReset",{claimId:row.claimId,shiftId:row.shiftId});
        if (response.requested !== true) throw new Error("Server belum mengonfirmasi permintaan reset.");
        button.textContent = "Dijadwalkan";
        if (status.isConnected) status.textContent = "Reset dijadwalkan untuk " + row.name + " · " + row.storeId + ".";
      } catch (error) {
        if (status.isConnected) status.textContent = error.message || "Permintaan reset gagal.";
        button.disabled = false;
      }
    });
  }

  function outletLoginForm(message) {
    if (CFG.apiUrl && storedOutletCredential()) {
      const status = message || (outletWindowExpired() ? "Sesi 12 jam berakhir. Lanjutkan sesi outlet saat online." : "") || (navigator.onLine ? "Sesi tersimpan di browser ini." : "Sesi tersimpan. Sambungkan internet untuk melanjutkan.");
      return `<div class="login-form"><h2>Lanjutkan Sesi Outlet</h2>
        <p id="outlet-status" role="status">${esc(status)}</p>
        <button type="button" class="btn btn-primary btn-block" id="outlet-resume">Lanjutkan sesi</button>
        <button type="button" class="btn btn-light btn-block" id="outlet-inspect">Reset sesi</button></div>`;
    }
    return `<form class="login-form" id="outlet-form">
      <h2>Mulai Sesi Outlet</h2>
      <div class="field"><label for="outlet-kp">KP</label><select id="outlet-kp" name="kp" required><option value="">Pilih KP</option></select></div>
      <div class="field"><label for="outlet-store">Outlet</label><select id="outlet-store" name="outlet" required disabled><option value="">Pilih KP terlebih dahulu</option></select></div>
      <div class="field"><label for="outlet-name">Nama lengkap SPG</label><input id="outlet-name" name="spgName" type="text" autocomplete="name" minlength="2" maxlength="100" required></div>
      <button type="submit" class="btn btn-primary btn-block" id="outlet-submit" ${CFG.apiUrl ? "" : "disabled"}>Lanjut foto check-in</button>
      <p id="outlet-status" role="status">${esc(message || (CFG.apiUrl ? "" : "Hubungkan aplikasi ke backend untuk memilih outlet."))}</p>
    </form>`;
  }

  function loginScreen(message = "") {
    const connected = !!CFG.apiUrl;
    $("#app").innerHTML = `
      <main class="login-page">
        <section class="login-showcase bento-dark">
          <div class="login-brand"><img src="assets/brand/campina-logo.png" alt="Campina"><span>Campina POS</span></div>
          <div class="login-art" aria-hidden="true">
            <span class="login-art-core">${glyph("store")}</span>
            <span class="login-art-orbit login-art-pin">${glyph("pin")}</span>
            <span class="login-art-orbit login-art-receipt">${glyph("receipt")}</span>
          </div>
          <div class="login-message">
            <span class="dark-chip">${esc(CFG.eventName || "Nataru 2026")}</span>
            <h1>${DESK_ENTRY ? "Monitoring penjualan Campina" : "Operasional penjualan lapangan"}</h1>
            <p>${DESK_ENTRY ? "Buka laporan dan pantau aktivitas outlet sesuai akses akun." : "Pilih outlet untuk check-in dan catat penjualan."}</p>
          </div>
        </section>
        <section class="login-panel bento-card">
          ${!DESK_ENTRY ? outletLoginForm(message) : `<form class="login-form" id="login-form">
            <div class="icon-well login-lock">${glyph("shield")}</div>
            <h2>Masuk Client, TL, dan Admin</h2><p>Gunakan username dan password akun Anda.</p>
            <div class="field"><label for="username">Username</label><input id="username" name="username" autocomplete="username" minlength="4" maxlength="60" placeholder="Minimal 4 karakter" required></div>
            <div class="field"><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" minlength="8" placeholder="Minimal 8 karakter" required></div>
            <button class="btn btn-primary btn-block" id="login-submit" type="submit">Masuk ke Campina POS ${glyph("arrow")}</button>
            <div class="login-loading skeleton" aria-hidden="true"></div>
            ${!connected && isDemo() ? `<div class="demo-note"><b>Mode demo / preview</b><br>Username: <code>tl000123</code> · <code>client001</code> · <code>admin123</code><br>Password semua akun: <code>Campina2026</code></div>` : ""}
            ${!connected && !isDemo() ? `<div class="demo-note">Aplikasi belum terhubung. Isi <code>apiUrl</code> di <code>config.js</code> dengan URL Apps Script Web App.</div>` : ""}
          </form>`}
          ${!DESK_ENTRY ? '<button type="button" id="outlet-archives" class="btn btn-light btn-block" hidden>Arsip Sesi</button>' : ""}
          <p class="login-route"><a href="${DESK_ENTRY ? "./" : "LogIn/"}">${DESK_ENTRY ? "Akses SPG" : "Akses Client, TL, dan Admin"}</a></p>
        </section>
      </main>`;
    showInstallBanner();
    stopOutletChoices();
    $("#login-form")?.addEventListener("submit", doLogin);
    $("#outlet-resume")?.addEventListener("click",event => resumeOutlet(event.currentTarget,true));
    $("#outlet-inspect")?.addEventListener("click",event => inspectOldOutlet(event.currentTarget));
    const archives = $("#outlet-archives");
    if (archives) {
      field.listResetArchives().then(items => { if (archives.isConnected) archives.hidden = !items.length; })
        .catch(() => console.warn("Campina POS: daftar arsip sesi belum bisa dibaca."));
      archives.addEventListener("click",() => showArchivedOutlets().catch(() => toast("Arsip sesi belum bisa dibuka.","error")));
    }
    const outletForm = $("#outlet-form");
    if (!outletForm || !CFG.apiUrl) return;
    outletForm.kp.addEventListener("change", () => loadAvailableOutlets(outletForm,true));
    outletForm.addEventListener("submit", startOutlet);
    loadOutletGroups();
    outletTimer = setInterval(() => {
      if (!document.hidden && navigator.onLine && outletForm.kp.value && !storedOutletCredential()) loadAvailableOutlets(outletForm);
    },10000);
  }

  async function doLogin(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const username = form.username.value.trim();
    const password = form.password.value;
    if (username.length < 4 || password.length < 8) return toast("Username minimal 4 karakter dan password minimal 8 karakter.", "error");
    const button = $("#login-submit"); button.disabled = true; button.textContent = "Memverifikasi…";
    try {
      let auth;
      if (isDemo()) {
        const user = DEMO_USERS.find(x => DESK_ROLES.includes(x.role) && x.username === username && x.password === password);
        if (!user) throw new Error("Username atau password tidak sesuai.");
        auth = { token:"demo-"+username, profile:{ userId:username, username:user.username, name:user.name, role:user.role, teamCode:user.teamCode || "", assignedStoreIds:user.assignedStoreIds || [] } };
        const state = demoState();
        if (state.activeCheckIns[username]) data.activeCheckIn = state.activeCheckIns[username];
      } else {
        auth = await api("login", { username, password }, false);
      }
      if (!DESK_ROLES.includes(auth.profile?.role)) throw new Error("Gunakan halaman masuk SPG untuk memilih outlet.");
      saveSession({ token:auth.token, profile:auth.profile, loggedInAt:new Date().toISOString() });
      view = "home";
      setHistory("pushState");
      await enterDesk();
    } catch (error) {
      toast(error.message || "Login gagal.", "error");
      button.disabled = false; button.innerHTML = 'Masuk ke Campina POS <span>↗</span>';
    }
  }

  function resetSaleDraft() {
    if (usesField() && field.state()?.shiftId) {
      setLocalRecord("campina_field_cart/" + field.state().shiftId,null);
    }
    saleDraftItems = [];
    posCategory = "";
    posSearch = "";
    saleNote = "";
    saleReceiptTime = "";
    saleReceiptNumber = "";
    receiptDataUrl = "";
    pendingSale = null;
    savingSale = false;
    readingReceipt = false;
  }

  function clearSession() {
    field.clear();
    restoredCartScope = "";
    stopPolling();
    saveSession(null);
    refreshSequence++;
    data = emptyData();
    nataruPage = { name:"Sales" };
    teamPage = { date:"" };
    fullDeskData = false;
    tablePages.clear();
    resetSaleDraft();
    checkinStoreId = "";
    selfieDataUrl = "";
    geo = null;
    checkingIn = checkingOut = readingSelfie = locating = false;
    lastRefresh = null;
    syncError = false;
    view = "home";
    hideModal();
    setHistory();
    loginScreen();
  }

  async function logout() {
    if (outletResetBusy) return toast("Tunggu sampai pemeriksaan reset selesai.","error");
    if (field.loadingLocal()) return toast("Tunggu sampai data sesi outlet selesai dimuat.","error");
    if (session?.credential) {
      const credential = session.credential;
      const current = field.state();
      if (field.pending() || ((!field.storageReady() || (current && current.phase !== "CLOSED")) && !field.canAbandonClaim())) {
        setLocalRecord(OUTLET_WINDOW_KEY,{...outletWindow(credential),claimId:credential.claimId,paused:true});
        clearSession();
        loginScreen("Sesi dijeda di perangkat ini. Data check-in dan antrean tersimpan untuk dilanjutkan.");
        return;
      }
      if (releasingOutlet) return;
      releasingOutlet = true;
      try {
        await api("outletRelease");
      } catch (error) {
        if (error.code !== "OUTLET_EXPIRED" && error.code !== "SESSION_EXPIRED") return toast(error.message,"error");
      } finally {
        releasingOutlet = false;
      }
      removeOutletCredential(credential);
      setLocalRecord(OUTLET_WINDOW_KEY,null);
    } else {
      if (usesField() && (field.pending() || (field.state() && field.state().phase !== "CLOSED"))) {
        return toast("Selesaikan check-out dan sinkronisasi sebelum keluar.","error");
      }
      if (!isDemo() && session?.token) {
        api("logout").catch(() => console.warn("Campina POS: server logout failed."));
      }
    }
    clearSession();
  }

  async function enterDesk() {
    if (session.profile.role === "TL") {
      render();
      await loadTeam();
      return;
    }
    render();
    startPolling();
    if (view === "nataru") loadNataru();
    else refreshDeskView();
  }

  async function refreshData(first = false) {
    if (!session) return;
    const requestSession = session;
    const sequence = ++refreshSequence;
    const previousCheckIn = data.activeCheckIn?.checkInId;
    const overviewOnly = DESK_ENTRY && view === "home" && requestSession.profile.role !== "TL";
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
        fullDeskData = true;
      } else {
        const result = await api("bootstrap",overviewOnly ? { viewHint:"overview" } : {});
        if (sequence !== refreshSequence || requestSession !== session) return;
        requestSession.profile = result.profile;
        data = overviewOnly
          ? { ...emptyData(), ...result, recentSales:result.sales, sales:fullDeskData ? data.sales : [], audit:fullDeskData ? data.audit : [] }
          : { ...emptyData(), ...result };
        if (!overviewOnly) fullDeskData = true;
      }
      lastRefresh = new Date();
      syncError = false;
      if (previousCheckIn && previousCheckIn !== data.activeCheckIn?.checkInId && !savingSale && !pendingSale) {
        resetSaleDraft();
        view = "home";
      }
      if (!first && !modalRoot && (!document.activeElement?.closest("#view-root") || (previousCheckIn && !data.activeCheckIn)) &&
          (pollableView() || previousCheckIn !== data.activeCheckIn?.checkInId)) {
        if (view === "home" && DESK_ENTRY && session.profile.role !== "TL") renderExecutive();
        else render();
      }
      updateSyncStatus();
    } catch (error) {
      if (requestSession === session && sequence === refreshSequence) {
        syncError = true;
        updateSyncStatus();
      }
      if (first) throw error;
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
    return DESK_ENTRY ? view === "home" : ["home", "history"].includes(view);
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
    pollTimer = setInterval(poll, Number.isFinite(interval) && interval > 0 ? Math.max(30000, interval) : 45000);
  }

  function stopPolling() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }

  function syncLabel() {
    if (!navigator.onLine) return "OFFLINE";
    if (syncError) return "SYNC TERTUNDA";
    return lastRefresh ? "SYNC AKTIF" : "MENUNGGU SYNC";
  }

  function updateSyncStatus() {
    const pill = $("#sync-label");
    if (pill && !usesField()) {
      pill.textContent = syncLabel();
      pill.parentElement.dataset.sync = navigator.onLine && lastRefresh && !syncError ? "ready" : navigator.onLine ? "waiting" : "offline";
    }
    const timestamp = $("#last-sync");
    if (timestamp) timestamp.textContent = lastRefresh ? lastRefresh.toLocaleTimeString("id-ID", { hour:"2-digit", minute:"2-digit" }) : "—";
    const banner = $("#connection-banner");
    if (banner) banner.hidden = navigator.onLine;
  }

  function navForRole(role) {
    if (role === "CLIENT") return [
      ["home","home","Executive"],["transactions","receipt","Transaksi"],["products","package","Produk"],["audit","clock","Audit"]
    ];
    if (role === "SPG") return [
      ["home","home","Ringkasan"],["sale","plus","Input Sales"],["history","receipt","Riwayat"],["profile","user","Akun"]
    ];
    if (role === "TL") return [["home","users","Tim SPG"]];
    return [
      ["home","home","Executive"],["transactions","receipt","Transaksi"],["products","package","Produk"],["audit","clock","Audit"],
      ...(role === "SUPERADMIN" ? [["users","users","Kelola User"]] : [])
    ];
  }
  function appShell(content) {
    const profile = session.profile;
    const fieldLocked = profile.role === "SPG" && !data.activeCheckIn;
    const nav = fieldLocked || usesField() ? [] : navForRole(profile.role);
    const showDock = nav.length || (usesField() && field.state()?.phase === "ACTIVE");
    const navView = view === "nataru" ? "transactions" : view;
    const navHtml = nav.map(([key, icon, label]) => `<button class="nav-btn ${navView === key ? "active" : ""}" data-view="${key}" aria-current="${navView === key ? "page" : "false"}"><span class="nav-ico">${glyph(icon)}</span><span>${label}</span></button>`).join("");
    const userInitial = initials(profile.name || profile.username);
    return `<div class="app-shell ${showDock ? "has-dock" : ""} ${usesField() ? "field-shell" : ""}">
      <header class="floating-header">
        <div class="brand"><img src="assets/brand/campina-logo.png" alt=""><strong>Campina POS</strong></div>
        <nav class="nav-list" aria-label="Navigasi utama">${navHtml}</nav>
        <div class="header-account">
          <div class="top-avatar"><span class="avatar" aria-hidden="true">${userInitial}</span><div><b>${esc(profile.name || profile.username)}</b><small>${esc(ROLE_LABEL[profile.role] || profile.role)}</small></div></div>
          <button class="btn btn-light logout-icon" data-action="logout" aria-label="Keluar" title="Keluar">${glyph("logout")}</button>
        </div>
      </header>
      <main class="main">
        <div class="context-bar"><span>${esc(CFG.eventName || "Nataru 2026")} <span class="context-divider">/</span> <span id="workspace-role">${fieldLocked ? "Check-in" : esc(ROLE_LABEL[profile.role] || profile.role)}</span></span><div class="live-pill" role="status"><span class="live-dot" aria-hidden="true"></span><span id="sync-label">${syncLabel()}</span></div></div>
        ${isDemo() ? `<div class="offline-banner"><strong>DEMO MODE</strong> — data tersimpan lokal di browser ini dan tidak dikirim ke Google Sheets / Drive. Hubungkan Apps Script dan matikan demoMode sebelum operasional.</div>` : ""}
        <div class="offline-banner" id="connection-banner" ${navigator.onLine ? "hidden" : ""}>${usesField() ? "Offline · aktivitas disimpan di perangkat dan disinkronkan saat jaringan kembali." : "Koneksi terputus. Periksa jaringan sebelum mengirim transaksi."}</div>
        ${["ADMIN","SUPERADMIN"].includes(profile.role) && !isDemo() ?
          '<button type="button" class="btn btn-light btn-sm" data-action="admin-outlet-reset">Reset Sesi SPG</button>' : ""}
        <div id="view-root">${content}</div>
        <div class="footer-note">Sinkronisasi terakhir <span id="last-sync">${lastRefresh ? lastRefresh.toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}) : "—"}</span></div>
      </main>
      ${nav.length ? `<nav class="mobile-nav" aria-label="Navigasi utama">${navHtml}</nav>` : ""}
    </div>`;
  }

  function render() {
    if (!session) return loginScreen();
    const role = session.profile.role;
    const fieldMode = usesField();
    const fieldLocked = role === "SPG" && !data.activeCheckIn;
    const previousPresence = $("#live-presence-scroll");
    const scrollTop = previousPresence?.scrollTop || 0;
    const scrollLeft = previousPresence?.scrollLeft || 0;
    const savedCheckIn = fieldMode && !field.state() ? outletWindow()?.checkIn : null;
    const checkInHint = savedCheckIn ? `<p class="offline-banner">Check-in tersimpan · ${esc(savedCheckIn.outlet)}. Memuat detail sesi dari perangkat.</p>` : "";
    const content = fieldMode ? checkInHint + field.render(salesEntryView) : fieldLocked ? checkinGate() : viewContent();
    const workspace = $("#view-root");
    if (workspace && renderedSession === session && (fieldMode || role !== "SPG")) {
      workspace.innerHTML = content;
      if (fieldMode) {
        $(".app-shell").classList.toggle("has-dock",field.state()?.phase === "ACTIVE");
        $("#workspace-role").textContent = fieldLocked ? "Check-in" : ROLE_LABEL[role] || role;
      } else {
        const current = view === "nataru" ? "transactions" : view;
        $$(".nav-list [data-view], .mobile-nav [data-view]").forEach(button => {
          const selected = button.dataset.view === current;
          button.classList.toggle("active",selected);
          button.setAttribute("aria-current",selected ? "page" : "false");
        });
      }
      bindAppEvents(workspace);
    } else {
      $("#app").innerHTML = appShell(content);
      renderedSession = session;
      bindAppEvents();
    }
    const presence = $("#live-presence-scroll");
    if (presence) {
      presence.scrollTop = scrollTop;
      presence.scrollLeft = scrollLeft;
    }
    updateSyncStatus();
    if (fieldMode) field.updateStatus();
    showInstallBanner();
  }

  function renderExecutive() {
    const root = $("#view-root");
    if (!root) return;
    const scroll = $("#live-presence-scroll");
    const offset = scroll ? { top:scroll.scrollTop, left:scroll.scrollLeft } : null;
    root.innerHTML = executiveHome();
    if (offset) $("#live-presence-scroll")?.scrollTo(offset);
    bindViewControls(root);
  }

  function loadingPanel(label) {
    return `<div class="loading-panel" role="status"><p>${esc(label)}</p><div aria-hidden="true">
      <div class="skeleton skeleton-short"></div><div class="skeleton skeleton-wide"></div><div class="skeleton"></div>
      </div></div>`;
  }

  function deskDataStatus(label, ready) {
    if (ready) return "";
    if (syncError) return `<section class="card bento-card sync-retry"><p role="status">Data belum dapat dimuat.</p><button type="button" data-action="refresh" class="btn btn-primary">${glyph("refresh")} Coba sinkronkan</button></section>`;
    return `<section class="card bento-card">${loadingPanel(label)}</section>`;
  }

  function viewContent() {
    switch(view) {
      case "sale": return salesEntryView();
      case "history": return historyView();
      case "profile": return profileView();
      case "transactions": return transactionsView();
      case "nataru": return nataruReportView();
      case "products": return productsView();
      case "audit": return auditView();
      case "users": return session.profile.role === "SUPERADMIN" ? userManagementView() : homeView();
      default: return homeView();
    }
  }

  function checkinGate() {
    const profile = session.profile;
    const stores = data.stores || [];
    const options = stores.map(s => `<option value="${esc(s.storeId)}" ${s.storeId === checkinStoreId ? "selected" : ""}>${esc(s.storeName)} — ${esc(s.city || "")}</option>`).join("");
    const isTL = profile.role === "TL";
    return `<div class="checkin-hero"><div class="checkin-top bento-dark"><span class="dark-chip">${glyph("pin")} Check-in outlet</span><h1>Mulai sesi outlet, ${esc((profile.name||profile.username).split(" ")[0])}</h1><p>Pilih outlet, ambil selfie, dan rekam GPS untuk membuka menu operasional.</p></div>
      <div class="card bento-card checkin-body">
        <div class="field"><label for="checkin-store">${isTL ? "PILIH OUTLET KUNJUNGAN" : "OUTLET PENUGASAN"}</label><select id="checkin-store" ${checkingIn ? "disabled" : ""}>${options || `<option value="">Tidak ada outlet yang ditugaskan</option>`}</select><small>${isTL ? "TL dapat memilih outlet di dalam cluster yang menjadi tanggung jawabnya." : "Outlet diambil dari daftar penugasan pada master data."}</small></div>
        <div class="bento bento-2 section-grid">
          <div class="photo-box" id="selfie-preview">${selfieDataUrl ? `<img src="${esc(selfieDataUrl)}" alt="Selfie check-in"><b>Selfie siap dikirim</b><small>Foto sudah dikompresi.</small>` : `<div class="photo-ico">${glyph("camera")}</div><b>Selfie check-in</b><small>Gunakan kamera depan perangkat.</small>`}<label class="btn btn-light btn-sm">${selfieDataUrl ? "Ganti foto" : "Ambil selfie"}<input id="selfie-file" type="file" accept="image/*" capture="user" hidden></label><label class="btn btn-light btn-sm">Unggah dari galeri<input id="selfie-gallery" type="file" accept="image/*" hidden></label></div>
          <div class="photo-box"><div class="photo-ico">${glyph("pin")}</div><b>Lokasi perangkat</b><small id="geo-label">${geo ? `${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)} · ±${Math.round(geo.accuracy)} m` : "Belum mengambil koordinat GPS."}</small><button class="btn btn-light btn-sm" id="get-location" ${locating || checkingIn ? "disabled" : ""}>${locating ? "Mengambil GPS…" : geo ? "Perbarui lokasi" : "Ambil lokasi GPS"}</button></div>
        </div>
        <div class="check-step ${selfieDataUrl?"done":""}" style="margin-top:14px"><div class="step-ico">${glyph("camera")}</div><div><b>Selfie check-in</b><small>Foto menjadi bukti check-in.</small></div><span class="step-status">${selfieDataUrl?"SELESAI":"WAJIB"}</span></div>
        <div class="check-step ${geo?"done":""}"><div class="step-ico">${glyph("pin")}</div><div><b>Lokasi GPS</b><small>${geo?`${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)} · ±${Math.round(geo.accuracy)} m`:"Aktifkan izin lokasi pada browser."}</small></div><span class="step-status">${geo?"SELESAI":"WAJIB"}</span></div>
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
    return `<div class="welcome-banner bento-dark"><div class="welcome-copy"><span class="dark-chip">Sesi outlet aktif</span><h1>Halo, ${esc((session.profile.name||"SPG").split(" ")[0])}</h1><p>${esc(store)}</p></div><div class="banner-stat"><b>${esc(new Date().toLocaleDateString("id-ID",{day:"2-digit",month:"short"}))}</b><span>${esc(todayLabel())}</span></div></div>
      <div class="page-head page-head-plain"><div><h2>Aktivitas penjualan</h2><p class="subhead">${esc(store)} · ${esc(data.activeCheckIn?.checkInAt ? new Date(data.activeCheckIn.checkInAt).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}) : "Sedang bertugas")}</p></div><button class="btn btn-yellow" data-view="sale">${glyph("plus")} Input penjualan</button></div>
      <div class="bento bento-4">
        ${metric("receipt",mine.length,"Transaksi hari ini")}
        ${metric("package",number(qty),"Produk terjual")}
        ${metric("wallet",money(amount),"Omzet tercatat")}
        ${metric("check",mine.filter(s=>s.status==="TL_CONFIRMED"||s.status==="ADMIN_CONFIRMED").length,"Terkonfirmasi")}
      </div>
      <div class="bento bento-2 section-grid">
        <section class="card bento-card"><div class="card-head"><div class="card-title">Transaksi terakhir</div><span class="soft-badge">Aktivitas saya</span></div>${simpleSalesList(mineAll.slice(0,5))}</section>
        <section class="card bento-card"><div class="card-head"><div class="card-title">Status sesi outlet</div><span class="status-badge status-ok">ON DUTY</span></div><div class="list"><div class="list-row"><div class="avatar">${glyph("pin")}</div><div class="list-info"><b>${esc(store)}</b><small>${esc(data.activeCheckIn?.address || data.activeCheckIn?.checkInAt || "Outlet penugasan")}</small></div></div><div class="list-row"><div class="avatar">${glyph("clock")}</div><div class="list-info"><b>Check-in terekam</b><small>${data.activeCheckIn?.checkInAt ? new Date(data.activeCheckIn.checkInAt).toLocaleString("id-ID") : "Sesi aktif"}</small></div></div><div class="list-row"><div class="avatar">${glyph("camera")}</div><div class="list-info"><b>Bukti selfie</b><small>Tersimpan pada log check-in</small></div></div></div><button class="btn btn-line btn-block" style="margin-top:18px" data-action="checkout">Selesaikan sesi dan check-out</button></section>
      </div>`;
  }
  let teamPage = {date:""};
  const todayWib = () => new Intl.DateTimeFormat("en-CA", { timeZone:"Asia/Jakarta", year:"numeric",month:"2-digit",day:"2-digit" }).format(new Date());

  async function loadTeam(date = teamPage.date || todayWib()) {
    const request = {date,loading:true};
    teamPage = request;
    render();
    try {
      const summary = isDemo()
        ? {date,teamCode:session.profile.teamCode,totalQty:0,totalValue:0,totalCups:0,totalGifts:0,daily:[],shifts:[],report:"",sentAt:""}
        : await api("teamDaily",{date});
      if (teamPage !== request || session?.profile.role !== "TL") return;
      Object.assign(request,{summary,loading:false});
      lastRefresh = new Date();
    } catch (error) {
      if (teamPage !== request || !session) return;
      Object.assign(request,{error:error.message,loading:false});
    }
    render();
  }

  function teamBreakdown(labels, values, unit = "") {
    const entries = labels.flatMap((label,index) => values[index] > 0
      ? [esc(label) + " " + number(values[index]) + unit] : []);
    return entries.join(" · ") || "0" + unit;
  }

  function tlHome() {
    const { date, loading, error, summary } = teamPage;
    const ready = !!summary?.daily.length;
    const report = summary?.report || "";
    const encoded = encodeURIComponent(report);
    const whatsapp = encoded.length <= 6000 ? "https://wa.me/?text=" + encoded : "https://wa.me/";
    const rows = summary?.daily || [];
    const shifts = summary?.shifts || [];
    const samples = ["neapolitan","blueberry","cookie"].map(key => CampinaFieldRules.samples[key]);
    const giftNames = ["sugarcone","sendok","mangkok","magnet","ganci","sticker","creamBag","koper"].map(key => CampinaFieldRules.gifts[key]);
    const products = ["Neapolitan","Blueberry Choco Chunk","Chocolate Vanilla Choco Chunk","Cookie Creamy","Vanilla","Chocolate Cookie Creamy"];
    return `<div class="page-head bento-dark"><div><h1>Tim SPG · ${esc(session.profile.teamCode)}</h1>
      <p class="subhead">Ringkasan penjualan, sampling, gimmick, dan bukti aktivitas tim.</p></div></div>
      <form class="card bento-card team-filter" id="team-filter">
        <label class="field">Tanggal laporan (WIB)<input type="date" name="date" value="${esc(date || todayWib())}" required></label>
        <button class="btn btn-primary" type="submit" ${loading ? "disabled" : ""}>${glyph("refresh")} Tampilkan</button>
      </form>
      ${loading ? `<section class="card bento-card">${loadingPanel("Memuat laporan tim…")}</section>` : ""}
      ${error ? `<p class="card bento-card" role="alert">${esc(error)}</p>` : ""}
      ${summary ? `<div class="bento bento-4">
        ${metric("receipt",summary.totalQty,"Unit terjual")}${metric("wallet",money(summary.totalValue),"Omzet")}
        ${metric("activity",summary.totalCups,"Cup sampling")}${metric("package",summary.totalGifts,"Gimmick keluar")}
      </div>
      <section class="card bento-card section-grid"><div class="card-head"><h2 class="card-title">Ringkasan per SPG</h2></div>
        ${rows.length ? rows.map(row => `<details class="team-summary-row">
          <summary><strong>${esc(row.name)}</strong> · ${esc(row.outlet)} <span>${number(row.qty)} pcs · ${money(row.value)}</span></summary>
          <div class="team-detail-values"><div>KP ${esc(row.kp || "—")}</div>
            <div>Target ${row.target ? money(row.target) : "—"} · ${typeof row.achievement === "number" ? new Intl.NumberFormat("id-ID",{style:"percent",maximumFractionDigits:2}).format(row.achievement) : "—"}</div>
            <div><b>Selling</b> ${teamBreakdown(products,row.selling," pcs")}</div>
            <div><b>Sampling</b> ${teamBreakdown(samples,row.samples," cup")}</div>
            <div><b>Gimmick</b> ${teamBreakdown(giftNames,row.gifts)}</div>
            <div><b>Promo kompetitor</b> ${esc(row.competitor || "—")}</div>
            <div><b>Insights</b> ${esc(row.insights || "—")}</div></div>
          </details>`).join("") : emptyState("Belum ada aktivitas SPG pada tanggal ini.")}
      </section>
      <section class="card bento-card section-grid"><div class="card-head"><h2 class="card-title">Bukti foto per sesi outlet</h2></div>
        ${shifts.length ? shifts.map(shift => `<div class="team-shift-row"><div class="team-shift-info"><strong>${esc(shift.name)}</strong><span>${esc(shift.outlet)}</span>
          <small>${shift.closed ? "Check-out selesai" : "Sesi outlet aktif"}${shift.phonePolicy === "RESTRICTED" ? " · Foto tertentu opsional" : ""}</small></div>
          <div class="team-shift-actions"><button type="button" class="btn btn-light btn-sm" data-action="team-photos" data-shift="${esc(shift.id)}">Lihat foto</button>
          <button type="button" class="btn btn-primary btn-sm" data-action="team-photos" data-shift="${esc(shift.id)}" data-focus-upload>Input foto TL</button></div></div>`).join("") : emptyState("Belum ada sesi outlet yang bisa ditampilkan.")}
      </section>
      <section class="card bento-card section-grid"><div class="card-head"><h2 class="card-title">Laporan WhatsApp</h2>
        <span class="status-badge ${summary.sentAt ? "status-ok" : "status-pending"}">${summary.sentAt ? "Ditandai terkirim" : "Belum ditandai terkirim"}</span></div>
        ${ready ? `<p>Pilih grup WhatsApp operasional, kirim laporan, lalu tandai sudah dikirim.${encoded.length > 6000 ? " Salin format terlebih dahulu." : ""}</p>
        <details class="team-summary-row"><summary>Lihat format laporan</summary><pre class="field-report">${esc(report)}</pre></details>
        <div class="team-actions"><button class="btn btn-light" type="button" data-action="copy-team-report">Salin format</button>
          <a class="btn btn-primary" href="${whatsapp}" target="_blank" rel="noopener">Buka WhatsApp</a>
          <button class="btn btn-light" type="button" data-action="team-report-sent">Tandai sudah dikirim</button></div>`
        : '<p class="subhead">Format tersedia setelah ada data SPG yang tersinkron.</p>'}
      </section>` : ""}`;
  }

  function teamPhotoForm(gallery) {
    if (!gallery.canUpload) return "<p>Form foto TL belum aktif. Hubungi pengelola aplikasi.</p>";
    return `<form id="team-photo-upload" class="team-photo-upload">
      <label class="field">Kategori bukti
        <select id="team-photo-category" required>
          <option value="">Pilih kategori foto</option>
          ${gallery.groups.map(group => `<option value="${esc(group.key)}">${esc(group.label)}</option>`).join("")}
        </select>
      </label>
      <video id="team-camera-video" autoplay muted playsinline hidden></video>
      <img id="team-camera-preview" class="team-photo-image" alt="Pratinjau foto TL" hidden>
      <p id="team-camera-status" role="status">Ambil foto atau pilih dari galeri dengan izin lokasi aktif.</p>
      <input id="team-photo-file" type="file" accept="image/*" hidden>
      <div class="team-actions">
        <button class="btn btn-light btn-sm" type="button" id="team-camera-open">${glyph("camera")} Buka kamera</button>
        <button class="btn btn-light btn-sm" type="button" id="team-gallery-open">Unggah dari galeri</button>
        <button class="btn btn-light btn-sm" type="button" id="team-camera-shutter" hidden disabled>Ambil foto</button>
        <button class="btn btn-primary btn-sm" type="submit" id="team-camera-save" disabled>Simpan foto TL</button>
      </div></form>`;
  }

  function stopTeamCamera() {
    teamCameraStream?.getTracks().forEach(track => track.stop());
    teamCameraStream = null;
  }

  function clearTeamPreview() {
    if (teamPreviewUrl) URL.revokeObjectURL(teamPreviewUrl);
    teamPreviewUrl = "";
  }

  function bindTeamPhotoForm(gallery, galleryModal, onSaved) {
    const form = $("#team-photo-upload",galleryModal);
    if (!form) return;
    const category = $("#team-photo-category",form), video = $("#team-camera-video",form);
    const open = $("#team-camera-open",form), shutter = $("#team-camera-shutter",form), save = $("#team-camera-save",form);
    const preview = $("#team-camera-preview",form), status = $("#team-camera-status",form);
    const galleryOpen = $("#team-gallery-open",form), galleryFile = $("#team-photo-file",form);
    const clockOpenedAt = performance.now();
    let locationPromise, draft;

    function resetPhoto() {
      stopTeamCamera();
      clearTeamPreview();
      draft = null;
      preview.hidden = video.hidden = shutter.hidden = true;
      video.srcObject = null;
      preview.removeAttribute("src");
      shutter.disabled = save.disabled = true;
      open.innerHTML = glyph("camera") + " Buka kamera";
    }

    function showDraft(blob, geo, at) {
      stopTeamCamera();
      clearTeamPreview();
      video.srcObject = null;
      video.hidden = shutter.hidden = true;
      draft = { evidenceId:crypto.randomUUID(), category:category.value, blob, geo, at };
      teamPreviewUrl = URL.createObjectURL(blob);
      preview.src = teamPreviewUrl;
      preview.hidden = false;
      save.disabled = false;
      open.innerHTML = glyph("camera") + " Ambil ulang";
      status.textContent = "Periksa pratinjau, lalu simpan.";
    }

    galleryOpen.addEventListener("click", () => {
      if (category.reportValidity()) galleryFile.click();
    });
    galleryFile.addEventListener("change",async () => {
      const file = galleryFile.files?.[0];
      galleryFile.value = "";
      if (!file || galleryOpen.disabled || !category.reportValidity()) return;
      const shutterWasDisabled = shutter.disabled;
      galleryOpen.disabled = open.disabled = category.disabled = shutter.disabled = save.disabled = true;
      status.textContent = "Memproses foto galeri dan GPS…";
      try {
        const frame = await decodeCampinaGalleryPhoto(file);
        const geo = await getGeo();
        const at = Math.floor(gallery.clock.issuedAt + performance.now() - clockOpenedAt);
        const label = gallery.groups.find(group => group.key === category.value).label;
        const blob = await createCampinaEvidencePhoto(frame,"TL · " + label,{...geo,at,address:"",source:"gallery"},
          gallery.outlet,session?.profile.name || "");
        if (form.isConnected) showDraft(blob,geo,at);
      } catch (error) {
        if (form.isConnected) status.textContent = error.message;
      } finally {
        galleryOpen.disabled = open.disabled = category.disabled = false;
        shutter.disabled = shutter.hidden || shutterWasDisabled;
        save.disabled = !draft;
      }
    });

    category.addEventListener("change", () => {
      resetPhoto();
      status.textContent = "Ambil foto atau pilih dari galeri untuk kategori ini.";
    });
    open.addEventListener("click",async () => {
      if (!category.reportValidity()) return;
      if (!navigator.mediaDevices?.getUserMedia) {
        status.textContent = "Gunakan browser HTTPS yang mendukung kamera.";
        return;
      }
      resetPhoto();
      galleryOpen.disabled = open.disabled = category.disabled = true;
      status.textContent = "Menyiapkan kamera dan GPS…";
      locationPromise = getGeo().then(geo => ({ geo, received:performance.now() }), error => ({ error }));
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:{ideal:"environment"},width:{ideal:1280} },audio:false });
        if (!form.isConnected) { stream.getTracks().forEach(track=>track.stop()); return; }
        teamCameraStream = stream;
        video.srcObject = stream;
        video.hidden = false;
        await video.play();
        const { error } = await locationPromise;
        if (!form.isConnected) return;
        if (error) throw error;
        status.textContent = "GPS terekam. Kamera siap.";
        shutter.hidden = shutter.disabled = false;
      } catch (error) {
        if (form.isConnected) {
          resetPhoto();
          status.textContent = error.message || "Kamera belum bisa dibuka.";
        }
      } finally {
        galleryOpen.disabled = open.disabled = category.disabled = false;
      }
    });

    shutter.addEventListener("click",async () => {
      if (shutter.disabled || !form.isConnected) return;
      galleryOpen.disabled = shutter.disabled = open.disabled = category.disabled = true;
      const frame = document.createElement("canvas");
      try {
        if (!video.videoWidth || !video.videoHeight) throw new Error("Tunggu sampai kamera siap.");
        const scale = Math.min(1,1280 / Math.max(video.videoWidth,video.videoHeight));
        frame.width = Math.round(video.videoWidth * scale);
        frame.height = Math.round(video.videoHeight * scale);
        frame.getContext("2d").drawImage(video,0,0,frame.width,frame.height);
        const capturedAt = performance.now();
        const initial = await locationPromise;
        const geo = capturedAt - initial.received <= 12000 ? initial.geo : await getGeo();
        const at = Math.floor(gallery.clock.issuedAt + capturedAt - clockOpenedAt);
        const label = gallery.groups.find(group => group.key === category.value).label;
        const blob = await createCampinaEvidencePhoto(frame,"TL · " + label,{...geo,at,address:""},
          gallery.outlet,session?.profile.name || "");
        if (!form.isConnected) return;
        showDraft(blob,geo,at);
      } catch (error) {
        if (form.isConnected) status.textContent = error.message;
        shutter.disabled = false;
      } finally {
        galleryOpen.disabled = open.disabled = category.disabled = false;
      }
    });

    form.addEventListener("submit",async event => {
      event.preventDefault();
      if (!draft || save.disabled) return;
      galleryOpen.disabled = save.disabled = category.disabled = open.disabled = true;
      status.textContent = "Menyimpan foto ke sesi outlet SPG…";
      const { blob, ...stamp } = draft;
      try {
        const photo = await new Promise((resolve,reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error("Foto gagal dibaca. Coba simpan lagi."));
          reader.readAsDataURL(blob);
        });
        const saved = await api("teamPhotoUpload",{ shiftId:gallery.shiftId,...stamp,clock:gallery.clock,photo });
        if (!form.isConnected) return;
        resetPhoto();
        toast("Foto TL tersimpan.","success");
        status.textContent = "Foto TL tersimpan.";
        onSaved(stamp,saved);
      } catch (error) {
        if (form.isConnected && error.code !== "SESSION_CHANGED") status.textContent = error.message;
      } finally {
        save.disabled = !draft;
        galleryOpen.disabled = category.disabled = open.disabled = false;
      }
    });
  }

  function teamGalleryGroup(group) {
    return `<details class="team-summary-row" data-gallery-group="${esc(group.key)}">
      <summary><strong>${esc(group.label)}</strong> · ${number(group.photos.length)} foto${group.optional ? " · Opsional" : ""}</summary>
      ${group.photos.length ? group.photos.map(photo => `<button type="button" class="btn btn-light btn-sm" data-team-photo="${esc(photo.id)}"><strong>${photo.source === "TL" ? "TL" : "SPG"}</strong> · ${esc(photo.reference || (photo.at ? new Date(photo.at).toLocaleTimeString("id-ID",{timeZone:"Asia/Jakarta"}) + " WIB" : "Buka foto"))}</button>`).join(" ")
        : `<p>${group.recorded ? "Aktivitas tercatat tanpa foto." : "Belum ada bukti yang tersinkron."}</p>`}
      </details>`;
  }

  async function showTeamPhotos(shiftId, button) {
    button.disabled = true;
    let gallery;
    try {
      gallery = await api("teamShiftPhotos",{shiftId});
      showModal(`<div class="team-gallery-head"><div><h2>Bukti foto</h2><p>${esc(gallery.name)} · ${esc(gallery.outlet)}</p></div>
        <button type="button" class="btn btn-light btn-sm" data-modal-close>Tutup</button></div>
        <details class="team-gallery-upload" ${button.hasAttribute("data-focus-upload") ? "open" : ""}><summary>Input foto TL</summary>${teamPhotoForm(gallery)}</details>
        <div id="team-photo-preview" aria-live="polite"></div>
        <div class="team-gallery">${gallery.groups.map(teamGalleryGroup).join("")}</div>`);
      $(".modal", modalRoot).classList.add("team-gallery-modal");
      const galleryModal = modalRoot;
      bindTeamPhotoForm(gallery,galleryModal,(stamp,saved) => {
        const group = gallery.groups.find(item => item.key === stamp.category);
        if (!group || group.photos.some(photo => photo.id === saved.fileId)) return;
        group.photos.push({id:saved.fileId, source:"TL", by:session.profile.name || session.profile.username, at:new Date(stamp.at).toISOString()});
        const target = $$("[data-gallery-group]",galleryModal).find(row => row.dataset.galleryGroup === group.key);
        const wasOpen = target.open;
        target.outerHTML = teamGalleryGroup(group);
        if (wasOpen) $$("[data-gallery-group]",galleryModal).find(row => row.dataset.galleryGroup === group.key).open = true;
      });
      galleryModal.addEventListener("click",async event => {
        const photoButton = event.target.closest("[data-team-photo]");
        if (!photoButton) return;
        const preview = $("#team-photo-preview",galleryModal);
        photoButton.disabled = true;
        try {
          const photo = gallery.groups.flatMap(group => group.photos).find(photo => photo.id === photoButton.dataset.teamPhoto);
          const result = await api("teamPhoto",{shiftId,fileId:photo.id});
          if (!preview.isConnected) return;
          if (!isEvidenceDataUrl(result.dataUrl)) throw new Error("Format bukti foto tidak valid.");
          preview.innerHTML = `<img class="team-photo-image" alt="Bukti aktivitas SPG" src="${esc(result.dataUrl)}">
            <p>${esc(photo.source === "TL" ? "Diambil oleh TL" + (photo.by ? " · " + photo.by : "") : "Diambil oleh SPG")}</p>
            ${photo.address ? `<p>${esc(photo.address)}</p>` : ""}`;
          preview.scrollIntoView({ block:"nearest" });
        } catch (error) {
          if (preview.isConnected && error.code !== "SESSION_CHANGED") toast(error.message,"error");
        } finally { photoButton.disabled = false; }
      });
    } catch (error) {
      if (error.code !== "SESSION_CHANGED") toast(error.message,"error");
    } finally { button.disabled = false; }
  }

  async function markTeamReportSent(button) {
    const request = teamPage;
    button.disabled = true;
    try {
      const result = await api("teamReportSent",{date:teamPage.date});
      if (teamPage !== request || session?.profile.role !== "TL") return;
      teamPage.summary.sentAt = result.sentAt;
      render();
      toast("Laporan ditandai sudah dikirim.","success");
    } catch (error) {
      if (error.code !== "SESSION_CHANGED") toast(error.message,"error");
    } finally { button.disabled = false; }
  }

  function executiveHome() {
    const d = data.dashboard || {};
    const isClient = session.profile.role === "CLIENT";
    const sales = data.recentSales || data.sales || [];
    const byTL = ["TL 1","TL 2","TL 3","TL 4","TL 5","TL 6"].map(code => ({ code, qty:Number(d.clusterQty?.[code] || 0) }));
    const max = Math.max(1,...byTL.map(x=>x.qty));
    const totalSku = data.products.length;
    const priceMissing = Number(d.priceMissing ?? (data.products || []).filter(p=>Number(p.price||0)<=0).length);
    const priceReady = Math.max(0,totalSku-priceMissing);
    const outletCount = Number(d.outletCount ?? data.stores.length);
    return `
      <div class="overview-top bento-dark">
        <div class="overview-intro">
          <div class="overview-date">${glyph("calendar")} ${esc(todayLabel())}${isClient ? '<span class="soft-badge">Read only</span>' : ""}</div>
          <h1>Executive dashboard</h1>
          <p class="overview-greeting">Halo, ${esc((session.profile.name || session.profile.username).split(" ")[0])}</p>
        </div>
        <div class="overview-summary">
          <button class="btn btn-line btn-sm sync-button" data-action="refresh">${glyph("refresh")} Sync data</button>
          ${data.dashboard ? `<div class="overview-kpis">
            <div class="headline-kpi"><strong>${number(d.transactions ?? sales.length)}</strong><span>Total transaksi</span></div>
            <div class="headline-kpi"><strong>${number(d.totalQty ?? sales.reduce((a,s)=>a+Number(s.totalQty||0),0))}</strong><span>Unit tercatat</span></div>
            <div class="headline-kpi amount-kpi"><strong>${money(d.totalAmount ?? sales.reduce((a,s)=>a+Number(s.totalAmount||0),0))}</strong><span>Omzet tercatat</span></div>
          </div>` : ""}
        </div>
      </div>
      ${deskDataStatus("Memuat ringkasan penjualan…",Boolean(data.dashboard))}
      ${data.dashboard ? `<div class="bento bento-grid executive-grid">
        <section class="card bento-card span-7">
          <div class="card-head">
            <div><h2 class="card-title">Volume penjualan per cluster</h2><div class="card-note">Unit dari transaksi yang tersinkron</div></div>
            <span class="icon-well">${glyph("package")}</span>
          </div>
          <div class="chart-bars" role="group" aria-label="Unit tercatat per cluster">
            ${byTL.map(x=>`<div class="bar-col" aria-label="${x.code}, ${number(x.qty)} unit">
              <div class="bar-track"><div class="bar ${!x.qty ? "bar-empty" : x.qty === max ? "bar-highlight" : ""}" style="height:${Math.max(4,Math.round(x.qty/max*100))}%"></div></div>
              <div class="bar-number">${number(x.qty)}</div><div class="bar-label">${x.code}</div>
            </div>`).join("")}
          </div>
        </section>
        <section class="card bento-card span-5">
          <div class="card-head"><h2 class="card-title">Transaksi terkini</h2><button class="btn btn-light btn-sm" data-view="transactions">Lihat semua ${glyph("arrow")}</button></div>
          ${simpleSalesList(sales.slice(0,6))}
        </section>
        <section class="card bento-card span-7">
          <div class="card-head"><h2 class="card-title">Live field presence</h2><span class="status-badge status-ok">${number(d.activeSpg ?? 0)} SPG aktif</span></div>
          ${livePresenceList()}
        </section>
        <section class="card bento-card span-5">
          <div class="card-head"><h2 class="card-title">Kesiapan program</h2><span class="icon-well">${glyph("activity")}</span></div>
          <div class="list">
            <div class="list-row"><div class="avatar">${glyph("store")}</div><div class="list-info"><b>Outlet aktif</b></div><div class="list-trailing"><b>${number(outletCount)}</b><small>outlet</small></div></div>
            <div class="list-row"><div class="avatar">${glyph("package")}</div><div class="list-info"><b>Master produk</b></div><div class="list-trailing"><b>${number(totalSku)}</b><small>SKU</small></div></div>
            <div class="list-row"><div class="avatar">${glyph("wallet")}</div><div class="list-info"><b>Kelengkapan harga SKU</b><small>${priceMissing ? `${number(priceMissing)} SKU perlu harga acuan` : "Harga acuan tersedia"}</small><div class="progress readiness-progress"><span style="width:${totalSku ? Math.round(priceReady/totalSku*100) : 0}%"></span></div></div><div class="list-trailing"><b>${number(priceReady)}/${number(totalSku)}</b><small>SKU</small></div></div>
          </div>
          <p class="card-note">Omzet memakai harga jual yang diisi SPG saat stok awal.</p>
        </section>
        <div class="rankings">
          <section class="card bento-card"><div class="card-head"><h2 class="card-title">Top SPG</h2><span class="icon-well">${glyph("users")}</span></div>${rankingSpg(d.topSpg||[])}</section>
          <section class="card bento-card"><div class="card-head"><h2 class="card-title">Top SKU</h2><span class="icon-well">${glyph("package")}</span></div>${rankingProducts(d.topProducts||[])}</section>
        </div>
      </div>` : ""}`;
  }

  function rankingSpg(rows) {
    if (!rows.length) return emptyState("Belum ada penjualan yang tersinkron.");
    return `<div class="list">${rows.slice(0,5).map((r,i)=>`<div class="list-row"><div class="rank-pill">${i+1}</div><div class="list-info"><b>${esc(r.name||r.username)}</b><small>${number(r.transactions||0)} transaksi</small></div><div class="list-trailing"><b>${number(r.totalQty||0)} unit</b><small>${money(r.totalAmount||0)}</small></div></div>`).join("")}</div>`;
  }
  function rankingProducts(rows) {
    if (!rows.length) return emptyState("Belum ada produk dalam transaksi yang tersinkron.");
    return `<div class="list">${rows.slice(0,5).map((r,i)=>`<div class="list-row"><div class="rank-pill">${i+1}</div><div class="list-info"><b>${esc(r.name||r.sku)}</b><small>${esc(r.sku)}</small></div><div class="list-trailing"><b>${number(r.qty||0)} unit</b><small>${money(r.amount||0)}</small></div></div>`).join("")}</div>`;
  }

  function livePresenceList() {
    const rows = (data.liveCheckIns || []).filter(c => c.role === "SPG" || c.role === "TL");
    if (!rows.length) return emptyState("Belum ada SPG/TL yang check-in aktif.", "pin");
    const names = new Map((data.users || []).map(u=>[u.username,u.name]));
    return `<div class="table-wrap" tabindex="0" aria-label="Tabel data, gulir untuk melihat kolom selengkapnya" id="live-presence-scroll"><table><thead><tr><th>Personel</th><th>Outlet</th><th>Check-in</th><th>Lokasi & bukti</th></tr></thead><tbody>${rows.map(c=>{
      const coords = Number.isFinite(Number(c.lat)) && Number.isFinite(Number(c.lng)) ? `https://www.google.com/maps?q=${encodeURIComponent(c.lat+","+c.lng)}` : "";
      return `<tr><td><div class="presence-person"><span class="avatar" aria-hidden="true">${initials(names.get(c.username)||c.personName||c.username)}</span><div><strong>${esc(names.get(c.username)||c.personName||c.username)}</strong><br><small>${esc(c.role)} · ${esc(c.tlCode||"")}</small></div></div></td><td>${esc(c.storeName||"—")}</td><td>${c.checkInAt?new Date(c.checkInAt).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):"—"}<br><small>±${number(c.accuracy||0)} m</small></td><td>${coords?`<a class="map-link" href="${coords}" target="_blank" rel="noopener">Buka peta ${glyph("external")}</a>`:"—"} ${c.checkInId?`<button class="btn btn-light btn-sm" data-action="view-selfie" data-id="${esc(c.checkInId)}">Selfie</button>`:""}</td></tr>`;
    }).join("")}</tbody></table></div>`;
  }
  function metric(icon, value, label) {
    return `<article class="card bento-card metric-card"><div class="metric-top"><span class="icon-well">${glyph(icon)}</span></div><div class="metric-value">${value}</div><div class="metric-label">${label}</div></article>`;
  }

  function emptyState(message, icon = "inbox") {
    return `<div class="empty-state"><span class="empty-ico">${glyph(icon)}</span><span>${esc(message)}</span></div>`;
  }

  function statusBadge(status) {
    const map = Object.fromEntries(["RECORDED","PENDING_TL","TL_CONFIRMED","ADMIN_CONFIRMED"].map(key => [key,["Tercatat","status-ok"]]));
    map.TL_REJECTED = map.ADMIN_REJECTED = ["Ditolak (riwayat)","status-reject"];
    const item = map[status] || [status || "—","status-info"];
    return `<span class="status-badge ${item[1]}">${esc(item[0])}</span>`;
  }
  function simpleSalesList(sales) {
    if (!sales?.length) return emptyState("Belum ada transaksi.", "receipt");
    return `<div class="list">${sales.map(s=>`<div class="list-row"><div class="avatar">${glyph("receipt")}</div><div class="list-info"><b>${esc(s.storeName || s.spgName || s.username || "Transaksi")}</b><small>${esc(s.saleId)} · ${s.createdAt?new Date(s.createdAt).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):""} · ${number(s.totalQty)} unit</small></div><div class="list-trailing"><b>${money(s.totalAmount)}</b><small>${statusBadge(s.status)}</small></div></div>`).join("")}</div>`;
  }

  function posProducts() {
    const stockedOnly = usesField() && field.state()?.config.workflowVersion;
    return data.products.filter(product => product.active !== false && (!stockedOnly || Number(product.price) > 0));
  }

  function posPhoto(sourceUrl) {
    try {
      const url = new URL(sourceUrl);
      if (!["https:", "http:"].includes(url.protocol) || !["campina.co.id", "www.campina.co.id"].includes(url.hostname)) return "";
      const slug = url.pathname.match(/^\/(?:(?:id|en)\/)?products\/([a-z0-9-]+)\/?$/i)?.[1]?.toLowerCase();
      const asset = slug && window.CAMPINA_PRODUCT_MEDIA?.[slug];
      return /^CMP-\d{3}$/.test(asset || "") ? "assets/products/" + asset + ".webp" : "";
    } catch {
      return "";
    }
  }

  function posCanAdd(product) {
    const price = Number(product.price);
    return isDemo() || (Number.isFinite(price) && price > 0 && (!usesField() || field.available(product.sku) > 0));
  }

  function salesEntryView() {
    const products = posProducts();
    const locked = savingSale || Boolean(pendingSale);
    const required = field.state()?.config.workflowVersion ? "required" : "";
    const { qty, amount } = draftTotals();
    const categories = [...new Set(products.map(p => p.packaging).filter(Boolean))];
    return `<div class="page-head bento-dark pos-heading">
      <div><div class="eyebrow">POINT OF SALE</div><h1>Catat penjualan</h1><p class="subhead">${glyph("pin")} ${esc(data.activeCheckIn?.storeName || "Outlet check-in")}</p></div>
      <span class="status-badge status-ok">Check-in aktif</span>
    </div>
    <form id="sale-form" class="pos-layout">
      <section class="card bento-card pos-menu" id="pos-menu" aria-labelledby="pos-menu-title">
        <div class="pos-section-head">
          <div><h2 id="pos-menu-title" tabindex="-1">Menu produk</h2><p>Tap kartu untuk menambah 1 unit.</p></div>
          <span class="pos-result" id="pos-result">${number(products.length)} produk</span>
        </div>
        <label class="pos-search" for="pos-search">${glyph("search")}<input id="pos-search" type="search" value="${esc(posSearch)}" placeholder="Cari nama produk atau SKU" autocomplete="off" aria-label="Cari nama produk atau SKU"></label>
        <div class="pos-filters" id="pos-filters" role="group" aria-label="Filter jenis kemasan">
          ${["", ...categories].map(category => `<button type="button" class="pos-filter" data-pos-category="${esc(category)}" aria-pressed="${posCategory === category}">${esc(category || "Semua")}</button>`).join("")}
        </div>
        <div class="pos-grid" id="pos-product-grid">${posProductTiles(products, locked)}</div>
      </section>
      <section class="card bento-card pos-cart" id="pos-cart" aria-labelledby="pos-cart-title">
        <div class="pos-section-head">
          <div><h2 id="pos-cart-title" tabindex="-1">Keranjang</h2><p>${esc(data.activeCheckIn?.storeName || "Outlet check-in")}</p></div>
          <span class="pos-cart-count"><b id="total-qty">${number(qty)}</b> unit</span>
        </div>
        <div id="product-lines" class="pos-cart-lines">${posCartLines(locked)}</div>
        <div class="pos-totals"><div><span>Estimasi subtotal</span><small>Subtotal mengikuti harga outlet.</small></div><strong id="total-amount">${money(amount)}</strong></div>
        <div class="pos-evidence">
          <h3>Bukti pembelian</h3>
          ${usesField() ? `<div id="receipt-preview">${field.photoField("SALE","receipt","Foto nota pembelian")}</div>${field.photoField("SALE","activity","Foto Selling Activity")}` : `<div class="photo-box" id="receipt-preview">${receiptDataUrl ? `<img src="${esc(receiptDataUrl)}" alt="Foto struk"><b>Bukti struk siap dikirim</b>` : `<div class="photo-ico">${glyph("receipt")}</div><b>Foto struk wajib diunggah</b><small>Pastikan nominal dan detail terbaca.</small>`}
            ${readingReceipt ? "<small>Memproses foto…</small>" : ""}
            ${locked ? "" : `<label class="btn btn-light btn-sm">${receiptDataUrl ? "Ambil ulang" : "Buka kamera"}<input id="receipt-file" type="file" accept="image/*" capture="environment" hidden></label><label class="btn btn-light btn-sm">Unggah dari galeri<input id="receipt-gallery" type="file" accept="image/*" hidden></label>`}
          </div>`}
        </div>
        <div class="field"><label for="sale-receipt-time">Jam pembelian pada struk</label><input type="time" id="sale-receipt-time" value="${esc(saleReceiptTime)}" ${required} ${locked ? "disabled" : ""}></div>
        <div class="field pos-receipt-number"><label for="sale-receipt-number">Nomor Nota</label>
          <input type="text" id="sale-receipt-number" maxlength="80" value="${esc(saleReceiptNumber)}" autocomplete="off" ${required}
            ${locked ? "disabled" : ""} placeholder="Nomor yang tercetak pada nota"></div>
        <div class="field pos-note"><label for="sale-note">Catatan</label><textarea id="sale-note" rows="2" maxlength="500" ${required} ${locked ? "disabled" : ""} placeholder="Isi Tidak ada jika nihil">${esc(saleNote)}</textarea></div>
        <button class="btn btn-primary btn-block" id="save-sale" type="submit" ${savingSale || readingReceipt || checkingOut || !qty ? "disabled" : ""}>${savingSale ? "Mengirim transaksi…" : pendingSale ? "Coba kirim ulang" : "Simpan transaksi"}</button>
        ${pendingSale && !savingSale ? `<p class="card-note" role="status">Status pengiriman belum pasti. Coba kirim ulang draft yang sama.</p>` : ""}
        <button type="button" class="btn btn-light btn-block pos-menu-return" id="pos-menu-return">Kembali ke menu</button>
      </section>
      <div class="pos-cart-dock" id="pos-cart-dock" ${qty ? "" : "hidden"}>
        <button type="button" id="pos-cart-jump" class="btn btn-primary btn-block" aria-controls="pos-cart">
          <span>${glyph("basket")} <strong id="pos-dock-qty">${number(qty)}</strong> unit</span>
          <span id="pos-dock-amount">${money(amount)}</span>
          ${glyph("arrow")}
        </button>
      </div>
      <div class="pos-sr-only" id="pos-feedback" role="status" aria-live="polite"></div>
    </form>`;
  }

  function posProductTiles(products, locked) {
    const search = posSearch.trim().toLowerCase();
    const visible = products.filter(p => (!posCategory || p.packaging === posCategory) &&
      (!search || [p.name, p.sku, p.series, p.flavor].some(value => String(value || "").toLowerCase().includes(search))));
    if (!visible.length) return emptyState("Tidak ada produk yang cocok.", "search");
    const quantities = new Map(saleDraftItems.map(item => [item.sku, item.qty]));
    return visible.map((p, index) => {
      const quantity = quantities.get(p.sku) || 0;
      const image = posPhoto(p.sourceUrl);
      const canOrder = posCanAdd(p);
      const unavailable = Number(p.price) > 0 ? "Stok habis" : "Harga belum diatur";
      return `<div class="pos-card"><button type="button" class="pos-tile ${quantity ? "is-ordered" : ""}" data-pos-product="${esc(p.sku)}"
          aria-label="${esc(canOrder ? "Tambah " + p.name : p.name + ", " + unavailable)}" ${locked || !canOrder ? "disabled" : ""}>
          <span class="pos-art">
            <span class="pos-photo-fallback" ${image ? "hidden" : ""} aria-hidden="true">${glyph("package")}</span>
            ${image ? `<img class="pos-product-photo" src="${image}" alt="" ${index >= 8 ? 'loading="lazy"' : ""} decoding="async">` : ""}
            <span class="pos-quantity-badge" aria-hidden="true" ${quantity ? "" : "hidden"}>${number(quantity)}</span>
          </span>
          <span class="pos-tile-details">
            <span class="pos-tile-sku">${esc(p.sku)}${p.packaging ? " · " + esc(p.packaging) : ""}</span>
            <span class="pos-tile-name">${esc(p.name)}</span>
            <span class="pos-tile-bottom"><span>${canOrder && Number(p.price) > 0 ? money(p.price) : unavailable}</span><span class="pos-add-icon">${glyph("plus")}</span></span>
          </span>
        </button>
        <div class="pos-stepper pos-card-stepper" role="group" aria-label="Jumlah ${esc(p.name)}">
          <button type="button" data-pos-step="-1" data-pos-sku="${esc(p.sku)}" aria-label="Kurangi ${esc(p.name)}" ${locked || !quantity ? "disabled" : ""}>${glyph("minus")}</button>
          <input type="text" inputmode="numeric" data-pos-qty="${esc(p.sku)}" aria-label="Jumlah ${esc(p.name)}" value="${quantity}" ${locked || !canOrder ? "disabled" : ""}>
          <button type="button" data-pos-step="1" data-pos-sku="${esc(p.sku)}" aria-label="Tambah ${esc(p.name)}" ${locked || !canOrder ? "disabled" : ""}>${glyph("plus")}</button>
        </div></div>`;
    }).join("");
  }

  function posCartLines(locked) {
    if (!saleDraftItems.length) return emptyState("Keranjang kosong.", "basket");
    const products = new Map(data.products.map(product => [product.sku, product]));
    return saleDraftItems.map(item => {
      const product = products.get(item.sku);
      const label = product?.name || item.sku;
      return `<div class="pos-cart-line">
        <div class="pos-line-info"><strong>${esc(label)}</strong><small>${esc(item.sku)} · ${money(product?.price)}</small></div>
        <div class="pos-stepper" role="group" aria-label="${esc("Jumlah " + label)}">
          <button type="button" data-pos-step="-1" data-pos-sku="${esc(item.sku)}" aria-label="${esc("Kurangi " + label)}" ${locked ? "disabled" : ""}>${glyph("minus")}</button>
          <input class="qty-input" type="text" inputmode="numeric" value="${item.qty}" data-pos-qty="${esc(item.sku)}" aria-label="${esc("Jumlah " + label)}" ${locked ? "disabled" : ""}>
          <button type="button" data-pos-step="1" data-pos-sku="${esc(item.sku)}" aria-label="${esc("Tambah satu " + label)}" ${locked ? "disabled" : ""}>${glyph("plus")}</button>
        </div>
      </div>`;
    }).join("");
  }

  function changePosQuantity(sku, qty) {
    if (savingSale || pendingSale || checkingOut) return false;
    const item = saleDraftItems.find(entry => entry.sku === sku);
    const previous = item?.qty || 0;
    if (qty === previous) return false;
    if (!Number.isInteger(qty) || qty < 0 || qty > 9999) {
      toast("Jumlah per produk harus berupa bilangan bulat 0–9.999.", "error");
      return false;
    }
    const product = data.products.find(entry => entry.sku === sku);
    if (usesField() && qty > previous && qty > field.available(sku)) {
      toast("Jumlah melebihi stok Selling tersedia.", "error");
      return false;
    }
    if (qty > previous && (!product || product.active === false || !posCanAdd(product))) return false;
    if (draftTotals().qty - previous + qty > 10000 || (!item && saleDraftItems.length >= 100)) {
      toast("Maksimal 100 SKU dan 10.000 unit per transaksi.", "error");
      return false;
    }

    if (!qty) saleDraftItems = saleDraftItems.filter(entry => entry !== item);
    else if (item) item.qty = qty;
    else saleDraftItems.push({ sku, qty });

    if (!item || !qty) {
      const restoreFocus = $("#product-lines").contains(document.activeElement);
      $("#product-lines").innerHTML = posCartLines(false);
      if (restoreFocus) ($("#product-lines [data-pos-step]") || $("#pos-cart-title")).focus({ preventScroll:true });
    }
    $$("[data-pos-qty]").filter(input => input.dataset.posQty === sku).forEach(input => {
      if (input !== document.activeElement || Number(input.value) !== qty) input.value = qty;
    });
    const minus = $$('[data-pos-step="-1"]', $("#pos-product-grid")).find(button => button.dataset.posSku === sku);
    if (minus) minus.disabled = !qty;

    const tile = $$("[data-pos-product]").find(button => button.dataset.posProduct === sku);
    if (tile) {
      const badge = $(".pos-quantity-badge", tile);
      tile.classList.toggle("is-ordered", qty > 0);
      badge.hidden = !qty;
      badge.textContent = number(qty);
      if (qty > previous && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        badge.animate?.([{ transform:"scale(.78)" }, { transform:"scale(1.1)", offset:.55 }, { transform:"scale(1)" }], 195);
      }
    }
    if (qty > previous && typeof navigator.vibrate === "function") {
      navigator.vibrate(12);
    }
    $("#pos-feedback").textContent = (product?.name || sku) + (qty ? ", " + number(qty) + " unit di keranjang." : " dihapus dari keranjang.");
    updateDraftTotals();
    saveFieldCart();
    return true;
  }

  function bindPointOfSale(form) {
    const filterMenu = () => {
      $("#pos-product-grid").innerHTML = posProductTiles(posProducts(), savingSale || Boolean(pendingSale));
      $("#pos-result").textContent = number($("#pos-product-grid").querySelectorAll("[data-pos-product]").length) + " produk";
    };
    $("#pos-search").addEventListener("input", event => {
      posSearch = event.target.value;
      filterMenu();
    });
    form.addEventListener("keydown", event => {
      if (event.key === "Enter" && event.target.matches("#pos-search, [data-pos-qty]")) {
        event.preventDefault();
        if (event.target.matches("[data-pos-qty]")) event.target.blur();
      }
    });
    form.addEventListener("change", event => {
      const input = event.target;
      if (!input.matches("[data-pos-qty]")) return;
      const previous = saleDraftItems.find(item => item.sku === input.dataset.posQty)?.qty || 0;
      const value = input.value.trim();
      if (!/^\d{0,4}$/.test(value)) {
        input.value = previous;
        toast("Masukkan bilangan bulat 0–9.999.","error");
        return;
      }
      const qty = Number(value);
      input.value = changePosQuantity(input.dataset.posQty, qty) ? qty : previous;
    });
    form.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button || button.disabled) return;
      const { posCategory:category, posProduct:sku, posStep:step, posSku:cartSku } = button.dataset;
      if (category !== undefined) {
        posCategory = category;
        $$("#pos-filters button").forEach(filter => filter.setAttribute("aria-pressed", String(filter === button)));
        filterMenu();
      } else if (sku || cartSku) {
        const selectedSku = sku || cartSku;
        const quantity = saleDraftItems.find(item => item.sku === selectedSku)?.qty || 0;
        changePosQuantity(selectedSku, quantity + (sku ? 1 : Number(step)));
      } else if (button.id === "pos-cart-jump") {
        $("#pos-cart").scrollIntoView({ block:"start" });
        $("#pos-cart-title").focus({ preventScroll:true });
      } else if (button.id === "pos-menu-return") {
        $("#pos-menu").scrollIntoView({ block:"start" });
        $("#pos-menu-title").focus({ preventScroll:true });
      }
    });
    form.addEventListener("error", event => {
      if (!event.target.matches(".pos-product-photo")) return;
      event.target.hidden = true;
      $(".pos-photo-fallback", event.target.parentElement).hidden = false;
    }, true);
    $("#sale-receipt-time").addEventListener("input", event => { saleReceiptTime = event.target.value; saveFieldCart(); });
    $("#sale-receipt-number").addEventListener("input", event => { saleReceiptNumber = event.target.value; saveFieldCart(); });
    $("#sale-note").addEventListener("input", event => { saleNote = event.target.value; saveFieldCart(); });
    form.addEventListener("submit", submitSale);
    $("#pos-result").textContent = number($("#pos-product-grid").querySelectorAll("[data-pos-product]").length) + " produk";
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

  function tablePage(rows) {
    const pageSize = 32;
    const pages = Math.max(1,Math.ceil(rows.length / pageSize));
    const page = Math.min(pages,tablePages.get(view) || 1);
    const start = (page-1)*pageSize;
    const footer = pages > 1 ? `<div class="table-pagination" aria-label="Halaman tabel">
      <span>${number(start+1)}–${number(Math.min(start+pageSize,rows.length))} dari ${number(rows.length)}</span>
      <button type="button" class="btn btn-light btn-sm" data-table-page="${page-1}" ${page===1 ? "disabled" : ""}>Sebelumnya</button>
      <button type="button" class="btn btn-light btn-sm" data-table-page="${page+1}" ${page===pages ? "disabled" : ""}>Berikutnya</button></div>` : "";
    return { rows:rows.slice(start,start+pageSize), footer };
  }

  function historyView() {
    const sales = data.sales.filter(s=>s.username===session.profile.username);
    const { rows, footer } = tablePage(sales);
    return `<div class="page-head bento-dark"><div><div class="eyebrow">MY PERFORMANCE</div><h1>Riwayat transaksi.</h1><p class="subhead">Transaksi terbaru dari akun ini.</p></div><button class="btn btn-yellow" data-view="sale">${glyph("plus")} Input sales</button></div><section class="card bento-card"><div class="table-wrap" tabindex="0" aria-label="Tabel data, gulir untuk melihat kolom selengkapnya"><table><thead><tr><th>ID Transaksi</th><th>Waktu</th><th>Outlet</th><th>Qty</th><th>Nilai</th><th>Status</th></tr></thead><tbody>${rows.length?rows.map(s=>`<tr><td><strong>${esc(s.saleId)}</strong></td><td>${s.createdAt?new Date(s.createdAt).toLocaleString("id-ID"):"—"}</td><td>${esc(s.storeName||"—")}</td><td>${number(s.totalQty)}</td><td>${money(s.totalAmount)}</td><td>${statusBadge(s.status)}${s.tlReviewNote || s.reviewNote ? `<br><small>${esc(s.tlReviewNote || s.reviewNote)}</small>` : ""}</td></tr>`).join(""):`<tr><td colspan="6">${emptyState("Belum ada data transaksi.")}</td></tr>`}</tbody></table></div>${footer}</section>`;
  }
  function transactionsView() {
    const role = session.profile.role;
    const visible = role === "ADMIN" || role === "SUPERADMIN" || role === "CLIENT" ? data.sales : [];
    const { rows, footer } = tablePage(visible);
    return `<div class="page-head bento-dark"><div><h1>Transaksi penjualan</h1>${fullDeskData ? `<p class="subhead">${number(visible.length)} transaksi tercatat</p>` : ""}</div>
      <button type="button" class="btn btn-yellow" data-view="nataru">${glyph("receipt")} Laporan SPG Nataru</button></div>${!fullDeskData ? deskDataStatus("Memuat transaksi…",false) : `<section class="card bento-card"><div class="table-wrap" tabindex="0" aria-label="Tabel data, gulir untuk melihat kolom selengkapnya"><table><thead><tr><th>ID / Waktu</th><th>SPG</th><th>Outlet</th><th>Cluster</th><th>Qty</th><th>Nilai</th><th>Status</th><th>Bukti / Aksi</th></tr></thead><tbody>${rows.length?rows.map(s=>`<tr><td><strong>${esc(s.saleId)}</strong>${s.receiptNumber ? `<br><small>Nota ${esc(s.receiptNumber)}</small>` : ""}<br><small>${s.createdAt?new Date(s.createdAt).toLocaleString("id-ID"):""}</small></td><td>${esc(s.spgName||s.username)}</td><td>${esc(s.storeName||"—")}</td><td>${esc(s.tlCode||"—")}</td><td>${number(s.totalQty)}</td><td>${money(s.totalAmount)}</td><td>${statusBadge(s.status)}</td><td><div style="display:flex;gap:6px;flex-wrap:wrap">${s.receiptFileId||s.receiptDataUrl?`<button class="btn btn-light btn-sm" data-action="view-receipt" data-id="${esc(s.saleId)}">Lihat struk</button>`:"—"}</div></td></tr>`).join(""):`<tr><td colspan="8">${emptyState("Belum ada transaksi yang masuk.")}</td></tr>`}</tbody></table></div>${footer}</section>`}`;
  }
  function productsView() {
    const products = data.products || [];
    const { rows, footer } = tablePage(products);
    return `<div class="page-head bento-dark"><div><h1>Katalog produk</h1></div><span class="soft-badge">${products.length} SKU</span></div>${!lastRefresh ? deskDataStatus("Memuat katalog…",false) : ` ${products.some(p=>Number(p.price||0)===0)?`<div class="offline-banner">Harga pada katalog adalah acuan. SPG memasukkan harga jual saat stok awal.</div>`:""}<section class="card bento-card"><div class="table-wrap" tabindex="0" aria-label="Tabel data, gulir untuk melihat kolom selengkapnya"><table><thead><tr><th>SKU</th><th>Nama produk</th><th>Kemasan</th><th>Segmen</th><th>Harga acuan</th><th>Status</th></tr></thead><tbody>${rows.map(p=>`<tr><td><strong>${esc(p.sku)}</strong></td><td>${esc(p.name)}</td><td>${esc(p.packaging||"—")}</td><td>${esc(p.segment||"—")}</td><td>${money(p.price)}</td><td>${Number(p.price||0)>0?`<span class="status-badge status-ok">READY</span>`:`<span class="status-badge status-pending">SET PRICE</span>`}</td></tr>`).join("")}</tbody></table></div>${footer}</section>`}`;
  }
  function userManagementView() {
    return `<div class="page-head bento-dark"><h1>Kelola User</h1></div>
      <section class="card bento-card">
        <h2 class="card-title">Tambah akun</h2>
        <p class="subhead">Akun ini digunakan di halaman LogIn. SPG masuk melalui pilihan KP dan outlet.</p>
        <form id="create-desk-user" class="account-form">
          <label class="field">Nama lengkap<input name="name" required minlength="2" maxlength="100"></label>
          <label class="field">Username<input name="username" required minlength="4" maxlength="60" pattern="[A-Za-z0-9._\\-]{4,60}" autocomplete="off"><small>4–60 karakter. Gunakan huruf, angka, titik, underscore, atau tanda hubung.</small></label>
          <label class="field">Password awal<input name="password" type="password" required minlength="8" maxlength="256" autocomplete="new-password"><small>Minimal 8 karakter.</small></label>
          <label class="field">Role<select name="role" required><option value="">Pilih role</option><option value="TL">Team Leader</option><option value="CLIENT">Client</option><option value="ADMIN">Admin</option></select></label>
          <label class="field" id="desk-user-team" hidden>Kode TL<input name="teamCode" disabled maxlength="100"><small>Gunakan kode dari kolom tlCode di sheet Stores.</small></label>
          <button class="btn btn-primary" type="submit">Tambah user</button>
          <p role="status"></p>
        </form>
      </section>`;
  }

  function bindUserManagement(form) {
    const role = form.elements.role;
    const team = form.elements.teamCode;
    const teamField = $("#desk-user-team", form);
    const status = $("p[role=status]", form);
    const submit = $("button[type=submit]", form);
    function updateTeamField() {
      teamField.hidden = team.disabled = role.value !== "TL";
      team.required = !team.disabled;
    }
    role.addEventListener("change", updateTeamField);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (submit.disabled) return;
      if (isDemo()) {
        status.textContent = "Hubungkan Apps Script untuk membuat akun.";
        return;
      }
      submit.disabled = true;
      status.textContent = "Menyimpan akun…";
      try {
        const result = await api("createDeskUser", Object.fromEntries(new FormData(form)));
        form.reset();
        updateTeamField();
        status.textContent = "Akun " + result.username + " berhasil dibuat.";
      } catch (error) {
        if (error.code !== "SESSION_CHANGED") status.textContent = error.message;
      } finally {
        submit.disabled = false;
      }
    });
  }

  function auditView() {
    const { rows, footer } = tablePage(data.audit || []);
    return `<div class="page-head bento-dark"><div><h1>Audit trail</h1><p class="subhead">Jejak aktivitas masuk, check-in, dan transaksi.</p></div></div>${!fullDeskData ? deskDataStatus("Memuat audit trail…",false) : `<section class="card bento-card"><div class="table-wrap" tabindex="0" aria-label="Tabel data, gulir untuk melihat kolom selengkapnya"><table><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Objek</th><th>Detail</th></tr></thead><tbody>${rows.length?rows.map(a=>`<tr><td>${a.createdAt?new Date(a.createdAt).toLocaleString("id-ID"):"—"}</td><td><strong>${esc(a.username||"—")}</strong></td><td>${esc(a.action||"—")}</td><td>${esc(a.entityId||"—")}</td><td>${esc(a.detail||"—")}</td></tr>`).join(""):`<tr><td colspan="5">${emptyState("Belum ada log yang tersedia di mode ini.")}</td></tr>`}</tbody></table></div>${footer}</section>`}`;
  }
  function profileView() {
    const p = session.profile;
    return `<div class="page-head bento-dark"><div><div class="eyebrow">ACCOUNT & SECURITY</div><h1>My account.</h1><p class="subhead">Identitas akun dan status sesi operasional.</p></div></div><section class="card bento-card" style="max-width:640px"><div class="list-row" style="margin-bottom:18px"><div class="avatar avatar-lg">${initials(p.name)}</div><div class="list-info"><b style="font-size:15px">${esc(p.name||p.username)}</b><small>${esc(ROLE_LABEL[p.role]||p.role)}</small></div><span class="status-badge status-ok">ACTIVE</span></div><div class="form-grid"><div class="field"><label>USERNAME</label><input value="${esc(p.username)}" readonly></div><div class="field"><label>ROLE</label><input value="${esc(ROLE_LABEL[p.role]||p.role)}" readonly></div><div class="field"><label>TEAM / CLUSTER</label><input value="${esc(p.teamCode||"—")}" readonly></div><div class="field"><label>SESSION SINCE</label><input value="${session.loggedInAt?new Date(session.loggedInAt).toLocaleString("id-ID"):"—"}" readonly></div></div><button class="btn btn-danger btn-block" style="margin-top:20px" data-action="logout">Keluar dari aplikasi</button></section>`;
  }

  async function getGeo() {
    if (!navigator.geolocation) throw new Error("Browser ini tidak mendukung GPS.");
    const timeout = "GPS belum terbaca. Aktifkan Lokasi lalu coba lagi.";
    return new Promise((resolve,reject) => {
      const timer = setTimeout(() => reject(new Error(timeout)),21000);
      const fail = error => {
        clearTimeout(timer);
        reject(error);
      };
      try {
        navigator.geolocation.getCurrentPosition(({coords}) => {
          clearTimeout(timer);
          const location = { lat:coords.latitude,lng:coords.longitude,accuracy:coords.accuracy };
          if (CampinaFieldRules.validLocation(location)) resolve(location);
          else reject(new Error("Koordinat GPS belum valid. Coba ambil lokasi kembali."));
        }, error => fail(new Error(error.code === 1
          ? "Izin lokasi ditolak. Buka pengaturan Safari atau Chrome, izinkan Lokasi untuk situs ini, lalu coba lagi."
          : timeout)), { enableHighAccuracy:true,timeout:20000,maximumAge:0 });
      } catch (error) { fail(error); }
    });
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
    const hasDraft = receiptDataUrl || saleNote || saleReceiptTime || saleReceiptNumber || saleDraftItems.some(item => item.sku);
    const question = hasDraft ? "Akhiri sesi outlet? Draft transaksi yang belum dikirim akan dihapus." : "Akhiri sesi outlet dan lakukan check-out?";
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
    const receipt = { note:saleNote, receiptTime:saleReceiptTime, receiptNumber:saleReceiptNumber.trim() };
    if (usesField()) return field.sale(saleDraftItems.map(item => ({ ...item })), receipt);
    if (!navigator.onLine) return toast("Koneksi offline. Transaksi belum dapat dikirim.", "error");
    let payload = pendingSale;
    if (!payload) {
      const items = saleDraftItems.map(item => ({ sku:item.sku, qty:Number(item.qty) }));
      if (!items.length) return toast("Tambahkan produk ke keranjang.", "error");
      if (items.some(item => !item.sku || !Number.isInteger(item.qty) || item.qty <= 0 || item.qty > 9999)) {
        return toast("Pilih SKU dan isi jumlah 1–9.999 di setiap baris.", "error");
      }
      if (items.reduce((sum, item) => sum + item.qty, 0) > 10000) return toast("Maksimal 10.000 unit per transaksi.", "error");
      if (!receiptDataUrl) return toast("Foto struk pembelian wajib dilampirkan.", "error");
      payload = { requestId:crypto.randomUUID(), checkInId:data.activeCheckIn?.checkInId, items, receiptDataUrl, ...receipt };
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
          status:"RECORDED", receiptDataUrl:payload.receiptDataUrl, note:payload.note, receiptNumber:payload.receiptNumber, items:payload.items,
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

  function showModal(content) {
    const trigger = modalReturnFocus || document.activeElement;
    hideModal();
    modalReturnFocus = trigger;
    modalRoot = document.createElement("div");
    modalRoot.className = "modal-backdrop";
    modalRoot.innerHTML = `<section class="modal" role="dialog" aria-modal="true" aria-labelledby="active-modal-title" tabindex="-1">
      <div class="modal-handle" aria-hidden="true"></div>${content}</section>`;
    const dialog = $(".modal",modalRoot);
    const title = $("h2",dialog);
    if (title) title.id = "active-modal-title";
    document.body.appendChild(modalRoot);
    $("#app").inert = true;
    document.body.classList.add("modal-open");
    dialog.focus({preventScroll:true});
    modalRoot.addEventListener("click",event => {
      if (event.target === modalRoot || event.target.closest("[data-modal-close]")) hideModal();
    });
    modalRoot.addEventListener("keydown",event => {
      if (event.key === "Escape") { event.preventDefault(); hideModal(); }
    });
  }

  function hideModal() {
    field.stopCamera();
    stopTeamCamera();
    clearTeamPreview();
    if (!modalRoot) return;
    modalRoot.remove();
    modalRoot = null;
    $("#app").inert = false;
    document.body.classList.remove("modal-open");
    if (modalReturnFocus?.isConnected) modalReturnFocus.focus({preventScroll:true});
    modalReturnFocus = null;
    if (!DESK_ENTRY) queueMicrotask(() => resetOutletIfDue());
  }
  function isEvidenceDataUrl(value) {
    return typeof value === "string" && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
  }

  function showEvidence(title, subtitle, dataUrl) {
    if (!isEvidenceDataUrl(dataUrl)) {
      return toast("Format bukti foto tidak valid.", "error");
    }
    showModal(`<h2>${esc(title)}</h2><p>${esc(subtitle)}</p><img src="${esc(dataUrl)}" alt="${esc(title)}" style="width:100%;max-height:65vh;object-fit:contain;border-radius:13px;background:var(--surface-well)"><div class="modal-actions"><button class="btn btn-light" data-modal-close>Tutup</button></div>`);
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

  function nataruReportView() {
    if (!["ADMIN","SUPERADMIN","CLIENT"].includes(session.profile.role)) return transactionsView();
    const demo = isDemo();
    return `<div class="page-head bento-dark">
      <div><h1 id="nataru-title" tabindex="-1">Laporan SPG Nataru</h1>
      <p class="subhead">Unduh data yang sudah tersinkron dalam satu file Excel berisi empat tab.</p></div>
      <button type="button" class="btn btn-line" data-view="transactions">Kembali ke Transaksi</button>
    </div>
    <section class="card bento-card nataru-report" aria-labelledby="nataru-title">
      <div class="nataru-tabs" role="group" aria-label="Tab laporan">
        ${NATARU_TABS.map(([name,icon]) => `<button type="button" class="btn btn-light" data-nataru-tab="${name}" aria-pressed="${name === nataruPage.name}">${glyph(icon)} ${name}</button>`).join("")}
      </div>
      <div class="nataru-report-actions">
        <button type="button" class="btn btn-light" data-nataru-load ${demo ? "disabled" : ""}>${glyph("refresh")} Perbarui</button>
        <button type="button" class="btn btn-primary" data-action="export-nataru" ${demo ? "disabled" : ""}>${glyph("download")} Unduh Excel</button>
      </div>
      <div id="nataru-grid">${nataruGrid()}</div>
      <dialog id="nataru-detail" class="modal nataru-detail" aria-labelledby="nataru-detail-title"></dialog>
    </section>`;
  }

  function nataruGrid() {
    if (isDemo()) return `<p class="nataru-status" role="status">Tabel laporan tersedia saat aplikasi terhubung ke backend.</p>`;
    const { report, loading, error } = nataruPage;
    if (loading) return loadingPanel("Memuat laporan…");
    if (error) return `<p class="nataru-status" role="alert">${esc(error)} Gunakan Perbarui untuk mencoba lagi.</p>`;
    if (!report) return "";
    const { columns, rows, total, page, pages, name } = report;
    const groups = new Map(columns.filter(column => column.group).map(column => [column.group, column.fill]));
    const tableName = esc(name);
    return `<div class="nataru-table-meta">
      <p role="status">${total ? `${number(total)} baris · Halaman ${number(page)} dari ${number(pages)}` : "Belum ada data di tab ini."}</p>
      ${rows.length ? "<p>Geser tabel atau ketuk nilai di kolom pertama untuk melihat detail.</p>" : ""}
      ${groups.size ? `<div class="nataru-legend" aria-label="Kelompok kolom">
        ${[...groups].map(([group, fill]) => `<span style="--nataru-fill:${nataruFill(fill)}">${esc(group)}</span>`).join("")}
      </div>` : ""}
    </div>
    <div class="table-wrap nataru-table" role="region" tabindex="0" aria-label="Tabel ${tableName}, dapat digulir">
      <table aria-label="${tableName}"><thead><tr>${columns.map(column =>
        `<th scope="col" style="--nataru-fill:${nataruFill(column.fill)}"${column.group ? ` aria-label="${esc(column.label)} · ${esc(column.group)}"` : ""}>${esc(column.label)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((row, rowIndex) => `<tr>${columns.map((column, index) => {
        if (index === 0) {
          return `<th scope="row"><button type="button" class="nataru-row" data-nataru-row="${rowIndex}"
            aria-label="Lihat detail baris ${rowIndex + 1}, ${esc(row[0] || "")}">${nataruCell(row[0], column)}</button></th>`;
        }
        return `<td${typeof row[index] === "number" ? ' class="nataru-number"' : ""}>${nataruCell(row[index], column)}</td>`;
      }).join("")}</tr>`).join("")}</tbody></table>
    </div>
    ${pages > 1 ? `<div class="nataru-pagination" role="group" aria-label="Halaman tabel">
      <button type="button" class="btn btn-light" data-nataru-page="${page - 1}" ${page === 1 ? "disabled" : ""}>Sebelumnya</button>
      <button type="button" class="btn btn-light" data-nataru-page="${page + 1}" ${page === pages ? "disabled" : ""}>Berikutnya</button>
    </div>` : ""}`;
  }

  function nataruFill(fill) {
    if (!/^#[a-f0-9]{6}$/i.test(fill)) return "#f1f1ee";
    const [red,green,blue] = fill.slice(1).match(/../g).map(channel => Number.parseInt(channel,16));
    if (red - blue > 30) return green < 165 ? "#f1e4d8" : "#faecc4";
    if (blue - red > 20) return "#e5e8ed";
    if (green - red > 20) return "#e9e9df";
    return "#f1f1ee";
  }

  function nataruCell(value, column) {
    if (value === "" || value == null) return "—";
    if (typeof value === "number") {
      if (column.label.endsWith("(%)")) return new Intl.NumberFormat("id-ID", { style:"percent", maximumFractionDigits:2 }).format(value);
      if (["Target","by Value","Normal","Promo"].includes(column.label)) return money(value);
      return number(value);
    }
    if (column.label.startsWith("Foto ") && /^https:\/\/drive\.google\.com\/open\?id=[A-Za-z0-9_-]+$/.test(value)) {
      return `<a class="nataru-photo" href="${esc(value)}" target="_blank" rel="noopener noreferrer" aria-label="Buka ${esc(column.label)} di Google Drive">${glyph("external")} Buka foto</a>`;
    }
    return esc(value);
  }

  function showNataruRow(index) {
    const report = nataruPage.report;
    const row = report?.rows[index];
    if (!row) return;
    const dialog = $("#nataru-detail");
    dialog.innerHTML = `<div class="nataru-detail-head"><h2 id="nataru-detail-title">Detail ${esc(report.name)}</h2>
      <form method="dialog"><button type="submit" class="btn btn-light btn-sm" autofocus>Tutup</button></form></div>
      <dl class="nataru-fields">${report.columns.map((column, position) => `<div>
        <dt>${esc(column.label)}${column.group ? ` <small>${esc(column.group)}</small>` : ""}</dt>
        <dd>${nataruCell(row[position], column)}</dd></div>`).join("")}</dl>`;
    dialog.showModal();
  }

  async function loadNataru(name = nataruPage.name, page = 1, focusGrid = false) {
    const request = { name, page, loading:!isDemo() };
    nataruPage = request;
    updateNataruGrid();
    if (isDemo()) return;
    try {
      const report = await api("reportNataru", { report:name, page });
      if (nataruPage !== request || view !== "nataru") return;
      Object.assign(request, { report, page:report.page, loading:false });
    } catch (error) {
      if (nataruPage !== request || view !== "nataru" || error.code === "SESSION_CHANGED") return;
      const message = error.message === "Aksi API tidak dikenal."
        ? "Perbarui backend laporan Campina POS." : error.message;
      Object.assign(request, { error:message, loading:false });
    }
    updateNataruGrid();
    if (focusGrid) $("#nataru-grid .nataru-table")?.focus();
  }

  function updateNataruGrid() {
    const grid = $("#nataru-grid");
    if (!grid) return;
    $$("[data-nataru-tab]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.nataruTab === nataruPage.name)));
    $("[data-nataru-load]").disabled = isDemo() || nataruPage.loading;
    grid.innerHTML = nataruGrid();
  }

  function bindNataruReport() {
    $("#nataru-grid").closest(".nataru-report").addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.dataset.nataruTab) return loadNataru(button.dataset.nataruTab);
      if (button.hasAttribute("data-nataru-load")) return loadNataru(nataruPage.name, nataruPage.page);
      if (button.dataset.nataruPage) return loadNataru(nataruPage.name, Number(button.dataset.nataruPage), true);
      if (button.hasAttribute("data-nataru-row")) return showNataruRow(Number(button.dataset.nataruRow));
    });
  }

  function downloadReport(name, content, type) {
    const link = document.createElement("a");
    const url = URL.createObjectURL(new Blob([content], { type }));
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportNataru(button) {
    if (isDemo()) return;
    button.disabled = true;
    try {
      const { name, mime, base64 } = await api("exportNataru", { format:"xlsx" });
      const content = Uint8Array.from(atob(base64), byte => byte.charCodeAt(0));
      downloadReport(name, content, mime);
    } catch (error) {
      if (error.code !== "SESSION_CHANGED") toast(error.message, "error");
    } finally {
      button.disabled = false;
    }
  }

  function bindViewControls(root) {
    $$("[data-view]",root).forEach(button => button.addEventListener("click", () => {
      if (!savingSale && !checkingOut) openView(button.dataset.view);
    }));
    $$("[data-action]",root).forEach(button => button.addEventListener("click", () => handleAction(button)));
  }

  function bindAppEvents(root = document) {
    bindViewControls(root);
    const accountForm = $("#create-desk-user");
    if (accountForm) bindUserManagement(accountForm);
    $$("[data-table-page]").forEach(button => button.addEventListener("click", () => {
      tablePages.set(view,Number(button.dataset.tablePage));
      const direction = button.textContent;
      render();
      ($$("[data-table-page]").find(next => next.textContent === direction && !next.disabled) ||
        $(".table-wrap"))?.focus({preventScroll:true});
    }));
    if ($("#nataru-grid")) bindNataruReport();
    $("#team-filter")?.addEventListener("submit",event => {
      event.preventDefault();
      loadTeam(event.currentTarget.date.value);
    });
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
    for (const id of ["selfie-file","selfie-gallery"]) $("#" + id)?.addEventListener("change", event => selectPhoto(event,"selfie"));
    for (const id of ["receipt-file","receipt-gallery"]) $("#" + id)?.addEventListener("change", event => selectPhoto(event,"receipt"));
    $("#submit-checkin")?.addEventListener("click", submitCheckin);
    const saleForm = $("#sale-form");
    if (saleForm) bindPointOfSale(saleForm);
    if (usesField()) field.bind();
  }

  async function selectPhoto(event, kind) {
    const file = event.target.files?.[0];
    const isSelfie = kind === "selfie";
    if (!file || (isSelfie ? readingSelfie || checkingIn : readingReceipt || savingSale || pendingSale)) return;
    const requestSession = session;
    const requestCheckIn = data.activeCheckIn?.checkInId;
    if (isSelfie) {
      readingSelfie = true;
    } else {
      readingReceipt = true;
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
    $("#pos-dock-qty").textContent = number(qty);
    $("#pos-dock-amount").textContent = money(amount);
    $("#pos-cart-dock").hidden = !qty;
    $("#save-sale").disabled = !qty || savingSale || readingReceipt || checkingOut;
  }

  async function handleAction(button) {
    const action=button.dataset.action;
    if(action==="field-login") return recoverActiveOutlet(button);
    if(action==="inspect-local-outlet") return inspectOldOutlet(button);
    if(action==="admin-outlet-reset") return showAdminOutletReset();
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
    if(action==="view-receipt") return viewReceipt(button.dataset.id);
    if(action==="view-selfie") return viewCheckInPhoto(button.dataset.id);
    if (action === "team-photos") return showTeamPhotos(button.dataset.shift,button);
    if (action === "team-report-sent") return markTeamReportSent(button);
    if (action === "copy-team-report") {
      try {
        await navigator.clipboard.writeText(teamPage.summary.report);
        toast("Format laporan tersalin.","success");
      } catch {
        toast("Buka Lihat format laporan untuk menyalin teks.","error");
      }
      return;
    }
    if(action==="export-nataru") return exportNataru(button);
  }

  function showInstallBanner() {
    const key = "campina_pwa_dismissed";
    const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (standalone || localRecord(key) || (!installPrompt && !ios)) {
      $("#pwa-install-banner")?.remove();
      return;
    }
    if ($("#pwa-install-banner")) return;
    $("#app").insertAdjacentHTML("beforeend",`<aside id="pwa-install-banner" class="pwa-install-banner" aria-label="Instal Campina POS">
      <div><strong>Instal Campina POS</strong>
        <p>${ios ? 'Di Safari, ketuk <b>Share</b> (ikon kotak dengan panah ke atas), lalu pilih <b>Add to Home Screen</b>.' : 'Buka aplikasi dari layar utama HP.'}</p></div>
      ${installPrompt ? '<button type="button" class="btn btn-primary btn-sm" id="install-app">Install Aplikasi</button>' : ""}
      <button type="button" class="btn btn-light btn-sm" id="dismiss-install">Tutup</button></aside>`);
    $("#dismiss-install").addEventListener("click",() => {
      setLocalRecord(key,true);
      $("#pwa-install-banner")?.remove();
    });
    $("#install-app")?.addEventListener("click",async event => {
      const prompt = installPrompt;
      if (!prompt) return;
      event.currentTarget.disabled = true;
      try { await prompt.prompt(); await prompt.userChoice; }
      catch { toast("Buka menu browser untuk menginstal aplikasi.","error"); }
      finally { installPrompt = null; showInstallBanner(); }
    });
  }

  function bindGlobalEvents() {
    window.addEventListener("popstate",restoreHistory);
    window.addEventListener("pageshow", () => {
      checkRequestedOutletReset(true);
      if (expireOutletWindow()) return;
      if (usesField()) field.resume();
      showInstallBanner();
    });
    window.addEventListener("online", () => {
      checkRequestedOutletReset(true);
      updateSyncStatus();
      if (usesField() && !expireOutletWindow()) field.resume();
      else if (session) poll();
      else {
        restoreOutlet();
        const form = $("#outlet-form");
        if (form?.kp.value) loadAvailableOutlets(form);
      }
    });
    window.addEventListener("offline", () => { updateSyncStatus(); if (usesField()) field.updateStatus(); else toast("Koneksi terputus. Periksa jaringan.", "error"); });
    document.addEventListener("visibilitychange", () => {
      checkRequestedOutletReset(true);
      if (document.hidden || expireOutletWindow()) return;
      if (usesField()) field.resume();
      else poll();
      showInstallBanner();
    });
    window.addEventListener("beforeinstallprompt",event => {
      event.preventDefault();
      installPrompt = event;
      showInstallBanner();
    });
    window.addEventListener("appinstalled", () => {
      installPrompt = null;
      setLocalRecord("campina_pwa_dismissed",true);
      showInstallBanner();
    });
  }
  function registerPwa() {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register("sw.js").catch(() => {
      console.warn("Campina POS: service worker registration failed.");
    });
  }

  bindGlobalEvents(); registerPwa();
  if (!DESK_ENTRY && CFG.apiUrl) {
    armOutletRollover();
    setInterval(checkRequestedOutletReset,45000);
  }
  view = allowedView(window.location.hash.slice(1));
  setHistory();
  if (usesField()) {
    const saved = outletWindow(session.credential);
    if (!saved) setLocalRecord(OUTLET_WINDOW_KEY,{claimId:session.credential.claimId,startedAt:Date.now()});
    if (resetOutletIfDue()) loginScreen("Sesi berakhir pukul 06.00 WIB. Menyimpan sesi lama ke arsip…");
    else {
      saveSession(session);
      render();
      field.start(session.profile);
    }
  }
  else if (session) enterDesk();
  else {
    loginScreen();
    restoreOutlet();
  }
})();
