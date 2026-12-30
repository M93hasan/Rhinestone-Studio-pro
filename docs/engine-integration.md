# Motor ve çalışma alanı entegrasyonu

Bu dalın başlangıcı 440c37b. Denetim kaynakları #35 ve #36. Çalışma alanı karşılaştırması #37 (95a76d1) üzerinden yapıldı. Canlıya geçiş uygulanmadı.

## Yayın öncesi engeller

1. Entegrasyon ortamında önce D1 geçişi `0006_export_receipts.sql` gerekir. Normal indirme ve seri çıktısı için yalnızca `src/services/localDownload.ts` kullanılmalı. Eski uygulama sürümü geometri gönderdiğinden dağıtım sırasında istemci önbelleğinin yenilenmesi gerekir.
2. #37 ile yapılan `git merge-tree` denemesinde altı çakışma görüldü. Ajan 1 için `src/services/exportLimits.ts` (20.000), `src/services/cutExport.ts` (yerel doğrulama) ve `src/services/licenseClient.ts` (eski genel lisans çağrıları kaldırıldı) korunmalı. Ajan 2'nin yönetici hatası açıklamaları yeni istemciye taşınmalı.
3. Ortak `src/App.tsx`, `src/components/HeaderBar.tsx` ve `src/components/RightInspector.tsx` için Ajan 2'nin çalışma alanı ve geçmiş kontrolleri ile bu dalın dosya biçimi, kesin adet, üç bölge ve üretim denetimleri birlikte test edilmeli. #37 içindeki iki eski `/api/export/dxf` çağrısının geri gelmesi yayın engelidir. Toplu indirmede her dosya ayrı doğrulanmalı, ilk reddedilen istekte işlem durmalı.
4. Ajan 2'nin `CostPanel.tsx`, `costCalculator.ts` ve `footwearTools.ts` dosyaları 95a76d1 ile ortaktır. Panel tek yerde gösterilmeli. `pairOrder` bir deseni tek ayakkabı kabul edip tüketimi ikiyle çarpar ve sipariş miktarını çift olarak alır. Çiftin iki teki zaten tek çizimdeyse bu hesap kullanılmamalı. Eksik fiyatlar sıfır görünür ve uyarı verilir.
5. `ShoeGrade` ölçüsü gerçek kalıp enidir. Ölçekleme her defasında özgün çizime uygulanır, merkezler değişir, taşlar ve delikler büyütülmez. Aynalı çıktı ayrı dosyadır. #37'deki EU tahminini ölçülmüş kalıp yerine otomatik kullanmayın. Makine ve gerçek kalıp denemesi bekliyor.

## Yetkilendirme

İstemci önce dosyayı, Blob'u ve bağlantıyı hazırlar. Sunucu POST gövdesinde tek bayt dahi kabul etmez. Boş akış geçerlidir. Oturum lisansı ile X-License-Id eşleşmeli. Idempotency-Key rastgele UUID'dir. D1 koşullu ekleme ve tetikleyici aynı işlemde bir hak düşer. İstemci, aynı dosyanın hata sonrası yeniden denemesinde 90 saniye kimliği tutar. Sunucu iki dakikalık tekrar penceresi kullanır. Eski kayıtlar sonraki yetkilendirmelerde temizlenir.

Kota sunucunun verdiği izni sayar. Tarayıcı dosya kaydının tamamlandığını veya kullanıcının sonradan vazgeçtiğini bildirmez. Sekme kapanırsa tekrar kimliği kaybolur. Yerel üretim, değiştirilmiş istemcide bağımsız üretimi engelleyemez. Hiçbir tasarım, dosya adı veya dosya özeti yetki isteğine eklenmez.

## Yerleşim ve üretim sözleşmesi

- `PlacementSettings.sizeCounts` isteğe bağlı boy kimliği ve adet eşlemesidir. Doğal karmada oran ve yoğunluk yerine geçer. Eksik adetler önizlemede bildirilir. Kontur ayrıca sayılır. Elle eklemeler toplamı değiştirebilir.
- `regionThird` seçilince ilk ayrımdan sonraki alan iki eşit bölgeye ayrılır. #37 katman atamaları ayrı bir özelliktir.
- `gapBasis: 'both'` yerleşim için büyük çapı ayırır. Bu yaklaşım karışık çaplarda ihtiyatlıdır. Son kontrolde iki çap ayrı taranır. Çizgi takibi sınırı izlediğinden kapalı alan taşma denetiminden muaftır.
- Yuvarlak taşta delik çapı ayrıca kaydedilir. Profil kesimlerinde tek profil ölçüsü kullanılır. Eski sürümde üzerine yazılmış ölçüler otomatik kurtarılamaz.

## Tekrarlanabilir kontroller

Node 24 ile `npm ci`, `npm test -- --maxWorkers=3`, `npm run worker:typecheck`, `npm run build`, `node --test engine/*.test.mjs engine/optimization/*.test.mjs`, `node scripts/quota-local.mjs`, `node --expose-gc engine/benchmark-grid.mjs`. Kota deneyi yerel Miniflare üzerinde tüm geçişleri ve gerçek Worker kodunu çalıştırır. İki aynı talep bir kez ücretlenir. Son hak için sekiz farklı talebin biri başarılı, yedisi 403 olur.

| Izgara taş adedi | Süre ms | CPU ms | Heap değişimi bayt |
| ---: | ---: | ---: | ---: |
| 1.000 | 41,4 | 87,53 | 737296 |
| 5.000 | 66,6 | 103,626 | 3717352 |
| 10.000 | 29,6 | 70,08 | 8621840 |
| 20.000 | 120,5 | 242,593 | 18617616 |

Tek koşu. Heap farkı tepe bellek değildir. Izgara ölçümüne çizim ve indirme dahil değildir. Tüm örneklerde ihlal sıfır. Yerel DXF/SVG testleri 5.000, 5.001, 20.000 taşta delik adedini ve 20.001 taşta reddi doğrular. 2.000 köşeli SVG ve DXF girdileri 100 × 60 mm olarak okundu.

Serbest dolgu karşılaştırması 440c37b ile yapıldı. Kare, tohum 7, çaplar 2 ve 5 mm, ağırlıklar 65/35, aralık 0,4 mm, kenar 0,8 mm, tek varyasyon. 55 mm karede 212 taş ve %61,82 değişmedi. 185 mm karede 2.382 taştan 2.386 taşa, %61,96'dan %62,00'a çıktı. Tek koşuda süre 1074 ms'den 1453 ms'ye çıktı. İki örnekte çakışma ve taşma sıfır. Bu ölçüm diğer desenlere genellenemez.
