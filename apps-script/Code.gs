/**
 * Hyundai Jogja – backend Google Apps Script (database: Google Sheets ini)
 *
 * Cara pasang (ringkas, detail di README.md):
 * 1. Buat Google Sheets baru → menu Ekstensi › Apps Script.
 * 2. Hapus isi Code.gs, tempel seluruh file ini, simpan.
 * 3. (Disarankan) Setelan proyek › Properti skrip, tambahkan:
 *      ADMIN_EMAIL        admin@hyundaijogja.com
 *      ADMIN_PASSWORD     password-baru-anda
 *      NOTIFY_EMAIL       email yang menerima notifikasi customer/test drive baru (opsional)
 *      ANTHROPIC_API_KEY  sk-ant-...  (opsional, mengaktifkan chat AI Claude)
 *      ANTHROPIC_MODEL    claude-haiku-5-5 (opsional)
 * 4. Terapkan › Deployment baru › Jenis: Aplikasi web
 *      Jalankan sebagai: Saya     Yang memiliki akses: Siapa saja
 * 5. Salin URL aplikasi web (…/exec) ke config.js → API_URL.
 */

var DEFAULT_ADMIN_EMAIL = 'admin@hyundaijogja.com';
var DEFAULT_ADMIN_PASSWORD = 'admin123';
var LEAD_HEAD = ['Waktu', 'ID', 'Nama', 'Email', 'WhatsApp', 'Media sosial', 'Unit diminati', 'Token'];
var TD_HEAD = ['Waktu', 'ID', 'Tanggal', 'Jam', 'Unit', 'Nama', 'Telepon', 'Email', 'Alamat', 'Kecamatan/Kab', 'Lokasi', 'Catatan', 'SIM A', 'Status'];
var PHONE = /^(\+?62|0)8[0-9]{7,12}$/, EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function doGet() { return out({ ok: true, service: 'Hyundai Jogja API' }); }

function doPost(e) {
  try {
    var b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var fn = ACTIONS[b.action];
    if (!fn) return out({ error: 'Aksi tidak dikenal' });
    if (fn.admin && !isAdmin(b.adminToken)) return out({ error: 'Sesi admin tidak valid, silakan login lagi', code: 'NOADMIN' });
    return out(fn.run(b));
  } catch (err) {
    console.error(err);
    return out({ error: String(err.message || err) });
  }
}

var ACTIONS = {
  data: { run: function () {
    var units = getJson('units');
    return { units: units ? units.map(stripPrice) : null, news: getJson('news'), slides: getJson('slides'), handover: getJson('handover'), settings: getJson('settings') };
  } },

  prices: { run: function (b) {
    if (!findRow(sheet('Customer', LEAD_HEAD), 8, b.token)) return { error: 'Silakan isi data terlebih dahulu', code: 'NOLEAD' };
    var units = getJson('units') || [], o = {};
    units.forEach(function (u) { o[u.id] = { price: u.price || 0, discount: u.discount || 0, promo: u.promo || '' }; });
    return { prices: o };
  } },

  lead: { run: function (b) {
    var d = b.data || {};
    var r = { name: clip(d.name, 100), email: clip(d.email, 120).toLowerCase(), whatsapp: clip(d.whatsapp, 20).replace(/[\s-]/g, ''), social: clip(d.social, 150), interest: clip(d.interest, 80) };
    if (!r.name || !EMAIL.test(r.email) || !PHONE.test(r.whatsapp)) return { error: 'Nama, email dan nomor WhatsApp wajib diisi dengan benar' };
    return withLock(function () {
      var sh = sheet('Customer', LEAD_HEAD), rows = values(sh);
      for (var i = 0; i < rows.length; i++) if (rows[i][3] === r.email && String(rows[i][4]) === r.whatsapp) return { token: rows[i][7] };
      var token = Utilities.getUuid().replace(/-/g, '');
      sh.appendRow(safe([new Date(), 'L' + Date.now().toString(36), r.name, r.email, r.whatsapp, r.social, r.interest, token]));
      notify('Customer baru: ' + r.name, 'Nama: ' + r.name + '\nEmail: ' + r.email + '\nWhatsApp: ' + r.whatsapp + '\nMedia sosial: ' + r.social + '\nUnit diminati: ' + r.interest);
      return { token: token };
    });
  } },

  testdrive: { run: function (b) {
    var d = b.data || {};
    var r = { unit: clip(d.unit, 80), name: clip(d.name, 100), phone: clip(d.phone, 20).replace(/[\s-]/g, ''), email: clip(d.email, 120), address: clip(d.address, 400), city: clip(d.city, 100), location: clip(d.location, 50), date: clip(d.date, 10), time: clip(d.time, 10), note: clip(d.note, 300), sim: !!d.sim };
    if (!r.unit || !r.name || !PHONE.test(r.phone) || !EMAIL.test(r.email) || !r.address || !r.city || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !r.time || !r.sim) return { error: 'Lengkapi semua kolom wajib' };
    withLock(function () {
      sheet('TestDrive', TD_HEAD).appendRow(safe([new Date(), 'T' + Date.now().toString(36), r.date, r.time, r.unit, r.name, r.phone, r.email, r.address, r.city, r.location, r.note, 'Ya', 'baru']));
    });
    notify('Test drive baru: ' + r.unit + ' – ' + r.name, 'Unit: ' + r.unit + '\nJadwal: ' + r.date + ' ' + r.time + '\nNama: ' + r.name + '\nTelepon: ' + r.phone + '\nEmail: ' + r.email + '\nAlamat: ' + r.address + ', ' + r.city + '\nLokasi: ' + r.location + '\nCatatan: ' + r.note);
    return { ok: true };
  } },

  login: { run: function (b) {
    var p = PropertiesService.getScriptProperties();
    var email = (p.getProperty('ADMIN_EMAIL') || DEFAULT_ADMIN_EMAIL).toLowerCase();
    var pass = p.getProperty('ADMIN_PASSWORD') || DEFAULT_ADMIN_PASSWORD;
    var cache = CacheService.getScriptCache(), fails = Number(cache.get('login_fail') || 0);
    if (fails > 20) return { error: 'Terlalu banyak percobaan login, coba lagi 15 menit lagi' };
    if (String(b.email || '').trim().toLowerCase() !== email || String(b.password || '') !== pass) { cache.put('login_fail', String(fails + 1), 900); return { error: 'Email atau password salah' }; }
    var token = Utilities.getUuid() + Utilities.getUuid();
    cache.put('adm_' + token, '1', 21600); // 6 jam
    return { token: token };
  } },

  admin_all: { admin: true, run: function () {
    var leads = values(sheet('Customer', LEAD_HEAD)).map(function (r) { return { createdAt: iso(r[0]), id: r[1], name: r[2], email: r[3], whatsapp: String(r[4]), social: r[5], interest: r[6] }; }).reverse();
    var tds = values(sheet('TestDrive', TD_HEAD)).map(function (r) { return { createdAt: iso(r[0]), id: r[1], date: dateStr(r[2]), time: String(r[3]), unit: r[4], name: r[5], phone: String(r[6]), email: r[7], address: r[8], city: r[9], location: r[10], note: r[11], sim: r[12] === 'Ya', status: r[13] }; }).reverse();
    return { leads: leads, testdrives: tds, units: getJson('units'), news: getJson('news'), slides: getJson('slides'), handover: getJson('handover'), settings: getJson('settings') };
  } },

  save: { admin: true, run: function (b) {
    if (['units', 'news', 'settings', 'slides', 'handover'].indexOf(b.key) < 0) return { error: 'Kunci tidak valid' };
    withLock(function () { setJson(b.key, b.value); });
    return { ok: true };
  } },

  td_status: { admin: true, run: function (b) {
    var sh = sheet('TestDrive', TD_HEAD), row = findRow(sh, 2, b.id);
    if (!row) return { error: 'Data tidak ditemukan' };
    sh.getRange(row, 14).setValue(clip(b.status, 20));
    return { ok: true };
  } },

  upload: { admin: true, run: function (b) {
    var m = /^data:((image|video)\/(jpeg|png|webp|mp4|webm));base64,(.+)$/.exec(b.dataUrl || '');
    if (!m) return { error: 'Format file tidak didukung (gunakan JPG/PNG/WEBP atau MP4/WEBM)' };
    var ext = m[3] === 'jpeg' ? 'jpg' : m[3];
    var blob = Utilities.newBlob(Utilities.base64Decode(m[4]), m[1], 'hj-' + Date.now() + '.' + ext);
    var file = folder().createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    if (m[2] === 'video') return { url: 'https://drive.usercontent.google.com/download?id=' + file.getId() + '&export=download' };
    return { url: 'https://lh3.googleusercontent.com/d/' + file.getId() };
  } },

  chat: { run: function (b) {
    var p = PropertiesService.getScriptProperties(), key = p.getProperty('ANTHROPIC_API_KEY');
    if (!key) return { text: null };
    var lead = b.token && findRow(sheet('Customer', LEAD_HEAD), 8, b.token);
    var S = getJson('settings') || {}, units = (getJson('units') || []).filter(function (u) { return u.visible !== false; }).map(function (u) {
      var o = {}; for (var k in u) if (['images', 'url', 'visible', 'price', 'discount', 'promo'].indexOf(k) < 0) o[k] = u[k];
      if (lead) { o.hargaOTRJogja = u.price ? u.price - (u.discount || 0) : 'hubungi sales'; o.promo = u.promo || ''; }
      return o;
    });
    if (!units.length) return { text: null };
    var system = 'Anda adalah asisten AI ramah untuk ' + (S.dealerName || 'Hyundai Jogja') + ', dealer mobil Hyundai di Yogyakarta. Jawab dalam Bahasa Indonesia, singkat (maks ±120 kata), tanpa markdown tebal/heading.\n' +
      'Gunakan HANYA data unit berikut; jika data tidak ada, katakan belum tersedia dan arahkan ke WhatsApp ' + (S.waName || '') + ' (' + (S.whatsapp || '') + ').\n' +
      (lead ? 'Customer sudah terdaftar, boleh menyebut harga (' + (S.priceLabel || 'OTR Yogyakarta') + ') dan promo.' : 'Customer BELUM terdaftar: JANGAN sebut angka harga/diskon/promo; minta klik tombol "Lihat Harga & Promo".') + '\n' +
      'Test drive: arahkan ke tombol "Test Drive" (isi nama, WhatsApp, alamat, tanggal, jam; wajib SIM A).\nDealer: ' + (S.address || '') + '. Jam: ' + (S.hours || '') + '.\n' +
      'Garansi baterai tegangan tinggi EV & hybrid Hyundai: 8 tahun / 160.000 km.\nDATA UNIT: ' + JSON.stringify(units);
    var msgs = (b.messages || []).filter(function (m) { return m && (m.role === 'user' || m.role === 'assistant'); }).slice(-10).map(function (m) { return { role: m.role, content: clip(m.content, 1500) }; });
    while (msgs.length && msgs[0].role !== 'user') msgs.shift();
    if (!msgs.length) return { text: null };
    var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      payload: JSON.stringify({ model: p.getProperty('ANTHROPIC_MODEL') || 'claude-haiku-5-5', max_tokens: 500, system: system, messages: msgs })
    });
    if (res.getResponseCode() !== 200) { console.error(res.getContentText()); return { text: null }; }
    var j = JSON.parse(res.getContentText());
    return { text: (j.content || []).map(function (c) { return c.text || ''; }).join('').trim() };
  } }
};

/* ---------- helpers ---------- */
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function clip(s, n) { return String(s == null ? '' : s).trim().slice(0, n || 300); }
function isAdmin(t) { return !!t && CacheService.getScriptCache().get('adm_' + t) === '1'; }
function stripPrice(u) { var o = {}; for (var k in u) if (k !== 'price' && k !== 'discount' && k !== 'promo') o[k] = u[k]; return o; }
function iso(d) { return d instanceof Date ? d.toISOString() : String(d || ''); }
function dateStr(d) { return d instanceof Date ? Utilities.formatDate(d, 'Asia/Jakarta', 'yyyy-MM-dd') : String(d || ''); }
// awali teks dengan ' agar Sheets tidak menjalankan rumus & tidak menghapus angka 0 di depan nomor HP
function safe(row) { return row.map(function (v) { return typeof v === 'string' ? "'" + v : v; }); }
function withLock(fn) { var l = LockService.getScriptLock(); l.waitLock(20000); try { return fn(); } finally { l.releaseLock(); } }

function sheet(name, head) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(head); sh.setFrozenRows(1); sh.getRange(1, 1, 1, head.length).setFontWeight('bold'); }
  return sh;
}
function values(sh) { var n = sh.getLastRow(); return n < 2 ? [] : sh.getRange(2, 1, n - 1, sh.getLastColumn()).getValues(); }
function findRow(sh, col, val) {
  if (!val || sh.getLastRow() < 2) return 0;
  var c = sh.getRange(2, col, sh.getLastRow() - 1, 1).createTextFinder(String(val)).matchEntireCell(true).findNext();
  return c ? c.getRow() : 0;
}

// Konfigurasi disimpan sebagai JSON di sheet "Config" (dipecah per 45.000 karakter karena batas sel)
function configSheet() { return sheet('Config', ['Kunci', 'Data JSON (jangan diedit manual)']); }
function getJson(key) {
  var sh = configSheet(), row = findRow(sh, 1, key);
  if (!row) return null;
  var v = sh.getRange(row, 2, 1, Math.max(1, sh.getLastColumn() - 1)).getValues()[0].join('');
  return v ? JSON.parse(v) : null;
}
function setJson(key, obj) {
  var sh = configSheet(), s = JSON.stringify(obj), parts = [];
  for (var i = 0; i < s.length; i += 45000) parts.push(s.slice(i, i + 45000));
  var row = findRow(sh, 1, key) || sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, Math.max(sh.getLastColumn(), parts.length + 1)).clearContent();
  sh.getRange(row, 1).setValue(key);
  sh.getRange(row, 2, 1, parts.length).setNumberFormat('@').setValues([parts]);
}
function folder() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder('Hyundai Jogja – Foto Website'); p.setProperty('FOLDER_ID', f.getId()); return f;
}
function notify(subject, body) {
  var to = PropertiesService.getScriptProperties().getProperty('NOTIFY_EMAIL');
  if (to) try { MailApp.sendEmail(to, '[Hyundai Jogja] ' + subject, body); } catch (e) { console.error(e); }
}

/** Jalankan sekali dari editor (pilih fungsi ini › Jalankan) untuk memberi izin akses Sheets, Drive, Email & internet. */
function setup() {
  sheet('Customer', LEAD_HEAD); sheet('TestDrive', TD_HEAD); configSheet(); folder();
  Logger.log('Siap. Sekarang Terapkan › Deployment baru › Aplikasi web.');
}
