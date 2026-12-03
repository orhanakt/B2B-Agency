# n8n taslak workflow'u (SRS 6.3, NFR-18)

Uygulama tüm AI isteklerini **tek bir n8n workflow'u** üzerinden yapar. Sözleşme
`src/lib/ai/n8n-client.ts` içinde tip olarak tanımlıdır; AI sağlayıcısını değiştirmek
yalnızca bu workflow'u değiştirmeyi gerektirir.

AI servisi olarak **Groq API** kullanılır. Groq, OpenAI ile aynı istek/cevap biçimini
(chat completions) destekler. Varsayılan model, OpenAI'ın açık ağırlıklı modeli
**`openai/gpt-oss-120b`**'dir. Groq'un ücretsiz katmanı kredi kartı istemez; yaklaşık
günde 1.000 istek ve dakikada 8.000 token sınırı vardır (güncel değerler: console.groq.com → Limits).

## Akış (asenkron)

```
Uygulama ──POST DraftJob──▶ n8n Webhook ──(hemen 202)──▶ Uygulama
                              │
                              ▼
                     Groq API (gpt-oss-120b)
                              │
                              ▼
n8n ──POST DraftCallback──▶ {callbackUrl}  (/api/ai/callback)
```

Uygulama 90 saniye boyunca HTTP bağlantısını açık tutmaz. Editörün tarayıcısı
`GET /api/items/:id/ai-drafts/:requestId` ile durumu sorgular; 90 saniyede cevap
gelmezse istek `TIMED_OUT` olur ve Retry düğmesi çıkar (FR-19).

## Hazır workflow: `draft-workflow.json`

Bu klasördeki `draft-workflow.json` içe aktarılmaya hazırdır ("Content Workspace – AI draft (SRS 6.3)").
Düğümler:

| Düğüm | Görevi |
| --- | --- |
| **Draft request** (Webhook) | `POST /webhook/draft`, hemen 202 döner |
| **Secret matches** (IF) | `x-webhook-secret` başlığını `$env.N8N_WEBHOOK_SECRET` ile karşılaştırır; eşleşmezse durur |
| **Build prompt** (Code) | `promptTemplate` içindeki `{{contentType}}`, `{{language}}`, `{{minWords}}`, `{{maxWords}}`, `{{brief}}`, `{{topic}}`, `{{instructions}}` yer tutucularını doldurur; sistem mesajı çıktıyı basit HTML ile sınırlar |
| **Groq chat completion** (HTTP Request) | `POST https://api.groq.com/openai/v1/chat/completions`, *Header Auth* credential'ı ile; en fazla 6.000 çıktı token'ı; gpt-oss modellerinde `reasoning_effort: "low"` ve `include_reasoning: false` (düşünme metni cevaba girmez, limit daha geç dolar); 80 sn zaman aşımı; hata çıkışı ayrı |
| **Success result** (Code) | Metni, token sayılarını ve maliyeti (FR-20) `DraftCallback` biçimine çevirir. Ücretsiz katmanda maliyet 0 yazılır |
| **Failure result** (Code) | `{ status: "failed", errorCode: "GROQ_<kod>" }` (ör. günlük limit dolunca `GROQ_429`) |
| **Send result to app** (HTTP Request) | `POST {callbackUrl}` + `x-webhook-secret` |

### Çalıştırmak için adımlar

1. **Groq anahtarı:** https://console.groq.com adresinde kayıt olun (kart gerekmez),
   *API Keys → Create API Key* ile anahtar oluşturun.
2. **n8n credential'ı:** n8n'de (http://localhost:5678) *Credentials → Add credential → Header Auth*:
   Name = `Authorization`, Value = `Bearer <Groq anahtarınız>`. Anahtar yalnızca n8n'de durur,
   uygulamaya veya tarayıcıya hiç gelmez (SRS 6.3).
3. **Workflow'u açın:** "Content Workspace – AI draft" workflow'unda **Groq chat completion** düğümünde
   bu credential'ı seçin, kaydedin ve workflow'u aktif edin (Active / Publish).
4. **Model:** Uygulamadaki *AI ayarları* sayfasında model adı `openai/gpt-oss-120b` olmalı
   (yeni kurulumda varsayılan budur; daha önce kaydedilmiş bir ayar varsa elle değiştirin).
5. **Uygulamayı bağlayın:** `platform/.env` içinde
   `N8N_WEBHOOK_URL="http://localhost:5678/webhook/draft"` yapın ve `npm run dev`'i yeniden başlatın.
   Boş bırakılırsa uygulama sahte (mock) taslak üretmeye devam eder.

`N8N_WEBHOOK_SECRET` değeri `.env` ile `docker-compose.yml`'deki n8n ortamında aynı olmalıdır.
Model adı, hedef uzunluklar ve prompt şablonu uygulamadaki *AI ayarları* sayfasından gelir (NFR-17).
Groq'ta kullanılabilecek diğer modeller: `openai/gpt-oss-20b` (daha hızlı, daha zayıf),
`llama-3.3-70b-versatile`.

Ücretli (Developer) katmana geçilirse **Success result** düğümünde `FREE_TIER = false` yapın;
maliyet o zaman `PRICES` tablosundaki Groq fiyatlarıyla hesaplanır.

### Başka bir n8n'e kurmak

*Workflows → Import from file* ile `draft-workflow.json`'u seçin, ardından yukarıdaki adımları uygulayın.
Komut satırından: `n8n import:workflow --input=draft-workflow.json`.
