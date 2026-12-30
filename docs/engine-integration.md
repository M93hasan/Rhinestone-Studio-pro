# Motor ve çalışma alanı entegrasyonu

#37 dalının 95a76d1 sürümü, #38 üzerinde 370e038 sürümüyle birleştirildi. Kaynak denetimler #35 ve #36. Bu işlem ana dalı, üretim ayarlarını veya canlı veritabanını değiştirmez.

## Entegrasyon sonucu

- Altı çakışma giderildi. `App.tsx`, `HeaderBar.tsx` ve `RightInspector.tsx` çalışma alanı ile motoru birleştirir. `exportLimits.ts` 20.000 taş sınırının kaynağıdır. `cutExport.ts` istemcidedir. `licenseClient.ts` yönetici hata mesajlarını korur. Eski dosya üretim yolları kaldırılmıştır.
- Normal, aynalı, ölçülü ve toplu indirmeler `src/services/localDownload.ts` kullanır. Aynalı önizlemede normal indirme aynalı çıktıyı verir. Bu önizleme salt okunurdur. Seri satırının yönü kendi sol/sağ seçimine bağlıdır.
- EU serisindeki 6,67 mm adım tahminidir. Yeni numaralar özgün yerleşim merkezlerinden türetilir. Delik ve taş çapları sabit kalır. Geçersiz sonuçlar indirmeye kapalıdır. Ölçülü tekli üretimde gerçek kalıp eni kullanılmalıdır.
- Toplu DXF işlemi ilk reddedilen istekte durur. Aynı seri açıkken kalan dosyalardan devam edilir. Seri yeniden oluşturulursa ilerleme sıfırlanır. Tarayıcı birden fazla dosya indirmek için izin isteyebilir.
- `CostPanel` bir kez gösterilir. `pairOrder` tek deseni bir ayakkabı kabul eder. Çiftin iki teki aynı çizimdeyse bu hesabı kullanmayın. Eksik fiyatlar sıfır olarak hesaba girer ve uyarı gösterilir.
- Proje ve yerel kurtarma kaydı `regions` alanını içerir. Bölge taşları, görünürlük ve kilitler korunur. Önceki oturumdan kalan kurtarma kaydı karar verilmeden değişmez.

## Yayın öncesi

Entegrasyon onayından sonra önce D1 geçişi `0006_export_receipts.sql` uygulanmalı. Eski istemciler geometri gönderdiği için istemci önbelleği yenilenmeli. #37 ayrı olarak yeniden uygulanmamalı. Canlı Google, Resend, D1 ve lazer denemeleri yapılmadı.

## Yerel uçtan uca test

Üretim derlemesi Chromium üzerinde çalıştırıldı. Test oturumu yerel Miniflare içinde oluşturuldu. Normal DXF, aynalı SVG, 37 sol ve sağ DXF dosyaları indi. 38 sol için 403 alındığında 38 sağ isteği yapılmadı. Beş yetki isteğinde sıfır bayt gövde ve beş farklı işlem kimliği gözlendi. D1 toplam dört kullanım kaydetti. `FootwearPanel.test.tsx` devam edildiğinde ilk başarıyla indirilen satırın atlandığını doğrular.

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
