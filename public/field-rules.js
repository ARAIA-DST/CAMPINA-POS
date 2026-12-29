/* Shared operation rules. Keep Apps Script and PWA copies identical. */
const CampinaFieldRules = (() => {
  const samples = Object.freeze({ neapolitan:"Neapolitan", cookie:"Chocolate Cookie Creamy", blueberry:"Blueberry Choco Chunk" });
  const gifts = Object.freeze({ sugarcone:"Sugarcone", creamBag:"Cream Bag", mangkok:"Mangkok", sticker:"Sticker", sendok:"Sendok Stainless", ganci:"Ganci", magnet:"Magnet Acrylic", koper:"Koper" });
  const categories = ["selling", "sampling", "gimmick"];
  const slots = {
    CHECKIN:["selfie"], OPENING:categories, SALE:["receipt"], LUCKY:["gift"], SAMPLE:[],
    BREAK:["selfie"], RESUME:[], STOCK_ADJUST:[], REFILL:["delivery","stock"], CLOSING:categories, CHECKOUT:["selfie"]
  };
  // Slot codes are stable storage values. Zero means "Belum Beruntung".
  const drawKeys = ["","sugarcone","creamBag","mangkok","sticker","sendok","ganci","magnet","koper"];
  function encodeDraws(draws) {
    return draws.map(key => String(drawKeys.indexOf(key))).join("");
  }
  function decodeDraws(codes) {
    if (typeof codes !== "string" || !/^[0-8]{0,10000}$/.test(codes)) return null;
    return Array.from(codes, code => drawKeys[Number(code)]);
  }
  function wibDay(at) { return new Date(at + 7 * 3600000).toISOString().slice(0,10); }
  function dayTotals(state, at) {
    const date = wibDay(at);
    if (state.daily?.date === date) return state.daily;
    if (!state.daily && wibDay(state.startedAt) === date && wibDay(state.lastAt) === date) {
      return { date, sales:copy(state.sales), samples:Object.values(state.sampling).reduce((a,b) => a+b,0),
        gifts:Object.values(state.gifts).reduce((a,b) => a+b,0) };
    }
    return { date, sales:{}, samples:0, gifts:0 };
  }
  const copy = value => JSON.parse(JSON.stringify(value));
  const require = (condition, message) => { if (!condition) throw new Error(message); };
  function qty(value, max = 1000000) {
    require(typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max, "Jumlah stok atau produk tidak valid.");
    return value;
  }
  function counts(values, keys) {
    require(values && typeof values === "object" && !Array.isArray(values) &&
      Object.keys(values).length === keys.length, "Lengkapi seluruh jumlah pada formulir.");
    return Object.fromEntries(keys.map(key => [key, qty(values[key])]));
  }
  function remaining(state, group, key, quantity) {
    const available = state.stock[group][key];
    require(Number.isInteger(available) && available >= quantity, "Stok " + key + " tidak mencukupi.");
    state.stock[group][key] -= quantity;
  }
  function mix(text) {
    let value = 2166136261;
    for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
    return value >>> 0;
  }
  function winning(seed, index) {
    const positions = Array.from({ length:30 }, (_, i) => i < 8);
    let random = mix(seed + "/" + Math.floor(index / 30)) || 1;
    for (let i = 29; i > 0; i--) {
      random ^= random << 13;
      random ^= random >>> 17;
      random ^= random << 5;
      const slot = (random >>> 0) % (i + 1);
      [positions[i], positions[slot]] = [positions[slot], positions[i]];
    }
    return positions[index % 30];
  }
  function luckyPreview(state) {
    const direct = state.pending.eligible;
    const inventory = { ...state.stock.gimmick };
    if (direct > inventory.sugarcone) return { error:"Stok Sugarcone kurang. Catat refill sebelum menyelesaikan Lucky Dip." };
    const wins = Array.from({ length:Math.min(direct, 10) }, (_, i) => winning(state.config.poolSeed,state.cursor + i));
    const available = Object.keys(gifts).filter(key => key !== "sugarcone" && inventory[key] > 0);
    const inventoryTotal = available.reduce((total,key) => total + inventory[key],0);
    if (inventoryTotal < wins.filter(Boolean).length) {
      return { error:"Stok gimmick undian kurang untuk hasil yang menang. Catat refill." };
    }
    return { direct, wins, available, inventory };
  }
  function lucky(state, choices) {
    const preview = luckyPreview(state);
    if (preview.error) return preview;
    const { direct, wins, available, inventory } = preview;
    if (choices !== undefined && (!Array.isArray(choices) || choices.length !== wins.filter(Boolean).length)) {
      return { error:"Pilih satu gimmick untuk setiap hasil yang menang." };
    }
    const draws = [];
    let choiceIndex = 0;
    inventory.sugarcone -= direct;
    for (let i = 0; i < wins.length; i++) {
      if (!wins[i]) { draws.push(""); continue; }
      const inStock = available.filter(key => inventory[key] > 0);
      // Older offline events did not include a choice and keep their original assignment.
      const key = choices === undefined
        ? inStock[mix(state.config.poolSeed + "/gift/" + (state.cursor + i)) % inStock.length]
        : choices[choiceIndex++];
      if (!inStock.includes(key)) return { error:"Pilih gimmick yang masih tersedia. Periksa jumlah stok atau catat refill." };
      inventory[key]--;
      draws.push(key);
    }
    return { draws, direct, inventory };
  }
  function manualLuckyPreview(state, sugarconeInDraw = false) {
    // Queued and historical events without the new flag keep their original stock movement.
    const direct = sugarconeInDraw ? 0 : state.pending.eligible;
    const inventory = { ...state.stock.gimmick };
    if (direct > inventory.sugarcone) return { error:"Stok Sugarcone kurang. Catat refill sebelum menyelesaikan Lucky Dip." };
    const available = Object.keys(gifts).filter(key => (sugarconeInDraw || key !== "sugarcone") && inventory[key] > 0);
    return { direct, count:state.pending.luckyOneToOne ? state.pending.eligible : Math.min(state.pending.eligible,10), available, inventory };
  }

  function manualLucky(state, outcomes, sugarconeInDraw) {
    const preview = manualLuckyPreview(state,sugarconeInDraw);
    if (preview.error) return preview;
    const { direct, count, available, inventory } = preview;
    if (!Array.isArray(outcomes) || outcomes.length !== count) {
      return { error:"Pilih hasil setiap undian." };
    }
    inventory.sugarcone -= direct;
    const draws = [];
    for (const choice of outcomes) {
      if (choice === "no-prize") { draws.push(""); continue; }
      if (!available.includes(choice) || inventory[choice] <= 0) {
        return { error:"Pilih gimmick yang tersedia atau Belum beruntung sesuai hasil undian." };
      }
      inventory[choice]--;
      draws.push(choice);
    }
    return { direct, draws, inventory };
  }

  function validLocation(geo) {
    return Boolean(geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lng) &&
      Math.abs(geo.lat) <= 90 && Math.abs(geo.lng) <= 180 &&
      Number.isFinite(geo.accuracy) && geo.accuracy >= 0 && geo.accuracy <= 20000);
  }

  function outletDistance(outlet, geo) {
    const { latitude, longitude } = outlet;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || (latitude === 0 && longitude === 0)) return NaN;
    const rad = value => value * Math.PI / 180;
    const a = Math.sin(rad(geo.lat-latitude)/2)**2 +
      Math.cos(rad(geo.lat))*Math.cos(rad(latitude))*Math.sin(rad(geo.lng-longitude)/2)**2;
    return 2*6371000*Math.asin(Math.min(1,Math.sqrt(a)));
  }

  function photoSlots(type, state) {
    if (type === "LUCKY" && !state?.pending?.eligible) return [];
    if (type === "SALE") return ["receipt","activity"];
    if (type === "SAMPLE") return ["activity"];
    return slots[type] || [];
  }
  function requiredSlots(type, state) {
    const available = photoSlots(type,state);
    if (!state?.config.workflowVersion) return available.filter(slot => slot !== "activity");
    const exempt = ["OPENING","SALE","LUCKY","SAMPLE","CLOSING"];
    return state.config.phonePolicy === "RESTRICTED" && exempt.includes(type) ? [] : available;
  }
  function initialize(event, config) {
    require(event.type === "CHECKIN" && event.seq === 0 && event.shiftId === event.id, "Urutan check-in tidak valid.");
    return {
      shiftId:event.shiftId, startedAt:event.at, lastAt:event.at, seq:0, phase:"OPENING", config:copy(config),
      cursor:config.poolOffset, stock:null, closing:null, pending:null, lastLucky:null, sales:{},
      daily:{date:wibDay(event.at),sales:{},samples:0,gifts:0},
      sampling:Object.fromEntries(Object.keys(samples).map(key => [key, 0])),
      gifts:Object.fromEntries(Object.keys(gifts).map(key => [key, 0])), notes:null
    };
  }
  function apply(previous, event) {
    require(previous && previous.shiftId === event.shiftId && event.seq === previous.seq + 1 &&
      event.at >= previous.lastAt, "Urutan aktivitas berubah. Sinkronkan shift yang aktif.");
    const s = copy(previous);
    const p = event.payload || {};
    s.daily = dayTotals(s,event.at);
    const phase = s.phase;
    switch (event.type) {
      case "OPENING": {
        require(phase === "OPENING", "Stok awal hanya dapat dicatat setelah check-in.");
        s.stock = {
          selling:counts(p.selling, Object.keys(s.config.catalog)),
          sampling:counts(p.sampling, Object.keys(samples)),
          gimmick:counts(p.gimmick, Object.keys(gifts))
        };
        if (s.config.workflowVersion) {
          const stocked = Object.keys(s.stock.selling).filter(sku => s.stock.selling[sku] > 0);
          require(p.prices && typeof p.prices === "object" && !Array.isArray(p.prices) &&
            Object.keys(p.prices).length === stocked.length, "Isi harga jual setiap produk yang memiliki stok.");
          Object.values(s.config.catalog).forEach(product => { product.price = 0; });
          stocked.forEach(sku => {
            const price = p.prices[sku];
            require(Number.isSafeInteger(price) && price > 0 && price <= 1e9, "Harga jual wajib diisi untuk " + s.config.catalog[sku].name + ".");
            s.config.catalog[sku].price = price;
          });
        }
        Object.keys(samples).forEach(key => { s.stock.sampling[key] = qty(s.stock.sampling[key], 40000) * 25; });
        s.phase = "ACTIVE";
        break;
      }
      case "SALE": {
        require(phase === "ACTIVE", "POS hanya tersedia setelah stok awal dan saat shift aktif.");
        require(Array.isArray(p.items) && p.items.length && p.items.length <= 100, "Masukkan produk dalam transaksi.");
        const used = new Set();
        let total = 0;
        let eligible = 0;
        p.items.forEach(item => {
          const sku = item.sku;
          require(Object.prototype.hasOwnProperty.call(s.config.catalog, sku) && !used.has(sku), "SKU transaksi tidak valid atau ganda.");
          used.add(sku);
          const amount = qty(item.qty, 9999);
          require(amount > 0, "Jumlah jual minimal satu unit.");
          total += amount;
          remaining(s, "selling", sku, amount);
          const line = s.sales[sku] || { name:s.config.catalog[sku].name, price:s.config.catalog[sku].price, qty:0 };
          line.qty += amount;
          const dayLine = s.daily.sales[sku] || { name:line.name, price:line.price, qty:0 };
          dayLine.qty += amount;
          s.daily.sales[sku] = dayLine;
          s.sales[sku] = line;
          if (s.config.eligible.includes(sku)) eligible += amount;
        });
        require(total <= 10000, "Jumlah transaksi melebihi 10.000 unit.");
        s.pending = { saleOperationId:event.id, eligible, ...(p.luckyOneToOne === true ? { luckyOneToOne:true } : {}) };
        s.phase = "LUCKY";
        break;
      }
      case "LUCKY": {
        require(phase === "LUCKY", "Lucky Dip hanya tersedia setelah transaksi.");
        if (s.pending.luckyOneToOne) {
          require(Array.isArray(p.luckyOutcomes) && p.sugarconeInDraw === true,"Gunakan versi terbaru untuk mengisi semua slot Lucky Dip.");
        }
        const draw = p.luckyOutcomes === undefined ? lucky(s,p.giftChoices) : manualLucky(s,p.luckyOutcomes,p.sugarconeInDraw === true);
        require(!draw.error, draw.error);
        s.stock.gimmick = draw.inventory;
        s.gifts.sugarcone += draw.direct;
        s.daily.gifts += draw.direct;
        draw.draws.forEach(key => {
          if (key) { s.gifts[key]++; s.daily.gifts++; }
        });
        s.cursor += draw.draws.length;
        s.lastLucky = { draws:draw.draws, direct:draw.direct };
        s.pending = null;
        s.phase = "ACTIVE";
        break;
      }
      case "SAMPLE": {
        require(phase === "ACTIVE", "Sampling hanya dapat dicatat saat shift aktif.");
        const values = counts(p.cups, Object.keys(samples));
        require(Object.values(values).some(Boolean), "Masukkan minimal satu cup.");
        Object.entries(values).forEach(([key, amount]) => {
          remaining(s, "sampling", key, amount);
          s.sampling[key] += amount;
          s.daily.samples += amount;
        });
        break;
      }
      case "STOCK_ADJUST": {
        require(phase === "ACTIVE" || phase === "LUCKY", "Kelola stok hanya tersedia selama sesi outlet aktif.");
        const reason = typeof p.reason === "string" ? p.reason.trim() : "";
        require(reason.length > 0 && reason.length <= 300, "Isi alasan koreksi stok, maksimal 300 karakter.");
        require(Array.isArray(p.changes) && p.changes.length > 0 &&
          p.changes.length <= categories.reduce((sum, group) => sum + Object.keys(s.stock[group]).length,0),
          "Masukkan setidaknya satu perubahan stok yang valid.");
        const seen = new Set();
        for (const change of p.changes) {
          const {group,key,from,to,price} = change || {};
          require(categories.includes(group) && Object.prototype.hasOwnProperty.call(s.stock[group],key), "Produk atau kategori koreksi stok tidak valid.");
          const item = group + "/" + key;
          require(!seen.has(item), "Ada produk yang dikoreksi lebih dari sekali.");
          seen.add(item);
          require(from === s.stock[group][key], "Saldo " + key + " sudah berubah. Buka ulang Kelola Stok.");
          qty(to);
          require(to !== from, "Jumlah stok baru harus berbeda dari saldo sebelumnya.");
          if (group === "selling" && to > 0 && !(s.config.catalog[key].price > 0)) {
            require(Number.isSafeInteger(price) && price > 0 && price <= 1e9, "Isi harga jual untuk " + s.config.catalog[key].name + ".");
            s.config.catalog[key].price = price;
          } else require(price === undefined, "Harga produk yang sudah aktif tidak dapat diubah dari Kelola Stok.");
          s.stock[group][key] = to;
        }
        s.lastStockAdjustment = {at:event.at,reason,items:seen.size};
        break;
      }
      case "REFILL": {
        require(phase === "ACTIVE" || phase === "LUCKY", "Refill hanya tersedia dalam shift aktif.");
        const values = counts(p.gimmick, Object.keys(gifts));
        require(Object.values(values).some(Boolean), "Masukkan minimal satu gimmick.");
        Object.entries(values).forEach(([key, amount]) => { s.stock.gimmick[key] = qty(s.stock.gimmick[key] + amount); });
        break;
      }
      case "BREAK":
        require(phase === "ACTIVE", "Istirahat hanya tersedia saat shift aktif.");
        s.phase = "BREAK";
        break;
      case "RESUME":
        require(phase === "BREAK", "Tidak ada istirahat yang sedang berjalan.");
        s.phase = "ACTIVE";
        break;
      case "CLOSING": {
        require(phase === "ACTIVE", "Selesaikan aktivitas sebelum closing.");
        const notes = { promo:String(p.promo || "").trim(), issue:String(p.issue || "").trim() };
        require(notes.promo.length && notes.issue.length && notes.promo.length <= 1000 && notes.issue.length <= 1000, "Isi Promo Kompetitor dan Issue, maksimal 1.000 karakter per isian.");
        const closing = {};
        categories.forEach(group => {
          closing[group] = counts(p[group], Object.keys(s.stock[group]));
          if (group !== "selling") {
            Object.entries(closing[group]).forEach(([key, amount]) => {
              require(amount <= s.stock[group][key], "Stok akhir " + key + " melebihi stok tersedia (" + s.stock[group][key] + ").");
            });
          }
        });
        s.closing = closing;
        s.notes = notes;
        s.phase = "CHECKOUT";
        break;
      }
      case "CHECKOUT":
        require(phase === "CHECKOUT", "Selesaikan stok akhir sebelum check-out.");
        s.phase = "CLOSED";
        s.endedAt = event.at;
        break;
      default:
        throw new Error("Jenis aktivitas tidak dikenal.");
    }
    s.seq = event.seq;
    s.lastAt = event.at;
    return s;
  }
  const number = value => Number(value || 0).toLocaleString("id-ID", {maximumFractionDigits:2});
  function sellingReconciliation(state) {
    if (!state.closing?.selling) return [];
    return Object.entries(state.stock?.selling || {}).map(([sku, expected]) => {
      const physical = state.closing.selling[sku];
      return { sku, name:state.config.catalog[sku]?.name || sku, expected, physical, difference:physical - expected };
    });
  }

  function report(state) {
    require(state.phase === "CLOSED", "Check-out wajib selesai sebelum laporan dibuat.");
    const conf = state.config;
    const date = new Intl.DateTimeFormat("id-ID", { timeZone:"Asia/Jakarta", weekday:"long", day:"numeric", month:"long", year:"numeric" }).format(new Date(state.startedAt));
    const clean = value => String(value).replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "");
    const entries = Object.values(state.sales);
    const totalQty = entries.reduce((sum, line) => sum + line.qty, 0);
    const total = entries.reduce((sum, line) => sum + line.price * line.qty, 0);
    const cup = Object.values(state.sampling).reduce((sum, value) => sum + value, 0);
    return [
      "*DAILY REPORT SELLING EVENT CAMPINA NATARU PERIODE 2026/2027*", "", "*" + date + "*", "",
      "Nama SPG : " + conf.spgName, "Nama Store : " + conf.storeName, "Jam Kerja : " + conf.workHours, "Nama TL : " + conf.tlName, "",
      "Target : Rp " + number(conf.target), "Pencapaian : Rp " + number(total), "Ach : " + number(total / conf.target * 100) + " %", "",
      "*Note :*", "*Pembelian 1 pcs Take Home (Lucky Dip)*",
      ...(conf.normalPrice ? ["- Harga normal : Rp " + number(conf.normalPrice)] : []),
      ...(conf.promoPrice ? ["- Harga promo : Rp " + number(conf.promoPrice)] : []), "",
      "*Selling Campina Take Home :*", ...(entries.length ? entries.map(line => line.name + " : " + number(line.qty) + " pcs x Rp " + number(line.price) + " = Rp " + number(line.qty * line.price)) : ["0 pcs"]),
      "", "Total Selling Qty : " + number(totalQty) + " pcs", "Total Selling Value : Rp " + number(total), "",
      "*Sampling per/day : " + number(cup) + " cup*", "", "*Produk Sample Keluar :*",
      ...Object.entries(samples).map(([key, label]) => label + " : " + number(state.sampling[key])),
      "", "*Hadiah Keluar :*", ...Object.entries(gifts).map(([key, label], i) => (i + 1) + ". " + label + " : " + number(state.gifts[key])),
      "", "*Rekonsiliasi Stok Selling*",
      ...sellingReconciliation(state).map(({sku,name,expected,physical,difference}) =>
        "- " + name + " (" + sku + ") · Sistem " + number(expected) + " · Fisik " + number(physical) +
        " · Selisih " + (difference > 0 ? "+" : "") + number(difference)),
      "", "*Promo Kompetitor :*", state.notes.promo, "", "*Issue :*", state.notes.issue
    ].map(clean).join("\n");
  }
  return Object.freeze({ samples, gifts, categories, slots, validLocation, outletDistance, photoSlots, decodeDraws, encodeDraws, dayTotals, requiredSlots, initialize, apply, lucky, luckyPreview, manualLuckyPreview, sellingReconciliation, report });
})();
