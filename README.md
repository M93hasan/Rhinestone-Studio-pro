# Rhinestone Studio Pro

Türkçe, tarayıcıda çalışan deneysel taş dizim uygulaması. Doğal karışık, düzenli ızgara, bal peteği ve çizgi takibi için başlangıç sürümü içerir.

## Çalıştırma

`npm ci`, `npm run dev`. Testler: `npm test`, `node --test engine/*.test.mjs`; üretim derlemesi: `npm run build`.

## SVG ve ölçüler

- Desteklenen SVG şekillerinde fiziksel birim ve viewBox ölçeği korunur. Fiziksel ölçü yoksa genişlik 80 mm varsayılır ve ekranda uyarı gösterilir. İçe aktarılan eğriler örneklenerek yaklaşık doğrularla temsil edilir.
- Birbirinden ayrı kapalı şekiller korunur. Örtüşen bağımsız şekiller, birlikte açık ve kapalı çizgiler, birden fazla açık çizgi, bazı stil/kırpma özellikleri ve çok karmaşık çizimler açık hata ile reddedilir; dosya önce sadeleştirilmelidir.
- Dışa aktarılan delikler ayrı SVG daireleridir. Taş ve delik aralığı ihlalleri giderilmeden indirme açılmaz. İndirme kontrolü, gerçek malzeme veya lazer ayarı için yeterlilik belgesi değildir.
- Çizgi takip modu tek boy taş kullanır; taş merkezleri hat üzerindedir ve kenar payı bu modda uygulanmaz.

## Bilinen sınırlar

Lazer yazılımında ve makinede gerçek ölçü kontrolü henüz yapılmadı. Doğal karışık dizimin elle dizilmiş referansla görsel kalite karşılaştırması ve diğer yerleşim türleri tamamlanmadı. Google veya e-posta ve şifre hesabı başına beş başlangıç indirme hakkı tanımlanır; yönetici süreli veya sınırsız yetki verebilir. Farklı hesaplar farklı kullanıcılardır; gerçek kişi başına tek hesap garantisi yoktur. Önizleme koordinatları tarayıcıya gönderildiğinden SVG yeniden oluşturulabilir; kota tam bir kopyalama engeli değildir. Üretimde D1 geçişleri ve GOOGLE_CLIENT_ID, ADMIN_EMAIL ve ADMIN_PASSWORD Worker ayarları gerekir. Google OAuth istemcisinde site kaynağı yetkilendirilmelidir.

## Hesaplar

Ana ekrandaki Giriş Yap düğmesinden Google veya e-posta ve şifreyle giriş yapılabilir. Şifre hesaplarında e-posta sahipliği doğrulaması ve şifre sıfırlama henüz yoktur; aynı e-posta ile farklı giriş yöntemleri otomatik birleştirilmez. Yönetim erişimi /admin adresinde yalnızca ADMIN_EMAIL ve en az 12 karakterli ADMIN_PASSWORD ile sağlanır. ADMIN_PASSWORD Cloudflare Worker Runtime variables and secrets bölümüne Secret olarak eklenmelidir; tanımlanmamışsa yönetici girişi kapalıdır. Google OAuth istemcisinde https://tas.serula.site kaynağının izinli olması gerekir.
