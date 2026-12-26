# Deneysel yerleşim motoru

Bu bağımsız JavaScript prototipi, milimetre cinsinden çokgen içinde seçilen taşları büyükten küçüğe yerleştirir. Tarayıcıda kullanılabilir, arayüze henüz bağlanmamıştır.

`placeStones`: outer ve holes nokta dizileri, sizes ({id, stoneDiameter, holeDiameter}), gap, edgeGap, gapBasis ('stone' veya 'hole'), step ve seed kabul eder. Çıktı taş merkezleri ve orijinal çaplardır. gapBasis hem aralık hem sınır kontrolünde kullanılan çapı seçer; diğer çap için güvenlik garantisi vermez. Kullanıcı kararı beklenmektedir.

Sınırlar: örnekleme ızgarası ve açgözlü yerleştirme kullanır; en sıkı veya elle dizilmiş görünümü garanti etmez. Karmaşık poligon doğrulaması, SVG içe aktarma, performans optimizasyonu ve üretim kontrolü henüz yoktur. Büyük tasarımlarda hesaplama yavaş olabilir. Üretime hazır değildir.

Test: `node --test engine/placement.test.mjs` (Node.js gerekir).
