# Content Workspace

**AI Assisted Content Management for B2B Micro Agencies**: CS 3003/305 proje iskeleti.
Gereksinimler: `../assignments/CS3003 ASSIGNMENT2.pdf` (SRS). Koddaki `FR-x` / `NFR-x`
yorumları ilgili gereksinime işaret eder.

## Teknoloji

| Katman | Seçim |
| --- | --- |
| Web + API | Next.js 16 (App Router, Route Handlers), TypeScript, Tailwind |
| Veritabanı | PostgreSQL + Prisma 7 (`@prisma/adapter-pg`) |
| AI | n8n webhook → OpenAI (asenkron callback) |
| E-posta | Outbox tablosu + nodemailer (geliştirmede Mailpit) |
| Test | Vitest |

## Kurulum

Gerekenler: Node.js 22+, Docker Desktop.

```bash
cp .env.example .env
docker compose up -d          # Postgres :5432, n8n :5678, Mailpit :8025
npm install                   # postinstall → prisma generate
npm run db:migrate            # tabloları oluşturur
npm run db:seed               # örnek ajans, müşteri, paket ve bu ayın içerikleri
npm run dev                   # http://localhost:3000
```

Geliştirme hesapları (yalnızca yerel): `admin@agency.test`, `editor@agency.test`,
`client@client.test`. Şifre `prisma/seed.ts` dosyasının başında yazıyor.

`N8N_WEBHOOK_URL` boş bırakılırsa AI taslakları **sahte (mock)** üretilir; n8n kurmadan
tüm akış denenebilir. Gerçek workflow için `n8n/README.md`.

## Komutlar

| Komut | Ne yapar |
| --- | --- |
| `npm test` | Domain kurallarının birim testleri |
| `npm run typecheck` | Route tiplerini üretir ve TypeScript kontrolü yapar |
| `npm run lint` | ESLint |
| `npm run build` | Production build |
| `npm run db:studio` | Veritabanını tarayıcıda görüntüle |
| `npm run jobs -- monthly` | Ayın içeriklerini oluşturur (FR-12) ve biten ayın özetlerini admin'e duyurur (FR-34), cron: her gün 00:05 |
| `npm run jobs -- reminders` | 3/5 iş günü hatırlatmaları (FR-36), cron: saatlik |
| `npm run jobs -- emails` | Kuyruktaki e-postaları gönderir (FR-35), cron: dakikalık |

## Klasör yapısı

```
src/
  domain/      Saf iş kuralları: Next.js veya veritabanı yok, tamamen test edilebilir
    content-status.ts   Durum makinesi (SRS Şekil 1, FR-23..27, FR-30)
    access.ts           Rol bazlı erişim (FR-5, FR-28, NFR-8)
    brief.ts            Gizli alan filtresi (FR-10), dosya kuralları (FR-8)
    ai-limits.ts        5 üretim limiti, 90 sn zaman aşımı (FR-18, FR-19)
    package-plan.ts     Aylık plan, ilerleme, gecikme (FR-11, 12, 31..33)
    working-days.ts     Hatırlatma zamanlaması (FR-36)
    monthly-summary.ts  Aylık özet: teslim edilen / edilmeyen (FR-34)
  lib/         Sunucu katmanı: veritabanı, oturum, servisler
    auth/               Oturum (30 dk boşta kalma), giriş, hesap kilitleme
    content/            Erişim kontrollü okuma + durum geçiş servisi
    ai/                 n8n sözleşmesi ve taslak servisi
    email/              Outbox ve şablonlar
    jobs/               Zamanlanmış işler
  app/         Sayfalar ve API uçları
    api/items/[id]/transition       POST: durum makinesi olayı
    api/items/[id]/ai-drafts        POST: AI taslak iste / tekrar dene
    api/items/[id]/ai-drafts/[rid]  GET: taslak durumu
    api/ai/callback                 POST: n8n sonucu (paylaşılan sırla korunur)
prisma/        Şema, migration'lar, seed
```

**Kural:** Bir içerik öğesinin durumu yalnızca `runTransition()` ile değişir. Böylece
yetki kontrolü, audit log ve e-postalar tek bir transaction içinde ve hep birlikte çalışır.

## SRS'e eklenen kararlar

Bunlar SRS'te yok; rapora eklemeniz veya ekipçe karar vermeniz gerekir:

- **CANCELLED durumu:** Admin, onaylanmamış bir öğeyi iptal edebilir; iptal edilen öğe paket toplamına sayılmaz.
- **Belirli versiyonun onayı:** Müşteri en son versiyonu onaylar; editör arada kaydetmişse onay reddedilir (`STALE_VERSION`).
- **Asenkron AI:** n8n sonucu callback ile döner; 90 sn zaman aşımı istek kaydı üzerinden hesaplanır.
- **Paralel AI isteği engeli:** Bir istek beklerken yenisi açılamaz.
- **Sayılmayan 3. revizyon talebi:** Admin onaylarsa revizyon sayacına eklenir, reddederse eklenmez.
- **Aylık özet indirilirken oluşturulur:** Ay bitince admin'e e-posta gider; PDF her indirmede güncel veriden üretilir, böylece geç teslimler de planlandıkları aya sayılır (FR-31, UC-6 3a).

## Durum

Tüm **Must**, **Should** ve **Could** gereksinimleri karşılanıyor. Ekranlar:

| Sayfa | Gereksinim |
| --- | --- |
| `/admin/users` | Hesap oluşturma, aktivasyon linki, hesap kapatma/açma (FR-1, FR-2, FR-6). Geliştirmede link ekranda da gösterilir. |
| `/activate?token=…` | Şifre belirleme, 72 saat geçerli ve tek kullanımlık link (FR-2) |
| `/forgot-password`, `/reset-password?token=…` | Şifre sıfırlama, 60 dakika geçerli ve tek kullanımlık link (FR-4) |
| `/items/:id/versions` | Versiyon listesi, iki versiyon farkı, geri yükleme (FR-22) |
| `/calendar` | Aylık takvim, müşteri ve editör filtresi, gecikme işareti (FR-13) |
| `/admin/clients`, `/admin/clients/:id` | Müşteri profili, paket, aylık plan: konu/tarih/editör (FR-7, FR-11, FR-12, FR-14) |
| `/clients/:id/brief` | Brief formu, dosya yükleme, gizli alanlar, versiyonlar (FR-8, FR-9, FR-10) |
| `/items/:id` | Editör (FR-21), onay akışı (FR-23–27), yorumlar ve internal işareti (FR-28), kopyala / .docx / .txt (FR-29), ek AI hakkı (FR-18) |
| `/admin/settings`, `/admin/ai-usage` | AI ayarları ve kullanım raporu (FR-16, FR-20, NFR-17) |
| `/admin/summaries` | Müşteri başına aylık özet, teslim edilen ve edilmeyen içerikler, PDF indirme (FR-34) |

Yüklenen brief dosyaları `STORAGE_DIR` klasörüne (varsayılan `storage/`, git'e girmez) rastgele isimlerle kaydedilir;
yalnızca erişim kontrollü `/api/brief-files/:id` üzerinden indirilebilir.

## Arayüz dili (NFR-13)

Arayüz Türkçe ve İngilizce; her kullanıcı dil seçiciyle seçer, seçim hesaba kaydedilir.
Koddaki metinler İngilizce anahtar olarak `t("…")` ile yazılır, Türkçeleri `src/i18n/tr.ts` içindedir.
Bir map üzerinden çevrilen metinler `tk("…")` ile işaretlenir. `src/i18n/tr.test.ts`, Türkçesi eksik
bir metin olursa testi kırar. Yeni metin eklerken: `t("Yeni metin")` yazın, `npm test` hangi
çevirinin eksik olduğunu söyler, `tr.ts`'e ekleyin. E-posta şablonları şimdilik yalnızca İngilizce.

PDF'lerde Türkçe karakterler için `assets/fonts/` altındaki DejaVu Sans fontu gömülür (lisansı aynı klasörde).

## Sıradaki işler (doğrulama)

1. Gerçek n8n workflow'u ve OpenAI bağlantısı (`n8n/README.md`).
2. E-posta şablonlarını alıcının diline göre çevirmek.
3. NFR doğrulamaları: yük testi (NFR-1/3), kullanılabilirlik testi (NFR-10), WCAG (NFR-12), .docx'in Word'de açılması (NFR-21).
4. Erişim kurallarına entegrasyon testleri ve Playwright ile uçtan uca test.
