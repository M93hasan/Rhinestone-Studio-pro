# Deneysel yerleşim motoru

Bu bağımsız JavaScript prototipi, milimetre cinsinden çokgen içinde seçilen taşları büyükten küçüğe yerleştirir. Tarayıcıda kullanılabilir, arayüze henüz bağlanmamıştır.

`placeStones`: outer ve holes nokta dizileri, sizes ({id, stoneDiameter, holeDiameter}), gap, edgeGap, gapBasis ('stone' veya 'hole'), step ve seed kabul eder. Çıktı taş merkezleri ve orijinal çaplardır. gapBasis hem aralık hem sınır kontrolünde kullanılan çapı seçer; diğer çap için güvenlik garantisi vermez. Kullanıcı kararı beklenmektedir.

Sınırlar: örnekleme ızgarası ve açgözlü yerleştirme kullanır; en sıkı veya elle dizilmiş görünümü garanti etmez. Kendini kesen sınırlar ve geçersiz boşluklar reddedilir; 2000 köşe sınırı vardır. SVG içe aktarma, ayrıntılı geometrik tolerans analizi ve üretim kontrolü henüz yoktur. Büyük tasarımlarda hesaplama yavaş olabilir. Üretime hazır değildir.

Test: `node --test engine/placement.test.mjs` (Node.js gerekir).

İkinci, yarım adım kaydırılmış tarama varsayılan olarak kalan uygun boşlukları yeniden dener; `refine: false` ile kapatılabilir. Önceki taşlar hareket ettirilmez; en sık dolgu garanti edilmez. 30×30 mm, 4,2/3,2/2,2 mm ve 0,4 mm aralıklı tek örnekte 42 yerine 49 taş üretildi (step=1, seed=42, taş çapı esas alınarak). Daha yoğun tarama ek hesaplama gerektirir.

Arayüz entegrasyonu için deneysel TypeScript tanımları `placement.d.mts` içindedir. Karmaşık sınırlar ve köşe sınırını aşan girdiler açık hata verir. Türler ve API henüz kesin değildir.

## Ayrı taş ve delik aralık kontrolü

`checkClearances` (`clearance.mjs`) yerleştirilmiş taş çiftlerinin gerçek taş ve delik çaplarına göre aralık ihlallerini ayrı sayar. Örnek ihlaller taş dizisindeki sıfırdan başlayan indeksleri ve ölçülen kenar aralığını içerir. Bu kontrol şekil sınırlarını, malzeme veya makine toleranslarını incelemez ve üretime uygunluk garantisi vermez. Arayüze henüz bağlanmamıştır.

Testler: `node --test engine/placement.test.mjs engine/clearance.test.mjs`.

## Deneysel çizgi takipli dizim

`placeAlongLine`, açık veya kapalı çok parçalı çizgiye tek seçilmiş boyda taş dizmeyi dener. Seçilen taş ya da delik çapına göre çakışmaları kontrol eder; keskin dönüşlerde çakışacak adaylar atlanır ve `rejected` sayısı döner. Diğer çap için `checkClearances` ayrıca kullanılmalıdır. Eğri veya SVG içe aktarımı, otomatik dönemeç optimizasyonu ve arayüz bağlantısı henüz yoktur. Çıktı üretime hazır değildir.

Çizgide varsayılan ikinci tarama ilk yerleşimi değiştirmeden boşlukları yeniden dener; `refine: false` seçeneğiyle kapatılabilir. `rejected` sadece ilk taramadaki reddedilen adayları sayar. En sık dizimi veya eşit aralıkları garanti etmez.
