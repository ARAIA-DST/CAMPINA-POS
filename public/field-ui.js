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
  const gpsLabel = metadata.cachedLocation ? "GPS sebelumnya " : fromGallery ? "GPS unggah " : "GPS ";
  const base = [stamp + " · " + title, outletName + " · " + personName,
    CampinaFieldRules.validLocation(metadata)
      ? gpsLabel + metadata.lat.toFixed(6) + ", " + metadata.lng.toFixed(6) : "GPS tidak terekam"];
  const documentPhoto = /struk|nota|surat jalan/i.test(label);
  const maxBytes = (documentPhoto ? 250 : 150) * 1024;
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
  let outletUnavailable = false;
  let optionalPhotoRepair;
  let setupRequest;
  let lastSync;
  let running = false;
  let preparingEvidence = false;
  let preparationStatus = "";
  let retryRequested = false;
  let staging = false;
  let galleryUpload = null;
  let retryTimer;
  let retryDue = 0;
  let retryEarliest = 0;
  let forceRefresh = false;
  let luckyCounts = {};
  let stream;
  let addressCache = [];
  let recentGps;
  let cleanupAfter = 0;
  let archivePhotos = new Map();
  let recoverPhoto = null;
  let luckyDraftId = "";
  const boundRoots = new WeakSet();
  const previews = new Map();
  const rules = CampinaFieldRules;
  const phases = { OPENING:"Stok awal", ACTIVE:"Sesi outlet aktif", LUCKY:"Lucky Dip", BREAK:"Istirahat",
    CHECKOUT:"Check-out", CLOSED:"Sesi outlet selesai" };
  const titles = { CHECKIN:"Selfie check-in", OPENING:"Stok awal", SALE:"Struk transaksi", SAMPLE:"Sampling Activity", LUCKY:"Bukti penyerahan gimmick",
    BREAK:"Selfie istirahat", STOCK_ADJUST:"Koreksi stok", REFILL:"Refill gimmick", CLOSING:"Stok akhir", CHECKOUT:"Selfie check-out" };
  const transient = new Set(["NETWORK","RETRY_SALE","SESSION_CHANGED"]);
  const interruptedStorage = new Set(["AbortError","InvalidStateError","UnknownError"]);
  const storageRetryable = error => interruptedStorage.has(error?.name) || error?.code === "FIELD_STORAGE_RETRY";
  const pending = () => account?.queue.length || 0;
  const state = () => account?.state || null;
  const store = () => account?.stores.find(row => String(row.storeId) === chosenStore);
  const currentStamp = () => clock && Math.floor(clock.grant.issuedAt + performance.now() - clock.started);
  const hasClock = () => Boolean(clock && currentStamp() <= clock.grant.issuedAt + 72 * 3600000);
  const activeLocalShift = () => state() && state().phase !== "CLOSED" && !account.queue.some(event => event.type === "CHECKIN");
  const canEnterActivity = () => !sessionRejected && (sessionReady() || (activeLocalShift() && hasClock()));
  const e = escape;

  function db() {
    if (!database) {
      const opening = new Promise((resolve,reject) => {
        const request = indexedDB.open("campina-field-v1", 1);
        let expired = false;
        const timeout = setTimeout(() => {
          expired = true;
          reject(Object.assign(new Error("Penyimpanan perangkat belum merespons."),{code:"FIELD_STORAGE_RETRY"}));
        },5000);
        request.onupgradeneeded = () => {
          request.result.createObjectStore("accounts", { keyPath:"id" });
          const photos = request.result.createObjectStore("photos", { keyPath:"id" });
          photos.createIndex("owner", "owner");
        };
        request.onsuccess = () => {
          clearTimeout(timeout);
          if (expired) request.result.close();
          else {
            const connection = request.result;
            connection.onclose = connection.onversionchange = () => {
              if (database === opening) database = null;
              connection.close();
            };
            resolve(connection);
          }
        };
        request.onerror = () => {
          clearTimeout(timeout);
          if (!expired) reject(request.error);
        };
      });
      database = opening;
      opening.catch(() => { if (database === opening) database = null; });
    }
    return database;
  }

  async function transact(tables, mode, run) {
    for (let attempt = 0; ; attempt++) {
      const connection = db();
      const idb = await connection;
      try {
        return await new Promise((resolve,reject) => {
          const tx = idb.transaction(tables, mode);
          const timeout = setTimeout(() => {
            try { tx.abort(); } catch {
              // A completed transaction cannot be aborted. Its own handler settles the promise.
            }
          }, 10000);
          let value, cause;
          tx.oncomplete = () => { clearTimeout(timeout); resolve(value); };
          tx.onabort = () => {
            clearTimeout(timeout);
            reject(cause || tx.error || new DOMException("Penyimpanan perangkat belum siap. Coba lagi.","AbortError"));
          };
          const fail = error => { cause = error; tx.abort(); };
          try { run(tx, result => { value = result; }, fail); }
          catch (error) { fail(error); }
        });
      } catch (error) {
        if (attempt || !storageRetryable(error)) throw error;
        if (database === connection) database = null;
        idb.close();
      }
    }
  }

  async function read(table, key, byOwner = false) {
    return transact([table],"readonly",(tx,setResult) => {
      const source = tx.objectStore(table);
      const request = byOwner ? source.index("owner").getAll(key) : source.get(key);
      request.onsuccess = () => setResult(request.result);
    });
  }

  async function write(owner, update, photo, acknowledged = []) {
    return transact(["accounts","photos"],"readwrite",(tx,setResult,fail) => {
      const rows = tx.objectStore("accounts");
      const assets = tx.objectStore("photos");
      const req = rows.get(owner);
      req.onsuccess = () => {
        try {
          const result = update(req.result || { id:owner, stores:[], products:[], queue:[], drafts:{}, state:null });
          rows.put(result);
          setResult(result);
          if (photo) assets.put(photo);
          for (const event of acknowledged) {
            for (const ref of Object.values(event.photos || {})) {
              const saved = assets.get(ref.id);
              saved.onsuccess = () => {
                if (saved.result?.owner === owner && !saved.result.confirmedAt) {
                  assets.put({ ...saved.result, confirmedAt:Date.now() });
                }
              };
            }
          }
        } catch (error) { fail(error); }
      };
    });
  }

  const resetArchiveKey = "outlet-reset-archives-v1";

  async function listResetArchives() {
    const record = await read("accounts",resetArchiveKey);
    return (record?.entries || []).slice().sort((a,b) => b.savedAt-a.savedAt);
  }

  async function archiveOutlet(credential, savedWindow, details, drafts) {
    if (localLoading || staging || preparingEvidence || galleryUpload) {
      throw new Error("Tunggu aktivitas atau foto selesai disimpan, lalu reset kembali.");
    }
    return transact(["accounts"],"readwrite",(tx,setResult,fail) => {
      const rows = tx.objectStore("accounts");
      const request = rows.get(resetArchiveKey);
      request.onsuccess = () => {
        try {
          const previous = request.result?.entries || [];
          const entry = {credential,savedWindow,details,drafts,savedAt:Date.now()};
          const index = previous.findIndex(item => item.credential.claimId === credential.claimId);
          const entries = previous.slice();
          if (index === -1) entries.push(entry);
          else entries[index] = entry;
          rows.put({id:resetArchiveKey,entries});
          setResult(entry);
        } catch (error) { fail(error); }
      };
    });
  }

  async function archivedOutletActivity(owner) {
    const record = await read("accounts",owner);
    const queue = record?.queue || [];
    const drafts = record?.drafts || {};
    const photoIds = new Set(Object.values(drafts).map(photo => photo.id));
    for (const event of queue) {
      for (const photo of Object.values(event.photos || {})) photoIds.add(photo.id);
    }
    const photos = (await Promise.all([...photoIds].map(id => read("photos",id))))
      .filter(photo => photo?.owner === owner && photo.blob)
      .map(photo => ({id:photo.id,label:photo.label}));
    return {queue,drafts,photos};
  }

  async function archivedOutletPhoto(owner, id) {
    const photo = await read("photos",id);
    if (!photo?.blob || photo.owner !== owner) throw new Error("Foto tidak tersedia di perangkat ini.");
    const image = await readDataUrl(photo.blob);
    return {label:photo.label,dataUrl:image};
  }

  function cleanConfirmedPhotos(owner) {
    if (!owner || Date.now() < cleanupAfter) return;
    cleanupAfter = Date.now() + 15 * 60000;
    const cutoff = Date.now() - 24 * 3600000;
    transact(["accounts","photos"],"readwrite",(tx) => {
      const request = tx.objectStore("accounts").get(owner);
      request.onsuccess = () => {
        const record = request.result;
        if (!record) return;
        const held = new Set(Object.values(record.drafts).map(photo => photo.id));
        for (const event of record.queue) {
          for (const photo of Object.values(event.photos || {})) held.add(photo.id);
        }
        const cursor = tx.objectStore("photos").index("owner").openCursor(IDBKeyRange.only(owner));
        cursor.onsuccess = () => {
          const item = cursor.result;
          if (!item) return;
          if (item.value.confirmedAt > 0 && item.value.confirmedAt <= cutoff && !held.has(item.primaryKey)) item.delete();
          item.continue();
        };
      };
    }).catch(() => { cleanupAfter = 0; });
  }

  function stopCamera() {
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
  }

  function clear() {
    generation++;
    cancelScheduledSync();
    stopCamera();
    previews.forEach(url => URL.revokeObjectURL(url));
    previews.clear();
    profile = account = clock = null;
    localLoading = false;
    running = staging = retryRequested = preparingEvidence = false;
    preparationStatus = "";
    galleryUpload = null;
    mode = "POS";
    chosenStore = currentError = "";
    claimExpired = false;
    recoverPhoto = null;
    luckyDraftId = "";
    retryMs = 1500;
    retryAfter = 0;
    syncBlocked = sessionRejected = outletUnavailable = false;
    optionalPhotoRepair = null;
    setupRequest = lastSync = null;
    forceRefresh = false;
    luckyCounts = {};
    addressCache = [];
    recentGps = null;
    cleanupAfter = 0;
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
    } catch {
      console.warn("Campina POS: cached outlet profile could not be read.");
    }
    return null;
  }

  async function inspectLocalOutlet(owner) {
    const record = await read("accounts",owner);
    if (record && (!Array.isArray(record.queue) || !record.drafts || typeof record.drafts !== "object" || Array.isArray(record.drafts))) {
      throw new Error("Antrean lokal tidak dapat diperiksa.");
    }
    const state = record?.state;
    if (state && (typeof state.shiftId !== "string" || !Object.hasOwn(phases,state.phase))) {
      throw new Error("Status sesi lokal tidak dapat diperiksa.");
    }
    const store = state?.config || record?.stores?.[0]?.program?.config;
    return {
      name:store?.spgName,
      outlet:store?.storeName,
      storeId:store?.storeId,
      startedAt:state?.startedAt,
      shiftId:state?.shiftId,
      phase:state?.phase,
      queued:record?.queue?.length || 0,
      drafts:Object.keys(record?.drafts || {}).length
    };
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
      recentGps = cached?.recentGps;
      cleanConfirmedPhotos(person.userId);
      chosenStore = String(account?.stores[0]?.storeId || "");
      if (account) { project(account); redraw(); }
      navigator.storage?.persist?.().catch(() => {
        console.warn("Campina POS: persistent storage request failed.");
      });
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
    const acknowledged = account?.queue.filter(event => {
      const receipt = confirmed.get(event.id);
      return receipt && receipt.shiftId === event.shiftId && receipt.seq === event.seq && receipt.type === event.type;
    }) || [];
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
        luckyOneToOne:fresh.luckyOneToOne === true, locationFallback:fresh.locationFallback === true,
        queuedPhotoRepair:fresh.queuedPhotoRepair === true, sellingReconciliation:fresh.sellingReconciliation === true,
        stockAdjustment:fresh.stockAdjustment === true,
        stores:record.queue.length || advanced ? record.stores : fresh.stores,
        state:record.queue.length || advanced ? record.state : fresh.state };
    },null,acknowledged);
    if (mark !== generation) return;
    const needsRedraw = !account || (account.queue[0]?.type === "CHECKIN" && updated.queue[0]?.type !== "CHECKIN") ||
      account.state?.shiftId !== updated.state?.shiftId ||
      account.state?.seq !== updated.state?.seq || account.manualLucky !== updated.manualLucky ||
      account.stockAdjustment !== updated.stockAdjustment || account.sellingReconciliation !== updated.sellingReconciliation || account.sugarconeInDraw !== updated.sugarconeInDraw || account.luckyOneToOne !== updated.luckyOneToOne || account.legacyShift !== updated.legacyShift ||
      (!updated.state && JSON.stringify(account.stores) !== JSON.stringify(updated.stores));
    account = updated;
    if (!account.stores.some(row => String(row.storeId) === chosenStore)) chosenStore = String(account.stores[0]?.storeId || "");
    currentError = "";
    sessionRejected = claimExpired = outletUnavailable = false;
    if (!account.queue.some(event => event.id === optionalPhotoRepair?.id)) optionalPhotoRepair = null;
    if (account.queue[0]?.id !== recoverPhoto?.id) recoverPhoto = null;
    lastSync = new Date();
    project(account);
    return needsRedraw;
  }

  function showAuthFailure(error) {
    const ref = account?.queue[0]?.id || profile?.userId;
    const detail = error.code === "SESSION_EXPIRED"
      ? "Server belum menerima sesi outlet. Pilih Login kembali untuk memvalidasi langsung ke server."
      : error.message;
    syncBlocked = sessionRejected = true;
    outletUnavailable = error.code === "OUTLET_AUTH_UNAVAILABLE";
    currentError = (detail || "Validasi sesi outlet belum berhasil.") + (ref ? " · Ref " + ref.slice(0,8) : "");
    updateStatus();
  }

  function retrySync() {
    if (!navigator.onLine) {
      notify("Antrean tersimpan. Sambungkan internet untuk sinkronisasi.","error");
      return;
    }
    if (running) { retryRequested = true; updateStatus(); return; }
    forceRefresh = true;
    syncBlocked = false;
    retryAfter = 0;
    retryMs = 1500;
    currentError = "";
    cancelScheduledSync();
    updateStatus();
    schedule(0);
  }

  function cancelScheduledSync() {
    clearTimeout(retryTimer);
    retryTimer = undefined;
    retryDue = retryEarliest = 0;
  }

  function schedule(delay = 0) {
    if (!profile || localLoading || !navigator.onLine || syncBlocked) {
      cancelScheduledSync();
      return;
    }
    const now = performance.now();
    const earliest = Math.max(now + delay,retryAfter);
    // Page wake-up events can fire in bursts. Keep an existing eligible timer.
    if (retryTimer !== undefined && retryDue >= earliest && retryEarliest <= earliest) return;
    cancelScheduledSync();
    retryEarliest = earliest;
    const jitter = forceRefresh ? 350 + Math.random() * 3650 : 150 + Math.random() * 1100;
    retryDue = earliest + jitter;
    retryTimer = setTimeout(() => {
      cancelScheduledSync();
      drain();
    },retryDue - now);
  }

  function readDataUrl(blob) {
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      const timeout = setTimeout(() => reader.abort(),10000);
      reader.onloadend = () => {
        clearTimeout(timeout);
        if (typeof reader.result === "string") resolve(reader.result);
        else reject(Object.assign(new Error("Foto lokal belum bisa dibaca. Coba sinkronkan lagi."),{code:"RETRY_SALE"}));
      };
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
    const summaryStatus = document.getElementById("field-summary-sync");
    if (summaryStatus) summaryStatus.textContent = pending()
      ? "Termasuk " + pending() + " aktivitas yang masih menunggu sinkronisasi."
      : "Semua aktivitas sesi outlet tersinkron.";
    const login = document.getElementById("field-login");
    if (login) {
      login.hidden = !claimExpired && !sessionRejected;
      if (!login.disabled) login.textContent = claimExpired && !pending() ? "Pilih outlet kembali" : "Login kembali";
    }
    const localReset = document.getElementById("field-local-reset");
    if (localReset) localReset.hidden = !profile?.outletClaim;
    const repair = document.getElementById("field-optional-photo");
    if (repair) {
      repair.hidden = running || !optionalPhotoRepair || optionalPhotoRepair.id !== head?.id;
      if (!repair.hidden) repair.textContent = "Sinkronkan tanpa foto opsional";
    }
    const recover = recoverPhoto?.id === head?.id && !running ? recoverPhoto : null;
    const retake = document.getElementById("field-checkout-retake");
    if (retake) {
      retake.hidden = !recover;
      retake.textContent = "Ambil ulang foto aktivitas";
    }
    const retakeGallery = document.getElementById("field-checkout-gallery");
    if (retakeGallery) {
      retakeGallery.hidden = !recover;
      const input = retakeGallery.parentElement.querySelector("[data-field-gallery-repair]");
      if (recover && input) {
        input.dataset.fieldGallery = recover.type;
        input.dataset.fieldSlot = recover.slot;
        retakeGallery.setAttribute("aria-label","Unggah foto pengganti · " + titles[recover.type]);
      }
    }
    const report = document.getElementById("field-report-whatsapp");
    if (report) report.hidden = Boolean(pending());
    const prepare = document.getElementById("field-prepare-evidence");
    if (prepare) {
      const available = laterPhotoRefs().some(({ref}) => ref?.id);
      prepare.hidden = !syncBlocked || !available || claimExpired || sessionRejected;
      prepare.disabled = preparingEvidence || !navigator.onLine;
    }
    const prepared = document.getElementById("field-prepare-status");
    if (prepared) prepared.textContent = preparationStatus;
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

  function laterPhotoRefs() {
    const headShift = account?.queue[0]?.shiftId;
    return (account?.queue.slice(1) || []).filter(event => event.shiftId === headShift)
      .flatMap(event => Object.entries(event.photos || {}).map(([slot,ref]) => ({event,slot,ref})));
  }

  function markPhotoUploaded(owner, id, operationId) {
    return transact(["photos"],"readwrite",tx => {
      const assets = tx.objectStore("photos");
      const request = assets.get(id);
      request.onsuccess = () => {
        const photo = request.result;
        if (photo?.owner === owner && !photo.uploadedFor?.includes(operationId)) {
          assets.put({ ...photo,uploadedFor:[...(photo.uploadedFor || []),operationId] });
        }
      };
    });
  }

  async function prepareLaterEvidence() {
    if (!profile || !syncBlocked || running || preparingEvidence || !navigator.onLine || claimExpired || sessionRejected) return;
    const owner = profile.userId;
    const mark = generation;
    preparingEvidence = true;
    preparationStatus = "Menyiapkan foto aktivitas berikutnya…";
    updateStatus();
    let attempted = 0, saved = 0;
    const failures = new Set();
    try {
      for (const {event,slot,ref} of laterPhotoRefs()) {
        if (mark !== generation || !navigator.onLine || attempted === 3) break;
        if (!ref?.id) continue;
        const photo = await read("photos",ref.id);
        if (mark !== generation) return;
        if (photo?.owner !== owner || !photo.blob || photo.uploadedFor?.includes(event.id)) continue;
        attempted++;
        try {
          const image = await readDataUrl(photo.blob);
          if (mark !== generation) return;
          const result = await api("fieldPhoto",{id:event.id,slot,photo:image,
            ...(ref.replacement ? {replacementId:ref.id} : {}) });
          if (mark !== generation) return;
          if (!result?.fileId) throw new Error("Unggahan belum dikonfirmasi.");
          await markPhotoUploaded(owner,photo.id,event.id);
          saved++;
        } catch {
          if (mark !== generation) return;
          failures.add(event.id.slice(0,8));
        }
      }
      preparationStatus = (saved ? saved + " foto diunggah. Transaksi masih menunggu aktivitas sebelumnya."
        : attempted ? "Foto belum dapat disiapkan." : "Tidak ada foto lokal tambahan yang perlu diunggah.") +
        (failures.size ? " Periksa foto · Ref " + [...failures].join(", ") + "." : "");
    } catch {
      if (mark === generation) preparationStatus = "Penyimpanan perangkat belum dapat dibuka. Foto tetap tersimpan; coba lagi.";
    } finally {
      if (mark === generation) {
        preparingEvidence = false;
        updateStatus();
        if (!syncBlocked) schedule();
      }
    }
  }

  async function drain() {
    if (syncBlocked || !profile || !navigator.onLine) return;
    if (running) { schedule(750); return; }
    if (staging || preparingEvidence) { schedule(250); return; }
    cleanConfirmedPhotos(profile.userId);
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
        const photos = [];
        for (const [slot,metadata] of entries) {
          const photo = await read("photos", metadata.id);
          const upload = photo?.owner === owner && photo.blob && !photo.uploadedFor?.includes(event.id);
          photos.push([slot, photo, upload ? await readDataUrl(photo.blob) : ""]);
        }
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
            const metadata = event.photos[slot];
            await api("fieldPhoto",{ id:event.id, slot, photo:url,
              ...(metadata.replacement ? {replacementId:metadata.id} : {}) });
            if (mark !== generation) return;
            await markPhotoUploaded(owner,photo.id,event.id);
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
        }),null,[event]);
        if (mark !== generation) return;
        account = updated;
        if (recoverPhoto?.id === event.id) recoverPhoto = null;
        optionalPhotoRepair = null;
        preparationStatus = "";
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
      if (transient.has(error.code) || storageRetryable(error)) {
        const reason = storageRetryable(error) ? "Penyimpanan perangkat sedang dipulihkan."
          : error.code === "RETRY_SALE" ? error.message : "Server belum merespons.";
        const reference = event ? " · Ref " + event.id.slice(0,8) : "";
        currentError = reason + " Antrean tersimpan dan akan dicoba lagi." + reference;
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
        } else if (error.code === "SESSION_EXPIRED" || error.code === "OUTLET_AUTH_UNAVAILABLE") {
          showAuthFailure(error);
        } else {
          const photoError = ["FIELD_EVIDENCE_MISSING","FIELD_EVIDENCE_INVALID","FIELD_PHOTO_LOCATION","FIELD_PHOTO_TIME"].includes(error.code);
          if (event && photoError && error.photoOptional && event.photos?.[error.photoSlot]) {
            optionalPhotoRepair = { id:event.id, slot:error.photoSlot };
          }
          if (event && photoError && error.photoSlot && account.queuedPhotoRepair) {
            recoverPhoto = {id:event.id,type:event.type,slot:error.photoSlot};
          } else if (event?.type === "CHECKOUT" && error.code === "FIELD_PHOTO_LOCATION") {
            recoverPhoto = {id:event.id,type:"CHECKOUT",slot:"selfie"};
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
          cancelScheduledSync();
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
      ${preview ? `<img src="${e(preview)}" alt="${e(label)}">` : ""}
      <b>${e(label)}</b><small>${ref ? (ref.source === "gallery" ? "Foto galeri tersimpan di perangkat" : "Foto tersimpan di perangkat") : required ? "Foto wajib" : "Foto opsional"}</small>
      <button type="button" class="btn btn-light btn-sm" data-field-camera="${e(type)}" data-field-slot="${e(slot)}">${ref ? "Ambil ulang" : "Buka kamera"}</button>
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
    const repair = input.hasAttribute("data-field-gallery-repair");
    const outlet = type === "CHECKIN" ? (repair ? shift?.config : store()?.program?.config) : shift?.config;
    const retryId = repair ? recoverPhoto?.id : "";
    if (!file || !outlet || (repair ? !retryId : !rules.photoSlots(type,shift).includes(slot))) return;
    if (!canEnterActivity()) return notify("Hubungkan sesi untuk mulai mengambil foto.","error");
    if (galleryUpload || staging) return notify("Tunggu foto atau aktivitas yang sedang diproses.","error");
    const key = draftKey(type,slot);
    const priorId = account.drafts[key]?.id;
    const owner = profile.userId;
    const mark = generation;
    const upload = galleryUpload = {};
    const box = input.closest(".field-photo, .field-strip");
    const label = repair ? titles[type] + " · Foto pengganti" : box.querySelector("b").textContent;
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
      const location = await evidenceLocation(type);
      const metadata = await evidenceMetadata(location,outlet,retryId,"gallery");
      if (mark !== generation) return;
      const blob = await createCampinaEvidencePhoto(frame,label,{...metadata,cachedLocation:location.cachedLocation},outlet.storeName,profile.name);
      if (mark !== generation) return;
      const photo = { id:crypto.randomUUID(), owner, type, label, metadata, blob };
      const updated = await write(owner, record => {
        if (retryId) return replaceQueuedPhoto(record,retryId,slot,photo);
        if (record.state?.shiftId !== shift?.shiftId || record.state?.seq !== shift?.seq ||
            (type === "CHECKIN" && chosenStore !== selectedStore) ||
            record.drafts[key]?.id !== priorId) throw new Error("Aktivitas atau foto sudah berubah. Pilih foto kembali.");
        return { ...record, recentGps, locations:addressCache, drafts:{ ...record.drafts,[key]:{ id:photo.id,...metadata } } };
      },photo);
      if (mark !== generation) return;
      if (retryId) resumeWithPhoto(updated);
      else showPhotoDraft(type,slot,key,photo,updated);
      notify(metadata.locationSource === "unavailable"
        ? "Foto tersimpan dengan alamat outlet. Izinkan Lokasi di browser untuk merekam GPS berikutnya."
        : "Foto galeri tersimpan di perangkat.","success");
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

  function automaticGps(timeoutMs = 15000) {
    return new Promise((resolve,reject) => {
      if (!navigator.geolocation) return reject(new Error("GPS perangkat tidak tersedia."));
      const message = "GPS belum terbaca. Aktifkan izin lokasi lalu coba lagi.";
      let finished = false;
      const timer = setTimeout(() => { finished = true; reject(new Error(message)); }, timeoutMs + 500);
      navigator.geolocation.getCurrentPosition(
        pos => {
          if (finished) return;
          clearTimeout(timer);
          const geo = { lat:pos.coords.latitude, lng:pos.coords.longitude, accuracy:pos.coords.accuracy };
          if (rules.validLocation(geo)) { recentGps = { geo, receivedAt:Date.now() }; resolve(geo); }
          else reject(new Error("GPS belum memberikan koordinat dan akurasi yang valid. Coba ambil lokasi kembali."));
        },
        error => {
          if (finished) return;
          clearTimeout(timer);
          reject(new Error(error?.code === 1
            ? "Izin GPS ditolak. Izinkan Lokasi di pengaturan Safari atau Chrome, lalu coba lagi."
            : message));
        },
        { enableHighAccuracy:true, timeout:timeoutMs, maximumAge:10000 }
      );
    });
  }

  function fallbackLocation(type, error) {
    if (type !== "CLOSING" && !account?.locationFallback) throw error;
    const age = Date.now() - recentGps?.receivedAt;
    if (age >= 0 && age <= 14 * 60000 && rules.validLocation(recentGps.geo)) {
      return { ...recentGps.geo, cachedLocation:true, locationAt:currentStamp() - age };
    }
    return { lat:null, lng:null, accuracy:null };
  }

  async function evidenceLocation(type) {
    try { return await automaticGps(); }
    catch (error) { return fallbackLocation(type,error); }
  }

  async function evidenceMetadata(location, outlet, retryId, source) {
    const { lat, lng, accuracy, cachedLocation, locationAt } = location;
    const baseAddress = outlet?.address || outlet?.storeName || "";
    const valid = rules.validLocation(location);
    const address = valid && !cachedLocation ? await addressText(location) : baseAddress;
    return { lat,lng,accuracy,at:currentStamp(),clock:clock?.grant,
      address:cachedLocation ? "GPS sebelumnya · " + address : address,
      ...(source ? {source} : {}),
      ...(account?.locationFallback ? {locationSource:cachedLocation ? "recent" : valid ? "actual" : "unavailable",
        ...(cachedLocation ? {locationAt} : {})} : {}),
      ...(retryId && account?.queuedPhotoRepair ? {replacement:true} : {}) };
  }

  async function operationLocation(type, config, photos) {
    const attached = Object.values(photos).find(photo => rules.validLocation(photo) && photo.locationSource !== "recent");
    if (attached) return { lat:attached.lat,lng:attached.lng,accuracy:attached.accuracy,
      locationAt:attached.at,address:attached.address,locationSource:"actual" };
    let fix;
    if (Object.keys(photos).length) fix = fallbackLocation(type,new Error("GPS belum tersedia."));
    else {
      // Limit the extra wait on operations without a photo. Use an observed fix when one is available.
      try { fix = await automaticGps(1800); }
      catch (error) { fix = fallbackLocation(type,error); }
    }
    const {lat,lng,accuracy,cachedLocation,locationAt} = fix;
    const valid = rules.validLocation(fix);
    const measuredAt = locationAt || currentStamp();
    const address = valid && !cachedLocation ? await addressText(fix) : config?.address || config?.storeName || "";
    return {lat,lng,accuracy,locationAt:measuredAt,address,
      locationSource:cachedLocation ? "recent" : valid ? "actual" : "unavailable"};
  }

  function resume() {
    if (!profile) return;
    cleanConfirmedPhotos(profile.userId);
    if (!account && !localLoading && !running) { start(profile); return; }
    schedule();
    updateStatus();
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

  function replaceQueuedPhoto(record, previousId, slot, photo) {
    if (!account.queuedPhotoRepair) return replaceCheckout(record,previousId,photo);
    const [head, ...rest] = record.queue;
    if (head?.id !== previousId || head.type !== photo.type) throw new Error("Antrean berubah. Coba sinkronkan kembali.");
    return { ...record, recentGps, locations:addressCache,
      queue:[{ ...head, photos:{ ...head.photos,[slot]:{ id:photo.id,...photo.metadata } } }, ...rest] };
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

  function resumeWithPhoto(updated) {
    account = updated;
    recoverPhoto = null;
    currentError = "";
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
    const label = retryId ? titles[type] + " · Foto pengganti" : slot === "activity" ? (type === "SALE" ? "Selling Activity" : "Sampling Activity") :
      titles[type] + (slot === "selfie" || slot === "receipt" || slot === "gift" ? "" : " · " + slot);
    const optionalLocation = type === "CLOSING" || account.locationFallback;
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
      status.textContent = optionalLocation ? "Kamera siap. GPS dicatat jika tersedia." : "GPS otomatis terekam. Kamera siap.";
      shutter.disabled = false;
      shutter.addEventListener("click", async () => {
        if (shutter.disabled) return;
        shutter.disabled = true;
        try {
          status.textContent = "Menyimpan foto…";
          const frame = document.createElement("canvas");
          const scale = Math.min(1,1280 / Math.max(video.videoWidth,video.videoHeight));
          frame.width = Math.round(video.videoWidth*scale);
          frame.height = Math.round(video.videoHeight*scale);
          if (!frame.width || !frame.height) throw new Error("Video kamera belum siap.");
          frame.getContext("2d").drawImage(video,0,0,frame.width,frame.height);
          const availableFix = fix || optionalFix;
          const recent = availableFix?.geo && performance.now() - availableFix.captured <= 12000;
          const first = recent ? availableFix : await locating;
          const location = first.error ? fallbackLocation(type,first.error)
            : performance.now() - first.captured <= 12000 ? first.geo : await evidenceLocation(type);
          const outlet = type === "CHECKIN" ? (retryId ? state()?.config : store()?.program?.config) : state()?.config;
          const metadata = await evidenceMetadata(location,outlet,retryId);
          if (mark !== generation || !video.isConnected) return;
          const blob = await createCampinaEvidencePhoto(frame,label,{...metadata,cachedLocation:location.cachedLocation},outlet?.storeName || "",profile.name);
          if (mark !== generation || !video.isConnected) return;
          const photo = { id:crypto.randomUUID(), owner:profile.userId, type, label, metadata, blob };
          const updated = await write(profile.userId, record => retryId ? replaceQueuedPhoto(record,retryId,slot,photo) : ({
            ...record, locations:addressCache, recentGps, drafts:{...record.drafts,[key]:{ id:photo.id,...metadata }}
          }), photo);
          if (mark !== generation) return;
          if (retryId) {
            hideModal();
            resumeWithPhoto(updated);
            return;
          }
          hideModal();
          showPhotoDraft(type,slot,key,photo,updated);
          if (metadata.locationSource === "unavailable") {
            notify("Foto tersimpan dengan alamat outlet. Izinkan Lokasi di browser untuk merekam GPS berikutnya.");
          }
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

  function saleFormError(payload) {
    if (!payload.receiptNumber || !payload.receiptTime || !payload.note?.trim()) {
      return "Lengkapi nomor nota, jam pembelian, dan catatan.";
    }
    if (payload.receiptNumber.length > 80 || /[\u0000-\u001f\u007f]/.test(payload.receiptNumber) ||
      !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(payload.receiptTime) || payload.note.length > 500) {
      return "Periksa nomor nota, jam pembelian (HH:mm), dan catatan (maks. 500 karakter).";
    }
    return "";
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
      const error = saleFormError(payload);
      if (error) {
        notify(error,"error");
        return;
      }
    }
    if (!hasClock()) {
      notify("Sinkronkan waktu server untuk menyimpan aktivitas.","error");
      schedule(0);
      return;
    }
    staging = true;
    const submitButton = document.querySelector(type === "SALE" ? "#save-sale" : `[data-field-form="${type}"] [type="submit"]`);
    if (submitButton) submitButton.disabled = true;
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
          if (type !== "CLOSING" && !account.locationFallback && !rules.validLocation(ref)) {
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
      if (account.locationFallback && type !== "CHECKIN") {
        payload.activityLocation = await operationLocation(type,initial.config,photos);
        if (mark !== generation) return;
      }
      const event = {
        id, type, shiftId:type === "CHECKIN" ? id : initial.shiftId,
        seq:type === "CHECKIN" ? 0 : initial.seq+1,
        at:Math.max(currentStamp(),initial?.lastAt || 0), clock:clock.grant, payload, photos
      };
      const next = type === "CHECKIN"
        ? rules.initialize(event,{...payload.program.config,poolOffset:payload.poolOffset}) : rules.apply(initial,event);
      const updated = await write(owner, record => {
        if (record.state?.shiftId !== initial?.shiftId || record.state?.seq !== initial?.seq) throw new Error("Sesi outlet diperbarui di tab lain. Buka kembali sesi pada tab aktif.");
        const drafts = { ...record.drafts };
        keys.forEach(key => { delete drafts[key]; });
        const stores = type === "CHECKOUT" ? record.stores.map(row => String(row.storeId) === next.config.storeId
          ? { ...row, poolOffset:next.cursor } : row) : record.stores;
        return { ...record, recentGps, drafts, stores, state:next, queue:[...record.queue,event] };
      });
      if (mark !== generation) return;
      account = updated;
      Object.values(photos).forEach(photo => {
        if (previews.has(photo.id)) { URL.revokeObjectURL(previews.get(photo.id)); previews.delete(photo.id); }
      });
      if (type === "SALE") { luckyCounts = {}; luckyDraftId = ""; resetSale(); }
      if (type === "LUCKY") {
        saveLuckyDraft(initial.pending.saleOperationId,null);
        luckyCounts = {}; luckyDraftId = "";
      }
      if (["CHECKIN","LUCKY","RESUME","REFILL","STOCK_ADJUST"].includes(type)) mode = "POS";
      project(account);
      redraw();
      notify("Aktivitas tersimpan di perangkat.","success");
    } catch (error) {
      notify(error.message,"error");
    } finally {
      if (mark === generation) {
        staging = false;
        if (submitButton?.isConnected) submitButton.disabled = false;
        schedule(0);
      }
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
      ${button("Unggah foto antrean berikutnya",'id="field-prepare-evidence" data-field-prepare hidden')}
      <small id="field-prepare-status" role="status"></small>
      ${button("Sinkronkan tanpa foto opsional",'id="field-optional-photo" data-field-optional-photo hidden')}
      ${button("Login kembali",'id="field-login" data-action="field-login" hidden')}
      ${button("Reset sesi",'id="field-local-reset" data-action="inspect-local-outlet" hidden')}
      ${button("Ambil ulang selfie check-out",'id="field-checkout-retake" data-field-retake-checkout hidden')}
      ${galleryPicker("CHECKOUT","selfie","Selfie check-out",true)}</div>`;
  }
  function form(type, body, label) {
    return `<form data-field-form="${e(type)}">${body}<button class="btn btn-primary" type="submit">${e(label)}</button></form>`;
  }

  function giftIcon(key) {
    if (!Object.prototype.hasOwnProperty.call(rules.gifts,key)) return "";
    return `<img class="field-gift-icon" src="assets/gimmicks/${e(key)}.webp" width="40" height="40" alt="" decoding="async">`;
  }

  function groupInputs(group, values, labels, showGiftIcons = group === "gimmick") {
    return `<div class="field-count-grid">${Object.entries(values).map(([key,value]) =>
      `<label class="field"><span class="field-stock-label">${showGiftIcons ? giftIcon(key) : ""}${e(labels[key] || key)}</span>
        <input type="number" min="0" max="${["closing","cups"].includes(group) ? Number(value) : 1000000}" step="1"
          name="${e(group + "/" + key)}" value="${group === "closing" ? value : 0}" required inputmode="numeric">
      </label>`).join("")}</div>`;
  }

  function openingProducts(catalog) {
    const renderRow = ([sku,item]) => `<div class="field-price-row" data-price-row>
      <strong>${e(item.name)} <small>· ${e(sku)}</small></strong>
      <label class="field"><span>Stok awal</span>
        <input type="number" name="selling/${e(sku)}" value="0" min="0" max="1000000" step="1" required inputmode="numeric" data-opening-qty>
      </label>
      <label class="field" data-opening-price-label hidden><span>Harga jual per unit (Rp)</span>
        <input type="number" name="prices/${e(sku)}" min="1" max="1000000000" step="1" inputmode="numeric" disabled data-opening-price>
      </label></div>`;
    return `<p class="subhead">Biarkan 0 untuk produk yang tidak tersedia. Isi harga jual pada setiap produk yang memiliki stok.</p>
      <div class="field-prices">${Object.entries(catalog).map(renderRow).join("")}</div>`;
  }

  function closingSellingInputs(expected, labels) {
    const canRecordSurplus = account.sellingReconciliation;
    return `<p class="subhead">Isi jumlah fisik. Selisih dihitung dari stok fisik dikurangi stok sistem.</p>
      <div class="field-count-grid">${Object.entries(expected).map(([sku,quantity]) =>
        `<label class="field"><span class="field-stock-label">${e(labels[sku] || sku)}</span>
          <small>Stok sistem ${format(quantity)} pcs</small>
          <input type="number" min="0" max="${canRecordSurplus ? 1000000 : quantity}" step="1" inputmode="numeric" required
            aria-label="Stok fisik ${e(labels[sku] || sku)}" name="selling/${e(sku)}" value="${quantity}" data-closing-expected="${quantity}">
          <small data-closing-difference>Selisih 0 pcs</small>
        </label>`).join("")}</div>`;
  }

  function stockView(type) {
    const current = state();
    const close = type === "CLOSING";
    const productNames = Object.fromEntries(Object.entries(current.config.catalog).map(([sku,item]) => [sku,item.name + " · " + sku]));
    const groups = [
      ["selling","Selling", close ? current.stock.selling : Object.fromEntries(Object.keys(productNames).map(sku => [sku,0])),productNames],
      ["sampling",close ? "Sampling · cup ekuivalen" : "Sampling · pack", close ? current.stock.sampling : Object.fromEntries(Object.keys(rules.samples).map(key=>[key,0])),rules.samples],
      ["gimmick","Gimmick", close ? current.stock.gimmick : Object.fromEntries(Object.keys(rules.gifts).map(key=>[key,0])),rules.gifts]
    ];
    const content = groups.map(([key,label,values,labels]) => `<fieldset><legend>${e(label)}</legend>
      ${!close && key === "selling" && current.config.workflowVersion
        ? openingProducts(current.config.catalog)
        : close && key === "selling" ? closingSellingInputs(values,labels)
        : groupInputs(close ? "closing" : "opening", values, labels, key === "gimmick").replaceAll(close ? 'name="closing/' : 'name="opening/', 'name="' + key + '/')}
      ${photoField(type,key,"Foto fisik " + key)}</fieldset>`).join("");
    const notes = close ? `<label class="field">Promo Kompetitor<textarea name="promo" maxlength="1000" required placeholder="Isi Tidak ada jika nihil"></textarea></label>
      <label class="field">Issue<textarea name="issue" maxlength="1000" required placeholder="Isi Tidak ada jika nihil"></textarea></label>` : "";
    return section(titles[type],form(type,content+notes,close ? "Simpan stok akhir" : "Simpan stok awal"));
  }

  function checkinView() {
    if (!account) return section("Menyiapkan penugasan", "<p>Hubungkan aplikasi untuk mengambil akun, waktu server, dan konfigurasi outlet.</p>");
    if (account.legacyShift) return section("Sesi outlet versi sebelumnya", "<p>Sesi outlet lama harus diselesaikan sebelum memulai alur operasional baru.</p>");
    const options = account.stores.map(row => `<option value="${e(row.storeId)}" ${String(row.storeId) === chosenStore ? "selected" : ""}>${e(row.storeName)}</option>`).join("");
    const selected = store()?.program?.config;
    const outlet = profile?.outletClaim ? `<p><strong>${e(selected?.storeName || store()?.storeName || "")}</strong> · ${e(selected?.kp || "")}</p><p>${e(profile.name)}</p>`
      : `<label class="field">Outlet penugasan<select id="field-store">${options || '<option value="">Belum ada penugasan</option>'}</select></label>`;
    const body = outlet + `<p class="subhead">Ambil atau unggah selfie check-in. GPS direkam otomatis.</p>
      ${selected ? form("CHECKIN",photoField("CHECKIN","selfie","Selfie check-in"),"Simpan check-in") : "<p>Konfigurasi target, TL, dan SKU outlet belum lengkap.</p>"}`;
    return section("Check-in",body);
  }

  function luckyDraftKey(id) { return "campina_lucky/" + profile?.userId + "/" + id; }

  function saveLuckyDraft(id, value) {
    try {
      const key = luckyDraftKey(id);
      if (value) localStorage.setItem(key,JSON.stringify(value));
      else localStorage.removeItem(key);
    } catch {
      console.warn("Campina POS: Lucky Dip draft write failed.");
    }
  }

  function restoreLuckyDraft(id, count) {
    if (luckyDraftId === id) return;
    luckyDraftId = id;
    luckyCounts = {};
    try {
      const saved = JSON.parse(localStorage.getItem(luckyDraftKey(id)) || "null");
      if (Array.isArray(saved) && saved.length === count) {
        for (const key of saved) {
          if (key === "no-prize" || Object.hasOwn(rules.gifts,key)) luckyCounts[key] = (luckyCounts[key] || 0) + 1;
        }
      } else if (saved?.count === count) {
        for (const [key,qty] of Object.entries(saved.counts || {})) {
          if ((key === "no-prize" || Object.hasOwn(rules.gifts,key)) && Number.isSafeInteger(qty) && qty >= 0 && qty <= count) {
            luckyCounts[key] = qty;
          }
        }
      }
    } catch {
      console.warn("Campina POS: Lucky Dip draft could not be read.");
    }
  }

  function luckyTotal() {
    return Object.values(luckyCounts).reduce((sum,qty) => sum + qty,0);
  }

  function luckyView() {
    const current = state();
    const sugarconeInDraw = current.pending.luckyOneToOne || account.sugarconeInDraw === true;
    const draw = rules.manualLuckyPreview(current,sugarconeInDraw);
    const ruleInput = sugarconeInDraw ? '<input type="hidden" name="sugarconeInDraw" value="yes">' : "";
    const refill = button("Refill gimmick",'data-field-mode="REFILL"') +
      (account.stockAdjustment ? button("Kelola Stok",'data-field-mode="STOCK_ADJUST"') : "");
    if (mode === "STOCK_ADJUST" && account.stockAdjustment) return stockAdjustmentView();
    if (mode === "REFILL") return refillView();
    if (!account.manualLucky) return section("Lucky Dip", "<p>Sinkronkan aplikasi untuk mencatat hasil Lucky Dip.</p>");
    if (draw.error) return section("Lucky Dip",`<p>${e(draw.error)}</p>${refill}`);
    if (!draw.count) return section("Lucky Dip", form("LUCKY",ruleInput + "<p>Struk ini tidak memuat SKU promo. Tidak ada undian atau gimmick yang perlu dicatat.</p>","Kembali ke POS"));
    restoreLuckyDraft(current.pending.saleOperationId,draw.count);
    const keys = ["no-prize",...Object.keys(rules.gifts).filter(key => sugarconeInDraw || key !== "sugarcone")];
    const cards = keys.map(key => {
      const isNoPrize = key === "no-prize";
      const label = isNoPrize ? "Belum beruntung" : rules.gifts[key];
      const capacity = isNoPrize ? draw.count : draw.inventory[key];
      const qty = luckyCounts[key] || 0;
      return `<li class="lucky-card" data-lucky-card>
        <div class="lucky-card-art">${isNoPrize ? icon("basket") : giftIcon(key)}</div>
        <label class="lucky-card-title" for="lucky-qty-${key}">${e(label)}</label>
        <small>${isNoPrize ? "Tanpa hadiah" : "Stok " + format(capacity)}</small>
        <div class="pos-stepper pos-card-stepper">
          <button type="button" data-lucky-step="-1" aria-label="Kurangi ${e(label)}">−</button>
          <input id="lucky-qty-${key}" type="text" inputmode="numeric" autocomplete="off"
            data-lucky-qty="${key}" data-lucky-stock="${capacity}" value="${qty}">
          <button type="button" data-lucky-step="1" aria-label="Tambah ${e(label)}">+</button>
        </div>
      </li>`;
    }).join("");
    const summary = format(draw.count) + " kesempatan Lucky Dip" +
      (sugarconeInDraw ? "" : " · " + format(draw.direct) + " Sugarcone bonus langsung");
    return section("Lucky Dip",form("LUCKY",`${ruleInput}<p class="field-gift-summary">${icon("basket")}<span>${e(summary)}</span></p>
      <p class="subhead">Masukkan jumlah per hadiah sesuai hasil undian. Gunakan Belum beruntung untuk undian tanpa hadiah.</p>
      <div data-lucky-panel data-lucky-count="${draw.count}">
        <p id="field-lucky-progress" role="status"></p>
        ${button("Isi sisa sebagai Belum beruntung",'data-lucky-fill')}
        <ul class="lucky-card-grid">${cards}</ul>
        <p data-lucky-error role="status" class="subhead" hidden></p>
      </div>
      ${photoField("LUCKY","gift","Foto bukti aktivitas Lucky Dip")}`,"Simpan dan kembali ke POS") + refill);
  }

  function updateLuckyControls(panel) {
    const total = luckyTotal();
    const remaining = Number(panel.dataset.luckyCount) - total;
    panel.querySelector("#field-lucky-progress").textContent = format(total) + " dari " +
      format(Number(panel.dataset.luckyCount)) + " undian tercatat · " +
      (remaining >= 0 ? "Sisa " + format(remaining) : "Kelebihan " + format(-remaining));
    panel.querySelector("[data-lucky-fill]").disabled = remaining <= 0 || Boolean(panel.querySelector("input:invalid"));
    for (const card of panel.querySelectorAll("[data-lucky-card]")) {
      const input = card.querySelector("[data-lucky-qty]");
      const qty = luckyCounts[input.dataset.luckyQty] || 0;
      card.querySelector('[data-lucky-step="-1"]').disabled = qty === 0 && input.validity.valid;
      card.querySelector('[data-lucky-step="1"]').disabled = remaining <= 0 || qty >= Number(input.dataset.luckyStock);
    }
    const invalid = panel.querySelector("input:invalid");
    const feedback = panel.querySelector("[data-lucky-error]");
    feedback.hidden = !invalid;
    feedback.textContent = invalid?.validationMessage || "";
  }

  function setLuckyQty(input, qty, panel, resetInput = false) {
    const key = input.dataset.luckyQty;
    const previous = luckyCounts[key] || 0;
    const count = Number(panel.dataset.luckyCount);
    const error = !Number.isSafeInteger(qty) || qty < 0 ? "Masukkan angka bulat 0 atau lebih."
      : qty > Number(input.dataset.luckyStock) ? "Jumlah melebihi stok hadiah yang tersedia."
      : qty > previous && luckyTotal() - previous + qty > count ? "Jumlah hasil melebihi kesempatan undian." : "";
    input.setCustomValidity(error);
    if (!error) {
      luckyCounts[key] = qty;
      if (resetInput) input.value = String(qty);
      saveLuckyDraft(luckyDraftId,{count,counts:luckyCounts});
    }
    updateLuckyControls(panel);
  }

  function stockAdjustmentView() {
    const current = state();
    const sections = [
      ["selling","Selling","pcs",Object.fromEntries(Object.entries(current.config.catalog).map(([sku,product]) => [sku,product.name + " · " + sku]))],
      ["sampling","Sampling","cup",rules.samples],
      ["gimmick","Gimmick","pcs",rules.gifts]
    ];
    const inputs = sections.map(([group,title,unit,labels]) => `<fieldset><legend>${title} (${unit})</legend>
      <div class="field-count-grid">${Object.entries(current.stock[group]).map(([key,qty]) => {
        const label = labels[key] || key;
        const needsPrice = group === "selling" && !(current.config.catalog[key].price > 0);
        return `<div class="field-price-row" data-stock-row>
          <label class="field"><span>${e(label)}</span><small>Saldo sebelum koreksi ${format(qty)} ${unit}</small>
            <input type="number" data-stock-current="${qty}" data-stock-group="${group}" data-stock-key="${e(key)}"
              value="${qty}" min="0" max="1000000" step="1" inputmode="numeric" required>
          </label>
          ${needsPrice ? '<label class="field" data-stock-price-label hidden><span>Harga jual per unit (Rp)</span><input type="number" min="1" max="1000000000" step="1" inputmode="numeric" data-stock-price disabled></label>' : ""}
        </div>`;
      }).join("")}</div></fieldset>`).join("");
    const last = current.lastStockAdjustment;
    return section("Kelola Stok",`<p class="subhead">Isi saldo fisik yang tersisa saat ini. Penjualan, sampling, dan hadiah yang sudah dicatat tetap dihitung.</p>
      ${last ? `<p class="subhead">Koreksi terakhir · ${format(last.items)} item · ${e(last.reason)}</p>` : ""}
      ${form("STOCK_ADJUST",inputs + '<label class="field">Alasan koreksi<textarea name="reason" maxlength="300" required></textarea></label>',"Simpan koreksi stok")}
      ${button("Kembali",'data-field-mode="POS"')}`);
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
        ${button("Simpan foto",'data-field-save-photo="' + e(photo.id) + '"')}</div>`).join("") : "<p>Belum ada foto pada tanggal ini.</p>";
  }

  function salesSummary(current) {
    const day = rules.dayTotals(current, Date.now());
    const sales = Object.entries(day.sales);
    const qty = sales.reduce((sum,[,line]) => sum + line.qty,0);
    const value = sales.reduce((sum,[,line]) => sum + line.qty * line.price,0);
    const { samples:sampling, gifts } = day;
    const date = new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Jakarta",dateStyle:"medium"}).format(Date.parse(day.date + "T12:00:00+07:00"));
    const target = current.config.target;
    const achievement = target > 0 ? format(Math.round(value / target * 1000) / 10) + "%" : "—";
    return section("Summary Penjualan",`<p>${e(date)} · ${e(current.config.storeName)}</p>
      <p id="field-summary-sync" role="status"></p>
      <dl class="field-summary-metrics">
        <div><dt>Total terjual</dt><dd>${format(qty)} pcs</dd></div>
        <div><dt>Nilai penjualan</dt><dd>Rp ${format(value)}</dd></div>
        <div><dt>Ach target</dt><dd>${achievement}</dd></div>
        <div><dt>Sampling</dt><dd>${format(sampling)} cup</dd></div>
        <div><dt>Gimmick keluar</dt><dd>${format(gifts)} pcs</dd></div>
      </dl>
      ${sales.length ? `<ul class="field-summary-items">${sales.map(([sku,line]) =>
        `<li><span>${e(line.name)} · ${e(sku)}</span><strong>${format(line.qty)} pcs</strong></li>`).join("")}</ul>` : "<p>Belum ada penjualan pada sesi outlet ini hari ini.</p>"}
      ${button("Kembali ke aktivitas",'data-field-mode="POS"')}`);
  }

  function render(sale) {
    const current = state();
    const phase = current?.phase;
    let body;
    if (profile?.outletClaim && account?.queue.some(event => event.type === "CHECKIN")) {
      body = section("Check-in", "<p>Menunggu konfirmasi check-in dari server. Stok awal akan terbuka otomatis.</p>");
    } else if (!phase) body = checkinView();
    else if (mode === "SUMMARY") body = salesSummary(current);
    else if (phase === "CLOSED") {
      const text = rules.report(current);
      body = mode === "ARCHIVE" ? archiveView() : section("Sesi outlet selesai",`<pre class="field-report">${e(text)}</pre>
        <a class="btn btn-primary" id="field-report-whatsapp" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener" ${pending() ? "hidden" : ""}>Buka WhatsApp</a>
        <p class="subhead">Buka report ini dari perangkat yang sama dan kirim via WhatsApp dari mana saja.</p>
        <p id="field-report-pending" ${pending() ? "" : "hidden"}>Report siap dikirim setelah check-out tersinkron.</p>
        ${button("Arsip foto",'data-field-mode="ARCHIVE"')}
        ${button("Selesai dan keluar",'id="field-finish" data-action="logout"' + (pending() ? " disabled" : ""))}`);
      if (mode === "ARCHIVE") body += button("Laporan WhatsApp",'data-field-mode="POS"');
    }
    else if (phase === "OPENING") body = stockView("OPENING");
    else if (phase === "LUCKY") body = luckyView();
    else if (phase === "BREAK") body = section("Istirahat",form("RESUME","<p>Sesi outlet dijeda. Lanjutkan untuk membuka POS dan Sampling.</p>","Lanjutkan sesi outlet"));
    else if (phase === "CHECKOUT") body = section("Check-out",form("CHECKOUT","<p>Ambil atau unggah selfie check-out. Setelah tersinkron, report WhatsApp dapat dikirim dari mana saja.</p>" + photoField("CHECKOUT","selfie","Selfie check-out"),"Simpan check-out"));
    else {
      const controls = [["POS","Input Sales","receipt"],["SAMPLE","Free Sampling","package"],["REFILL","Refill","plus"],
        ...(account.stockAdjustment ? [["STOCK_ADJUST","Kelola Stok","package"]] : []),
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
      else if (mode === "STOCK_ADJUST" && account.stockAdjustment) body = stockAdjustmentView();
      else if (mode === "ARCHIVE") body = archiveView();
      else body = sale();
      body = menu + body;
    }
    if (current && mode !== "SUMMARY" && !account.queue.some(event => event.type === "CHECKIN")) {
      body = button("Summary Penjualan",'data-field-mode="SUMMARY"') + body;
    }
    const outlet = current?.config || store()?.program?.config;
    const checkin = !phase;
    const heading = checkin ? "Check-in outlet" : phase === "ACTIVE" ? phases.ACTIVE : (outlet?.storeName || "Sesi Outlet SPG");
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
      if (target.hasAttribute("data-field-prepare")) prepareLaterEvidence();
      if (target.hasAttribute("data-field-optional-photo")) removeOptionalPhoto();
      if (target.dataset.fieldCamera) camera(target.dataset.fieldCamera,target.dataset.fieldSlot);
      if (target.hasAttribute("data-field-retake-checkout") && recoverPhoto) camera(recoverPhoto.type,recoverPhoto.slot,recoverPhoto.id);
      if (!staging && (target.dataset.luckyStep || target.hasAttribute("data-lucky-fill"))) {
        const panel = target.closest("[data-lucky-panel]");
        if (target.disabled || !panel) return;
        if (target.hasAttribute("data-lucky-fill")) {
          const input = panel.querySelector('[data-lucky-qty="no-prize"]');
          setLuckyQty(input,(luckyCounts["no-prize"] || 0) + Number(panel.dataset.luckyCount) - luckyTotal(),panel,true);
        } else {
          const input = target.closest("[data-lucky-card]").querySelector("[data-lucky-qty]");
          const qty = luckyCounts[input.dataset.luckyQty] || 0;
          setLuckyQty(input,Math.max(0,qty + Number(target.dataset.luckyStep)),panel,true);
        }
        return;
      }
      if (target.dataset.fieldMode && !staging) { mode = target.dataset.fieldMode; redraw(); }
      if (target.hasAttribute("data-field-retry")) retrySync();
      if (target.dataset.fieldSavePhoto) {
        const photo = archivePhotos.get(target.dataset.fieldSavePhoto);
        if (photo?.owner === profile?.userId) sharePhoto(photo);
      }
    });
    root.addEventListener("input",event => {
      const input = event.target;
      if (input.matches("[data-lucky-qty]")) {
        const raw = input.value.trim();
        setLuckyQty(input,/^\d*$/.test(raw) ? Number(raw) : NaN,input.closest("[data-lucky-panel]"));
        return;
      }
      if (input.matches("[data-stock-current]")) {
        const label = input.closest("[data-stock-row]").querySelector("[data-stock-price-label]");
        if (label) {
          const needs = input.valueAsNumber > 0 && input.valueAsNumber !== Number(input.dataset.stockCurrent);
          const price = label.querySelector("[data-stock-price]");
          label.hidden = price.disabled = !needs;
          price.required = needs;
        }
        return;
      }
      if (input.matches("[data-closing-expected]")) {
        const delta = input.valueAsNumber - Number(input.dataset.closingExpected);
        input.closest("label").querySelector("[data-closing-difference]").textContent =
          input.validity.valid && Number.isInteger(delta) ? "Selisih " + (delta > 0 ? "+" : "") + format(delta) + " pcs" : "Selisih —";
        return;
      }
      if (!input.matches("[data-opening-qty]")) return;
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
      if (event.target.id === "field-store") { chosenStore = event.target.value; redraw(); }
      if (event.target.id === "field-archive-date") archive().catch(error => notify(error.message,"error"));
    });
    root.addEventListener("keydown",event => {
      if (event.key === "Enter" && event.target.matches("[data-lucky-qty]")) {
        event.preventDefault();
        if (event.target.reportValidity()) event.target.blur();
      }
    });
    root.addEventListener("submit",event => {
      const type = event.target.dataset.fieldForm;
      if (!type) return;
      event.preventDefault();
      const fields = new FormData(event.target);
      if (type === "STOCK_ADJUST") {
        const changes = [...event.target.querySelectorAll("[data-stock-current]")].flatMap(input => {
          const {stockCurrent,stockGroup:group,stockKey:key} = input.dataset;
          const from = Number(stockCurrent), to = input.valueAsNumber;
          if (from === to) return [];
          const price = input.closest("[data-stock-row]").querySelector("[data-stock-price]:enabled");
          return [{group,key,from,to,...(price ? {price:price.valueAsNumber} : {})}];
        });
        return commit(type,{reason:String(fields.get("reason") || "").trim(),changes});
      }
      let payload = {};
      if (type === "LUCKY") {
        const current = state();
        const sugarconeInDraw = fields.get("sugarconeInDraw") === "yes";
        const draw = rules.manualLuckyPreview(current,sugarconeInDraw);
        if (draw.error) return notify(draw.error,"error");
        if (draw.count && luckyTotal() !== draw.count) {
          return notify("Jumlah hasil harus sama dengan " + format(draw.count) + " undian. Isi sisa sebagai Belum beruntung jika sesuai hasil.","error");
        }
        if (draw.count && Object.entries(luckyCounts).some(([key,qty]) =>
          qty > 0 && key !== "no-prize" && (!draw.available.includes(key) || qty > draw.inventory[key]))) {
          return notify("Sesuaikan jumlah hadiah dengan stok yang tersedia.","error");
        }
        const luckyOutcomes = draw.count
          ? Object.entries(luckyCounts).flatMap(([key,qty]) => Array(qty).fill(key)) : [];
        payload = { luckyOutcomes, ...(sugarconeInDraw ? {sugarconeInDraw:true} : {}) };
      }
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
    const luckyPanel = root.querySelector("[data-lucky-panel]");
    if (luckyPanel) updateLuckyControls(luckyPanel);
    archive().catch(error => notify(error.message,"error"));
  }

  return { clear,start,cachedProfile,inspectLocalOutlet,listResetArchives,archiveOutlet,archivedOutletActivity,archivedOutletPhoto,schedule,resume,retrySync,showAuthFailure,updateStatus,stopCamera,render,bind,photoField,sellingProducts,pending,canAbandonClaim:() => claimExpired,
    loadingLocal:() => localLoading, storageReady:() => Boolean(account),
    sale:(items,receipt) => commit("SALE",{ items, ...receipt, ...(account?.luckyOneToOne ? {luckyOneToOne:true} : {}) }), available:sku => state()?.stock?.selling[sku] || 0,
    active:() => Boolean(profile), state };
}
