# Kullanılabilirlik testi planı (NFR-10, NFR-11)

**NFR-10:** 15 dakikalık bir tanıtımdan sonra yeni bir Editör, bir AI taslağı isteyip düzenleyebilmeli ve
**10 dakikadan kısa sürede** incelemeye gönderebilmelidir. Bunu **en az üç test kullanıcısıyla** doğrularız.

**NFR-11:** Müşteri temsilcisi, bildirim e-postasındaki bağlantıdan **en fazla 2 tıklamayla** onay ve revizyon
isteme düğmelerine ulaşabilmelidir.

Bu belge testi sizin yürütmeniz içindir. Otomatik testler (`npm run test:e2e`) akışın çalıştığını gösterir;
"yeni bir kullanıcı bunu 10 dakikada yapabiliyor mu?" sorusunu ise yalnızca gerçek kişiler cevaplayabilir.

## Katılımcılar

- En az 3 kişi; uygulamayı daha önce görmemiş olsunlar. Gruptan olmayan arkadaşlar uygundur.
- Mümkünse en az biri içerik yazımı veya pazarlamayla ilgilensin (gerçek editör profiline yakın).

## Hazırlık (yürütücü)

1. Docker ve uygulama çalışıyor; n8n workflow'u aktif (gerçek Groq taslağı gelsin).
2. Her katılımcı için **Planlandı** durumunda, konusu girilmiş bir LinkedIn içeriği hazırlayın
   (Örnek Yazılım A.Ş. müşterisinde). Katılımcı `editor@agency.test` hesabıyla girecek.
3. Müşteri görevi için **Müşteri incelemesinde** durumunda bir içerik hazırlayın ve bağlantısını
   (`http://localhost:3000/items/<id>`) bir "e-posta" gibi katılımcıya verin.
4. Kronometre (telefon yeterli) ve aşağıdaki kayıt tablosu.

## Tanıtım (15 dakika, standart metin)

Her katılımcıya aynı şeyleri gösterin, fazlasını değil:

1. Uygulamanın amacı: ajans, müşterilere aylık içerik paketi teslim ediyor (1 dk).
2. Panel ve takvim: içerikler, durumlar, gecikme işaretleri (3 dk).
3. Bir içerik sayfası: brief bağlantısı, "Taslağa başla", AI talimatları kutusu, editör, versiyon geçmişi (6 dk).
4. Editör kontrol listesi ve "İncelemeye gönder" (3 dk).
5. Soru-cevap (2 dk).

Tanıtımda **görev içeriğini kullanmayın**; başka bir içerik üzerinde gösterin.

## Görevler

Görevi okuyun, kronometreyi başlatın; katılımcı "bitti" dediğinde veya durum *Müşteri incelemesinde* olduğunda durdurun.
Yardım etmeyin. Katılımcı takılırsa 2 dakika bekleyin, sonra ipucu verin ve bunu kaydedin.

**Görev 1 (Editör, NFR-10):**
> "Panelde size atanmış '…' başlıklı içeriği bulun. Bu içerik için yapay zekâdan bir taslak isteyin,
> metni okuyup en az bir cümlesini kendi istediğiniz gibi değiştirin, kaydedin ve müşteriye incelemeye gönderin."

Başarı: içerik *Müşteri incelemesinde* durumuna geçti, son versiyon editör düzenlemesi ("düzenlendi") ve süre < 10 dk.

**Görev 2 (Müşteri, NFR-11):**
> "Size bir e-posta geldi ve bu bağlantı içinde. Metni okuyun ve onaylayın."
> (Bir sonraki katılımcıda: "…ve giriş paragrafının kısaltılmasını isteyin.")

Katılımcı `client@client.test` ile giriş yapar. Bağlantı açıldıktan sonra **onay veya revizyon düğmesine
basana kadarki tıklamaları** sayın. Giriş formu tıklamaları sayılmaz.

## Kayıt tablosu

| Katılımcı | Profil | Görev 1 süresi (dk:sn) | Görev 1 başarılı mı? | İpucu verildi mi? | Görev 2 tıklama sayısı | Notlar (takıldığı yerler) |
| --- | --- | --- | --- | --- | --- | --- |
| K1 |  |  |  |  |  |  |
| K2 |  |  |  |  |  |  |
| K3 |  |  |  |  |  |  |

## Test sonrası anket (SUS, 1 = kesinlikle katılmıyorum … 5 = kesinlikle katılıyorum)

1. Bu sistemi sık kullanmak isterim.
2. Sistemi gereksiz yere karmaşık buldum.
3. Sistemin kullanımı kolaydı.
4. Bu sistemi kullanabilmek için teknik birinin yardımına ihtiyaç duyarım.
5. Sistemdeki işlevler iyi bir şekilde bir araya getirilmiş.
6. Sistemde çok fazla tutarsızlık vardı.
7. Çoğu insanın bu sistemi çok çabuk öğreneceğini düşünüyorum.
8. Sistemi kullanmayı çok zahmetli buldum.
9. Sistemi kullanırken kendime güvendim.
10. Bu sistemi kullanmadan önce çok şey öğrenmem gerekti.

**SUS puanı:** tek numaralı maddelerde (puan − 1), çift numaralılarda (5 − puan); toplamı 2,5 ile çarpın (0–100).
68 üstü ortalamanın üzerinde kabul edilir.

## Sonuç (doldurun)

- Görev 1 ortalama süre: ____ — **NFR-10 sağlandı mı?** (3 katılımcının hepsi < 10 dk ve başarılı): ____
- Görev 2 en fazla tıklama: ____ — **NFR-11 sağlandı mı?** (≤ 2): ____
- Ortalama SUS: ____
- Bulunan sorunlar ve yapılacak düzeltmeler:
  1.
  2.

> Otomatik testte ölçülen değerler (insan değil, referans için): müşteri onayı e-posta bağlantısından **1 tıklama**
> (`tests/e2e/workflow.spec.ts`); editör akışı (taslak, düzenleme, kontrol listesi, gönderme) otomatik olarak birkaç saniyede tamamlanıyor.
