# Rhinestone Studio Pro

Türkçe, tarayıcıda çalışan deneysel taş dizim uygulaması. Doğal karışık, düzenli ızgara, bal peteği ve çizgi takibi için başlangıç sürümü içerir.

## Çalıştırma

`npm ci`, `npm run dev`. Testler: `npm test`, `node --test engine/*.test.mjs`; üretim derlemesi: `npm run build`.

## SVG ve ölçüler

- Desteklenen SVG şekillerinde fiziksel birim ve viewBox ölçeği korunur. Fiziksel ölçü yoksa genişlik 80 mm varsayılır ve ekranda uyarı gösterilir. İçe aktarılan eğriler örneklenerek yaklaşık doğrularla temsil edilir.
- Birbirinden ayrı kapalı şekiller korunur. Örtüşen bağımsız şekiller, birlikte açık ve kapalı çizgiler, birden fazla açık çizgi, bazı stil/kırpma özellikleri ve çok karmaşık çizimler açık hata ile reddedilir; dosya önce sadeleştirilmelidir.
- DXF ve SVG yerel cihazda üretilir. Yuvarlak delikler SVG dairesi, özel biçimler çokgen olarak kaydedilir. Taş ve delik aralığı ihlalleri giderilmeden indirme açılmaz. İndirme kontrolü, gerçek malzeme veya lazer ayarı için yeterlilik belgesi değildir.
- Çizgi takip modu tek boy taş kullanır; taş merkezleri hat üzerindedir ve kenar payı bu modda uygulanmaz.

## Bilinen sınırlar

Lazer yazılımında ve makinede gerçek ölçü kontrolü henüz yapılmadı. Doğal karışık dizimin elle dizilmiş referansla görsel kalite karşılaştırması ve diğer yerleşim türleri tamamlanmadı. Google veya e-posta ve şifre hesabı başına beş başlangıç indirme hakkı tanımlanır; yönetici süreli veya sınırsız yetki verebilir. Farklı hesaplar farklı kullanıcılardır; gerçek kişi başına tek hesap garantisi yoktur. Önizleme koordinatları tarayıcıya gönderildiğinden SVG yeniden oluşturulabilir; kota tam bir kopyalama engeli değildir. Üretimde D1 geçişleri ve GOOGLE_CLIENT_ID, ADMIN_EMAIL ve ADMIN_PASSWORD Worker ayarları gerekir. Google OAuth istemcisinde site kaynağı yetkilendirilmelidir.

## Hesaplar

Ana ekrandaki Giriş Yap düğmesinden Google veya e-posta ve şifreyle giriş yapılabilir. Yeni şifre hesapları Resend ile e-posta doğrulaması gerektirir; şifre sıfırlama henüz yoktur; aynı e-posta ile farklı giriş yöntemleri otomatik birleştirilmez. Yönetim erişimi /admin adresinde yalnızca ADMIN_EMAIL ve en az 12 karakterli ADMIN_PASSWORD ile sağlanır. ADMIN_PASSWORD Cloudflare Worker Runtime variables and secrets bölümüne Secret olarak eklenmelidir; tanımlanmamışsa yönetici girişi kapalıdır. Google OAuth istemcisinde https://tas.serula.site kaynağının izinli olması gerekir.


## E-posta doğrulama (Resend)
Yeni parola hesabı için Worker üzerinde `RESEND_API_KEY` (Secret) ve `RESEND_FROM_EMAIL` (Resend üzerinde doğrulanmış gönderici adresi, ör. destek@doğrulanmış-alan-adınız) tanımlanmalı; `0005_registration_otp.sql` D1 geçişi uygulanmalıdır. Gönderici adresi doğrulanmadan yayına almayın. Google girişi ve mevcut parola hesapları aynı kalır.
Kayıt önce e-postaya 6 haneli kod gönderir; hesap, oturum ve 5 başlangıç hakkı ancak kod geçerli ve tek kullanımlık olarak tüketildiğinde oluşturulur. Kod 10 dakika geçerlidir; en fazla 5 doğrulama denemesi, e-posta başına 60 saniyelik tekrar gönderim aralığı, IP/e-posta hız sınırları ve uygulama düzeyinde 24 saatlik pencere başına 50 gönderim denemesi uygulanır. Kod HMAC ile saklanır, e-posta sağlayıcısının ham yanıtı veya kod loglanmaz. Gönderim kotası Resend hesabındaki diğer uygulamaların kullanımını kapsamaz; ücretli plan açılmaz. Mevcut kullanıcıların e-posta doğrulama durumu bu geçişle geriye dönük değiştirilmez.


[Motor, üretim hesapları ve D1 geçiş notları](docs/engine-integration.md)
