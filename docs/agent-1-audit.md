# Ajan 1 — Teknik denetim (ön rapor)
30 Aralık 2026. Referans main: c1f21ed9812020e98b19b9dd4db04167ecfc034e.
Durum: tamamlanmadı; yalnızca belgeler değiştiriliyor.

## Ön inceleme
- 39 dal, 33 kapalı PR, inceleme anında açık PR yok.
- #33 düzenleme, #32 blue noise, #31 gradient, #30 manuel düzenleme, #29 yoğunluk, #28 yoğunluk arayüzü, #27 oran ve kristal, #22 CAD/kayıt/kota, #20 teğet aralık, #17 SVG/DXF birleştirilmiş. Bunları sıfırdan geliştirme görevi olarak açmayın; önce davranış testi.
- #26 CorelDRAW X7+ makro birleştirilmeden kapanmış. codex/coreldraw-macro-x7 dalı 620beb8ee08dc374f087079413372fbc63506912; main ağacında makro yok. Önce fark analizi ve gerçek CorelDRAW testi.
- #25, #24, #23, #21, #19, #18 birleştirilmeden kapanmış; başka PR ile taşınmış olabilecek değişiklikleri karşılaştırın.
- main ağacında kare-rozet.svg ve docs/agent-2-audit.md bulunamadı.

## Denetim matrisi
| Öncelik | Alan | Kanıt / durum | Kabul ölçütü |
|---|---|---|---|
| P0 | Geometri | engine geometry, clearance, placement; mevcut modüller | Orijinal çaplar korunur; taş ve delik çakışması, sınır ve iç boşluk ihlali sıfır |
| P0 | Güvenlik | worker googleAuth, passwordAuth, adminSession, registrationOtp, licenseService; D1 migrations 0001-0005 mevcut | Yetkisiz admin erişimi ve kota atlatma testleri; oturum ve OTP negatif testleri |
| P0 | Yerel kayıt | src/services/projectFile.ts mevcut; veri akışı doğrulanmadı | Tasarım verisi sunucuya gönderilmez; yerel kaydet/aç kayıpsız |
| P1 | Doğal karma | engine natural-variants ve optimization/gaps, solver mevcut | Aynı şekil, çap, aralık, seed ile karşılaştırmalı doluluk; ihlal sıfır |
| P1 | Oran ve adet | ratioUtils, stoneCatalog, placementPreferences mevcut | Manuel oran/adet ve boy kaldırma, kalan taşlarla yeniden hesaplama |
| P1 | CAD | SVG/DXF import/export mevcut; README fiziksel ölçü eksikse 80 mm varsayımı bildiriyor | mm ölçeği, delikler ve eğriler round-trip; gerçek CorelDRAW X7+ doğrulaması |
| P1 | Performans | placement worker ve benchmark modülleri mevcut | 1k/10k/50k taş için süre, bellek, UI tepkisi ölçülür; sonuç uydurulmaz |
| P1 | Parola sıfırlama | README uygulanmadığını belirtiyor | Tek kullanımlık süreli token, rate limit, oturum iptali |
| P2 | Üretim maliyeti | Henüz doğrulanmadı | Boy bazlı maliyet, çift ayakkabı, sipariş adedi, fire |
| P2 | Profesyonel düzenleme | PreviewCanvas, CanvasTools, manualPlacement, selection mevcut | Fare araçları, kilitli taş, geri al/ileri al, bölgesel düzenleme davranış testi |

## Test ve kanıt kapıları
- npm ci; npm test; npm run build; npm run worker:typecheck.
- kare-rozet.svg orijinal örneğini temin et; 2.2/3.2/4.2 mm, 0.4 mm aralık ile yoğunluk ve sınır testi.
- Grid, honeycomb, line, contour, organic, regional, gradient, gap filling; dar köşeler ve kilitli taşlar için regresyon.
- Canlı tas.serula.site ile main sürümünü karşılaştır.
- Yerel git clone DNS hatası nedeniyle testler henüz çalıştırılmadı. Canlı karşılaştırma ve güvenlik kaynak denetimi tamamlanmadı. Dosya varlığı çalışan özellik kanıtı değildir.
- Ajan 2 raporu geldiğinde bulguları birleştir, çakışan işleri ayıkla ve docs/master-development-plan.md oluştur.
- Bu rapor nihai değildir. Main, üretim, kullanıcı verileri ve diğer dallar değiştirilmemelidir.

## Uzmanlık denetimi — kaynak kod kanıtları
Durum: kısmi statik denetim; çalışma zamanı testleri yapılmadı. Satırlar main referansına aittir; değişen commitlerde yeniden doğrulanmalıdır.

| ID / sıra | Önem | Dosya:satır | Bulgu ve teknik çözüm | Doğrulama |
|---|---|---|---|---|
| A1-01 / 1 | P0 | worker/cutExport.ts:7-12; src/services/projectFile.ts:89 | Kesim API 5000 taşla sınırlı, proje dosyası 20000 taş kabul ediyor. Ortak kapasite sözleşmesi, açık UI uyarısı ve güvenli kaynak bütçesi; sınırı ölçmeden yükseltme. | 4999/5000/5001/20000 taş API ve dosya testi; çalıştırılmadı. |
| A1-02 / 2 | P0 | engine/clearance.mjs:19-32; engine/natural-variants.mjs:185-190,203-208 | Yerleşim seçili gapBasis yarıçapıyla kontrol edilir; ayrı taş/delik kontrolü mevcut. Her iki çap ve sınır için nihai doğrulama zorunlu olmalı. İhlal oluştuğu henüz kanıtlanmadı. | Farklı delik çapları, iç boşluk, dar köşe, sıfır ihlal; çalıştırılmadı. |
| A1-03 / 3 | P1 | engine/natural-variants.mjs:158-212 | Sık karma ikinci ince aday taraması yapıyor ancak küçük taş önceliği garantisi yok. Yerel boşluk adayları ve küçük çap öncelikli son geçiş, oran kısıtına göre kabul. | Aynı seed ile doluluk ve adet karşılaştırması; 2.2/3.2/4.2 mm, gap 0.4; çalıştırılmadı. |
| A1-04 / 4 | P1 | engine/natural-variants.mjs:46-52,179-192,202-209; src/services/ratioUtils.ts:97-137 | Hedef oran normalize ediliyor, eksik oran ağırlıklı seçim yapılıyor; kesin adet garantisi bu koddan çıkmıyor. Strict modda adet bütçesi ve erişilemeyen hedef uyarısı. | 60/30/10, sıfır oran, boy silme ve kesin adet testi; çalıştırılmadı. |
| A1-05 / 5 | P1 | engine/natural-variants.mjs:164-177; src/services/realPlacement.ts:98,183-197 | Yoğunluk ek fiziksel boşluk oluşturuyor; gap ve edgeGap ayrı aktarılıyor. Offset çizgi modunda ayrı. UI bağımsızlığı henüz doğrulanmadı. | Her parametre tek başına değiştirilerek çap, minimum mesafe, sınır ve doluluk ölçülmeli. |
| A1-06 / 6 | P1 | src/services/realPlacement.ts:183-197; src/services/projectFile.ts:87 | Bölgesel yerleşim iki eksen bölgesi ve iki yöntem ile sınırlı görünen arayüze sahip. Ayakkabı için çoklu poligon bölgeleri, bölge başına boy/oran/gap, ortak sınır çakışma denetimi önerilir. | Burun, yan, topuk bölgeleri; ortak kenar ve delik regresyonu. |
| A1-07 / 7 | P1 | engine/natural-variants.mjs:14,178-198; src/workers/placement.worker.ts:7-39 | 200000 aday sınırı ve ikinci tarama maliyeti; worker iptal mesajı ancak olay döngüsü fırsat bulduğunda işlenebilir. Parçalı hesap, iptal gecikmesi ölçümü, aday üretimini akışlı yapma. | 1k/5k/10k/20k taş süre, tepe bellek, iptal gecikmesi; ölçülmedi. |
| A1-08 / 8 | P0 | worker/index.ts:64,70-71,92-113,128-136 | Origin kontrolü, kullanıcı oturumu ve admin oturumu kontrolleri mevcut; OAuth token doğrulaması, OTP, kota atomikliği ve D1/KV yetkileri için tam kaynak ve negatif test gerekli. Açık kanıtlanmadı. | Sahte token, yanlış audience, tekrar OTP, paralel kota, yetkisiz admin; çalıştırılmadı. |
| A1-09 / 9 | P0 | src/services/projectFile.ts:89-115; worker/cutExport.ts:18-19,66-67 | Yerel proje doğrulaması var; sunucu kesim üretimi taş geometrisi alıyor. Tasarımın kalıcı sunucu kaydı ile geçici API aktarımı ayrılmalı; yalnız cihazda işleme isteniyorsa yerel export mimarisi değerlendirilmeli. | Ağ kaydı, D1/KV yazma ve log denetimi; yapılmadı. |
| A1-10 / 10 | P1 | src/services/dxfImport.ts:607-615,839; src/services/svgImport.ts:192-202,715-735 | DXF birim bilinmiyorsa varsayılan 1 mm ve uyarı; SVG fiziksel birim dönüşümü mevcut. Gerçek ölçü belirsizliğinde kullanıcı onayı ve round-trip testleri. | mm/inch/cm, dönüşümler, delik, eğri, CorelDRAW gerçek cihaz testi; yapılmadı. |
| A1-11 / 11 | P1 | src/services/projectFile.ts:101,110-115 | Taş çapları katalogdan yeniden kuruluyor, adet/oran ve clearance yeniden hesaplanıyor. Katalog değişimiyle eski proje ölçülerinin korunması ve taş sayısı doğrulanmalı. | Kaydet/aç ve SVG/DXF adet eşitliği; çalıştırılmadı. |

### Performans sonuçları
1000, 5000, 10000, 20000 taş: tüm süre ve bellek değerleri ölçülmedi. Büyük SVG/DXF testi, npm test/build/typecheck ve canlı karşılaştırma yapılmadı. Yerel GitHub DNS bağlantı engeli nedeniyle test ortamı kurulamadı. Ajan 2 raporu main üzerinde önceki kontrolde bulunamadı; başka dalda olabilir. Bu belge tamamlanmış denetim değildir.
