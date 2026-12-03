# Yayına alma (Linux sunucu)

Bu klasör, uygulamayı tek bir Linux sunucusunda Docker ile çalıştırmak için gereken her şeyi içerir.

| Servis | Görevi | İlgili gereksinim |
| --- | --- | --- |
| `caddy` | Uygulama ve n8n için HTTPS. Let's Encrypt sertifikası otomatik alınır ve yenilenir; yalnızca TLS 1.2 ve 1.3 | NFR-4 |
| `app` | Next.js uygulaması (production build). Açılışta veritabanı migration'larını uygular | — |
| `jobs` | Zamanlanmış işler: e-postalar her dakika, hatırlatmalar hafta içi saat başı, aylık iş her gece 00:05 | FR-12, FR-34–36, NFR-19 |
| `db` | PostgreSQL 17 | — |
| `backup` | Her gece 03:00'te veritabanı yedeği; 30 günden eski yedekler silinir | NFR-15 |
| `n8n` | AI taslak workflow'u (Groq) | SRS 6.3, NFR-18 |

## 1. Sunucu

- Ubuntu 24.04 LTS, en az 2 vCPU, 4 GB RAM, 40 GB disk (yük testi için bkz. `docs/test-reports/load-test.md`).
- Docker Engine ve Compose eklentisi: https://docs.docker.com/engine/install/ubuntu/
- Güvenlik duvarında yalnızca 22 (SSH), 80 ve 443 portları açık olsun (`ufw allow 22,80,443/tcp`).
- DNS'te iki A kaydı sunucunun IP adresini göstersin: örneğin `app.ajans.com` ve `n8n.ajans.com`.

## 2. Kurulum

```bash
git clone <repo-adresi> content-workspace
cd content-workspace/platform/deploy
cp .env.production.example .env.production
nano .env.production          # alan adları, şifreler, SMTP bilgileri
```

- Rastgele değerler için `openssl rand -hex 32` kullanın (`N8N_WEBHOOK_SECRET`, `N8N_ENCRYPTION_KEY`, veritabanı şifresi).
- `DATABASE_URL` içindeki şifre `POSTGRES_PASSWORD` ile aynı olmalı.
- `SMTP_URL` için gerçek bir e-posta sağlayıcısı kullanın (ör. `smtps://kullanici:sifre@smtp.saglayici.com:465`).

Başlatma:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.prod.yml logs -f app     # "Ready" görünene kadar
```

İlk yönetici hesabını oluşturmak için (bir kez):

```bash
docker compose -f docker-compose.prod.yml exec app npx tsx prisma/seed.ts
```

Seed örnek hesaplar da oluşturur. Canlı ortamda girişten sonra *Hesaplar* sayfasından gerçek hesapları açın,
örnek editör ve müşteri hesaplarını devre dışı bırakın ve yönetici şifresini değiştirin.

## 3. n8n ve Groq

1. `https://n8n.<alan-adınız>` adresini açın ve n8n sahip hesabını oluşturun.
2. *Workflows → Import from file* ile `platform/n8n/draft-workflow.json` dosyasını içe aktarın.
3. *Credentials → Header Auth*: Name `Authorization`, Value `Bearer <Groq API anahtarı>`.
4. **Groq chat completion** düğümünde bu credential'ı seçin, kaydedin ve **Publish** ile workflow'u yayınlayın.

## 4. Kontrol listesi

- [ ] `https://app.<alan-adınız>` kilit simgesiyle açılıyor; `http://` adresi otomatik olarak `https://` adresine gidiyor.
- [ ] Giriş yapılabiliyor; şifre sıfırlama e-postası geliyor (SMTP çalışıyor).
- [ ] Bir içerikte "AI taslağı oluştur" 90 saniye içinde taslak getiriyor (NFR-2).
- [ ] `docker compose ... logs backup` gece 03:00'ten sonra `backup ok` gösteriyor.
- [ ] `deploy/backups` klasörü başka bir yere de kopyalanıyor (ör. her gün `rclone` ile bir bulut depolamaya). Yedek yalnızca aynı sunucuda durursa disk arızasında işe yaramaz.
- [ ] Bir çalışma süresi (uptime) izleme servisi (ör. UptimeRobot, ücretsiz) `https://app.<alan-adınız>/login` adresini 5 dakikada bir kontrol ediyor (NFR-14: aylık %99).

## 5. Güncelleme ve bakım

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

Migration'lar `app` açılırken uygulanır. Bakım çalışmalarını en az 24 saat önce duyurun ve 08:00–20:00
dışında yapın (NFR-14).

## 6. Yedekten geri yükleme (NFR-15: en fazla 4 saat, en fazla 24 saat veri kaybı)

Yedekler günlük alındığı için en kötü durumda son 24 saatin verisi kaybolur. Geri yükleme yaklaşık 15–30 dakika sürer:

```bash
cd content-workspace/platform/deploy
docker compose -f docker-compose.prod.yml stop app jobs
ls backups/                                   # en yeni dosyayı seçin
docker compose -f docker-compose.prod.yml exec -T db \
  pg_restore --clean --if-exists -U agency -d agency < backups/agency-YYYYMMDD-0300.dump
docker compose -f docker-compose.prod.yml start app jobs
```

Sunucu tamamen kaybolursa: yeni sunucuda 1–2. adımları uygulayın, yedek dosyasını kopyalayın, yukarıdaki
`pg_restore` komutunu çalıştırın ve DNS kayıtlarını yeni IP adresine yönlendirin. Yüklenen brief dosyaları
`storage` volume'ündedir; onları da düzenli olarak yedekleyin
(`docker run --rm -v content-workspace_storage:/s -v $PWD/backups:/b alpine tar czf /b/storage.tgz -C /s .`).

**Bunu canlıya almadan önce bir kez deneyin:** bir yedeği boş bir test veritabanına geri yükleyip uygulamanın açıldığını görün.
