# n8n taslak workflow'u (SRS 6.3, NFR-18)

Uygulama tüm AI isteklerini **tek bir n8n workflow'u** üzerinden yapar. Sözleşme
`src/lib/ai/n8n-client.ts` içinde tip olarak tanımlıdır; AI sağlayıcısını değiştirmek
yalnızca bu workflow'u değiştirmeyi gerektirir.

## Akış (asenkron)

```
Uygulama ──POST DraftJob──▶ n8n Webhook ──(hemen 202)──▶ Uygulama
                              │
                              ▼
                         OpenAI API
                              │
                              ▼
n8n ──POST DraftCallback──▶ {callbackUrl}  (/api/ai/callback)
```

Uygulama 90 saniye boyunca HTTP bağlantısını açık tutmaz. Editörün tarayıcısı
`GET /api/items/:id/ai-drafts/:requestId` ile durumu sorgular; 90 saniyede cevap
gelmezse istek `TIMED_OUT` olur ve Retry düğmesi çıkar (FR-19).

## Kurulacak workflow (n8n arayüzünde)

1. **Webhook** düğümü: `POST /webhook/draft`, *Respond: Immediately* (202).
   `x-webhook-secret` başlığını `{{$env.N8N_WEBHOOK_SECRET}}` ile karşılaştıran bir **IF** düğümü ekleyin; eşleşmezse durdurun.
2. **Code / Set** düğümü: `promptTemplate` içindeki `{{contentType}}`, `{{language}}`,
   `{{minWords}}`, `{{maxWords}}`, `{{brief}}`, `{{topic}}`, `{{instructions}}` yer tutucularını doldurun.
3. **OpenAI** düğümü: model = `{{$json.model}}`. API anahtarı yalnızca n8n credentials içinde durur.
4. **HTTP Request** düğümü: `POST {{$json.callbackUrl}}`, başlık `x-webhook-secret`, gövde:

```json
{ "requestId": "...", "status": "succeeded", "text": "<p>...</p>",
  "model": "...", "usage": { "promptTokens": 0, "completionTokens": 0, "costUsd": 0.0 } }
```

5. Hata dalında (*Continue on Fail* veya Error Trigger) aynı callback'e:

```json
{ "requestId": "...", "status": "failed", "errorCode": "OPENAI_ERROR" }
```

Workflow hazır olunca n8n'den **Export** edip bu klasöre `draft-workflow.json` olarak kaydedin
ki ekipteki herkes aynı sürümü içe aktarabilsin.
