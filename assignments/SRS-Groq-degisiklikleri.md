# SRS (Assignment II): OpenAI → Groq değişiklik listesi

Bu liste, SRS'te AI servisini anlatan cümlelerin Groq'a göre güncellenmiş hâlidir.
Mimari değişmez: uygulama → n8n → AI servisi → callback. Hiçbir FR/NFR numarası,
use case adımı sayısı veya diyagram değişmez. Assignment I'de OpenAI adı geçmediği için
orada değişiklik gerekmez.

Kısaca: "OpenAI API" yerine **"Groq API"** (model: OpenAI'ın açık ağırlıklı modeli
**gpt-oss-120b**) yazılıyor ve "ücretli OpenAI hesabı" varsayımı düzeltiliyor.

---

### 2.2 Scope (son cümle)
- **Eski:** We also selected n8n as the automation tool and the OpenAI API as the AI service.
- **Yeni:** We also selected n8n as the automation tool and the Groq API, running OpenAI's open-weight gpt-oss-120b model, as the AI service.

### 2.4 References
- **Eski:** OpenAI API documentation and n8n documentation (official websites).
- **Yeni:** Groq API documentation, OpenAI gpt-oss model documentation and n8n documentation (official websites).

### 3.1 Product Perspective
- **Eski:** …it depends on two external services: the OpenAI API, which produces draft text, and an email service…
- **Yeni:** …it depends on two external services: the Groq API, which produces draft text with the gpt-oss-120b model, and an email service…

### 3.2 Product Functions
- **Eski:** AI-assisted drafting through n8n and the OpenAI API, with error handling and retry.
- **Yeni:** AI-assisted drafting through n8n and the Groq API, with error handling and retry.

### 3.3 User Classes (External system actors)
- **Eski:** The AI service (OpenAI API, reached through n8n) and the email service…
- **Yeni:** The AI service (Groq API, reached through n8n) and the email service…

### 3.4 Operating Environment
- **Eski:** Internet connection for all users and for the server's access to the OpenAI API and the email service.
- **Yeni:** Internet connection for all users and for the server's access to the Groq API and the email service.

### 3.5 Design and Implementation Constraints
- **Eski:** All AI requests shall go through n8n and the OpenAI API; we will not train or host our own AI model.
- **Yeni:** All AI requests shall go through n8n and the Groq API; we will not train or host our own AI model.
- **Eski:** AI usage has a cost that must fit within the USD 200–500 monthly package price, so the number of AI generations per content item is limited (FR-18).
- **Yeni:** AI usage must fit within the USD 200–500 monthly package price and the AI provider's usage limits (requests and tokens per day), so the number of AI generations per content item is limited (FR-18).

### 3.6 Assumptions and Dependencies
- **Eski:** The agency has a paid OpenAI API account and the API remains available under its current terms.
- **Yeni:** The agency has a Groq API account (the free tier is enough for the first release; the paid tier can be enabled if usage grows) and the API remains available under its current terms.

### 6.3 Software Interfaces
- **Eski:** OpenAI API. Called only by the n8n workflow to generate text. The API key is stored in n8n and is never exposed to the browser.
- **Yeni:** Groq API. An OpenAI-compatible chat completions API, called only by the n8n workflow to generate text with the gpt-oss-120b model. The API key is stored in n8n and is never exposed to the browser.

### 6.4 Communication Interfaces
- **Eski:** JSON over HTTPS for the application–n8n webhook and n8n–OpenAI API exchanges…
- **Yeni:** JSON over HTTPS for the application–n8n webhook and n8n–Groq API exchanges…

### Use case (AI taslak isteği), adım 4
- **Eski:** 4. n8n calls the OpenAI API and returns the generated text.
- **Yeni:** 4. n8n calls the Groq API and returns the generated text.

### Katkı tablosu (Celal Samini Özcan satırı)
- **Eski:** Wrote Sections 6.3 and 6.4 on the n8n webhook, OpenAI API, email and communication interfaces.
- **Yeni:** Wrote Sections 6.3 and 6.4 on the n8n webhook, Groq API, email and communication interfaces.

---

**İsteğe bağlı kısa gerekçe** (2.2'nin sonuna eklenebilir):
> We chose Groq because its free tier covers the expected request volume of a micro-agency without a paid
> account, and its API follows the same request format as the OpenAI API, so the provider can be changed in
> the n8n workflow alone (NFR-18).
