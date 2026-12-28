# Rhinestone Studio Pro — CorelDRAW X7+ Makro Paketi

CorelDRAW **X7, X8, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024 ve 2025+** sürümleriyle (32-bit ve 64-bit VBA 7.1) uyumlu yerel taş dizim makrosu ve web uygulaması köprüsü.

## Dosyalar

- `modStoneCatalog.bas` — SS6–SS30 standart taş/delik kataloğu, ayar tipleri ve kod sayfasından bağımsız Türkçe metin yardımcısı (`Tr`).
- `modGeometry.bas` — CorelDRAW eğrilerinden (`Shape` / `Curve` / `SubPath`) 0,35 mm toleransla milimetre çokgen çıkarma, otomatik dış sınır / iç boşluk ayrımı, paralel ofset ve `SpatialIndex` çakışma arama yapısı.
- `modLayoutEngine.bas` — 15 yerleşim türünü gerçek taş/delik çaplarını değiştirmeden hesaplayan motor ve çift çaplı ihlal denetimi.
- `modCadBridge.bas` — `Rhinestone - Kesim Delikleri` ve `Rhinestone - Taşlar` katmanlarına tek adımda geri alınabilir (`Ctrl+Z`) çizim ile web uygulaması (`tas.serula.site`) için mm SVG dışa aktarım ve SVG/DXF kesim dosyası içe aktarım araçları.
- `frmRhinestoneStudio.frm` — Dinamik mod ayarlı, `.frx` ikili dosyası gerektirmeyen tam Türkçe UserForm arayüzü.
- `modRhinestoneMain.bas` — Makro Yöneticisi (`Alt+F8`) ve araç çubuğu kısayolları için giriş noktaları.

## CorelDRAW Kurulumu (Adım Adım)

1. CorelDRAW'ı açın (X7 ve üzeri herhangi bir sürüm).
2. `Alt + F11` tuşlarına basarak **Visual Basic Editor (VBA)** penceresini açın.
3. Sol taraftaki **Project Explorer** bölümünde **GlobalMacros** (veya kendi oluşturduğunuz `.gms` dosyası) üzerine sağ tıklayın.
4. Sırayla **Import File...** seçerek bu klasördeki şu 6 dosyayı içe aktarın:
   - `modStoneCatalog.bas`
   - `modGeometry.bas`
   - `modLayoutEngine.bas`
   - `modCadBridge.bas`
   - `modRhinestoneMain.bas`
   - `frmRhinestoneStudio.frm`
5. `Ctrl + S` ile `GlobalMacros.gms` dosyasını kaydedin.
6. CorelDRAW'a dönüp `Alt + F8` (**Macro Manager**) üzerinden:
   - `modRhinestoneMain.RhinestoneStudioAc` makrosunu çalıştırın (veya **Tools > Options > Customization > Commands > Macros** menüsünden araç çubuğuna / kısayol tuşuna atayın).

## Hızlı Makrolar (`Alt + F8`)

- `RhinestoneStudioAc` — Tam ayarlı stüdyo penceresini açar.
- `HizliDogalKarisikSik` — Seçili şekle `SS16 + SS10 + SS6`, `0,4 mm` delik boşluğu ve `0,8 mm` kenar payıyla Doğal Karışık — Sık dizim uygular.
- `HizliCizgiTakibi` — Seçili açık veya kapalı çizgiyi `SS10` ile izler.
- `HizliCiftCizgiTakibi` — Çizginin iki yanında `1,0 mm` mesafeyle paralel çift sıra dizer.
- `HizliIzgara` / `HizliBalPetegi` — Seçili şekli `SS10` ile düzenli ızgara veya bal peteği doldurur.
- `SecimiSvgDisaAktar` — Seçili CorelDRAW vektörlerini `tas.serula.site` web uygulamasına yüklemek üzere mm tabanlı SVG olarak kaydeder.
- `KesimDosyasiIceAktar` — Web uygulamasından indirilen `-delikler.svg` / `-delikler.dxf` dosyasını `Rhinestone - Web Kesim` katmanına içe aktarır.

## Güvenlik ve Tasarım Kuralları

- Tüm işlemler `ActiveDocument.BeginCommandGroup` ile sarılıdır; tek `Ctrl + Z` ile tüm taş ve delik katmanı geri alınabilir.
- Orijinal seçili vektör şekil değiştirilmez; gerekirse geçici kopya üzerinden eğri örneklenip kopya silinir.
- Windows sistem dili Türkçe (`CP1254`) veya İngilizce (`CP1252`) olsa bile Türkçe karakterler `ChrW$` ile üretildiği için formda ve raporlarda karakter bozulması yaşanmaz.
- **Not:** Makro dosyaları Linux ortamında statik söz dizimi/tutarlılık testinden geçirilmiştir; gerçek Windows CorelDRAW kurulumunda ve fiziksel lazer kesiminde doğrulama kullanıcı ortamında yapılmalıdır.
