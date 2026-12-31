# Ajan 1 üretim doğrulaması • 31 Aralık 2026

Çalışma dalı `agent/1-engine-development`, PR #38. Karşılaştırma tabanı `20da476`. Üretime yayın, canlı veri değişikliği ve CorelDRAW entegrasyonu yok.

## P0 • Yerel kesim ve kota

- `src/services/localDownload.ts` taşları ve delikleri ayrı doğrular, dosyayı yerelde hazırlar. Kapalı şekillerde iki çapın da sınıra uzaklığı kontrol edilir. Çizgi takibinde taş merkezi referans çizgisinde olabildiği için alan sınırı uygulanmaz. Geçersiz dosya için izin istenmez.
- `worker/index.ts` oturum ve lisans eşleşmesini kontrol eder. İstemciden gövdesiz POST ile yalnız lisans ve rastgele işlem kimliği gelir. Dosya, taş koordinatları ve içerik özeti gönderilmez. Bu kontrol dışa aktarma akışını kapsar.
- `migrations/0006_export_receipts.sql` ve `worker/licenseService.ts` koşullu kayıt ve tetikleyiciyle tek kota düşümü yapar. Yerel Miniflare testinde aynı kimlik bir kez sayıldı. Son hak için sekiz paralel istekten biri izin aldı. Canlı D1 durumu kontrol edilmedi. Onaylı dağıtım öncesi geçişin uygulanmış olması gerekir.
- Çift tıklama engellenir. Kayıp yanıt ve tarayıcıya aktarım hatasında aynı sekmede aynı lisans ve içerik için 90 saniye boyunca kimlik saklanır. Araya başka dosya girebilir. En fazla dört belirsiz işlem bellekte kalır. Sunucu makbuzu 120 saniye geçerlidir. İzin verildiğinde kota düşer. Tarayıcı diske kaydı bildirmez. Kaydet penceresini iptal etmek otomatik iade sağlamaz. Yenileme veya sürenin dolması yeni hak tüketebilir. Yerel dosya üretiminde kota sunucunun verdiği izinleri sayar, cihazdaki dosya kopyalarını ölçemez.
- `worker/googleAuth.test.ts` yerel imzalı belirteç, hedef uygulama, doğrulanmış e-posta ve süre alanlarını sınar. `worker/registrationOtp.test.ts` tek kullanım, beş yanlış giriş, süre sonu ve gönderim hatasını kontrol eder. `worker/adminSession.test.ts` yönetici hesabını ve ayrı güvenli çerezi denetler. Canlı Google ve Resend kullanılmadı.

## P1 • Yerleşim karşılaştırması

`node engine/benchmark-production.mjs` her iki sürümde aynı betikle çalıştırıldı. Node 24.24.0, tek varyant, 30 saniye üst sınır, seed 1, adım 1,5 mm, yoğunluk %100. Taşlar 2 / 2,8 / 4 mm, delikler 2,2 / 3,2 / 4,2 mm. Her iki çap için 0,4 mm ara ve 0,8 mm kenar payı. Adet oranı hedefi %50 / 30 / 20. Kare, App.test.tsx içindeki kare-rozet örneğinin 50 × 50 mm dikdörtgenidir. Harici rozet dosyası kullanılmadı.

| Desen ve mod | Adet önce → sonra | Taş alanı % | Delik alanı % | Süre ms | Son adet oranları % |
|---|---:|---:|---:|---:|---:|
| kare-rozet balanced | 214 → 217 | 50.82 → 51.20 | 60.69 → 61.14 | 514.98 → 1770.57 | 50.69 / 29.49 / 19.82 |
| kare-rozet free-fill | 214 → 222 | 50.33 → 51.33 | 60.12 → 61.33 | 456.01 → 848.74 | 52.70 / 28.38 / 18.92 |
| frame balanced | 190 → 193 | 46.00 → 46.89 | 54.94 → 55.99 | 361.26 → 633.92 | 49.74 / 30.05 / 20.21 |
| frame free-fill | 190 → 198 | 45.49 → 46.52 | 54.36 → 55.60 | 230.18 → 328.15 | 53.03 / 28.28 / 18.69 |
| L balanced | 97 → 99 | 45.63 → 46.13 | 54.53 → 55.14 | 164.34 → 635.52 | 51.52 / 29.29 / 19.19 |
| L free-fill | 97 → 98 | 45.39 → 45.64 | 54.19 → 54.50 | 166.32 → 283.49 | 52.04 / 28.57 / 19.39 |
| strip balanced | 28 → 28 | 35.13 → 35.13 | 41.81 → 41.81 | 69.21 → 55.06 | 50.00 / 28.57 / 21.43 |
| strip free-fill | 30 → 30 | 34.48 → 34.48 | 41.30 → 41.30 | 82.33 → 83.44 | 56.67 / 26.67 / 16.67 |
| sheet balanced | 1578 → 1579 | 52.01 → 52.03 | 62.12 → 62.14 | 714.48 → 805.01 | 50.03 / 29.96 / 20.01 |
| sheet free-fill | 1578 → 1579 | 52.01 → 52.03 | 62.12 → 62.14 | 926.75 → 868.06 | 50.03 / 29.96 / 20.01 |

Tüm ölçümlerde çakışma ve sınır ihlali sıfır. Çerçeve 70 × 45 mm, iç boşluk 35 × 20 mm. Şerit 80 × 6 mm, levha 150 × 120 mm. Şeritte kazanç yok ve serbest dolguda oran uyarısı var. Serbest dolgu kesin adet amacıyla kullanılmamalı. Süreler tek koşudur. Özellikle kare ve L biçiminde daha yüksek doluluk ek işlem süresi gerektirdi.

`engine/optimization/solver.mjs` ilk karma varyantta 12 adede kadar ekleme denemesi yapar. Tam yoğunlukta kesin adet yoksa kenarları ve iki komşuya teğet küçük taş konumlarını tarar. Boylar değişmez. Adaylar aralık, sınır, oran ve son geometri kontrolünden geçer. `optimizerBridge.ts` her kopuk parçaya kalan adetleri aktarır. `realPlacement.ts` eksikleri boy bazında bildirir. `layersAndRegions.ts` bölgeyi tüm parçaların sınırlarına göre kırpar. `placementAdapter.test.ts` mevcut iptal ve yeniden başlatma yolunu sınar. Çizgi ofseti, aralık ve yoğunluk ayrı parametreler olarak korunur.

## Kapasite ve süreler

`node --expose-gc engine/benchmark-grid.mjs` tek boy düzenli ızgara için ölçüldü. Bellek sütunu işlem öncesi ve sonrası JS yığını farkıdır. Tepe bellek ölçülmedi. Son iki sütun bağımsız Vitest dosya üretimi ölçümleridir. Ağ, disk, alan sınırı ve karma optimizasyon bu sütunlara dahil değildir.

| Taş | Izgara ms | CPU ms | Bellek farkı bayt | DXF ms | SVG ms |
|---:|---:|---:|---:|---:|---:|
| 1.000 | 8,4 | 17,126 | 1.285.712 | 22 | 6 |
| 5.000 | 23,9 | 48,912 | 3.792.184 | 229 | 116 |
| 5.001 | — | — | — | 194 | 80 |
| 10.000 | 25,7 | 53,398 | 8.500.864 | 222 | 74 |
| 20.000 | 42,8 | 101,117 | 18.766.352 | 488 | 99 |
| 20.001 | — | — | — | Ret | Ret |

Her iki çıktıda nesne sayısı kontrol edildi. `largeImport.test.ts` 2.000 köşeli SVG ve DXF için 100 × 60 mm ölçüyü doğruladı. 50.000 taş üretimi desteklenmiyor.

## P2 • Sipariş ve kalıp

- Bir tasarım tek ayakkabıyı temsil eder. Her boy için tek adet × 2 × çift sayısı alınır. Fire sipariş toplamında boy başına yukarı yuvarlanır. Üç çift, tekte iki ve bir taş, %5 fire örneğinde 13 + 7 taş gerekir. 0,10 ve 0,20 TL fiyatla toplam 2,70 TL, çift 0,90 TL.
- Gros 144 taştır. 1 TL/gros ve 14.400 taş için eski ara yuvarlama 99,36 TL veriyordu. Yeni sonuç 100 TL. Eksik fiyat varsa maliyet tamamlanmış sayılmaz.
- `generateShoeGradingBatch` isteğe bağlı `measuredWidthsMm` tablosuyla her numarayı asıl kalıptan ölçekler. Ölçü tablosunda bir numara eksikse durur. Tablo verilmezse varsayılan EU adımı 6,67 mm tahminidir. Toplu ölçü tablosu servis düzeyindedir. Tek numaraya ait ölçü girişi mevcut paneldedir. Kalıp ve merkezler orantılı ölçeklenir, taş ve delik çapları sabit kalır. Daraltmada çakışma varsa kesime izin verilmez. Gerçek kalıp biçimi değişiyorsa ayrıca ölçülmelidir.

## RDWorks ölçü kontrolü

1. [kalibrasyon.dxf](rdworks/kalibrasyon.dxf) dosyasını mm cinsinden 1:1 açın. [kalibrasyon.svg](rdworks/kalibrasyon.svg) aynı desenin karşılaştırma dosyasıdır. Sayfa 110 × 60 mm, deliklerin dıştan dışa sınırı 105,2 × 55,2 mm.
2. Dört köşedeki 5,2 mm deliklerin merkezleri yatayda 100, düşeyde 50 mm aralıklı olmalı. Bunlar 4,8 mm taş için ayrı delik örneğidir.
3. Üstten alta 10 × 2,2 mm, 6 × 3,2 mm ve 4 × 4,2 mm delik sayın. Satır içi merkez adımları 2,6 / 3,6 / 4,6 mm ve net boşluk 0,4 mm olmalı. Dört referans dahil toplam 24 daire vardır.
4. `node engine/rdworks-validation.mjs` dosyaları yeniden üretir. `engine/rdworks-validation.test.mjs` her iki dosyadaki merkezleri, çapları ve birimleri okur. RDWorks içe aktarımı, malzeme, lazer payı ve fiziksel ölçüm atölyede doğrulanmadı.

## Son kontrol • a9cd7fe

| Komut | Sonuç |
|---|---|
| `npm test -- --maxWorkers=1` | 40 dosyada 213/213 geçti, 217,30 sn |
| `node --test engine/*.test.mjs engine/optimization/*.test.mjs` | 75/75 geçti |
| `npm run worker:typecheck` | Geçti |
| `npm run build` | TypeScript ve Vite geçti |
| `node scripts/quota-local.mjs` | Tekrarlı istek ve son hak yarışı geçti |

İlk üç çalışanlı koşuda 211 testten ikisi 15 saniyelik süre sınırını aştı. `src/App.test.tsx` içindeki yerleşim türü geçişleri ile dalga ve bölgesel ayarlar testleri ayrı koşuda 12,99 ve 8,60 saniyede geçti. İki yeni kimlik testi dahil son tam koşuda süre sınırları değiştirilmedi. Paralel koşudaki süre hassasiyeti sürüyor.

Ajan 2 için entegrasyon notu — `generateShoeGradingBatch` çağrısında toplu ölçü girişi kullanılacaksa her EU numarasına bir genişlik gönderilmeli. Mevcut çağrılarda alan isteğe bağlı. Tekrar denemede aynı sekme ve aynı indirme akışı korunmalı. Ana dala birleştirme ve yayın ayrıca onay bekliyor.
