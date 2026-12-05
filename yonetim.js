// Yönetim paneli. Doğrulanmadan menü ve içerik gösterilmez; her işlem sunucuda ayrıca yetki kontrolünden geçer.
var P = Panel, $ = P.$, el = P.el;
var token = P.oturumOku("axii_token") || P.depoOku(P.TK) || "", kurtarmaModu = false, girisYapildi = false;
var KOD = { last_admin: "Son yönetici hesabı silinemez ya da düşürülemez.", weak_password: "Şifre en az 10 karakter olmalı.", bad_request: "Girdi geçersiz.", rate_limited: "Çok fazla istek, biraz bekle.",
  no_target: "Hedef üye bulunamadı (yalnızca normal üye hesabına devredilir).", bad_signature: "İmza doğrulanamadı.", bad_version: "Sürüm numarası geçersiz ya da minimumdan küçük.",
  bad_value: "Geçersiz değer.", missing_parts: "Bazı parçalar eksik, tekrar dene.", signature_required: "Bu sürüm için imza gerekli." };
function api(yol, govde) { return P.api(yol, govde || {}, token); }
function hata(j) { return KOD[j.code] || ("Hata: " + (j.code || j._status)) + (j.alan ? " (" + j.alan + ")" : "") + (j.detail ? " — " + j.detail : ""); }
function gizle(id, g) { $(id).classList.toggle("gizli", !!g); }
function btn(kap, ad, fn, sinif) { var b = el("button", ad, sinif || "o k"); b.onclick = fn; kap.appendChild(b); return b; }
function tam(tb, hucreler) { var tr = el("tr"); hucreler.forEach(function (h) { tr.appendChild(h && h.nodeType ? h : el("td", h === undefined || h === null ? "" : String(h))); }); tb.appendChild(tr); return tr; }
function td(m, s) { return el("td", m, s); }
function onayla(m) { return confirm(m); }

// ---------------- Giriş ----------------
function girisDene() {
  if (kurtarmaModu) { token = $("tok").value.trim(); oturumAc(); return; }
  var e = $("ep").value.trim(), p = $("tok").value, k = $("kod").value.trim();
  if (!e || !p) { P.yaz($("girisMsg"), "E-posta ve şifreyi gir.", "bad"); return; }
  P.yaz($("girisMsg"), "Kontrol ediliyor...", "soft");
  var g = { eposta: e, sifre: p }; if (k) g.kod = k;
  P.api("/v1/uye/giris", g, "").then(function (j) {
    if (j._status === 429) { P.yaz($("girisMsg"), "Çok fazla hatalı deneme. Bir süre bekle.", "bad"); return; }
    if (j.code === "totp_required") { gizle("kodSatir", false); $("kod").focus(); P.yaz($("girisMsg"), "Doğrulama uygulamandaki 6 haneli kodu gir.", "soft"); return; }
    if (j.code === "bad_totp") { P.yaz($("girisMsg"), "Doğrulama kodu hatalı.", "bad"); return; }
    if (!j.ok) { P.yaz($("girisMsg"), j.code === "pending" ? "Hesap henüz onaylanmamış." : "E-posta ya da şifre hatalı.", "bad"); return; }
    if (j.rol !== "admin") { P.api("/v1/uye/cikis", {}, j.token).catch(function () {}); P.yaz($("girisMsg"), "Bu hesap yönetici değil.", "bad"); return; }
    token = j.token; oturumAc();
  }).catch(function () { P.yaz($("girisMsg"), "Sunucuya ulaşılamadı.", "bad"); });
}
function oturumAc() {
  if (!token) { P.yaz($("girisMsg"), "Bilgileri gir.", "bad"); return; }
  api("/admin/api/status").then(function (j) {
    if (j._status === 401) { token = ""; P.oturumYaz("axii_token", null); if (kurtarmaModu) P.yaz($("girisMsg"), "Şifre yanlış.", "bad"); return; }
    if (j._status === 429) { P.yaz($("girisMsg"), "Çok fazla hatalı deneme. Bir süre bekle.", "bad"); return; }
    if (j.code === "totp_setup_required") { gizle("giris", true); gizle("totpKur", false); return; }
    if (!j.ok) { P.yaz($("girisMsg"), hata(j), "bad"); return; }
    P.oturumYaz("axii_token", token);
    gizle("giris", true); gizle("totpKur", true); gizle("app", false);
    if (!j.signing_key) gizle("imzaKart", false);
    if (girisYapildi) return; girisYapildi = true;
    P.kur({
      baslik: "Axii Yönetim",
      menu: [["ozet", "Özet"], ["lis", "Lisanslar"], ["uye", "Üyeler"], ["gor", "Görseller"], ["sur", "Sürüm"], ["ayr", "Uzak ayarlar"], ["srv", "Sunucu"], ["des", "Destek"], ["log", "Kayıtlar"]],
      alt: [["Kullanıcı paneli", "index.html"], ["Çıkış yap", null, "cikis"]],
      ac: { ozet: ozetYukle, lis: listele, uye: uListele, gor: gListele, sur: surumGoster, ayr: ayarYukle, srv: genelYukle, des: destekListele, log: logYukle }
    });
    $("cikis").onclick = function () {
      if (/^[0-9a-f]{64}$/.test(token)) { P.api("/v1/uye/cikis", {}, token).catch(function () {}); if (P.depoOku(P.TK) === token) P.depoYaz(P.TK, null); }
      P.oturumYaz("axii_token", null); location.hash = ""; setTimeout(function () { location.reload(); }, 150);
    };
  }).catch(function () { P.yaz($("girisMsg"), "Sunucuya ulaşılamadı.", "bad"); });
}
$("girisBtn").onclick = girisDene;
["tok", "ep", "kod"].forEach(function (i) { $(i).onkeydown = function (e) { if (e.key === "Enter") girisDene(); }; });
if (location.hash === "#kurtarma") { kurtarmaModu = true; gizle("ep", true); $("tok").placeholder = "Kurtarma (ADMIN_TOKEN) şifresi"; }

// ---------------- İki adımlı doğrulama kurulumu ----------------
$("tKurBtn").onclick = function () {
  P.api("/v1/uye/totp-kur", {}, token).then(function (j) {
    if (!j.ok) { P.yaz($("tMsg"), j.code === "already_set" ? "Zaten kurulu; çıkış yapıp kodla giriş yap." : hata(j), "bad"); return; }
    $("tSir").textContent = j.sir; $("tUri").textContent = j.uri; gizle("tAnahtar", false); $("tKurBtn").disabled = true;
  });
};
$("tOnayBtn").onclick = function () {
  P.api("/v1/uye/totp-onayla", { kod: $("tKod").value.trim() }, token).then(function (j) {
    if (!j.ok) { P.yaz($("tMsg"), j.code === "bad_totp" ? "Kod hatalı." : hata(j), "bad"); return; }
    P.yaz($("tMsg"), "Kuruldu.", "ok"); oturumAc();
  });
};

// ---------------- Özet ----------------
function kutu(sayi, ad, sinif) { var d = el("div", "", "card"), s = el("div", String(sayi), "sayi " + (sinif || "")); s.appendChild(el("small", ad)); d.appendChild(s); return d; }
function ozetYukle() {
  P.yaz($("ozetMsg"), "Yükleniyor...", "soft");
  api("/admin/api/sistem").then(function (j) {
    if (!j.ok) { P.yaz($("ozetMsg"), hata(j), "bad"); return; }
    P.yaz($("ozetMsg"), "", "");
    var u = $("ozetUyari"); u.textContent = "";
    if (j.uyari !== "yok") {
      var b = el("div", "Tahmini günlük istek " + j.tahmini_gunluk_istek.toLocaleString("tr-TR") + " / ücretsiz plan sınırı " + j.ucretsiz_limit.toLocaleString("tr-TR") + ". " +
        (j.uyari === "kirmizi" ? "Sınır aşılabilir: Workers ücretli plana geçmen gerekir." : "Sınıra yaklaşıyorsun; ücretli plana geçmeyi planla."), "bildirim " + (j.uyari === "kirmizi" ? "k" : "s"));
      u.appendChild(b);
    }
    if (j.bekleyen_uye) u.appendChild(el("div", j.bekleyen_uye + " üye onay bekliyor.", "bildirim"));
    if (j.acik_destek) u.appendChild(el("div", j.acik_destek + " açık destek talebi var.", "bildirim"));
    var k = $("ozetKutular"); k.textContent = "";
    [[j.aktif_5dk, "Şu an açık client (5 dk)"], [j.aktif_24s, "Son 24 saatte görülen client"], [j.lisans, "Aktif lisans"], [j.askida, "Askıdaki lisans", j.askida ? "bad" : ""],
     [j.supheli, "Paylaşım şüphesi", j.supheli ? "bad" : ""], [j.uye, "Üye"], [j.hata_24s, "Hata bildirimi (24 sa)", j.hata_24s ? "bad" : ""], [j.varlik, "Sunucudaki dosya"]]
      .forEach(function (x) { k.appendChild(kutu(x[0], x[1], x[2])); });
    var kk = $("ozetKullanim"); kk.textContent = "";
    kk.appendChild(el("h3", "Cloudflare ücretsiz plan kullanımı (tahmin)"));
    var oran = Math.min(100, Math.round(j.tahmini_gunluk_istek / j.ucretsiz_limit * 100));
    var bar = el("div", "", "ilerleme " + (j.uyari === "kirmizi" ? "kirmizi" : j.uyari === "sari" ? "sari" : "")), ic = el("div"); ic.style.width = oran + "%"; bar.appendChild(ic); kk.appendChild(bar);
    kk.appendChild(el("p", "Bir client günde yaklaşık " + j.client_gunluk_istek + " istek yapar (yoklama " + j.yoklama_yavas_sn + " sn, panel açıkken " + j.yoklama_hizli_sn + " sn). Tahmin: " + j.tahmini_gunluk_istek.toLocaleString("tr-TR") + " istek/gün (%" + oran + ").", "soft"));
  });
}
$("ozetYenile").onclick = ozetYukle;
$("yedekBtn").onclick = function () {
  P.yaz($("ozetMsg"), "Yedek hazırlanıyor...", "soft");
  api("/admin/api/yedek").then(function (j) {
    if (!j.ok) { P.yaz($("ozetMsg"), hata(j), "bad"); return; }
    var a = document.createElement("a"), u = URL.createObjectURL(new Blob([JSON.stringify(j, null, 1)], { type: "application/json" }));
    a.href = u; a.download = "axii-yedek-" + new Date().toISOString().slice(0, 10) + ".json"; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
    P.yaz($("ozetMsg"), "Yedek indirildi. Güvenli bir yerde sakla (lisans anahtarları içerir).", "ok");
  });
};

// ---------------- Lisanslar ----------------
var lisansHam = [], bugun = "";
function keygen() {
  api("/admin/api/keygen").then(function (j) {
    var k = $("keygenCikti"); k.textContent = "";
    if (!j.ok) { k.textContent = hata(j); return; }
    [["1) ÖZEL ANAHTAR (GİZLİ) → Cloudflare > Worker > Settings > SIGNING_KEY (Secret):", j.private_key], ["2) AÇIK ANAHTAR X:", j.public_x], ["3) AÇIK ANAHTAR Y:", j.public_y]].forEach(function (x) { k.appendChild(el("div", x[0], "not")); k.appendChild(el("pre", x[1])); });
    k.appendChild(el("div", "Bu ekranı kapatmadan üç değeri de kaydet. Özel anahtar tekrar gösterilmez.", "msg bad"));
  });
}
function olustur() {
  P.yaz($("olusturMsg"), "Oluşturuluyor...", "soft");
  api("/admin/api/create", { days: Number($("gun").value), max_devices: Number($("cihaz").value), note: $("not").value, deneme: $("deneme").checked, kanal: $("lKanal").value }).then(function (j) {
    var m = $("olusturMsg");
    if (!j.ok) { P.yaz(m, hata(j), "bad"); return; }
    P.yaz(m, "Oluşturuldu (bitiş " + j.expires + "):", "ok"); m.appendChild(el("br")); m.appendChild(el("div", j.key, "yeni")); listele();
  });
}
function islem(yol, govde, onay, bitir) {
  if (onay && !onayla(onay)) return;
  api(yol, govde).then(function (j) { if (!j.ok) alert(hata(j)); (bitir || listele)(); });
}
// İsteğe bağlı oturum günlüğü: uygulama bellekte tutar, sen isteyince gönderir; sunucuda biriktirilmez (indirince silinir).
var logBeklemeSayac = 0;
function logIndir(ad, metin) {
  var a = document.createElement("a"), u = URL.createObjectURL(new Blob([metin], { type: "text/plain;charset=utf-8" }));
  a.href = u; a.download = ad; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 2000);
}
function logIste(key) {
  if (!confirm("Bu lisansın açık uygulamalarından oturum günlüğü istensin mi?\n(Günlük bellekte durur; sunucuda saklanmaz, indirince silinir.)")) return;
  var msg = $("listeMsg");
  api("/admin/api/oturum-log-iste", { key: key }).then(function (j) {
    if (!j.ok) { P.yaz(msg, j.code === "no_device" ? "Bu lisansa kayıtlı client yok." : hata(j), "bad"); return; }
    var toplam = j.cihaz, alinan = 0, deneme = 0, benim = ++logBeklemeSayac;
    P.yaz(msg, "Günlük istendi, uygulamanın yanıtı bekleniyor (en çok 90 sn)...", "soft");
    (function don() {
      if (benim !== logBeklemeSayac) return;
      setTimeout(function () {
        api("/admin/api/oturum-log-al", { key: key }).then(function (r) {
          deneme++;
          if (r.ok && r.gelen && r.gelen.length) {
            r.gelen.forEach(function (g) {
              alinan++;
              logIndir("axii-log-" + key.slice(0, 8) + "-" + g.cihaz.slice(0, 6) + "-" + new Date().toISOString().replace(/[:T]/g, "-").slice(0, 16) + ".txt", g.log);
            });
          }
          if (alinan >= toplam || (r.ok && !r.bekleyen && alinan > 0)) { P.yaz(msg, alinan + " günlük indirildi. Sunucudan silindi.", "ok"); return; }
          if (deneme >= 30) { P.yaz(msg, alinan ? (alinan + " günlük indirildi; diğer client’lar yanıt vermedi (kapalı olabilir).") : "Yanıt gelmedi: uygulama kapalı ya da internetsiz olabilir. İstek 30 dk içinde kendiliğinden silinir.", alinan ? "ok" : "bad"); return; }
          don();
        });
      }, 3000);
    })();
  });
}
function listele() {
  P.yaz($("listeMsg"), "Yükleniyor...", "soft");
  api("/admin/api/list").then(function (j) {
    if (!j.ok) { P.yaz($("listeMsg"), hata(j), "bad"); return; }
    lisansHam = j.items; bugun = j.today; lisansCiz();
  });
}
function lisansCiz() {
  var q = $("lAra").value.trim().toLowerCase(), tb = $("tbody"); tb.textContent = "";
  var liste = lisansHam.filter(function (x) { return !q || (x.key + " " + (x.note || "") + " " + (x.uye || "")).toLowerCase().indexOf(q) >= 0; });
  P.yaz($("listeMsg"), liste.length + " / " + lisansHam.length + " lisans.", "soft");
  liste.forEach(function (x) {
    var dolmus = x.expires < bugun, d = el("td");
    d.appendChild(el("span", !x.active ? "İptal" : (x.askida ? "Askıda" : (dolmus ? "Süresi doldu" : "Aktif")), (!x.active || x.askida || dolmus) ? "bad" : "ok"));
    if (x.tur === "deneme") d.appendChild(el("span", "Deneme", "rozet mavi"));
    if (x.kanal === "beta") d.appendChild(el("span", "Beta", "rozet mavi"));
    if (x.supheli) d.appendChild(el("span", "Paylaşım şüphesi", "rozet s"));
    if (x.askida && x.askida_neden) d.appendChild(el("div", x.askida_neden, "soft"));
    var u = el("td"); if (x.uye) u.appendChild(el("div", x.uye)); if (x.note) u.appendChild(el("div", x.note, "soft"));
    var c = el("td");
    btn(c, "Süre uzat", function () { var g = prompt("Kaç gün uzatılsın?", "30"); if (g) islem("/admin/api/extend", { key: x.key, days: Number(g) }); });
    btn(c, x.active ? "İptal et" : "Tekrar aç", function () { islem("/admin/api/setactive", { key: x.key, active: !x.active }, x.active ? "Bu lisans iptal edilsin mi?" : null); });
    btn(c, x.askida ? "Askıdan al" : "Askıya al", function () {
      if (x.askida) { islem("/admin/api/askiya", { key: x.key, askida: false }); return; }
      var n = prompt("Askıya alma nedeni (kullanıcıya gösterilir):", "Hesap incelemesi"); if (n !== null) islem("/admin/api/askiya", { key: x.key, askida: true, neden: n });
    });
    if (x.supheli) btn(c, "Şüpheyi temizle", function () { islem("/admin/api/supheli-temizle", { key: x.key }); });
    btn(c, "Oturum logu iste", function () { logIste(x.key); });
    btn(c, "Client limiti", function () { var g = prompt("Yeni client limiti (1-50):", String(x.max_devices)); if (g) islem("/admin/api/setmax", { key: x.key, max_devices: Number(g) }); });
    btn(c, x.kanal === "beta" ? "Kararlıya al" : "Betaya al", function () { islem("/admin/api/kanal", { key: x.key, kanal: x.kanal === "beta" ? "stable" : "beta" }); });
    btn(c, "Başka üyeye devret", function () { var e = prompt("Devredilecek üyenin e-postası (cihaz kayıtları sıfırlanır):"); if (e) islem("/admin/api/devret", { key: x.key, eposta: e }, "Lisans " + e + " hesabına devredilsin mi?"); });
    btn(c, "Client kayıtlarını sıfırla", function () { islem("/admin/api/resetdevices", { key: x.key }, "Kayıtlı client’lar silinsin mi?"); });
    btn(c, "Sil", function () { if (onayla("Bu lisans KALICI silinsin mi? " + x.key)) islem("/admin/api/delete", { key: x.key }); }, "tehlike k");
    tam(tb, [td(x.key, "m"), d, td(x.expires), td(x.devices + " / " + x.max_devices), td(String(x.ip24 || 0), (x.ip24 || 0) > x.max_devices * 2 ? "bad" : ""), td(P.tarih(x.last_seen)), u, c]);
  });
}
$("lAra").oninput = lisansCiz;

// ---------------- Üyeler ----------------
function rastgeleSifre() { var abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789", r = crypto.getRandomValues(new Uint8Array(14)), t = ""; for (var i = 0; i < 14; i++) t += abc[r[i] % abc.length]; return t; }
function uListele() {
  P.yaz($("uListeMsg"), "Yükleniyor...", "soft");
  api("/admin/api/uye-liste").then(function (j) {
    if (!j.ok) { P.yaz($("uListeMsg"), hata(j), "bad"); return; }
    var bek = j.items.filter(function (x) { return x.durum === "bekliyor"; }).length;
    P.yaz($("uListeMsg"), j.items.length + " hesap" + (bek ? ", " + bek + " onay bekliyor." : "."), bek ? "ok" : "soft");
    var tb = $("uTbody"); tb.textContent = "";
    j.items.forEach(function (x) {
      var c = el("td");
      if (x.durum !== "aktif") btn(c, "Onayla", function () { islem("/admin/api/uye-onayla", { id: x.id }, null, uListele); });
      btn(c, "Şifre ver", function () {
        var g = prompt("Geçici şifre (en az 10 karakter). Kullanıcı girişte değiştirecek:", rastgeleSifre());
        if (g) api("/admin/api/uye-sifre", { id: x.id, sifre: g }).then(function (r) { alert(r.ok ? "Şifre verildi. Kullanıcıya ilet: " + g : hata(r)); uListele(); });
      });
      if (x.rol === "admin") btn(c, "2 adımı sıfırla", function () { islem("/admin/api/uye-totp-sifirla", { id: x.id }, "Bu yöneticinin iki adımlı doğrulaması sıfırlansın mı? Tekrar kurması gerekir.", uListele); });
      btn(c, x.rol === "admin" ? "Adminliği kaldır" : "Admin yap", function () { islem("/admin/api/uye-rol", { id: x.id, rol: x.rol === "admin" ? "user" : "admin" }, x.rol === "admin" ? "Yönetici yetkisi kaldırılsın mı?" : "Bu hesap yönetici yapılsın mı?", uListele); });
      btn(c, "Sil", function () { islem("/admin/api/uye-sil", { id: x.id }, x.eposta + " hesabı silinsin mi? (Lisans anahtarı serbest kalır.)", uListele); }, "tehlike k");
      tam(tb, [td(x.eposta), td(x.rol === "admin" ? "Admin" : "Üye"), td(x.durum === "aktif" ? "Aktif" : "Onay bekliyor", x.durum === "aktif" ? "ok" : "bad"), td(x.anahtar || "—", "m"), td(P.tarih(x.olusturma)), c]);
    });
  });
}
function adminOlustur() {
  P.yaz($("aMsg"), "Oluşturuluyor...", "soft");
  api("/admin/api/uye-admin-olustur", { eposta: $("aEp").value.trim(), sifre: $("aSf").value }).then(function (j) {
    if (!j.ok) { P.yaz($("aMsg"), j.code === "email_taken" ? "Bu e-posta zaten kayıtlı." : hata(j), "bad"); return; }
    $("aSf").value = ""; P.yaz($("aMsg"), "Yönetici hesabı oluşturuldu.", "ok"); uListele();
  });
}

// ---------------- Görseller ----------------
function b64Oku(f) { return new Promise(function (ok, h) { var r = new FileReader(); r.onload = function () { ok(r.result.split(",")[1]); }; r.onerror = function () { h(new Error("okunamadı")); }; r.readAsDataURL(f); }); }
function goreliAd(f) {
  if (/\.ref$/i.test(f.name)) return "refs/" + f.name;
  var p = (f.webkitRelativePath || f.name).split("/"); if (p.length > 1) p.shift(); return p.join("/");
}
async function yukle() {
  var d = Array.from($("klasorSec").files).filter(function (f) { return /\.(png|jpg|jpeg|gif|bmp|ref|dat)$/i.test(f.name); });
  if (!d.length) { P.yaz($("yukleMsg"), "Önce bir klasör seç.", "bad"); return; }
  $("yukleBtn").disabled = true; gizle("barDis", false);
  var ok = 0, h = 0, ilk = "";
  for (var i = 0; i < d.length; i++) {
    var ad = goreliAd(d[i]);
    P.yaz($("yukleMsg"), "Yükleniyor (" + (i + 1) + "/" + d.length + "): " + ad, "soft");
    try {
      var b64 = await b64Oku(d[i]);
      if (b64.length > 1900000) { h++; if (!ilk) ilk = ad + " çok büyük (" + Math.round(d[i].size / 1024) + " KB)."; }
      else { var j = await api("/admin/api/varlik-yukle", { ad: ad, icerik_b64: b64 }); if (j.ok) ok++; else { h++; if (!ilk) ilk = ad + ": " + hata(j); } }
    } catch (e) { h++; if (!ilk) ilk = ad + ": " + (e && e.message ? e.message : "bağlantı hatası"); }
    $("barIc").style.width = Math.round(((i + 1) / d.length) * 100) + "%";
  }
  $("yukleBtn").disabled = false;
  P.yaz($("yukleMsg"), ok + " dosya yüklendi" + (h ? ", " + h + " hata. İlk hata → " + ilk : "") + ".", h ? "bad" : "ok");
  gListele();
}
function gListele() {
  P.yaz($("gListeMsg"), "Yükleniyor...", "soft");
  api("/admin/api/varlik-liste").then(function (j) {
    if (!j.ok) { P.yaz($("gListeMsg"), hata(j), "bad"); return; }
    P.yaz($("gListeMsg"), j.items.length + " dosya kayıtlı" + (j.r2 ? " (R2 depolama)" : " (D1 depolama)") + ".", "soft");
    var tb = $("gTbody"); tb.textContent = "";
    j.items.forEach(function (x) {
      var c = el("td"); btn(c, "Sil", function () { if (onayla(x.ad + " silinsin mi?")) api("/admin/api/varlik-sil", { ad: x.ad }).then(gListele); });
      tam(tb, [td(x.ad, "m"), td(Math.round(x.boyut * 0.75 / 1024) + " KB"), td(P.tarih(x.guncelleme)), c]);
    });
  });
}
function ozetYenile() {
  $("ozetBtn").disabled = true; var tur = 0;
  (function dene() {
    api("/admin/api/varlik-ozet-yenile").then(function (j) {
      if (!j.ok) { P.yaz($("yukleMsg"), "Özet hesaplanamadı: " + hata(j), "bad"); $("ozetBtn").disabled = false; return; }
      tur++;
      if (j.kalan > 0 && tur < 200) { P.yaz($("yukleMsg"), "Özetler hesaplanıyor... kalan: " + j.kalan, "soft"); dene(); }
      else { P.yaz($("yukleMsg"), "Tüm dosyaların özeti hazır.", "ok"); $("ozetBtn").disabled = false; }
    }).catch(function () { P.yaz($("yukleMsg"), "Bağlantı hatası.", "bad"); $("ozetBtn").disabled = false; });
  })();
}
$("damgaBtn").onclick = async function () {
  var f = $("damgaDosya").files[0];
  if (!f) { P.yaz($("damgaMsg"), "Bir dosya seç.", "bad"); return; }
  P.yaz($("damgaMsg"), "Aranıyor...", "soft");
  var j = await api("/admin/api/damga-ara", { ad: f.name, icerik_b64: await b64Oku(f) });
  if (!j.ok) { P.yaz($("damgaMsg"), hata(j), "bad"); return; }
  if (!j.bulundu) { P.yaz($("damgaMsg"), j.neden || "Eşleşen lisans bulunamadı.", "soft"); return; }
  P.yaz($("damgaMsg"), "Eşleşen lisans/client:", "ok");
  (j.eslesen || []).forEach(function (e) { $("damgaMsg").appendChild(el("pre", typeof e === "string" ? e : JSON.stringify(e))); });
};

// ---------------- Sürüm ----------------
function surumGoster() {
  api("/admin/api/surum-bilgi").then(function (j) {
    var m = $("surumBilgi"); m.textContent = "";
    if (!j.ok) { P.yaz(m, hata(j), "bad"); return; }
    if (!j.kanallar.length) { m.appendChild(el("div", "Henüz yayınlanmış sürüm yok.", "msg soft")); return; }
    j.kanallar.forEach(function (x) {
      var s = el("div", "", "kv"); s.appendChild(el("span", x.kanal === "beta" ? "Beta" : "Kararlı"));
      var d = el("span", "Sürüm " + x.surum + " · minimum " + (x.min_surum || "yok") + " · " + (x.boyut / 1048576).toFixed(2) + " MB · " + P.tarih(x.guncelleme) + (x.imza ? " · imzalı" : " · imzasız")); s.appendChild(d); m.appendChild(s);
    });
  });
}
function hexOzet(buf) { return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join(""); }
var PARCA_BAYT = 750000;
async function surumYukle() {
  var f = $("sDosya").files[0], sv = $("sSurum").value.trim(), mn = $("sMin").value.trim(), kanal = $("sKanal").value, imza = $("sImza").value.trim();
  if (!sv || !f) { P.yaz($("sMsg"), "Sürüm numarasını yaz ve exe dosyasını seç.", "bad"); return; }
  if (f.size < 100000 || f.size > 30 * 1048576) { P.yaz($("sMsg"), "Dosya boyutu uygun değil.", "bad"); return; }
  if (!onayla("Sürüm " + sv + " (" + (kanal === "beta" ? "beta" : "kararlı") + ") yayınlansın mı? Kullanıcılar güncelleme önerisi alacak.")) return;
  $("sYukle").disabled = true; gizle("sBarDis", false); $("sBarIc").style.width = "0%";
  try {
    P.yaz($("sMsg"), "Dosya hazırlanıyor...", "soft");
    var sha = hexOzet(await crypto.subtle.digest("SHA-256", await f.arrayBuffer()));
    var yukleme = Math.floor(Date.now() / 1000), adet = Math.ceil(f.size / PARCA_BAYT);
    for (var i = 0; i < adet; i++) {
      P.yaz($("sMsg"), "Yükleniyor (" + (i + 1) + "/" + adet + ")...", "soft");
      var j = await api("/admin/api/surum-parca", { yukleme: yukleme, idx: i, veri: await b64Oku(f.slice(i * PARCA_BAYT, (i + 1) * PARCA_BAYT)) });
      if (!j.ok) throw new Error(j.code || j._status);
      $("sBarIc").style.width = Math.round(((i + 1) / adet) * 100) + "%";
    }
    var r = await api("/admin/api/surum-yayinla", { yukleme: yukleme, parca: adet, boyut: f.size, sha256: sha, surum: sv, min_surum: mn, kanal: kanal, imza: imza });
    if (!r.ok) throw new Error(KOD[r.code] || r.code);
    P.yaz($("sMsg"), "Yayınlandı. SHA-256: " + sha, "ok"); surumGoster();
  } catch (e) { P.yaz($("sMsg"), "Yükleme başarısız: " + (e && e.message ? e.message : "bağlantı hatası"), "bad"); }
  $("sYukle").disabled = false;
}
$("sYukle").onclick = surumYukle;
$("sMinBtn").onclick = function () {
  api("/admin/api/surum-min", { min_surum: $("sMin2").value.trim(), kanal: $("sMinKanal").value }).then(function (j) {
    if (!j.ok) { P.yaz($("sMinMsg"), j.code === "bad_version" ? "Geçersiz değer. Minimum sürüm yayındaki sürümden büyük olamaz." : hata(j), "bad"); return; }
    P.yaz($("sMinMsg"), "Kaydedildi.", "ok"); surumGoster();
  });
};

// ---------------- Uzak ayarlar ----------------
var ayarSema = [], ayarAlanlari = {};
function ayarYukle() {
  var kanal = $("ayKanal").value;
  Promise.all([api("/admin/api/ayar-sema"), api("/admin/api/ayar-liste", { kanal: kanal })]).then(function (r) {
    if (!r[0].ok || !r[1].ok) { P.yaz($("ayMsg"), hata(r[0].ok ? r[1] : r[0]), "bad"); return; }
    ayarSema = r[0].sema;
    var aktifId = r[1].aktif, mevcut = {};
    var a = r[1].items.filter(function (x) { return x.id === aktifId; })[0];
    if (a && a.veri) a.veri.split("\n").forEach(function (s) { var i = s.indexOf("\t"); if (i > 0) mevcut[s.slice(0, i)] = s.slice(i + 1); });
    P.yaz($("ayMsg"), aktifId ? "Yayındaki ayar sürümü: #" + aktifId + " (" + Object.keys(mevcut).length + " değer varsayılandan farklı)." : "Yayında özel ayar yok; uygulamalar varsayılanları kullanıyor.", "soft");
    ayarForm(mevcut);
    var tb = $("ayGecmis"); tb.textContent = "";
    r[1].items.forEach(function (x) {
      var c = el("td"); if (x.id !== aktifId) btn(c, "Buna dön", function () { islem("/admin/api/ayar-geri-al", { kanal: kanal, id: x.id }, "#" + x.id + " sürümü yeniden yayınlansın mı?", ayarYukle); });
      else c.appendChild(el("span", "yayında", "rozet y"));
      var say = x.veri ? x.veri.split("\n").length : 0;
      tam(tb, [td("#" + x.id), td(P.tarih(x.zaman)), td(x.olusturan), td(say + " değer"), td(x.notlar || ""), c]);
    });
  });
}
function ayarForm(mevcut) {
  var kap = $("ayForm"); kap.textContent = ""; ayarAlanlari = {};
  var grup = "", gk = null;
  ayarSema.forEach(function (s) {
    if (s.grup !== grup) { grup = s.grup; gk = el("div", "", "ayar-grup"); gk.appendChild(el("h4", grup)); kap.appendChild(gk); }
    var v = Object.prototype.hasOwnProperty.call(mevcut, s.k) ? mevcut[s.k] : String(s.varsayilan);
    var satir = el("div", "", "ayar-satir"), sol = el("div"), girdi;
    sol.appendChild(el("div", s.ad, "ad")); sol.appendChild(el("div", s.aciklama, "ac"));
    if (s.tur === "bool") { girdi = el("select"); [["0", "Kapalı"], ["1", "Açık"]].forEach(function (o) { var op = el("option", o[1]); op.value = o[0]; girdi.appendChild(op); }); }
    else if (s.tur === "enum") { girdi = el("select"); s.secenekler.forEach(function (o) { var op = el("option", o); op.value = o; girdi.appendChild(op); }); }
    else { girdi = el("input"); if (s.tur === "int" || s.tur === "float") { girdi.type = "number"; girdi.min = s.min; girdi.max = s.max; if (s.tur === "float") girdi.step = "0.05"; } }
    girdi.value = v;
    function isaret() { satir.classList.toggle("degisti", String(girdi.value) !== String(s.varsayilan)); }
    girdi.oninput = girdi.onchange = isaret; isaret();
    satir.appendChild(sol); satir.appendChild(girdi); gk.appendChild(satir); ayarAlanlari[s.k] = girdi;
  });
}
$("ayKanal").onchange = ayarYukle;
$("ayYayinla").onclick = function () {
  var deg = {}; Object.keys(ayarAlanlari).forEach(function (k) { deg[k] = ayarAlanlari[k].value; });
  if (!onayla("Ayarlar " + ($("ayKanal").value === "beta" ? "beta" : "kararlı") + " kanalındaki tüm uygulamalara yayınlansın mı?")) return;
  api("/admin/api/ayar-yayinla", { kanal: $("ayKanal").value, degerler: deg, notlar: $("ayNot").value }).then(function (j) {
    if (!j.ok) { P.yaz($("ayMsg"), hata(j), "bad"); return; }
    $("ayNot").value = ""; ayarYukle();
  });
};
$("ayVarsayilan").onclick = function () { islem("/admin/api/ayar-geri-al", { kanal: $("ayKanal").value, id: 0 }, "Tüm ayarlar varsayılana dönsün mü?", ayarYukle); };

// ---------------- Sunucu ----------------
function genelYukle() {
  api("/admin/api/genel-bilgi").then(function (j) {
    if (!j.ok) { P.yaz($("gMsg"), hata(j), "bad"); return; }
    $("gBakim").value = j.bakim || ""; $("gKill").value = j.kill || ""; $("gEylem").value = j.paylasim_eylem; $("gMinIp").value = j.paylasim_min_ip;
    try { var e = JSON.parse(j.endpoints || "{}"); $("eNo").value = e.v ? e.v + 1 : 1; $("eListe").value = (e.liste || []).join(","); } catch (x) { $("eNo").value = 1; }
  });
}
$("gKaydet").onclick = function () {
  if ($("gKill").value.trim() && !onayla("Kapatma anahtarı TÜM uygulamaları durduracak. Emin misin?")) return;
  api("/admin/api/genel-ayarla", { bakim: $("gBakim").value, kill: $("gKill").value, paylasim_eylem: $("gEylem").value, paylasim_min_ip: Number($("gMinIp").value) }).then(function (j) {
    P.yaz($("gMsg"), j.ok ? "Kaydedildi." : hata(j), j.ok ? "ok" : "bad");
  });
};
$("eKaydet").onclick = function () {
  var liste = $("eListe").value.split(",").map(function (x) { return x.trim(); }).filter(Boolean);
  api("/admin/api/endpoints-ayarla", { v: Number($("eNo").value), liste: liste, imza: $("eImza").value.trim() }).then(function (j) {
    if (!j.ok) { P.yaz($("eMsg"), hata(j), "bad"); return; }
    P.yaz($("eMsg"), j.dogrulandi ? "Yayınlandı (imza doğrulandı)." : "Yayınlandı. Sunucuda SURUM_PUB_X/Y tanımlı olmadığı için imza doğrulanmadı; uygulamalar imzasız listeyi kabul etmez.", j.dogrulandi ? "ok" : "bad");
  });
};

// ---------------- Destek ----------------
function destekListele() {
  P.yaz($("dMsg"), "Yükleniyor...", "soft");
  api("/admin/api/destek-liste").then(function (j) {
    if (!j.ok) { P.yaz($("dMsg"), hata(j), "bad"); return; }
    P.yaz($("dMsg"), j.items.length + " talep.", "soft");
    var kap = $("dListe"); kap.textContent = "";
    j.items.forEach(function (x) {
      var c = el("div", "", "card"), u = el("div", "", "row ara"), s = el("div");
      s.appendChild(el("strong", x.konu)); s.appendChild(el("span", x.durum === "acik" ? "Açık" : (x.durum === "kapali" ? "Kapalı" : "Yanıtlandı"), "rozet " + (x.durum === "acik" ? "mavi" : (x.durum === "yanitlandi" ? "y" : ""))));
      u.appendChild(s); u.appendChild(el("span", x.eposta + " · " + P.tarih(x.zaman), "soft")); c.appendChild(u);
      c.appendChild(el("p", x.mesaj, "pre-satir"));
      var t = el("textarea"); t.value = x.yanit || ""; t.placeholder = "Yanıt"; c.appendChild(t);
      var b = el("div", "", "row");
      btn(b, "Yanıtla", function () { api("/admin/api/destek-yanit", { id: x.id, yanit: t.value }).then(destekListele); }, "k");
      btn(b, "Yanıtla ve kapat", function () { api("/admin/api/destek-yanit", { id: x.id, yanit: t.value, kapat: true }).then(destekListele); });
      c.appendChild(b); kap.appendChild(c);
    });
  });
}
$("dYenile").onclick = destekListele;

// ---------------- Kayıtlar ----------------
function logYukle() { logListele(); hataListele(); }
function logListele() {
  P.yaz($("logMsg"), "Yükleniyor...", "soft");
  api("/admin/api/log-liste").then(function (j) {
    if (!j.ok) { P.yaz($("logMsg"), hata(j), "bad"); return; }
    P.yaz($("logMsg"), j.items.length + " kayıt.", "soft");
    var tb = $("logTbody"); tb.textContent = "";
    j.items.forEach(function (x) { tam(tb, [td(P.tarih(x.zaman)), td(x.kim), td(x.islem), td(x.hedef, "m")]); });
  });
}
function hataListele() {
  api("/admin/api/hata-liste").then(function (j) {
    if (!j.ok) { P.yaz($("hataMsg"), hata(j), "bad"); return; }
    P.yaz($("hataMsg"), j.items.length ? j.items.length + " bildirim." : "Son 30 günde hata bildirimi yok.", "soft");
    var tb = $("hataTbody"); tb.textContent = "";
    j.items.forEach(function (x) { tam(tb, [td(P.tarih(x.zaman)), td(x.surum), td(x.modul), td(x.kod, "m"), td(x.mesaj)]); });
  });
}

$("uYenile").onclick = uListele; $("aBtn").onclick = adminOlustur;
$("keygenBtn").onclick = keygen; $("olusturBtn").onclick = olustur;
$("yenileBtn").onclick = listele; $("gYenile").onclick = gListele; $("yukleBtn").onclick = yukle;
$("ozetBtn").onclick = ozetYenile; $("logYenile").onclick = logYukle;
if (token) oturumAc();

// Bağlantı kopması gibi beklenmeyen hatalarda "...yükleniyor" yazısında takılı kalmasın.
window.addEventListener("unhandledrejection", function (e) {
  e.preventDefault();
  document.querySelectorAll(".msg").forEach(function (m) {
    if (/\.\.\.$/.test(m.textContent)) P.yaz(m, "Sunucudan yanıt alınamadı (bağlantı koptu ya da sunucu hata verdi). Tekrar dene.", "bad");
  });
});
