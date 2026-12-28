# Rhinestone Studio — Web ve CorelDRAW yol haritası

Bu dal, PR #22 ve PR #23 çalışmalarının `ebb3285` sürümünü temel alır. PR #24 yerleşim türleri bu dala entegre edilmiştir; web sürümü henüz main ve canlıya alınmamıştır. Bu dal canlı sürüm değildir.

## Web uygulaması

- [x] Proje dosyasını bilgisayara kaydetme ve açma; şekil, taşlar, katalog ve ayarları saklama (PR #23).
- [x] Düzenlenebilir taş kataloğu, kullanıcı taşı, gerçek taş ve lazer delik çapı (PR #23).
- [x] Taş aralığı, şekil kenarı ofseti, çizgi ofseti ve sıklık ayarı (PR #23).
- [x] DXF/SVG aktarımı, giriş ve indirme altyapısı (PR #22 tabanı).
- [x] PR #24'teki yeni yerleşim türlerini katalog, dosya kaydı, ofset ve sıklık ayarlarıyla birleştir ve otomatik testleri çalıştır.
- [x] Gelişmiş yerleşim ayarlarını proje dosyası ve tarayıcıda sakla; önceki proje dosyalarının okunmasını destekle.\n- [ ] Her yerleşim türünün ayarlarını gerçek tarayıcıda ve örnek dosyalarla ayrıca doğrula.
- [ ] Karmaşık eğriler, iç boşluk, çoklu nesne, ölçü birimi, büyük tasarım ve gerçek DXF/SVG dosyaları ile test et.
- [ ] Diğer açık PR'ların kapsamını kontrol et, yinelenen değişikliklerden kaçın; gerekli düzeltmeleri entegre et.
- [ ] Test sonuçları ve gerçek uygulama kontrolü sonrası main ve üretim dağıtımını planla.

- [x] Dalga, zikzak, mozaik, çok sıralı çizgi, kademeli halka ve iki bölgeli dizim; taşları elle ekleme, taşıma ve silme.\n- [ ] Yeni desenleri ve elle düzenlemeyi gerçek kullanıcı tasarımlarıyla dene; bölgesel dizimi gerektiğinde iki bölgenin ötesine genişlet.\n\n## CorelDRAW makrosu — planlandı, henüz geliştirilmedi

- [ ] Hedef CorelDRAW sürümünde VBA ve makro desteğini doğrula; çalışma ortamını ve güvenli dağıtım biçimini belirle.
- [ ] CorelDRAW'da seçili vektörleri, açık/kapalı çizgileri, iç boşlukları ve ölçü birimini doğru oku.
- [ ] Web ile ortak mm tabanlı veri ve algoritma sözleşmesini oluştur; sayısal toleransları ve koordinat yönlerini belirt.
- [ ] Web'deki taş kataloğu, özel taş, taş/delik çapı, aralık, ofset, sıklık ve yerleşim türlerini makroda karşıla.
- [ ] Yerleşimi CorelDRAW belgesinde düzenlenebilir nesneler veya gruplar halinde oluştur; kaynak çizimi koru ve tek işlemde geri almayı destekle.
- [ ] Ayarları ve projeyi yerel dosyada sakla; kullanım kılavuzu ve kurulum adımlarını yaz.
- [ ] Aynı örnek geometrilerle web ve makro sonuçlarını karşılaştır; iç boşluk, ölçü, taş aralığı, delik çapı ve taş sayısını test et.
- [ ] Windows üzerinde gerçek CorelDRAW ve örnek kesim dosyasıyla kullanıcı kabul testi yap; uyum sonuçlarını kaydet.

## Paylaşılan kurallar

- Taşların fiziksel çapı kullanıcı değiştirmedikçe korunur; delik çapı ayrı ayardır.
- Seçilen taş boyu çıkarılabilmeli; kalan boylarla yeniden hesaplama yapılmalı.
- Tasarımlar yalnızca kullanıcının bilgisayarına kaydedilir, hesaplara yüklenmez.
- Fiziksel kesim doğrulaması yapılmadan üretim uyumluluğu iddia edilmez.
