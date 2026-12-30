# Ajan 2 — Kapsamlı Proje Denetim Raporu (Rhinestone Studio Pro)

- **Proje:** Rhinestone Studio Pro (`M93hasan/Rhinestone-Studio-pro`)
- **İncelenen Dal / Commit:** `main` @ `c1f21ed` (`feat(canvas): add tool cursors, anchored zoom, temporary pan and contextual editing controls`)
- **Yayın Adresi:** `https://tas.serula.site`
- **Denetim Dalı:** `agent/2-project-audit`
- **Denetim Tarihi:** 30 Aralık 2026
- **Koordinatör:** Ajan 1 — ChatGPT

---

## 1. Projenin Mevcut Mimarisi

Rhinestone Studio Pro, tarayıcı tarafında çalışan **Vite + React 19 + TypeScript + Tailwind CSS v4** arayüzü, **Web Worker** üzerinde çalışan bağımsız **ESM yerleşim motoru (`engine/`)** ve **Cloudflare Workers + D1 (SQLite)** tabanlı kimlik doğrulama / lisans / kesim çıktısı arka ucundan oluşmaktadır.

### 1.1 Katmanlar ve Dizin Yapısı

| Katman | Dizin / Ana Dosyalar | Görev |
|---|---|---|
| **Web Arayüzü** | `src/App.tsx`, `src/components/*` | 3 adımlı başlangıç sihirbazı (`PlacementSetup.tsx`), çalışma alanı (`HeaderBar.tsx`, `LeftSidebar.tsx`, `PreviewCanvas.tsx`, `RightInspector.tsx`), etkileşimli tuval araçları (`CanvasTools.tsx`, `SelectionTools.tsx`, `StrokeTools.tsx`, `GradientHandles.tsx`, `canvasInteraction.ts`), hesap ve yönetim pencereleri (`LicenseDialog.tsx`, `PasswordSignIn.tsx`, `AdminPanelDialog.tsx`). |
| **İstemci Servisleri** | `src/services/*` | SVG/DXF içe aktarım (`svgImport.ts`, `dxfImport.ts`, `cadGeometry.ts`), taş kataloğu (`stoneCatalog.ts`, `forms.ts`), yerel proje dosyası `.rhinestone` (`projectFile.ts`), tercihler (`placementPreferences.ts`), kristal önizleme (`crystalRenderer.ts`), manuel düzenleme (`manualPlacement.ts`, `brush.ts`, `selection.ts`, `editGeometry.ts`), motor köprüsü (`realPlacement.ts`, `placementAdapter.ts`, `optimizerBridge.ts`), metrikler (`placementMetrics.ts`, `boundaryCheck.ts`), dışa aktarım (`dxfExport.ts`, `svgExport.ts`), lisans istemcisi (`licenseClient.ts`). |
| **Web Worker** | `src/workers/placement.worker.ts` | Ağır yerleşim ve optimizasyon hesaplamalarını ana iş parçacığını kilitlemeden yürütür; ilerleme (`OPTIMIZATION_PROGRESS`) ve iptal (`CANCEL_OPTIMIZATION`) mesajlarını işler. |
| **Yerleşim Motoru** | `engine/*.mjs`, `engine/optimization/*.mjs` | 19 yerleşim modu (`placement.mjs`, `grid-placement.mjs`, `contour-placement.mjs`, `line-placement.mjs`, `double-line-placement.mjs`, `gradient-placement.mjs`, `border-fill-placement.mjs`, `pattern-placement.mjs`, `extended-layouts.mjs`), 12 taş biçimi profili (`stone-profile.mjs`), aralık doğrulama (`clearance.mjs`), DXF R2000 ve SVG kesim üretimi (`dxf-export.mjs`, `svg-export.mjs`, `cut-colors.mjs`), adaptif doluluk optimizasyonu (`optimization/solver.mjs`, `dynamics.mjs`, `gaps.mjs`). |
| **Cloudflare Worker & D1** | `worker/index.ts`, `worker/*.ts`, `migrations/0001..0005.sql` | `/api/health`, `/api/auth/config`, `/api/auth/google`, `/api/auth/password/otp`, `/api/auth/password/register`, `/api/auth/password/login`, `/api/auth/logout`, `/api/auth/me`, `/api/export/svg`, `/api/export/dxf`, `/api/admin/*` uç noktaları. Google OAuth, Scrypt parola + Resend 6 haneli OTP kayıt doğrulaması, ayrı `/admin` oturumu ve atomik indirme kotası düşümü. |

### 1.2 GitHub ile Yayındaki Sürüm Karşılaştırması

- `https://tas.serula.site` üzerinde çalışan üretim derlemesi incelendi:
  - Sayfa HTTP `200` ile açılmakta ve `<head>` içinde `/assets/vendor-react-C_JW_Gx2.js`, `/assets/studio-engine-Ds4PM3e0.js`, `/assets/vendor-lucide-BIYDwSFA.js`, `/assets/index-BSBosC0x.css` hash'lerini sunmaktadır.
  - `main` (`c1f21ed`) üzerinde çalıştırılan `npx vite build` çıktısı **birebir aynı** dosya hash'lerini (`vendor-react-C_JW_Gx2.js`, `studio-engine-Ds4PM3e0.js`, `vendor-lucide-BIYDwSFA.js`, `index-BSBosC0x.css`) üretmiştir.
  - `https://tas.serula.site/api/health` → `{"ok":true,"service":"rhinestone-studio-pro"}` ve `/api/auth/config` → Google `clientId` döndürmektedir.
- **Sonuç:** `main` dalındaki `c1f21ed` sürümü **yayına alınmış durumdadır**; GitHub `main` ile canlı sürüm arasında kod farkı yoktur. Ancak yalnızca başka dallarda kalan veya önceki kararlarla çıkarılan (örn. CorelDRAW makrosu) özellikler canlıda bulunmamaktadır.

---

## 2. Sorumluluk Alanlarına Göre Sınıflandırma

> Not: Tahmini tamamlanma yüzdeleri kullanılmamış, her madde dosya/fonksiyon/commit ve test bulgularıyla desteklenmiştir.

| # | Sorumluluk Alanı | Sınıflandırma | Dayanak (Dosya / Fonksiyon / Commit / Test) |
|---|---|---|---|
| 1 | **Profesyonel çalışma alanı** | **Tamamlanmış ve çalışıyor** | `src/App.tsx` (`App`), `HeaderBar.tsx`, `LeftSidebar.tsx`, `PreviewCanvas.tsx`, `RightInspector.tsx`, `PlacementSetup.tsx` (3 adımlı kurulum sihirbazı, 3 sütunlu stüdyo düzeni). `src/App.test.tsx` (17/17 test geçti). |
| 2 | **Kullanıcı arayüzü ve deneyimi** | **Kısmen tamamlanmış** | Türkçe erişilebilir arayüz (`aria-live`, `focusgroup`, moda özel denetimler) çalışıyor; ancak yerleşik `SHAPE_PRESETS` (kalp, halka, harf A, yıldız, açık çizgi) sihirbaz sonrası `App.tsx:1076` (`shapes={[activeShape]}`) nedeniyle kullanıcı tarafından seçilemiyor ve `technical` / `both` görünüm modları `HeaderBar.tsx:26` içinde gizli. |
| 3 | **Fare kontrolleri ve klavye kısayolları** | **Tamamlanmış ve çalışıyor** | `src/components/canvasInteraction.ts` (`useCanvasInteraction`, `anchoredPan`, `cursors`), `CanvasTools.tsx` (`V`, `H`, `A`, `E`, `B`, `M`, `Space`, `Ctrl+Z`, `Ctrl+Y`), `SelectionTools.tsx` (`Ctrl+A`, `Esc`, `Delete`, ok tuşları `0,1 mm` / `Shift+Ok` `1 mm`), `App.tsx:131` (`Ctrl+Shift+A` admin). `canvasInteraction.test.ts` (9/9 test geçti). |
| 4 | **Taş ekleme, silme ve düzenleme araçları** | **Tamamlanmış ve çalışıyor** | `manualPlacement.ts` (`stoneAt`, `manualStone`, `blockedReason`, `composeEdits`), `brush.ts` (`brushStroke`: sıklaştır, seyrelt, dağıt), `selection.ts` (`transformSelection`: çerçeve, kement, taşıma, kopyala, sil, döndür, yatay/dikey ayna, satır/sütun hizala, eşit yatay/dikey aralık, boy değiştir, grupla/çöz, kilitle/aç), `StrokeTools.tsx` (cetvel/ölçüm + fırça). `manualPlacement.test.ts` (4/4), `brush.test.ts` (6/6), `editGeometry.test.ts` (4/4) geçti. |
| 5 | **Katman ve bölge yönetimi** | **Kısmen tamamlanmış** | DXF katman açma/kapama (`LeftSidebar.tsx:272-301`, `App.tsx:645-676`), ayrı kontur katmanı (`ContourChoice.tsx`, `contourLayer.ts`), 2 bölgeli `regional` mod (`RightInspector.tsx:1018-1077`), detay konturları ve yardımcı CAD işaretleri (`PreviewCanvas.tsx:464-522`) çalışıyor. Ancak özel katman oluşturma/yeniden adlandırma/kilitleme/sıralama veya her katmana/bölgeye ayrı taş/dizim atama sistemi yok. |
| 6 | **Taş kataloğu ve gerçekçi taş görünümü** | **Tamamlanmış ve çalışıyor** | `presets.ts` (`STONE_SIZE_CATALOG` SS3–SS48), `forms.ts` + `engine/stone-profile.mjs` (12 taş biçimi: yuvarlak, kare, üçgen, altıgen, sekizgen, oval, dikdörtgen, baklava, damla, markiz, yıldız, kalp), `StoneCatalogEditor.tsx` (ekle/düzenle, maks 150 boy, `localStorage`), `crystalRenderer.ts` (`CrystalSpriteCache`, `drawSwarovskiCrystal`, 12 fasetli gerçekçi taş çizimi). `StoneCatalogEditor.test.tsx` (4/4), `forms.test.ts` (2/2) geçti. |
| 7 | **Manuel taş oranları ve adet ayarları** | **Tamamlanmış ve çalışıyor** | `RightInspector.tsx:1227-1366` (boy bazlı oran sürgüleri, sayısal giriş, `%100`'e orantılı tamamlama), `ratioUtils.ts`, 4 oran hassasiyeti modu (`strict`, `balanced`, `density`, `free-fill`), gerçekleşen vs hedef oran karşılaştırması. `placementMetrics.test.ts` (4/4), `realPlacement.test.ts` (oran testleri) geçti. |
| 8 | **CorelDRAW X7 ve üzeri entegrasyonu** | **Başka bir geliştirme dalında mevcut** | `main` dalında Issue #34 (`9825591`) ile `docs/WEB-CORELDRAW-YOL-HARITASI.md` kaldırıldı. Ancak `origin/codex/coreldraw-macro-x7` dalında (PR #26, kapalı) `coreldraw-macro/` altında 8 dosyalık (2828 satır) eksiksiz VBA 7.1 makro paketi ve SVG/DXF köprüsü (`modLayoutEngine.bas`, `modGeometry.bas`, `modCadBridge.bas`, `frmRhinestoneStudio.frm`, `validate-macro.test.mjs`) mevcut; gerçek Windows CorelDRAW ortamında test edilmemiştir. |
| 9 | **SVG ve DXF kullanıcı işlemleri** | **Kısmen tamamlanmış** | SVG içe aktarma (`svgImport.ts`, 12/12 test) ve DXF içe aktarma (`dxfImport.ts`, 7/7 test, birim ölçeği, katman filtresi, spline/bulge/blok) ile DXF R2000 kesim dışa aktarma (`dxfExport.ts`, `worker/cutExport.ts`, `POST /api/export/dxf`) çalışıyor. Ancak SVG kesim dışa aktarma (`svgExport.ts` ve `worker/index.ts:97` `POST /api/export/svg`) kodda var olmasına rağmen **kullanıcı arayüzünde hiç bağlı değil**; ayrıca 5.000 taş Worker sınırı ile 20.000 taş istemci sınırı çakışıyor. |
| 10 | **Ayakkabıcılık için özel üretim araçları** | **Kısmen tamamlanmış** | Yalnızca temel altyapı mevcut: `"Projeden ayarları al"` (`LeftSidebar.tsx:87`, `App.tsx:505` — yeni ayakkabı numarasına ayar aktarımı) ve göreceli gradyan ekseni (`gradientAxis.ts`: *"Relative endpoints follow a new shoe size"*). Sağ/sol simetrik çift üretimi, numara serileme (35–45 toplu derecelendirme), saya/topuk/burun şablon kütüphanesi veya toplu numara DXF çıktısı **hiç geliştirilmemiş**. |
| 11 | **Gerçek ürün üzerinde taş önizlemesi** | **Hiç geliştirilmemiş** | `PreviewCanvas.tsx` yalnızca beyaz/nötr vektör sınır üzerinde taş ve delik önizlemesi sunar. Ürün/kumaş/deri/ayakkabı fotoğrafı yükleme, arka plan hizalama, malzeme rengi veya 3B/mockup giydirme özelliği bulunmamaktadır. |
| 12 | **Taş maliyeti ve tüketim arayüzü** | **Hiç geliştirilmemiş** | `RightInspector.tsx:1486-1584` (`Taş Özeti`) yalnızca boy başına adet ve oran gösterir. Taş birim/gros fiyatı, fire payı, toplam malzeme maliyeti, lazer kesim süresi veya maliyet raporu dışa aktarımı yoktur. |
| 13 | **Yerel proje kayıt ve kurtarma sistemi** | **Kısmen tamamlanmış** | Manuel `.rhinestone` JSON kaydetme ve yükleme (`projectFile.ts`: `serializeProject`, `parseProject`, 10/10 test) ve sayfa kapanırken kaydedilmemiş manuel düzenleme uyarısı (`App.tsx:428-436` `beforeunload`) çalışıyor. Ancak tarayıcı çökmesi veya yanlışlıkla yenileme için **otomatik yerel taslak kaydı / kurtarma (autosave/recovery)** yok. |
| 14 | **Kullanıcı ve yönetici paneli arayüzü** | **Hatalı çalışıyor** | Google OAuth (`GoogleSignIn.tsx`), Scrypt parola + Resend OTP kayıt (`PasswordSignIn.tsx`, `worker/registrationOtp.ts`), `/admin` ayrı yönetici oturumu (`AdminPanelDialog.tsx`, `worker/adminSession.ts`) ve kota/süreli/süresiz lisans yönetimi testlerde geçiyor. Ancak `AdminPanelDialog.tsx:509` yeni kullanıcı oluşturma formunu `{backendMode === 'local' && ...}` koşuluna bağladığı için **canlı Cloudflare modunda yönetici panelinden yeni kullanıcı/lisans eklenemiyor** (`POST /api/admin/users` sunucuda hazır olmasına rağmen). Ayrıca `licenseClient.ts` hâlâ sunucuda `410 Gone` dönen eski `/api/license/*` uç noktalarına çağrı kodları içeriyor. |
| 15 | **Çalışma alanı performansı** | **Tamamlanmış ve çalışıyor** | Kalıcı Web Worker (`PlacementAdapter`, `placement.worker.ts`), offscreen `CrystalSpriteCache`, görünüm alanı kırpma (viewport culling), hover için çift katmanlı canvas kompozitlemesi (`baseLayerCanvasRef`), `maximum`/`ultra` modlarında kaydırıcı sürüklenirken hızlı önizleme (`60 ms` / `450 ms` debounce, `App.tsx:360-373`) ve Vite vendor chunk bölünmesi (`vite.config.ts`) mevcut. Büyük seçimlerde `SelectionTools.tsx` SVG portal DOM yükü orta-yüksek taş sayılarında izlenmelidir. |

---

## 3. Tamamlanmış Özellikler

- **19 Yerleşim Modu ve Matematiksel Motor (`engine/`):** `free-mix`, `density-gradient`, `size-gradient`, `diagonal-rows`, `wave-rows`, `zigzag-rows`, `mosaic`, `border-fill`, `circular`, `stepped-rings`, `spiral`, `radial-outward`, `regional`, `double-line`, `multi-line`, `line`, `grid`, `honeycomb`, `contour`. Tümü çift çap (taş/delik) ve sınır ihlal kontrolüyle (`clearance.mjs`, `boundaryCheck.ts`) çalışır.
- **Maksimum Doluluk Optimizatörü (`engine/optimization/`):** Çoklu varyasyon, ivmeli çakışma gevşetme (`dynamics.mjs`), boşluk doldurma (`gaps.mjs`), ilerleme akışı, durdurma ve önceki/optimize edilmiş sonuç karşılaştırması (`RightInspector.tsx:305-422`).
- **12 Taş Biçimi ve Özel Katalog (`stone-profile.mjs`, `StoneCatalogEditor.tsx`):** Yuvarlak + 11 fantezi taş biçimi, düzenlenebilir gerçek çaplar ve `localStorage` kalıcılığı.
- **Profesyonel Tuval Etkileşimi ve Manuel Düzenleme:** Taş ekle/sil, 3 modlu fırça (`dense`, `thin`, `scatter`), çerçeve/kement/çoklu seçim, taşıma, döndürme, aynalama, satır/sütun/eşit aralık hizalama, gruplama, kilitleme, ölçüm cetveli, çizilebilir gradyan ekseni, sağ tık bağlam menüsü ve geri al/yinele (`Ctrl+Z` / `Ctrl+Y`).
- **CAD İçe/Dışa Aktarım:** SVG ve DXF (birim ölçeği, katman filtresi, çoklu parça, iç boşluk, detay kontur, açık yol, yardımcı işaretler) içe aktarma; R2000 milimetre DXF kesim + referans geometrisi dışa aktarma.
- **Kimlik Doğrulama ve Lisanslama:** Google OAuth, e-posta + şifre + Resend 6 haneli OTP doğrulamalı kayıt (5 indirme hakkı), D1 atomik kota düşümü ve `/admin` yönetim paneli.

---

## 4. Eksik Özellikler

1. **Gerçek Ürün Üzerinde Taş Önizlemesi:** Arka plan ürün fotoğrafı/kalıbı yükleme, ölçekleme/konumlandırma, malzeme/zemin rengi ve taş parlaklık/gerçekçi ürün mockup görünümü hiç yok.
2. **Taş Maliyeti ve Tüketim Arayüzü:** Boy başına birim/gros fiyat girişi, fire (%) ayarı, toplam maliyet ve lazer işlem süresi tahmini hiç yok.
3. **Ayakkabıcılık Özel Üretim Araçları:** Numara serileme (ör. 36–44 arası otomatik ölçekleme/dizim), sağ-sol çift simetrisi, saya/kalıp bölgeleri ve toplu numara dışa aktarma yok (yalnızca tekil proje ayar aktarımı mevcut).
4. **Otomatik Yerel Kurtarma (Autosave):** Çalışma oturumunun `IndexedDB` veya `localStorage` üzerine periyodik otomatik kaydı ve çökme/yenileme sonrası kurtarma penceresi yok.
5. **Çoklu Katman ve Özel Bölge Yönetimi:** Kullanıcının katman oluşturması, adlandırması, gizlemesi/kilitlemesi veya keyfi çokgen bölgelere farklı yerleşim modları ataması yok.
6. **UI'dan SVG Kesim İndirme:** `svgExport.ts` ve `/api/export/svg` mevcut olmasına rağmen arayüzde SVG indirme butonu yok.
7. **CorelDRAW X7+ Entegrasyonu:** `main` dalından çıkarılmış; makro paketi yalnızca `codex/coreldraw-macro-x7` dalında duruyor.

---

## 5. Tespit Edilen Hatalar

1. **Canlı Cloudflare Modunda Admin Kullanıcı Oluşturma Formu Gizli (`src/components/AdminPanelDialog.tsx:509`):**
   - `{backendMode === 'local' && <form onSubmit={handleCreateUser} ...>}` koşulu nedeniyle, canlı ortamda (`backendMode === 'cloudflare'`) yönetici yeni kullanıcı ve lisans oluşturamıyor; oysa `worker/index.ts:144` (`POST /api/admin/users`) ve `licenseClient.ts` (`createAdminUserLicense`) bu uç noktayı destekliyor.
2. **İstemci ve Worker Arasında Maksimum Taş Sayısı Uyumsuzluğu (`worker/cutExport.ts:8` vs `src/services/projectFile.ts:89`):**
   - İstemci tarafı (`projectFile.ts`, `brush.ts`, `selection.ts`) `20.000` taşa kadar izin verirken, `worker/cutExport.ts:8` (`validateCut`) `stones.length > 5000` durumunda `'Geçersiz taş sayısı.'` hatası fırlatıyor. 5.001–20.000 taşlı tasarımlar tarayıcıda oluşturulup kaydedilebiliyor ama canlıda DXF indirilemiyor.
3. **Eski `/api/license/*` İstemci Kodları (`src/services/licenseClient.ts:252-310`):**
   - `verifyLicense`, `registerNewUserTrial` ve `consumeOneDownload` fonksiyonlarının `cloudflare` dalları hâlâ `worker/index.ts:120`'de `410 Gone` döndüren `/api/license/*` uç noktalarına istek atıyor.
4. **Yerleşik Örnek Şekillerin (`SHAPE_PRESETS`) Arayüzden Erişilememesi (`src/App.tsx:1076`, `src/components/PlacementSetup.tsx`):**
   - `PlacementSetup.tsx` yalnızca dosya yükleme (`.svg`/`.dxf`) ve `.rhinestone` açma sunuyor; `App.tsx:1076` ise `LeftSidebar`'a yalnızca `shapes={[activeShape]}` iletiyor. Bu nedenle `presets.ts` içindeki `Klasik Kalp`, `Çift Halka`, `Harf "A"`, `Beşgen Yıldız` ve `Açık Çizgi` şekilleri arayüzden seçilemiyor.
5. **Kullanılmayan/Gizli Görünüm Modları (`src/App.tsx:85`, `src/components/HeaderBar.tsx:26-29`):**
   - `crystalRenderer.ts` ve `projectFile.ts` `'technical'` ve `'both'` modlarını desteklemesine rağmen `App.tsx:85` açılışta `'holes'` dışındakileri `'realistic'`'e zorluyor ve `HeaderBar.tsx` sadece 2 seçenek sunuyor.

---

## 6. Kullanım Zorlukları

- **İlk Açılışta Hızlı Deneme Eksikliği:** Kullanıcı dosya yüklemeden stüdyoyu hızlıca denemek istediğinde `PlacementSetup` ekranında örnek şekil seçemiyor (hazır şekiller gizlenmiş durumda).
- **Kısayol Rehberi Eksikliği:** `V`, `H`, `A`, `E`, `B`, `M`, `Space`, `Ctrl+Z/Y`, `Ctrl+Shift+A` gibi kısayollar tanımlı ancak kullanıcıya toplu kısayol listesi gösteren bir yardım/kısayol penceresi yok.
- **Taş Kataloğu Arama/Filtreleme Eksikliği:** Katalog 150 boya kadar çıkabiliyor (`StoneCatalogEditor.tsx:36`) ancak biçim sekmesi dışında arama veya hızlı seçim filtresi yok.
- **Parametre Değişikliklerinde Geri Al/Yinele Eksikliği:** Manuel taş düzenlemeleri için `Ctrl+Z` / `Ctrl+Y` mevcut, ancak sağ paneldeki otomatik yerleşim parametreleri (aralık, kenar ofseti, oranlar) için geri al geçmişi yok.
- **Büyük Seçimlerde SVG Portal Yükü:** `SelectionTools.tsx:369-387` seçilen tüm taşları DOM içi SVG `<circle>`/`<polygon>` olarak çizdiğinden binlerce taş seçildiğinde performans düşebilir.

---

## 7. Birleştirilmemiş Geliştirmeler

Uzak depoda `main` ile birleştirilmemiş 8 dal tespit edildi; `git diff` ve commit incelemesi sonucunda bunların **7 tanesinin** kodlarının daha sonraki PR'larda (#22 ve Issue #34 / `9825591`) `main` dalına zaten dahil edildiği doğrulandı:

| Uzak Dal | İlgili PR | Durum |
|---|---|---|
| `origin/chatgpt/rhinestone-license-consistency` | PR #18 (Kapalı) | Değişiklikleri `7cef92b` (PR #22) ile `main`'e entegre edilmiş. |
| `origin/chatgpt/rhinestone-resend-otp` | PR #19 (Kapalı) | Değişiklikleri `7cef92b` (PR #22) ile `main`'e entegre edilmiş. |
| `origin/codex/dxf-worker-quota` | PR #21 (Kapalı) | Değişiklikleri `7cef92b` (PR #22) ile `main`'e entegre edilmiş. |
| `origin/codex/rhinestone-yeni-dizimler` | PR #25 (Kapalı) | Değişiklikleri `9825591` (Issue #34) ile `main`'e entegre edilmiş. |
| `origin/codex/yerlesim-motoru`, `codex/cizgi-takip-motoru`, `codex/svg-kesim-ciktisi` | PR #1, #5, #7 (Kapalı) | PR #11 ve sonraki motor PR'ları ile `main`'e dahil edilmiş. |
| **`origin/codex/coreldraw-macro-x7`** | **PR #26 (Kapalı)** | **Birleştirilmemiş tek özgün geliştirme.** `coreldraw-macro/` klasöründe 8 dosya (2828 satır): CorelDRAW X7+ VBA 7.1 makrosu (`modStoneCatalog.bas`, `modGeometry.bas`, `modLayoutEngine.bas`, `modCadBridge.bas`, `modRhinestoneMain.bas`, `frmRhinestoneStudio.frm`, `README.md`, `validate-macro.test.mjs`). |

---

## 8. Gereksiz ve Tekrarlanan Kodlar

1. **`slugifyTurkish` Tekrarı:** `src/services/dxfExport.ts:11-33` ve `src/services/svgExport.ts:10-32` içinde birebir aynı fonksiyon kopyalanmış.
2. **Kullanılmayan `svgExport.ts` İstemci Servisi:** `src/services/svgExport.ts` (`buildCutSvgExport`) yalnızca `svgExport.test.ts` içinde çağrılıyor; uygulama arayüzünde bağlı değil.
3. **Ölü `/api/license/*` İstemci Dalları:** `src/services/licenseClient.ts` içindeki `cloudflare` dalları sunucuda `410 Gone` döndüren uç noktaları hedefliyor.
4. **Tekrarlanan Yakınlaştırma / Sığdır Kontrolleri:** `HeaderBar.tsx:155-190` ve `CanvasTools.tsx:109-110` aynı yakınlaştırma ve ekrana sığdır işlemlerini farklı ölçek katsayılarıyla (`1.2` vs `1.25`) sunuyor.
5. **Tekrarlanan Açık Çizgi ve Tek Taş Modu Listeleri:** `PlacementSetup.tsx:39-41`, `LeftSidebar.tsx:1093`, `RightInspector.tsx:96-108` ve `App.tsx:513, 563, 723` içinde `line` / `double-line` / `multi-line` ve tek taş modu dizileri ayrı ayrı tanımlanmış.
6. **Erişilemeyen `SHAPE_PRESETS`:** `src/data/presets.ts:84-132` içindeki 5 hazır şekil `App.tsx` ilk yüklemede `INITIAL_SETTINGS.shapeId = 'heart'` dışında kullanıcı tarafından seçilemiyor.

---

## 9. Test Sonuçları

Tüm testler `main` (`c1f21ed`) üzerinde çalıştırıldı ve **tamamı hatasız geçti**:

| Kontrol | Komut | Sonuç | Süre |
|---|---|---|---|
| **Motor & Optimizasyon Testleri** | `node --test engine/*.test.mjs engine/optimization/*.test.mjs` | **74 / 74 geçti** (0 hata) | 12,89 sn |
| **Uygulama & Worker Testleri (Vitest)** | `npm test` | **31 dosya, 182 / 182 test geçti** (0 hata) | 96,10 sn |
| **Worker TypeScript Kontrolü** | `npm run worker:typecheck` | **Başarılı** (0 hata) | — |
| **Uygulama TypeScript Kontrolü** | `npx tsc -b` | **Başarılı** (0 hata) | — |
| **Üretim Derlemesi** | `npx vite build` | **Başarılı** (`dist/` üretildi, canlı asset hash'leriyle eşleşti) | 10,95 sn |
| **Canlı Site & API Kontrolü** | `https://tas.serula.site` (Tarayıcı + `/api/health`, `/api/auth/config`) | **HTTP 200**, API yanıt veriyor | — |

---

## 10. İyileştirme Önerileri

- **İstemci/Worker Sınırlarını Eşitleme:** Kesim dışa aktarımındaki `5.000` taş sınırını istemci ve sunucuda tutarlı hâle getirin veya büyük tasarımlar için kullanıcıyı önceden uyarın / sunucu sınırını güvenli biçimde artırın.
- **SVG Dışa Aktarımı Arayüze Ekleme:** Hâlihazırda çalışan `/api/export/svg` ve `svgExport.ts` servislerini `HeaderBar` içinde seçenekli indirme menüsüne (DXF / SVG) bağlayın.
- **Görünüm Modlarını Açma:** `crystalRenderer.ts` içinde zaten hazır olan `Teknik taş` ve `Taş ve kesim` modlarını `HeaderBar` görünüm grubuna geri ekleyin.
- **Otomatik Yerel Kurtarma (IndexedDB):** Aktif çizimi ve manuel taş düzenlemelerini belirli aralıklarla yerel tarayıcı deposuna kaydedip açılışta kurtarma seçeneği sunun.
- **Ortak Yardımcıları Birleştirme:** `slugifyTurkish`, açık çizgi mod listeleri ve yakınlaştırma sabitlerini tek bir ortak yardımcı modüle taşıyın.

---

## 11. Öncelik Sırasına Göre Gerçek Yapılacak İşler Listesi

### P0 — Kritik Hata ve Tutarsızlık Düzeltmeleri

1. **Admin Panelde Cloudflare Kullanıcı Oluşturma Formunu Etkinleştir**
   - **İlgili Dosyalar:** `src/components/AdminPanelDialog.tsx`, `src/components/AdminPanelDialog.test.tsx`, `worker/index.ts`
   - **Kabul Kriterleri:** `backendMode === 'cloudflare'` iken "Yeni Kullanıcı / Lisans Oluştur" formu görünür olur; form gönderildiğinde `POST /api/admin/users` çağrılır ve oluşan lisans tabloda listelenir.
2. **İstemci ve Worker Taş Sınırını (5.000 vs 20.000) Uyumlu Hâle Getir**
   - **İlgili Dosyalar:** `worker/cutExport.ts`, `worker/cutExport.test.ts`, `src/services/projectFile.ts`, `src/services/brush.ts`, `src/services/selection.ts`, `src/App.tsx`
   - **Kabul Kriterleri:** İstemcide izin verilen maksimum taş sayısı ile `validateCut` sınırı aynı değere eşitlenir (veya Worker sınırı aşılıyorsa kullanıcıya indirme öncesi açık uyarı gösterilir); ilgili birim testleri geçer.
3. **Ölü `/api/license/*` İstemci Kodlarını Temizle**
   - **İlgili Dosyalar:** `src/services/licenseClient.ts`, `src/App.tsx`
   - **Kabul Kriterleri:** `cloudflare` modunda `410 Gone` dönen eski `/api/license/*` çağrıları kaldırılır veya yalnızca `local` önizleme moduna sınırlandırılır; tüm auth/lisans testleri geçer.

### P1 — Mevcut Altyapı Üzerinde Yüksek Etki / Düşük Efor Tamamlamalar

4. **SVG Kesim İndirme Desteğini Arayüze Bağla**
   - **İlgili Dosyalar:** `src/App.tsx`, `src/components/HeaderBar.tsx`, `src/services/svgExport.ts`, `src/services/dxfExport.ts`
   - **Kabul Kriterleri:** Kullanıcı `DXF İndir` yanında `SVG İndir` seçeneğini kullanabilir; `cloudflare` modunda `/api/export/svg` üzerinden kota düşümü ile iner; `slugifyTurkish` ortak yardımcıya taşınır.
5. **Yerel Otomatik Kayıt ve Çökme Kurtarma Sistemi Ekle**
   - **İlgili Dosyalar:** `src/services/projectFile.ts`, `src/App.tsx`, `src/components/PlacementSetup.tsx`
   - **Kabul Kriterleri:** Aktif çalışma (şekil, ayarlar, taşlar, manuel düzenlemeler) otomatik olarak yerel depoya/IndexedDB'ye kaydedilir; sayfa yenilendiğinde kullanıcıya "Kaldığın yerden devam et" seçeneği sunulur.
6. **`technical` ve `both` Görünüm Modlarını ve Hazır Örnek Şekilleri Arayüze Aç**
   - **İlgili Dosyalar:** `src/App.tsx`, `src/components/HeaderBar.tsx`, `src/components/PlacementSetup.tsx`
   - **Kabul Kriterleri:** Görünüm modlarında 4 seçenek (`Gerçekçi taş`, `Teknik taş`, `Lazer kesim`, `Taş ve kesim`) seçilebilir; `PlacementSetup` içinde "Örnek şekille dene" seçeneği ile `SHAPE_PRESETS` erişilebilir olur.

### P2 — Yeni Ürün Özellikleri (Hiç Geliştirilmemiş veya Kısmi Alanlar)

7. **Taş Maliyeti ve Tüketim Arayüzü Geliştir**
   - **İlgili Dosyalar:** `src/types/studio.ts`, `src/components/StoneCatalogEditor.tsx`, `src/components/RightInspector.tsx`, `src/services/stoneCatalog.ts`
   - **Kabul Kriterleri:** Her taş boyu için birim/gros fiyat ve fire oranı tanımlanabilir; `RightInspector` içinde toplam taş maliyeti ve boy bazlı tüketim özeti hesaplanıp gösterilir.
8. **Gerçek Ürün Üzerinde Taş Önizlemesi (Mockup / Arka Plan)**
   - **İlgili Dosyalar:** `src/components/PreviewCanvas.tsx`, `src/components/HeaderBar.tsx`, `src/types/studio.ts`
   - **Kabul Kriterleri:** Kullanıcı ürün görseli (kumaş/deri/ayakkabı) yükleyip opaklık ve ölçek ayarlayarak taş yerleşimini gerçek ürün üzerinde önizleyebilir; kesim çıktısı bundan etkilenmez.
9. **Ayakkabıcılık İçin Özel Üretim Araçları**
   - **İlgili Dosyalar:** `src/services/svgImport.ts`, `src/services/dxfImport.ts`, `src/components/LeftSidebar.tsx`, `src/components/RightInspector.tsx`
   - **Kabul Kriterleri:** Sağ/sol ayna çift üretimi, numara serileme (ör. 36–42 arası ölçekli kopya üretimi) ve her numaranın taş/maliyet özetini veren toplu dışa aktarım desteklenir.
10. **Gelişmiş Katman ve Bölge Yönetimi**
    - **İlgili Dosyalar:** `src/types/studio.ts`, `src/components/LeftSidebar.tsx`, `src/services/realPlacement.ts`
    - **Kabul Kriterleri:** Kullanıcı katman veya çizilmiş bölgeler oluşturup görünürlük/kilit yönetebilir ve bölge bazlı dizim/taş seçimi yapabilir.

### P3 — Performans ve Kod Sağlığı

11. **Büyük Seçimlerde `SelectionTools` SVG Overlay Performans İyileştirmesi**
    - **İlgili Dosyalar:** `src/components/SelectionTools.tsx`, `src/services/crystalRenderer.ts`
    - **Kabul Kriterleri:** 5.000+ taş seçildiğinde seçim vurgusu SVG DOM düğümleri yerine Canvas katmanında veya optimize edilmiş çerçeve ile çizilir, FPS düşüşü önlenir.
12. **Klavye Kısayolları Yardım Penceresi ve Katalog Arama**
    - **İlgili Dosyalar:** `src/components/HeaderBar.tsx`, `src/components/LeftSidebar.tsx`
    - **Kabul Kriterleri:** `?` veya yardım ikonuyla tüm tuval kısayolları görüntülenir; taş kataloğunda hızlı arama/filtreleme yapılabilir.

---

## 12. Ajan 1 ile Koordinasyon Gerektiren Konular

1. **CorelDRAW X7+ Entegrasyon Kararı:** Issue #34 (`9825591`) CorelDRAW bağımlılığını kaldırmışken `origin/codex/coreldraw-macro-x7` (PR #26) dalında tamamlanmış bir VBA makro paketi durmaktadır. Makronun ayrı bir yardımcı araç olarak korunup korunmayacağı veya tamamen arşivlenip arşivlenmeyeceği netleştirilmelidir.
2. **Maksimum Taş Limiti Politikası:** Worker `cutExport.ts` içindeki `5.000` taş sınırı güvenlik/CPU limiti midir, yoksa istemcideki `20.000` sınırıyla mı eşitlenmelidir?
3. **SVG Kesim Çıktısının Arayüze Açılması:** `POST /api/export/svg` kota düşümü yaparak çalışıyor; arayüzde hem DXF hem SVG indirme sunulup sunulmayacağı onaylanmalıdır.
4. **Hazır Şekillerin (`SHAPE_PRESETS`) Durumu:** `PlacementSetup` açılışında hazır örnek şekillerin gösterilip gösterilmeyeceği ürün kararı olarak netleştirilmelidir.
5. **Öncelik Sıralaması (Maliyet / Ürün Önizleme / Ayakkabıcılık):** P2 kapsamındaki üç büyük yeni modülden hangisinin ilk geliştirme dalgasına alınacağı belirlenmelidir.
