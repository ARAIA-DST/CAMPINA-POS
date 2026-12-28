async function decodeCampinaGalleryPhoto(file) {
  if (file.type && (!file.type.startsWith("image/") || file.type === "image/svg+xml")) {
    throw new Error("Pilih file foto dari galeri.");
  }
  if (file.size > 20 * 1024 * 1024) throw new Error("Pilih foto galeri dengan ukuran maksimal 20 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    try { await img.decode(); }
    catch { throw new Error("Foto tidak terbaca. Coba pilih foto lain atau gunakan JPG, PNG, atau WebP."); }
    if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > 64_000_000) {
      throw new Error("Resolusi foto tidak didukung. Coba pilih foto yang lebih kecil.");
    }
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function createCampinaEvidencePhoto(frame, label, metadata, outletName, personName) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const date = new Intl.DateTimeFormat("id-ID", { dateStyle:"medium", timeStyle:"medium",timeZone:"Asia/Jakarta" }).format(new Date(metadata.at));
  const fromGallery = metadata.source === "gallery";
  const title = fromGallery ? label + " · Galeri" : label;
  const stamp = (fromGallery ? "Unggah " : "") + date + " WIB";
  const gpsLabel = fromGallery ? "GPS unggah " : "GPS ";
  const base = [stamp + " · " + title, outletName + " · " + personName,
    CampinaFieldRules.validLocation(metadata)
      ? gpsLabel + metadata.lat.toFixed(6) + ", " + metadata.lng.toFixed(6) : "GPS tidak terekam"];
  const documentPhoto = /struk|nota|surat jalan/i.test(label);
  const maxBytes = (documentPhoto ? 300 : 180) * 1024;
  const widths = documentPhoto ? [1280,1080,900,760,640] : [1120,960,800,640];
  const qualities = documentPhoto ? [.9,.8,.7,.58,.45] : [.82,.72,.62,.5,.4];
  for (const width of widths) {
    const scale = Math.min(1,width / Math.max(frame.width,frame.height));
    canvas.width = Math.max(1,Math.round(frame.width * scale));
    canvas.height = Math.max(1,Math.round(frame.height * scale));
    ctx.drawImage(frame,0,0,canvas.width,canvas.height);
    const font = Math.max(14,Math.round(canvas.width * 0.024));
    const line = Math.ceil(font * 1.32), padding = 7;
    ctx.font = "600 " + font + "px sans-serif";
    ctx.textBaseline = "top";
    const lines = [];
    let addressLine = "";
    for (const word of metadata.address.split(/\s+/)) {
      const next = addressLine ? addressLine + " " + word : word;
      if (addressLine && ctx.measureText(next).width > canvas.width - 2*padding) {
        lines.push(addressLine);
        if (lines.length === 2) break;
        addressLine = word;
      } else addressLine = next;
    }
    if (addressLine && lines.length < 2) lines.push(addressLine);
    const watermark = base.concat(lines);
    const top = Math.max(0,canvas.height - line * watermark.length - 2*padding);
    ctx.fillStyle = "rgba(0,0,0,.82)";
    ctx.fillRect(0,top,canvas.width,canvas.height-top);
    ctx.fillStyle = "#fff";
    watermark.forEach((text,i) => ctx.fillText(text,padding,top + padding + i*line,canvas.width - 2*padding));
    for (const quality of qualities) {
      const blob = await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",quality));
      if (blob?.size >= 100 && blob.size <= maxBytes) return blob;
    }
  }
  throw new Error("Foto gagal dikompresi. Ambil ulang dengan pencahayaan yang cukup.");
}

function createCampinaField({ api, sessionReady, redraw, project, resetSale, notify, escape, format, icon, config, showModal, hideModal }) {
  let database;
  let localLoading = false;
  let account;
  let profile;
  let clock;
  let generation = 0;
  let mode = "POS";
  let chosenStore = "";
  let currentError = "";
  let claimExpired = false;
  let retryMs = 1500;
  let retryAfter = 0;
  let syncBlocked = false;
  let sessionRejected = false;
  let optionalPhotoRepair;
  let setupRequest;
  let lastSync;
  let running = false;
  let retryRequested = false;
  let staging = false;
  let galleryUpload = null;
  let retryTimer;
  let forceRefresh = false;
  let luckyChoices = [];
  let stream;
  let addressCache = [];
  let archivePhotos = new Map();
  let recoverCheckout = "";
  const boundRoots = new WeakSet();
  const previews = new Map();
  const rules = CampinaFieldRules;
  const phases = { OPENING:"Stok awal", ACTIVE:"Shift aktif", LUCKY:"Lucky Dip", BREAK:"Istirahat",
    CHECKOUT:"Check-out", CLOSED:"Shift selesai" };
  const titles = { CHECKIN:"Selfie check-in", OPENING:"Stok awal", SALE:"Struk transaksi", SAMPLE:"Sampling Activity", LUCKY:"Bukti penyerahan gimmick",
    BREAK:"Selfie istirahat", REFILL:"Refill gimmick", CLOSING:"Stok akhir", CHECKOUT:"Selfie check-out" };
  const transient = new Set(["NETWORK","RETRY_SALE","SESSION_CHANGED"]);
  const pending = () => account?.queue.length || 0;
  const state = () => account?.state || null;
  const store = () => account?.stores.find(row => String(row.storeId) === chosenStore);
  const currentStamp = () => clock && Math.floor(clock.grant.issuedAt + performance.now() - clock.started);
  const hasClock = () => Boolean(clock && currentStamp() <= clock.grant.issuedAt + 72 * 3600000);
  const activeLocalShift = () => state() && state().phase !== "CLOSED" && !account.queue.some(event => event.type === "CHECKIN");
  const canEnterActivity = () => !sessionRejected && (sessionReady() || (activeLocalShift() && hasClock()));
  const e = escape;

  function db() {
    if (!database) database = new Promise((resolve,reject) => {
      const request = indexedDB.open("campina-field-v1", 1);
      let expired = false;
      const timeout = setTimeout(() => {
        expired = true;
        database = null;
        reject(new Error("Penyimpanan perangkat belum merespons. Coba buka ulang aplikasi."));
      },5000);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("accounts", { keyPath:"id" });
        const photos = request.result.createObjectStore("photos", { keyPath:"id" });
        photos.createIndex("owner", "owner");
      };
      request.onsuccess = () => {
        clearTimeout(timeout);
        if (expired) request.result.close();
        else resolve(request.result);
      };
      request.onerror = () => {
        clearTimeout(timeout);
        if (!expired) { database = null; reject(request.error); }
      };
    });
    return database;
  }

  async function read(table, key, byOwner = false) {
    const idb = await db();
    return new Promise((resolve,reject) => {
      const source = idb.transaction(table).objectStore(table);
      const request = byOwner ? source.index("owner").getAll(key) : source.get(key);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  }

  async function write(owner, update, photo) {
    const idb = await db();
    return new Promise((resolve,reject) => {
      const tx = idb.transaction(["accounts","photos"], "readwrite");
      const rows = tx.objectStore("accounts");
      const req = rows.get(owner);
      let result, cause;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(cause || tx.error || new Error("Penyimpanan lokal tidak dapat ditulis."));
      req.onsuccess = () => {
        try {
          result = update(req.result || { id:owner, stores:[], products:[], queue:[], drafts:{}, state:null });
          rows.put(result);
          if (photo) tx.objectStore("photos").put(photo);
        } catch (error) { cause = error; tx.abort(); }
      };
    });
  }

  function stopCamera() {
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
  }

  function clear() {
    generation++;
    clearTimeout(retryTimer);
    stopCamera();
    previews.forEach(url => URL.revokeObjectURL(url));
    previews.clear();
    profile = account = clock = null;
    localLoading = false;
    running = staging = retryRequested = false;
    galleryUpload = null;
    mode = "POS";
    chosenStore = currentError = "";
    claimExpired = false;
    recoverCheckout = "";
    retryMs = 1500;
    retryAfter = 0;
    syncBlocked = sessionRejected = false;
    optionalPhotoRepair = null;
    setupRequest = lastSync = null;
    forceRefresh = false;
    luckyChoices = [];
    addressCache = [];
    archivePhotos = new Map();
  }

  function workerClock(message) {
    const worker = navigator.serviceWorker?.controller;
    if (!worker || typeof MessageChannel !== "function") return Promise.resolve(null);
    return new Promise(resolve => {
      const channel = new MessageChannel();
      const close = value => { channel.port1.close(); resolve(value); };
      const timeout = setTimeout(() => close(null), 400);
      channel.port1.onmessage = event => { clearTimeout(timeout); close(event.data); };
      try { worker.postMessage(message,[channel.port2]); }
      catch { clearTimeout(timeout); close(null); }
    });
  }

  async function cachedProfile(owner) {
    try {
      const record = await read("accounts",owner);
      const config = record?.state?.config || record?.stores[0]?.program?.config;
      if (config) return { userId:owner, name:String(config.spgName || "SPG"), role:"SPG", outletClaim:true };
    } catch {} // Resume from the server when the local cache is unavailable.
    return null;
  }

  async function loadDraftPreviews(owner, drafts) {
    const ids = [...new Set(Object.values(drafts || {}).map(photo => photo.id))];
    const photos = await Promise.allSettled(ids.map(id => read("photos",id)));
    return photos.flatMap(result => result.status === "fulfilled" && result.value?.owner === owner && result.value.blob
      ? [result.value] : []);
  }

  function restoreLocalClock(record) {
    const anchor = record.clockAnchor;
    const last = record.queue[record.queue.length - 1];
    const wallTime = Date.now();
    const useAnchor = anchor && wallTime >= anchor.deviceAt;
    const grant = useAnchor ? anchor.grant : last?.clock;
    const estimate = useAnchor ? anchor.serverAt + wallTime - anchor.deviceAt : wallTime;
    const time = Math.max(estimate,record.state?.lastAt || 0);
    if (typeof grant?.proof === "string" && Number.isSafeInteger(grant.issuedAt) &&
        Number.isSafeInteger(time) && time >= grant.issuedAt && time <= grant.issuedAt + 72 * 3600000) {
      return { grant, started:performance.now() - (time - grant.issuedAt) };
    }
    return null;
  }

  async function start(person) {
    clear();
    profile = person;
    localLoading = true;
    const mark = generation;
    try {
      const cached = await read("accounts", person.userId);
      if (mark !== generation) return;
      const photos = await loadDraftPreviews(person.userId,cached?.drafts);
      if (mark !== generation) return;
      photos.forEach(photo => previews.set(photo.id,URL.createObjectURL(photo.blob)));
      account = cached;
      if (cached) clock = restoreLocalClock(cached);
      localLoading = false;
      addressCache = cached?.locations || [];
      chosenStore = String(account?.stores[0]?.storeId || "");
      if (account) { project(account); redraw(); }
      navigator.storage?.persist?.().catch(() => {});
      if (account) {
        const held = await workerClock({ kind:"field-clock-get", owner:person.userId });
        if (mark !== generation) return;
        if (held && (!clock || held.grant.issuedAt >= clock.grant.issuedAt)) {
          clock = { grant:held.grant, started:performance.now()-held.elapsed };
        }
      }
      if (navigator.onLine) {
        forceRefresh = true;
        schedule();
      } else if (!account) currentError = "Login awal dan data penugasan memerlukan koneksi.";
      else if (!clock) currentError = "Aktivitas lokal tersedia. Sinkronkan waktu server sebelum mengambil foto baru.";
      updateStatus();
    } catch (error) {
      if (mark !== generation) return;
      localLoading = false;
      currentError = error.message;
      redraw();
      schedule(retryMs);
    }
  }

  function refresh() {
    if (!setupRequest) {
      const task = loadSetup().finally(() => { if (setupRequest === task) setupRequest = null; });
      setupRequest = task;
    }
    return setupRequest;
  }

  async function loadSetup() {
    const mark = generation;
    const owner = profile.userId;
    const startTime = performance.now();
    const localBefore = account?.state;
    const pendingIds = account?.queue.slice(0,128).map(event => event.id) || [];
    const fresh = await api("fieldSetup",{ pendingIds });
    if (mark !== generation) return;
    const confirmed = new Map((fresh.confirmed || []).map(event => [event.id,event]));
    clock = { grant:fresh.clock, started:startTime + (performance.now() - startTime) / 2 };
    workerClock({ kind:"field-clock-set", owner, grant:clock.grant, elapsed:performance.now()-clock.started });
    const clockAnchor = { grant:clock.grant, serverAt:currentStamp(), deviceAt:Date.now() };
    const updated = await write(owner, record => {
      // Retire only explicitly acknowledged events, never infer success from sequence alone.
      if (confirmed.size) record = { ...record, queue:record.queue.filter(event => {
        const receipt = confirmed.get(event.id);
        return !receipt || receipt.shiftId !== event.shiftId || receipt.seq !== event.seq || receipt.type !== event.type;
      }) };
      const queued = record.queue[0];
      if (profile.outletClaim && !fresh.state && record.queue.length === 1 && queued.type === "CHECKIN") {
        const storeId = queued.payload.program.config.storeId;
        const offset = fresh.stores.find(store => String(store.storeId) === String(storeId))?.program?.config.poolOffset;
        if (Number.isSafeInteger(offset) && offset !== queued.payload.poolOffset) {
          // Only the initial event can be pending before the outlet is confirmed.
          const event = { ...queued, payload:{ ...queued.payload, poolOffset:offset } };
          record = { ...record, queue:[event],
            state:rules.initialize(event,{ ...queued.payload.program.config, poolOffset:offset }) };
        }
      }
      const advanced = record.state?.shiftId !== localBefore?.shiftId || record.state?.seq !== localBefore?.seq;
      return { ...record, clockAnchor, legacyShift:fresh.legacyShift, products:fresh.products,
        batchedEvidence:fresh.batchedEvidence === true, manualLucky:fresh.manualLucky === true,
        sugarconeInDraw:fresh.sugarconeInDraw === true,
        stores:record.queue.length || advanced ? record.stores : fresh.stores,
        state:record.queue.length || advanced ? record.state : fresh.state };
    });
    if (mark !== generation) return;
    const needsRedraw = !account || (account.queue[0]?.type === "CHECKIN" && updated.queue[0]?.type !== "CHECKIN") ||
      account.state?.shiftId !== updated.state?.shiftId ||
      account.state?.seq !== updated.state?.seq || account.manualLucky !== updated.manualLucky ||
      account.sugarconeInDraw !== updated.sugarconeInDraw || account.legacyShift !== updated.legacyShift ||
      (!updated.state && JSON.stringify(account.stores) !== JSON.stringify(updated.stores));
    account = updated;
    if (!account.stores.some(row => String(row.storeId) === chosenStore)) chosenStore = String(account.stores[0]?.storeId || "");
    currentError = "";
    sessionRejected = false;
    if (!account.queue.some(event => event.id === optionalPhotoRepair?.id)) optionalPhotoRepair = null;
    lastSync = new Date();
    project(account);
    return needsRedraw;
  }

  function schedule(delay = 0) {
    clearTimeout(retryTimer);
    if (profile && !localLoading && navigator.onLine && !syncBlocked) {
      retryTimer = setTimeout(drain, Math.max(delay, retryAfter - performance.now()));
    }
  }

  function readDataUrl(blob) {
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  function updateStatus() {
    const pill = document.getElementById("sync-label");
    if (pill) {
      const ready = navigator.onLine && sessionReady() && Boolean(clock) && !pending() && !currentError && !running;
      pill.textContent = ready ? "SYNC AKTIF" : !navigator.onLine ? "OFFLINE" :
        running ? "MENYINKRONKAN" : currentError ? "SYNC TERTUNDA" : "MENUNGGU SYNC";
      pill.parentElement.dataset.sync = ready ? "ready" : navigator.onLine ? "waiting" : "offline";
    }
    const timestamp = document.getElementById("last-sync");
    if (timestamp && lastSync) timestamp.textContent = lastSync.toLocaleTimeString("id-ID", {hour:"2-digit",minute:"2-digit"});
    const target = document.getElementById("field-queue-status");
    const queue = pending() ? pending() + " aktivitas menunggu sinkronisasi" : "";
    const head = account?.queue[0];
    let status = currentError;
    if (running) {
      status = retryRequested ? "Percobaan ulang dijadwalkan setelah permintaan ini selesai."
        : head ? "Memeriksa sinkronisasi " + (titles[head.type] || head.type) + "…" : "Menghubungkan ke server…";
    } else if (!status && !sessionReady()) status = "Sesi lokal tersedia. Menunggu konfirmasi server.";
    const localInput = queue && activeLocalShift() && canEnterActivity() ? "Input baru bisa disimpan di perangkat." : "";
    if (target) target.textContent = [status,queue,localInput].filter(Boolean).join(" · ") ||
      (!account ? "Memuat penugasan…" : !clock ? "Menunggu waktu server…" : "Semua aktivitas tersinkron");
    const login = document.getElementById("field-login");
    if (login) {
      login.hidden = !claimExpired && !currentError.includes("login kembali");
      login.textContent = claimExpired ? "Pilih outlet kembali" : "Login kembali";
    }
    const repair = document.getElementById("field-optional-photo");
    if (repair) {
      repair.hidden = running || !optionalPhotoRepair || optionalPhotoRepair.id !== head?.id;
      if (!repair.hidden) repair.textContent = "Sinkronkan tanpa foto opsional";
    }
    const retake = document.getElementById("field-checkout-retake");
    if (retake) retake.hidden = !recoverCheckout;
    const retakeGallery = document.getElementById("field-checkout-gallery");
    if (retakeGallery) retakeGallery.hidden = !recoverCheckout;
    const report = document.getElementById("field-report-whatsapp");
    if (report) report.hidden = Boolean(pending());
    const pendingReport = document.getElementById("field-report-pending");
    if (pendingReport) pendingReport.hidden = !pending();
    const finish = document.getElementById("field-finish");
    if (finish) finish.disabled = Boolean(pending());
    const retry = document.getElementById("field-retry");
    if (retry) {
      retry.hidden = claimExpired || (!pending() && !currentError && sessionReady() &&
        Boolean(clock) && !(state()?.phase === "LUCKY" && !account?.manualLucky));
      retry.disabled = localLoading || retryRequested;
    }
  }

  async function removeOptionalPhoto() {
    if (running || staging || !optionalPhotoRepair) return;
    const repair = optionalPhotoRepair;
    const mark = generation;
    staging = true;
    try {
      const updated = await write(profile.userId, record => {
        const head = record.queue[0];
        if (head?.id !== repair.id || !head.photos?.[repair.slot]) throw new Error("Antrean telah berubah. Coba sinkronkan kembali.");
        const photos = { ...head.photos };
        delete photos[repair.slot];
        // Keep the activity ID, sequence, payload and local archive.
        return { ...record, queue:[{ ...head,photos }, ...record.queue.slice(1)] };
      });
      if (mark !== generation) return;
      account = updated;
      optionalPhotoRepair = null;
      syncBlocked = false;
      currentError = "";
      retryAfter = 0;
      forceRefresh = true;
      notify("Foto opsional dilepas dari pengiriman. Data aktivitas tetap di antrean.","success");
    } catch (error) {
      if (mark === generation) notify(error.message,"error");
    } finally {
      if (mark === generation) {
        staging = false;
        updateStatus();
        schedule();
      }
    }
  }

  async function drain() {
    if (running || syncBlocked || !profile || !navigator.onLine) return;
    if (staging) { schedule(250); return; }
    const owner = profile.userId, mark = generation;
    running = true;
    updateStatus();
    let event, sentBatch = false;
    try {
      if (forceRefresh || !hasClock()) {
        try {
          const changed = await refresh();
          if (mark !== generation) return;
          forceRefresh = false;
          if (changed && !modalCameraOpen() && !staging) redraw();
          else updateStatus();
        } catch (error) {
          // Saved requests already have their original clock and can be retried
          // while the catalog or shift refresh is temporarily unavailable.
          if (mark !== generation || !pending() || !sessionReady() || !transient.has(error.code)) throw error;
        }
      }
      // Keep commits sequential for the shift and upload a single activity's evidence together.
      for (let count = 0; pending() && count < 4 && !staging && !retryRequested && navigator.onLine; count++) {
        event = account.queue[0];
        const manual = event.payload.luckyOutcomes !== undefined;
        const entries = Object.entries(event.photos || {});
        const batch = account.batchedEvidence && (manual || entries.length);
        if (manual && !batch) throw new Error("Update backend diperlukan untuk menyinkronkan hasil Lucky Dip.");
        const photos = await Promise.all(entries.map(async ([slot, metadata]) => {
          const photo = await read("photos", metadata.id);
          // The previous attempt may already have saved the evidence on the server.
          const upload = photo?.owner === owner && photo.blob && !photo.uploadedFor?.includes(event.id);
          return [slot,photo,upload ? await readDataUrl(photo.blob) : ""];
        }));
        if (mark !== generation) return;
        const { splitEvidence, ...operation } = event;
        const commitWithPhotos = event.type === "LUCKY" && event.payload.sugarconeInDraw === true
          ? "fieldCommitLuckyDraw" : "fieldCommitWithPhotos";
        let result;
        if (batch && !splitEvidence) {
          const photoUploads = Object.fromEntries(photos.filter(([, ,url]) => url).map(([slot, ,url]) => [slot,url]));
          sentBatch = Object.keys(photoUploads).length > 0;
          result = await api(commitWithPhotos,{ ...operation, photoUploads });
        } else {
          for (const [slot,photo,url] of photos) {
            if (!url) continue;
            await api("fieldPhoto",{ id:event.id, slot, photo:url });
            if (mark !== generation) return;
            photo.uploadedFor = [...(photo.uploadedFor || []),event.id];
            await write(owner, record => record, photo);
            if (mark !== generation) return;
          }
          result = batch
            ? await api(commitWithPhotos,{ ...operation, photoUploads:{} })
            : await api("fieldCommit",operation);
        }
        if (mark !== generation) return;
        if (result.id !== event.id) throw new Error("Konfirmasi backend tidak sesuai dengan antrean lokal.");
        const updated = await write(owner, record => ({
          ...record, queue:record.queue.filter(item => item.id !== event.id)
        }));
        if (mark !== generation) return;
        account = updated;
        if (event.type === "CHECKOUT") recoverCheckout = "";
        optionalPhotoRepair = null;
        sentBatch = false;
        currentError = "";
        retryAfter = 0;
        retryMs = 1500;
        lastSync = new Date();
        if (event.type === "CHECKIN" && profile.outletClaim) redraw();
        else updateStatus();
        event = null;
      }
      if (pending() && !staging && mark === generation) schedule(250);
    } catch (error) {
      if (mark !== generation) return;
      const splitBatch = sentBatch && error.code === "NETWORK";
      if (event && (splitBatch || error.code === "FIELD_EVIDENCE_MISSING")) {
        try {
          const ref = event.photos?.[error.photoSlot];
          const saved = ref && await read("photos",ref.id);
          if (mark !== generation) return;
          const missingUpload = saved?.owner === owner && saved.blob && saved.uploadedFor?.includes(event.id);
          if (splitBatch || missingUpload) {
            const updated = await write(owner, record => ({ ...record, queue:record.queue.map(item =>
              item.id === event.id ? { ...item, splitEvidence:true } : item)
            }),missingUpload ? { ...saved, uploadedFor:saved.uploadedFor.filter(id => id !== event.id) } : null);
            if (mark !== generation) return;
            account = updated;
            if (missingUpload) error.code = "RETRY_SALE";
          }
        } catch (storageError) {
          if (mark !== generation) return;
          error = storageError;
        }
      }
      if (transient.has(error.code)) {
        currentError = (error.code === "RETRY_SALE" ? error.message + " " : "Server belum merespons. ") +
          "Antrean tersimpan dan akan dicoba lagi.";
        retryAfter = performance.now() + retryMs + Math.round(Math.random() * retryMs * 0.3);
        retryMs = Math.min(retryMs * 2, 120000);
        schedule();
      } else {
        syncBlocked = true;
        if (error.code === "OUTLET_EXPIRED") {
          claimExpired = true;
          currentError = error.message;
        } else if (error.code === "OUTLET_RESUME_BUSY") {
          forceRefresh = true;
          currentError = error.message;
        } else if (error.code === "SESSION_EXPIRED") {
          sessionRejected = true;
          currentError = "Sinkronisasi tertunda. Silakan login kembali saat online.";
        } else {
          if (event && error.photoOptional && event.photos?.[error.photoSlot] &&
              (error.code === "FIELD_EVIDENCE_MISSING" || error.code === "FIELD_PHOTO_LOCATION")) {
            optionalPhotoRepair = { id:event.id, slot:error.photoSlot };
          }
          if (event?.type === "CHECKOUT" && error.code === "FIELD_PHOTO_LOCATION") {
            recoverCheckout = event.id;
          }
          const reference = event ? " · Ref " + event.id.slice(0,8) : "";
          currentError = (event ? (titles[event.type] || event.type) + " tertahan. " : "Sinkronisasi tertahan. ") + error.message + reference;
        }
      }
    } finally {
      if (mark === generation) {
        running = false;
        if (retryRequested) {
          retryRequested = false;
          syncBlocked = false;
          forceRefresh = true;
          retryAfter = 0;
          schedule();
        }
        updateStatus();
      }
    }
  }

  function draftKey(type, slot) {
    return (type === "CHECKIN" ? "store/" + chosenStore : state()?.shiftId || "") + "/" + type + "/" + slot;
  }

  function galleryPicker(type, slot, label, repair = false) {
    return `<button type="button" class="btn btn-light btn-sm" data-field-pick-gallery
      ${repair ? 'id="field-checkout-gallery" hidden' : ""} aria-label="Unggah dari galeri · ${e(label)}">Unggah dari galeri</button>
      <span hidden><input type="file" accept="image/*" data-field-gallery="${e(type)}" data-field-slot="${e(slot)}"${repair ? " data-field-gallery-repair" : ""}></span>`;
  }

  function photoField(type, slot, label) {
    const ref = account?.drafts[draftKey(type, slot)];
    const preview = ref && previews.get(ref.id);
    const required = rules.requiredSlots(type,state()).includes(slot);
    return `<div class="photo-box field-photo">
      ${preview ? `<img src="${preview}" alt="${e(label)}">` : ""}
      <b>${e(label)}</b><small>${ref ? (ref.source === "gallery" ? "Foto galeri tersimpan di perangkat" : "Foto tersimpan di perangkat") : required ? "Foto wajib" : "Foto opsional"}</small>
      <button type="button" class="btn btn-light btn-sm" data-field-camera="${type}" data-field-slot="${e(slot)}">${ref ? "Ambil ulang" : "Buka kamera"}</button>
      ${galleryPicker(type,slot,label)}
    </div>`;
  }

  function showPhotoDraft(type, slot, key, photo, updated) {
    const oldId = account?.drafts[key]?.id;
    if (previews.has(oldId)) { URL.revokeObjectURL(previews.get(oldId)); previews.delete(oldId); }
    account = updated;
    previews.set(photo.id, URL.createObjectURL(photo.blob));
    const openCamera = document.querySelector(`[data-field-camera="${type}"][data-field-slot="${slot}"]`);
    const box = openCamera?.closest(".field-photo");
    if (box) box.outerHTML = photoField(type,slot,box.querySelector("b").textContent);
  }

  async function selectGalleryPhoto(input) {
    const file = input.files?.[0];
    input.value = "";
    const { fieldGallery:type, fieldSlot:slot } = input.dataset;
    const shift = state();
    const selectedStore = chosenStore;
    const outlet = type === "CHECKIN" ? store()?.program?.config : shift?.config;
    const repair = input.hasAttribute("data-field-gallery-repair");
    const retryId = repair ? recoverCheckout : "";
    if (!file || !outlet || (repair && !retryId) || !rules.photoSlots(type,shift).includes(slot)) return;
    if (!canEnterActivity()) return notify("Hubungkan sesi untuk mulai mengambil foto.","error");
    if (galleryUpload || staging) return notify("Tunggu foto atau aktivitas yang sedang diproses.","error");
    const key = draftKey(type,slot);
    const priorId = account.drafts[key]?.id;
    const owner = profile.userId;
    const mark = generation;
    const upload = galleryUpload = {};
    const box = input.closest(".field-photo, .field-strip");
    const label = repair ? "Selfie check-out" : box.querySelector("b").textContent;
    const button = box.querySelector("[data-field-pick-gallery]");
    button.disabled = true;
    button.textContent = "Memproses foto…";
    try {
      const frame = await decodeCampinaGalleryPhoto(file);
      if (mark !== generation) return;
      if (!hasClock()) {
        if (!navigator.onLine) throw new Error("Sambungkan perangkat untuk sinkronisasi waktu sebelum mengunggah foto.");
        await refresh();
      }
      if (mark !== generation) return;
      const geo = await automaticGps().catch(error => {
        if (type !== "CLOSING") throw error;
        return { lat:null, lng:null, accuracy:null };
      });
      if (mark !== generation) return;
      const metadata = { ...geo, at:currentStamp(), clock:clock.grant, address:outlet.address || "", source:"gallery" };
      const blob = await createCampinaEvidencePhoto(frame,label,metadata,outlet.storeName,profile.name);
      if (mark !== generation) return;
      const photo = { id:crypto.randomUUID(), owner, type, label, metadata, blob };
      const updated = await write(owner, record => {
        if (retryId) return replaceCheckout(record,retryId,photo);
        if (record.state?.shiftId !== shift?.shiftId || record.state?.seq !== shift?.seq ||
            (type === "CHECKIN" && chosenStore !== selectedStore) ||
            record.drafts[key]?.id !== priorId) throw new Error("Aktivitas atau foto sudah berubah. Pilih foto kembali.");
        return { ...record, drafts:{ ...record.drafts,[key]:{ id:photo.id,...metadata } } };
      },photo);
      if (mark !== generation) return;
      if (retryId) resumeCheckoutWithPhoto(updated);
      else showPhotoDraft(type,slot,key,photo,updated);
      notify("Foto galeri tersimpan di perangkat.","success");
    } catch (error) {
      if (mark === generation) notify(error.message,"error");
    } finally {
      if (galleryUpload === upload) galleryUpload = null;
      if (button.isConnected) {
        button.textContent = "Unggah dari galeri";
        button.disabled = false;
      }
    }
  }

  function modalCameraOpen() {
    return Boolean(document.getElementById("field-video"));
  }

  function outletAddress() {
    return (state()?.config.address || store()?.address || state()?.config.storeName || store()?.storeName || "").slice(0,130);
  }

  function addressText(geo) {
    const fallback = outletAddress();
    const nearby = addressCache.find(point => {
      const x = (point.lat-geo.lat)*111320, y = (point.lng-geo.lng)*111320*Math.cos(geo.lat*Math.PI/180);
      return x*x+y*y <= 10000;
    });
    if (nearby) return Promise.resolve(nearby.address);
    if (!navigator.onLine || config.reverseGeocode === false) return Promise.resolve(fallback);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1850);
    const url = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
    url.search = new URLSearchParams({ latitude:geo.lat, longitude:geo.lng, localityLanguage:"id" });
    return Promise.race([
      fetch(url, { signal:controller.signal, cache:"no-store", credentials:"omit", referrerPolicy:"no-referrer" }).then(async response => {
        if (!response.ok) return fallback;
        const result = await response.json();
        const road = result.street || result.road;
        const city = result.city || result.principalSubdivision;
        const address = [...new Set([road,result.locality,city].filter(Boolean))].join(", ").slice(0,130);
        return road && address ? address : fallback || address;
      }).catch(() => fallback),
      new Promise(resolve => setTimeout(() => resolve(fallback), 1900))
    ]).then(address => {
      addressCache = [...addressCache.slice(-11),{ ...geo, address }];
      return address;
    }).finally(() => { clearTimeout(timer); controller.abort(); });
  }

  function automaticGps() {
    return new Promise((resolve,reject) => {
      if (!navigator.geolocation) return reject(new Error("GPS perangkat tidak tersedia."));
      navigator.geolocation.getCurrentPosition(
        pos => {
          const geo = { lat:pos.coords.latitude, lng:pos.coords.longitude, accuracy:pos.coords.accuracy };
          if (rules.validLocation(geo)) resolve(geo);
          else reject(new Error("GPS belum memberikan koordinat dan akurasi yang valid. Coba ambil lokasi kembali."));
        },
        () => reject(new Error("GPS belum terbaca. Aktifkan izin lokasi lalu coba lagi.")),
        { enableHighAccuracy:true, timeout:15000, maximumAge:10000 }
      );
    });
  }

  function download(photo) {
    const url = URL.createObjectURL(photo.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Campina-" + photo.type + "-" + photo.id + ".jpg";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function sharePhoto(photo) {
    const file = new File([photo.blob], "Campina-" + photo.type + "-" + photo.id + ".jpg", { type:"image/jpeg" });
    if (navigator.canShare?.({ files:[file] })) {
      try { await navigator.share({ files:[file] }); } catch (error) { if (error.name !== "AbortError") notify(error.message,"error"); }
    } else download(photo);
  }

  function replaceCheckout(record, previousId, photo) {
    const prior = record.queue[0];
    if (record.queue.length !== 1 || prior?.id !== previousId || prior.type !== "CHECKOUT" ||
        record.state?.phase !== "CLOSED" || record.state.shiftId !== prior.shiftId) {
      throw new Error("Antrean check-out sudah berubah. Sinkronkan atau buka ulang sesi.");
    }
    const at = Math.max(photo.metadata.at,prior.at);
    return { ...record, locations:addressCache, state:{ ...record.state, lastAt:at, endedAt:at },
      queue:[{ ...prior, id:crypto.randomUUID(), at, clock:photo.metadata.clock,
        photos:{ selfie:{ id:photo.id,...photo.metadata } } }] };
  }

  function resumeCheckoutWithPhoto(updated) {
    account = updated;
    recoverCheckout = currentError = "";
    syncBlocked = false;
    project(account);
    redraw();
    schedule();
  }

  async function camera(type, slot, retryId = "") {
    if (galleryUpload) return notify("Tunggu foto galeri selesai diproses.","error");
    if (!canEnterActivity()) return notify("Hubungkan sesi untuk mulai mengambil foto.","error");
    const mark = generation;
    if (!hasClock()) {
      if (navigator.onLine) {
        try { await refresh(); } catch (error) { notify(error.message,"error"); return; }
        if (mark !== generation || !clock) return;
        updateStatus();
      } else { notify("Sambungkan perangkat untuk sinkronisasi waktu sebelum memotret.","error"); return; }
    }
    if (!navigator.mediaDevices?.getUserMedia) { notify("Kamera internal memerlukan browser dan koneksi HTTPS yang mendukung.","error"); return; }
    const key = draftKey(type, slot);
    const label = slot === "activity" ? (type === "SALE" ? "Selling Activity" : "Sampling Activity") :
      titles[type] + (slot === "selfie" || slot === "receipt" || slot === "gift" ? "" : " · " + slot);
    const optionalLocation = type === "CLOSING";
    let optionalFix;
    const locating = automaticGps().then(geo => {
      const fix = { geo, captured:performance.now() };
      optionalFix = fix;
      return fix;
    },error => ({ error }));
    stopCamera();
    showModal(`<h2>${e(label)}</h2><video id="field-video" autoplay muted playsinline></video><p id="field-camera-status" role="status">Menyiapkan kamera dan GPS…</p>
      <div class="modal-actions"><button type="button" class="btn btn-light" data-modal-close>Batal</button><button type="button" class="btn btn-primary" id="field-shutter" disabled>Ambil foto</button></div>`);
    const video = document.getElementById("field-video"), shutter = document.getElementById("field-shutter");
    const status = document.getElementById("field-camera-status");
    const facingMode = ["CHECKIN","CHECKOUT","BREAK"].includes(type) ? "user" : "environment";
    try {
      const opened = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:{ ideal:facingMode },width:{ideal:1600} },audio:false });
      if (mark !== generation || !video.isConnected) { opened.getTracks().forEach(track => track.stop()); return; }
      stream = opened;
      video.srcObject = opened;
      await video.play();
      const fix = optionalLocation ? null : await locating;
      if (!video.isConnected) return;
      if (fix?.error) throw fix.error;
      const initialAddress = fix ? addressText(fix.geo) : null;
      status.textContent = optionalLocation ? "Kamera siap. GPS dicatat jika tersedia." : "GPS otomatis terekam. Kamera siap.";
      shutter.disabled = false;
      shutter.addEventListener("click", async () => {
        if (shutter.disabled) return;
        shutter.disabled = true;
        try {
          const at = currentStamp(), grant = clock.grant;
          status.textContent = "Menyimpan foto…";
          const frame = document.createElement("canvas");
          const scale = Math.min(1,1280 / Math.max(video.videoWidth,video.videoHeight));
          frame.width = Math.round(video.videoWidth*scale);
          frame.height = Math.round(video.videoHeight*scale);
          if (!frame.width || !frame.height) throw new Error("Video kamera belum siap.");
          frame.getContext("2d").drawImage(video,0,0,frame.width,frame.height);
          const availableFix = fix || optionalFix;
          const recent = availableFix && performance.now() - availableFix.captured <= 12000;
          const freshGps = recent ? availableFix.geo : optionalLocation ? null : await automaticGps();
          const detail = type === "CHECKIN" ? store()?.program?.config : state()?.config;
          const resolvedAddress = freshGps && !optionalLocation ? await Promise.race([
            freshGps === fix?.geo ? initialAddress : addressText(freshGps),
            new Promise(resolve => setTimeout(() => resolve(outletAddress()),350))
          ]) : outletAddress();
          const metadata = { ...(freshGps || {lat:null,lng:null,accuracy:null}), at, clock:grant, address:resolvedAddress };
          if (mark !== generation || !video.isConnected) return;
          const blob = await createCampinaEvidencePhoto(frame,label,metadata,detail?.storeName || "",profile.name);
          if (mark !== generation || !video.isConnected) return;
          const photo = { id:crypto.randomUUID(), owner:profile.userId, type, label, metadata, blob };
          const updated = await write(profile.userId, record => retryId ? replaceCheckout(record,retryId,photo) : ({
            ...record, locations:addressCache, drafts:{...record.drafts,[key]:{ id:photo.id,...metadata }}
          }), photo);
          if (mark !== generation) return;
          if (retryId) {
            hideModal();
            resumeCheckoutWithPhoto(updated);
            return;
          }
          if (/Android/i.test(navigator.userAgent)) download(photo);
          hideModal();
          showPhotoDraft(type,slot,key,photo,updated);
        } catch (error) {
          status.textContent = error.message;
          shutter.disabled = false;
        }
      });
    } catch (error) {
      status.textContent = error.message || "Kamera tidak dapat dibuka.";
      stopCamera();
    }
  }

  function sellingProducts() {
    const draft = state();
    return (account?.products || []).map(p => ({ ...p, price:draft?.config.catalog[p.sku]?.price || 0 }));
  }

  async function commit(type, payload = {}) {
    if (staging || !profile || !account) return;
    if (galleryUpload) return notify("Tunggu foto galeri selesai diproses sebelum menyimpan aktivitas.","error");
    if (!canEnterActivity()) return notify("Hubungkan sesi untuk mulai menyimpan aktivitas.","error");
    if (profile.outletClaim && type === "CHECKIN" && !navigator.onLine) {
      notify("Sambungkan internet untuk mengonfirmasi outlet dan check-in.","error");
      return;
    }
    if (type === "SALE" && state()?.config.workflowVersion) {
      if (!payload.receiptNumber || !payload.receiptTime || !payload.note?.trim()) {
        notify("Lengkapi nomor nota, jam pembelian, dan catatan.","error");
        return;
      }
      if (payload.receiptNumber.length > 80 || /[\u0000-\u001f\u007f]/.test(payload.receiptNumber) ||
          !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(payload.receiptTime) || payload.note.length > 500) {
        notify("Periksa nomor nota, jam pembelian (HH:mm), dan catatan (maks. 500 karakter).","error");
        return;
      }
    }
    if (!hasClock()) {
      notify("Sinkronkan waktu server untuk menyimpan aktivitas.","error");
      schedule(0);
      return;
    }
    staging = true;
    const initial = state(), mark = generation, owner = profile.userId;
    try {
      const id = crypto.randomUUID();
      const photos = {};
      const required = rules.requiredSlots(type,initial);
      const keys = [];
      for (const slot of rules.photoSlots(type,initial)) {
        const key = draftKey(type,slot);
        const ref = account.drafts[key];
        if (!ref && required.includes(slot)) {
          const label = document.querySelector(`[data-field-camera="${type}"][data-field-slot="${slot}"]`)?.closest(".field-photo")?.querySelector("b")?.textContent;
          throw new Error("Lengkapi " + (label || "foto " + slot) + ".");
        }
        if (ref) {
          if (type !== "CLOSING" && !rules.validLocation(ref)) {
            const label = document.querySelector(`[data-field-camera="${type}"][data-field-slot="${slot}"]`)?.closest(".field-photo")?.querySelector("b")?.textContent;
            throw new Error("Ambil ulang " + (label || "foto " + slot) + " dengan GPS yang valid.");
          }
          photos[slot] = ref;
          keys.push(key);
        }
      }
      if (type === "OPENING" && initial?.config.workflowVersion) payload.prices ||= {};
      if (type === "CHECKIN") {
        const info = store();
        if (!info?.program) throw new Error("Konfigurasi target, Team Leader, dan SKU outlet belum lengkap.");
        const outlet = info.program.config;
        payload = { program:info.program,poolOffset:info.poolOffset ?? outlet.poolOffset };
      }
      const event = {
        id, type, shiftId:type === "CHECKIN" ? id : initial.shiftId,
        seq:type === "CHECKIN" ? 0 : initial.seq+1,
        at:Math.max(currentStamp(),initial?.lastAt || 0), clock:clock.grant, payload, photos
      };
      const next = type === "CHECKIN"
        ? rules.initialize(event,{...payload.program.config,poolOffset:payload.poolOffset}) : rules.apply(initial,event);
      const updated = await write(owner, record => {
        if (record.state?.shiftId !== initial?.shiftId || record.state?.seq !== initial?.seq) throw new Error("Shift diperbarui di tab lain. Buka kembali sesi pada tab aktif.");
        const drafts = { ...record.drafts };
        keys.forEach(key => { delete drafts[key]; });
        const stores = type === "CHECKOUT" ? record.stores.map(row => String(row.storeId) === next.config.storeId
          ? { ...row, poolOffset:next.cursor } : row) : record.stores;
        return { ...record, drafts, stores, state:next, queue:[...record.queue,event] };
      });
      if (mark !== generation) return;
      account = updated;
      Object.values(photos).forEach(photo => {
        if (previews.has(photo.id)) { URL.revokeObjectURL(previews.get(photo.id)); previews.delete(photo.id); }
      });
      if (type === "SALE") { luckyChoices = []; resetSale(); }
      if (type === "LUCKY") luckyChoices = [];
      if (type === "CHECKIN" || type === "LUCKY" || type === "RESUME" || type === "REFILL") mode = "POS";
      project(account);
      redraw();
      notify("Aktivitas tersimpan di perangkat.","success");
    } catch (error) {
      notify(error.message,"error");
    } finally {
      if (mark === generation) { staging = false; schedule(0); }
    }
  }

  function section(title, body) {
    return `<section class="card bento-card field-module"><h2>${e(title)}</h2>${body}</section>`;
  }
  function button(label, attributes, style = "btn-light") {
    return `<button type="button" class="btn ${style}" ${attributes}>${e(label)}</button>`;
  }
  function strip() {
    return `<div class="offline-banner field-strip"><span id="field-queue-status"></span>
      ${button("Coba sinkronkan",'id="field-retry" data-field-retry hidden')}
      ${button("Sinkronkan tanpa foto opsional",'id="field-optional-photo" data-field-optional-photo hidden')}
      ${button("Login kembali",'id="field-login" data-action="field-login" hidden')}
      ${button("Ambil ulang selfie check-out",'id="field-checkout-retake" data-field-retake-checkout hidden')}
      ${galleryPicker("CHECKOUT","selfie","Selfie check-out",true)}</div>`;
  }
  function form(type, body, label) {
    return `<form data-field-form="${type}">${body}<button class="btn btn-primary" type="submit">${e(label)}</button></form>`;
  }

  function giftIcon(key) {
    if (!Object.prototype.hasOwnProperty.call(rules.gifts,key)) return "";
    return `<img class="field-gift-icon" src="assets/gimmicks/${key}.webp" width="40" height="40" alt="" decoding="async">`;
  }

  function groupInputs(group, values, labels, showGiftIcons = group === "gimmick", hiddenKeys = new Set()) {
    return `<div class="field-count-grid">${Object.entries(values).map(([key,value]) =>
      `<label class="field" ${hiddenKeys.has(key) ? "hidden" : ""}> <span class="field-stock-label">${showGiftIcons ? giftIcon(key) : ""}${e(labels[key] || key)}</span>
        <input type="number" min="0" max="${["closing","cups"].includes(group) ? Number(value) : 1000000}" step="1"
          name="${e(group + "/" + key)}" value="${group === "closing" ? value : 0}" required inputmode="numeric">
      </label>`).join("")}</div>`;
  }

  function openingProducts(catalog, eligible) {
    const renderRow = ([sku,item]) => `<div class="field-price-row" data-price-row>
      <strong>${e(item.name)}</strong>
      <label class="field"><span>Stok awal</span>
        <input type="number" name="selling/${e(sku)}" value="0" min="0" max="1000000" step="1" required inputmode="numeric" data-opening-qty>
      </label>
      <label class="field" data-opening-price-label hidden><span>Harga jual per unit (Rp)</span>
        <input type="number" name="prices/${e(sku)}" min="1" max="1000000000" step="1" inputmode="numeric" disabled data-opening-price>
      </label></div>`;
    const entries = Object.entries(catalog);
    const focus = entries.filter(([sku]) => eligible.includes(sku)).map(renderRow).join("");
    const other = entries.filter(([sku]) => !eligible.includes(sku)).map(renderRow).join("");
    return `<p class="subhead">Biarkan 0 untuk produk yang tidak tersedia. Isi harga jual pada setiap produk yang memiliki stok.</p>
      <div class="field-prices">${focus}</div>${other ? `<details class="field-more-products"><summary>Produk selling lainnya</summary><div class="field-prices">${other}</div></details>` : ""}`;
  }

  function stockView(type) {
    const current = state();
    const close = type === "CLOSING";
    const productNames = Object.fromEntries(Object.entries(current.config.catalog).map(([sku,item]) => [sku,item.name]));
    const groups = [
      ["selling","Selling", close ? current.stock.selling : Object.fromEntries(Object.keys(productNames).map(sku => [sku,0])),productNames],
      ["sampling",close ? "Sampling · cup ekuivalen" : "Sampling · pack", close ? current.stock.sampling : Object.fromEntries(Object.keys(rules.samples).map(key=>[key,0])),rules.samples],
      ["gimmick","Gimmick", close ? current.stock.gimmick : Object.fromEntries(Object.keys(rules.gifts).map(key=>[key,0])),rules.gifts]
    ];
    const unused = new Set(Object.entries(current.config.catalog).filter(([,item])=>!item.price).map(([sku])=>sku));
    const content = groups.map(([key,label,values,labels]) => `<fieldset><legend>${e(label)}</legend>
      ${!close && key === "selling" && current.config.workflowVersion
        ? openingProducts(current.config.catalog,current.config.eligible)
        : groupInputs(close ? "closing" : "opening", values, labels, key === "gimmick", close && key === "selling" && current.config.workflowVersion ? unused : new Set()).replaceAll(close ? 'name="closing/' : 'name="opening/', 'name="' + key + '/')}
      ${photoField(type,key,"Foto fisik " + key)}</fieldset>`).join("");
    const notes = close ? `<label class="field">Promo Kompetitor<textarea name="promo" maxlength="1000" required placeholder="Isi Tidak ada jika nihil"></textarea></label>
      <label class="field">Issue<textarea name="issue" maxlength="1000" required placeholder="Isi Tidak ada jika nihil"></textarea></label>` : "";
    return section(titles[type],form(type,content+notes,close ? "Simpan stok akhir" : "Simpan stok awal"));
  }

  function checkinView() {
    if (!account) return section("Menyiapkan penugasan", "<p>Hubungkan aplikasi untuk mengambil akun, waktu server, dan konfigurasi outlet.</p>");
    if (account.legacyShift) return section("Shift versi sebelumnya", "<p>Shift lama harus diselesaikan sebelum memulai alur operasional baru.</p>");
    const options = account.stores.map(row => `<option value="${e(row.storeId)}" ${String(row.storeId) === chosenStore ? "selected" : ""}>${e(row.storeName)}</option>`).join("");
    const selected = store()?.program?.config;
    const outlet = profile?.outletClaim ? `<p><strong>${e(selected?.storeName || store()?.storeName || "")}</strong> · ${e(selected?.kp || "")}</p><p>${e(profile.name)}</p>`
      : `<label class="field">Outlet penugasan<select id="field-store">${options || '<option value="">Belum ada penugasan</option>'}</select></label>`;
    const body = outlet + `<p class="subhead">Ambil atau unggah selfie check-in. GPS direkam otomatis.</p>
      ${selected ? form("CHECKIN",photoField("CHECKIN","selfie","Selfie check-in"),"Simpan check-in") : "<p>Konfigurasi target, TL, dan SKU outlet belum lengkap.</p>"}`;
    return section("Check-in",body);
  }

  function luckyView() {
    const current = state();
    const sugarconeInDraw = account.sugarconeInDraw === true;
    const draw = rules.manualLuckyPreview(current,sugarconeInDraw);
    const ruleInput = sugarconeInDraw ? '<input type="hidden" name="sugarconeInDraw" value="yes">' : "";
    const refill = button("Refill gimmick",'data-field-mode="REFILL"');
    if (mode === "REFILL") return refillView();
    if (!account.manualLucky) return section("Lucky Dip", "<p>Sinkronkan aplikasi untuk mencatat hasil Lucky Dip.</p>");
    if (draw.error) return section("Lucky Dip",`<p>${e(draw.error)}</p>${refill}`);
    if (!current.pending.eligible) return section("Lucky Dip", form("LUCKY",ruleInput + "<p>Struk ini tidak memuat SKU promo. Tidak ada undian atau gimmick yang perlu dicatat.</p>","Kembali ke POS"));
    const choices = [["no-prize","Belum beruntung"], ...draw.available.map(key => [key,`${rules.gifts[key]} · ${format(draw.inventory[key])} tersedia`])];
    const result = Array.from({length:draw.count}, (_,i) => `<li class="field-draw-choice">
      <label class="field"><span>Undian ${i+1}</span><select required name="giftChoice" data-lucky-gift aria-label="Hasil undian ${i+1}">
      <option value="">Pilih hasil</option>${choices.map(([key,label]) => `<option value="${e(key)}" ${key === "no-prize" ? "" : `data-stock="${draw.inventory[key]}"`} ${luckyChoices[i] === key ? "selected" : ""}>${e(label)}</option>`).join("")}
      </select></label><span data-lucky-icon>${giftIcon(luckyChoices[i])}</span></li>`).join("");
    const summary = sugarconeInDraw ? draw.count + " kesempatan Lucky Dip" :
      draw.count + " kesempatan Lucky Dip · " + draw.direct + " Sugarcone bonus langsung";
    return section("Lucky Dip",form("LUCKY",`${ruleInput}<p class="field-gift-summary">${sugarconeInDraw ? icon("basket") : giftIcon("sugarcone")}<span>${e(summary)}</span></p>
      <p class="subhead">Catat hasil setiap undian yang sudah dilakukan di outlet.${sugarconeInDraw ? " Sugarcone termasuk dalam pilihan hadiah undian." : ""}</p>
      <ul class="field-draws">${result}</ul>${photoField("LUCKY","gift","Foto bukti aktivitas Lucky Dip")}`,"Simpan dan kembali ke POS") + refill);
  }

  function updateGiftChoices(form) {
    const selects = [...form.querySelectorAll("[data-lucky-gift]")];
    luckyChoices = selects.map(select => select.value);
    const selected = new Map();
    for (const value of luckyChoices) selected.set(value, (selected.get(value) || 0) + 1);
    selects.forEach(select => {
      [...select.options].forEach(option => {
        option.disabled = option.hasAttribute("data-stock") && select.value !== option.value &&
          (selected.get(option.value) || 0) >= Number(option.dataset.stock);
      });
      select.closest(".field-draw-choice").querySelector("[data-lucky-icon]").innerHTML = giftIcon(select.value);
    });
  }

  function refillView() {
    return section("Refill gimmick",form("REFILL",groupInputs("gimmick",Object.fromEntries(Object.keys(rules.gifts).map(key=>[key,0])),rules.gifts)
      +photoField("REFILL","delivery","Foto Surat Jalan")+photoField("REFILL","stock","Foto fisik refill"),"Simpan refill")
      +button("Kembali",'data-field-mode="POS"'));
  }

  function archiveView() {
    return section("Arsip foto harian",`<label class="field">Tanggal<input type="date" id="field-archive-date"
      value="${new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta"}).format(new Date(state()?.lastAt || currentStamp() || 0))}"></label><div id="field-photo-archive"></div>`);
  }

  async function archive() {
    const target = document.getElementById("field-photo-archive");
    if (!target) return;
    const day = document.getElementById("field-archive-date").value;
    const formatter = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta"});
    const records = (await read("photos", profile.userId, true)).filter(photo =>
      !day || formatter.format(new Date(photo.metadata.at)) === day).sort((a,b)=>b.metadata.at-a.metadata.at);
    if (!target.isConnected) return;
    archivePhotos = new Map(records.map(photo => [photo.id,photo]));
    target.innerHTML = records.length ? records.map(photo =>
      `<div class="list-row"><span>${e(photo.label)} · ${new Date(photo.metadata.at).toLocaleTimeString("id-ID",{timeZone:"Asia/Jakarta"})} WIB</span>
        ${button("Simpan foto",'data-field-save-photo="' + photo.id + '"')}</div>`).join("") : "<p>Belum ada foto pada tanggal ini.</p>";
  }

  function render(sale) {
    const current = state();
    const phase = current?.phase;
    let body;
    if (profile?.outletClaim && account?.queue.some(event => event.type === "CHECKIN")) {
      body = section("Check-in", "<p>Menunggu konfirmasi check-in dari server. Stok awal akan terbuka otomatis.</p>");
    } else if (phase === "CLOSED" && mode === "CHECKIN" || !phase) body = checkinView();
    else if (phase === "CLOSED") {
      const text = rules.report(current);
      body = mode === "ARCHIVE" ? archiveView() : section("Shift selesai",`<pre class="field-report">${e(text)}</pre>
        <a class="btn btn-primary" id="field-report-whatsapp" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener" ${pending() ? "hidden" : ""}>Buka WhatsApp</a>
        <p class="subhead">Buka report ini dari perangkat yang sama dan kirim via WhatsApp dari mana saja.</p>
        <p id="field-report-pending" ${pending() ? "" : "hidden"}>Report siap dikirim setelah check-out tersinkron.</p>
        ${button("Arsip foto",'data-field-mode="ARCHIVE"')} ${profile?.outletClaim ? button("Selesai dan keluar",'id="field-finish" data-action="logout"' + (pending() ? " disabled" : "")) : button("Shift baru",'data-field-mode="CHECKIN"')}`);
      if (mode === "ARCHIVE") body += button("Laporan WhatsApp",'data-field-mode="POS"');
    }
    else if (phase === "OPENING") body = stockView("OPENING");
    else if (phase === "LUCKY") body = luckyView();
    else if (phase === "BREAK") body = section("Istirahat",form("RESUME","<p>Shift dijeda. Lanjutkan untuk membuka POS dan Sampling.</p>","Lanjutkan shift"));
    else if (phase === "CHECKOUT") body = section("Check-out",form("CHECKOUT","<p>Ambil atau unggah selfie check-out. Setelah tersinkron, report WhatsApp dapat dikirim dari mana saja.</p>" + photoField("CHECKOUT","selfie","Selfie check-out"),"Simpan check-out"));
    else {
      const controls = [["POS","Input Sales","receipt"],["SAMPLE","Free Sampling","package"],["REFILL","Refill","plus"],
        ["BREAK","Istirahat","clock"],["CLOSING","Closing","check"],["ARCHIVE","Arsip foto","camera"]];
      const menu = `<nav class="field-nav" aria-label="Aktivitas SPG">${controls.map(([key,label,glyph]) =>
        `<button type="button" class="btn ${mode === key ? "btn-primary" : "btn-light"}"
          data-field-mode="${key}" aria-pressed="${mode === key}">${icon(glyph)}<span>${e(label)}</span></button>`).join("")}</nav>`;
      if (mode === "SAMPLE") {
        const total = Object.values(current.sampling).reduce((sum,value)=>sum+value,0);
        body = section("Free Sampling",`<p>${format(total)} / 100 cup · 1 pack = 25 cup</p>` +
          form("SAMPLE",groupInputs("cups",current.stock.sampling,rules.samples) +
            photoField("SAMPLE","activity","Foto Sampling Activity"),"Catat sampling"));
      } else if (mode === "BREAK") body = section("Mulai istirahat",form("BREAK",photoField("BREAK","selfie","Selfie dan GPS istirahat"),"Mulai istirahat"));
      else if (mode === "CLOSING") body = stockView("CLOSING");
      else if (mode === "REFILL") body = refillView();
      else if (mode === "ARCHIVE") body = archiveView();
      else body = sale();
      body = menu + body;
    }
    const outlet = current?.config || store()?.program?.config;
    const checkin = mode === "CHECKIN" || !phase;
    const heading = checkin ? "Check-in outlet" : phase === "ACTIVE" ? phases.ACTIVE : (outlet?.storeName || "Shift SPG");
    if (!account) body = section("Penugasan SPG", currentError ? "" : '<div class="skeleton skeleton-wide" aria-hidden="true"></div>');
    const hero = `<div class="page-head bento-dark field-hero"><div>
      <h1>${e(heading)}</h1>${outlet ? `<p class="subhead">${heading !== outlet.storeName ? e(outlet.storeName) : e(phases[phase])}${outlet.kp ? " · " + e(outlet.kp) : ""}</p>` : ""}</div>
      ${outlet?.workflowVersion ? `<span class="dark-chip">${icon("camera")}${outlet.phonePolicy === "RESTRICTED" ? "Foto tertentu opsional" : "Foto wajib"}</span>` : ""}
      </div>`;
    if (checkin) return `<div class="field-workspace">${strip()}<div class="field-split">${hero}${body}</div></div>`;
    return `<div class="field-workspace">${hero}${strip()}${body}</div>`;

  }

  function bindWorkspace(root) {
    root.addEventListener("click",event => {
      const target = event.target.closest("button");
      if (!target) return;
      if (target.hasAttribute("data-field-pick-gallery")) {
        if (!canEnterActivity()) return notify("Hubungkan sesi untuk mulai mengambil foto.","error");
        if (!galleryUpload && !staging) target.closest(".field-photo, .field-strip").querySelector("[data-field-gallery]").click();
        return;
      }
      if (target.hasAttribute("data-field-optional-photo")) removeOptionalPhoto();
      if (target.dataset.fieldCamera) camera(target.dataset.fieldCamera,target.dataset.fieldSlot);
      if (target.hasAttribute("data-field-retake-checkout") && recoverCheckout) camera("CHECKOUT","selfie",recoverCheckout);
      if (target.dataset.fieldMode && !staging) { mode = target.dataset.fieldMode; redraw(); }
      if (target.hasAttribute("data-field-retry")) {
        if (!navigator.onLine) {
          notify("Antrean tersimpan. Sambungkan internet untuk sinkronisasi.","error");
          return;
        }
        if (running) {
          retryRequested = true;
          updateStatus();
          return;
        }
        forceRefresh = true;
        syncBlocked = false;
        retryAfter = 0;
        retryMs = 1500;
        currentError = "";
        updateStatus();
        schedule(0);
      }
      if (target.dataset.fieldSavePhoto) {
        const photo = archivePhotos.get(target.dataset.fieldSavePhoto);
        if (photo?.owner === profile?.userId) sharePhoto(photo);
      }
    });
    root.addEventListener("input",event => {
      if (!event.target.matches("[data-opening-qty]")) return;
      const row = event.target.closest("[data-price-row]");
      const price = row.querySelector("[data-opening-price]");
      const stocked = Number(event.target.value) > 0;
      price.disabled = !stocked;
      price.required = stocked;
      row.querySelector("[data-opening-price-label]").hidden = !stocked;
    });
    root.addEventListener("change",event => {
      if (event.target.matches("[data-field-gallery]")) {
        selectGalleryPhoto(event.target);
        return;
      }
      if (event.target.matches("[data-lucky-gift]")) updateGiftChoices(event.target.form);
      if (event.target.id === "field-store") { chosenStore = event.target.value; redraw(); }
      if (event.target.id === "field-archive-date") archive().catch(error => notify(error.message,"error"));
    });
    root.addEventListener("submit",event => {
      const type = event.target.dataset.fieldForm;
      if (!type) return;
      event.preventDefault();
      const fields = new FormData(event.target);
      const payload = type === "LUCKY" ? { luckyOutcomes:fields.getAll("giftChoice"),
        ...(fields.get("sugarconeInDraw") === "yes" ? { sugarconeInDraw:true } : {}) } : {};
      fields.delete("giftChoice");
      fields.delete("sugarconeInDraw");
      for (const [key,value] of fields) {
        const [group,item] = key.split("/");
        if (item) (payload[group] ||= {})[item] = Number(value);
        else payload[group] = value;
      }
      commit(type,payload);
    });
  }

  function bind() {
    updateStatus();
    const root = document.getElementById("view-root");
    if (!boundRoots.has(root)) {
      bindWorkspace(root);
      boundRoots.add(root);
    }
    const luckyForm = root.querySelector("[data-field-form=LUCKY]");
    if (luckyForm?.querySelector("[data-lucky-gift]")) updateGiftChoices(luckyForm);
    archive().catch(error => notify(error.message,"error"));
  }

  return { clear,start,cachedProfile,schedule,updateStatus,stopCamera,render,bind,photoField,sellingProducts,pending,canAbandonClaim:() => claimExpired,
    loadingLocal:() => localLoading,
    sale:(items,receipt) => commit("SALE",{ items, ...receipt }), available:sku => state()?.stock?.selling[sku] || 0,
    active:() => Boolean(profile), state };
}
