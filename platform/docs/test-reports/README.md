# Doğrulama raporu (Aralık 2026)

Bu klasör, SRS'teki gereksinimlerin nasıl doğrulandığını özetler. Hepsi tekrar çalıştırılabilir; komutlar `platform/` klasöründen.

| Komut | Ne yapar | Son sonuç |
| --- | --- | --- |
| `npm test` | Birim testleri (iş kuralları, durum makinesi, erişim kuralları, e-posta şablonları, çeviriler) | 101 test geçti |
| `npm run test:integration` | Gerçek PostgreSQL üzerinde servis testleri (ayrı `agency_test` veritabanı) | 23 test geçti |
| `npm run test:e2e` | Production build'e karşı tarayıcı testleri, 6 tarayıcı/cihaz profilinde | 108 test geçti (18 test × 6 profil) |
| `npm run test:load` | 50 eşzamanlı kullanıcı, 30 müşteri, 500 içerik | p95 = 53 ms, 0 hata ([load-test.md](load-test.md)) |
| `npm run test:docx` | Dışa aktarma koduyla örnek .docx üretir | Microsoft Word 2016+ (16.0) ile onarımsız açıldı |

Test veritabanı her çalıştırmada sıfırlanır; geliştirme veritabanınıza (`agency`) dokunulmaz. E2E testleri n8n'i bilerek
kapalı bir porta yönlendirir. Böylece "AI servisi çökse de giriş, inceleme ve teslim çalışıyor" (NFR-16) her çalıştırmada ayrıca kanıtlanır.

## Gereksinim bazında

| Gereksinim | Nasıl doğrulandı | Sonuç |
| --- | --- | --- |
| **NFR-1** Sayfa süresi ≤ 3 sn (%95) | Yük testi: Panel, Takvim ve içerik sayfası | ✅ p95 53 ms (yerel makine) |
| **NFR-2** AI taslağı ≤ 90 sn | Gerçek Groq çağrısı, n8n üzerinden (elle) | ✅ 2 sn |
| **NFR-3** 50 kullanıcı / 30 müşteri / 500 içerik | Yük testi bu veriyle | ✅ 2.942 istek, 0 hata |
| **NFR-4** HTTPS, TLS 1.2+ | `deploy/Caddyfile` (yalnızca TLS 1.2/1.3, HSTS); E2E testleri de HTTPS üzerinden çalışıyor | ⚙️ Yapılandırıldı; sunucuda `https://` ile kontrol edilmeli |
| **NFR-5** Şifre kuralları ve bcrypt | Birim + entegrasyon (hash `$2b$12$`, düz metin yok) | ✅ |
| **NFR-6** 5 hatalı girişte 15 dk kilit | Entegrasyon testi | ✅ |
| **NFR-7** 30 dk hareketsizlikte oturum biter | E2E (oturum 31 dk eskitilip sayfa açılıyor) | ✅ |
| **NFR-8** Müşteri verisi ayrımı | Entegrasyon (liste, okuma, onay, metin değiştirme) + E2E (başka müşterinin sayfası, dışa aktarma ve onay API'si 404) | ✅ |
| **NFR-9** KVKK silme | Entegrasyon (anonimleştirme, oturum/e-posta/audit temizliği, diğer müşteriye dokunmama) | ✅ |
| **NFR-10** 10 dk'da taslak → inceleme | Akış E2E ile çalışıyor; **3 kişiyle test gerekli** | 📋 [Test planı](../usability-test-plan.md) hazır, sizin yürütmeniz gerekiyor |
| **NFR-11** Onaya en fazla 2 tıklama | E2E: e-posta bağlantısından onay **1 tıklama** | ✅ |
| **NFR-12** WCAG 2.1 AA, 360 px | axe-core ile otomatik denetim (giriş, panel, takvim, içerik, brief) + 360 px'te yatay kaydırma kontrolü | ✅ (aşağıdaki düzeltmelerden sonra) |
| **NFR-13** Türkçe / İngilizce | E2E dil değiştirme; e-postalar artık alıcının dilinde | ✅ |
| **NFR-14** %99 erişilebilirlik | Sunucuda uptime izleme önerildi (`deploy/README.md`) | ⚙️ Canlıda ölçülecek |
| **NFR-15** Günlük yedek, 30 gün, 4 saatte geri dönüş | `deploy/backup.sh` + geri yükleme adımları | ⚙️ Yapılandırıldı; geri yükleme sunucuda bir kez denenmeli |
| **NFR-16** AI hatası diğer işleri etkilemez | E2E (n8n kapalıyken hata + Retry, elle yazıp gönderme, onay, teslim) | ✅ |
| **NFR-19** Hata kaydı 90 gün | Önceki aşamada doğrulandı | ✅ |
| **NFR-20** Tarayıcı desteği | E2E: Chrome (Chromium), Firefox, Safari (WebKit), Edge, mobil Chrome (Pixel 7), mobil Safari (iPhone 14) | ✅ Güncel sürümlerde; aşağıdaki nota bakın |
| **NFR-21** .docx Word ve Google Docs'ta açılır | Word 16.0'da onarım istemeden açıldı: başlık stilleri, madde/numaralı listeler, bağlantı ve Türkçe karakterler doğru | ✅ Word / 📋 Google Docs elle |

## Testlerin bulduğu ve düzeltilen sorunlar

1. **Renk kontrastı (NFR-12):** ikincil gri metin (`--ink-3`) beyaz zeminde 3,88:1'di (gereken 4,5:1). Rengi koyulaştırdım; artık tüm zeminlerde ≥ 4,6:1. "İptal edildi" rozeti de aynı renge geçti.
2. **Etiketsiz alan (NFR-12):** brief sayfasındaki dosya yükleme alanının ekran okuyucu etiketi yoktu; "Referans dosya ekle" etiketi eklendi.
3. **360 px taşma (NFR-12):** paneldeki "dikkat gerektirenler" kutusu dar ekranda 64 px taşıyordu; düzeltildi.
4. **E-posta dili (NFR-13):** e-postalar yalnızca İngilizceydi; artık alıcının dil ayarına göre Türkçe veya İngilizce.

## Elle yapılması gerekenler

- **NFR-10 kullanılabilirlik testi:** 3 katılımcıyla [kullanılabilirlik test planı](../usability-test-plan.md); sonuç tablosunu doldurun.
- **NFR-21 Google Docs:** `nfr21-sample.docx` dosyasını Google Drive'a yükleyip Google Docs ile açın; başlıkların, listelerin ve bağlantının doğru göründüğünü kontrol edin.
- **NFR-20 not:** Playwright her tarayıcının güncel motorunu kullanır. "Son iki sürüm" ve gerçek iOS/Android cihazlar için,
  sunucuya aldıktan sonra kendi telefonlarınızda (iPhone Safari, Android Chrome) giriş → içerik açma → onay akışını bir kez deneyin.
- **Sunucu tarafı (NFR-4, 14, 15):** `deploy/README.md` içindeki kontrol listesi.
