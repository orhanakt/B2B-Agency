# Yük testi raporu (NFR-1, NFR-3)

- **Tarih:** 2026-12-03 07:55 UTC
- **Ortam:** geliştirici bilgisayarı (Windows 11), `next start` production build, PostgreSQL 17 (Docker), aynı makine
- **Veri:** 30 müşteri organizasyonu, bu ay için 500 içerik (taslak metinleri ve yorumlarıyla)
- **Yük:** 50 eşzamanlı oturum açmış kullanıcı (30 müşteri, 15 editör, 5 yönetici), 60 saniye.
  Her kullanıcı sırayla Panel, Takvim ve kendi içeriklerinden birinin sayfasını açıyor; istekler arasında ortalama 1000 ms bekleme.
- **Ölçüt (NFR-1):** sayfaların en az %95'i 3 saniye içinde.

| Sayfa | İstek | Hata | p50 (ms) | p95 (ms) | p99 (ms) | En yavaş (ms) | 3 sn içinde |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/dashboard` | 1000 | 0 | 12 | 127 | 377 | 392 | 100.0% |
| `/calendar` | 979 | 0 | 12 | 50 | 77 | 124 | 100.0% |
| `/items/[id]` | 963 | 0 | 9 | 33 | 53 | 84 | 100.0% |
| **Hepsi** | 2942 | 0 | 11 | 53 | 373 | 392 | 100.0% |

**Sonuç:** NFR-1 ve NFR-3 bu ortamda **sağlandı**: tüm isteklerin %95'i 53 ms içinde yanıtlandı, 0 hata.

Ölçülen süre, sunucunun sayfanın HTML'ini tamamen göndermesine kadar geçen süredir (tarayıcının çizim süresi hariç).
Gerçek sunucuda ağ gecikmesi eklenir; üretim sunucusunda testin `npm run test:load` ile tekrarlanması önerilir.
