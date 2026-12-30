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
