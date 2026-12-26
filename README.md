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

Lazer yazılımında ve makinede gerçek ölçü kontrolü henüz yapılmadı. Doğal karışık dizimin elle dizilmiş referansla görsel kalite karşılaştırması ve diğer yerleşim türleri tamamlanmadı. Bu sürüm yalnızca ön yüz içerir; kullanıcı hesabı, yönetici paneli ve indirme kotası sistemi yoktur.
