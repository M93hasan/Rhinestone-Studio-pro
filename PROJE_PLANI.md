# Rhinestone Studio Pro — Ortak proje planı

## Projenin amacı
Sıfırdan geliştirilen, Türkçe, web tabanlı Rhinestone taş dizim uygulaması. Eski Rhinestone-Studio-TR reposu kullanılmayacak.

## Tasarım
- Şık, sade ve anlaşılır bir arayüz.
- Her özellik ve yerleşim türü, anlamını anlatan uygun bir simge veya küçük görsel ile gösterilir; anlaşılabilir isimlerle desteklenir.
- Görünüm ve butonlar uygulama genelinde tutarlı olur. Görsel stil, kullanıcıyla birlikte netleştirilecektir.

## İlk hedef
Bir şeklin içinde seçilen farklı boy taşları, çaplarını değiştirmeden ve kullanıcı tarafından belirlenen minimum taşlar arası boşluğu koruyarak görüntülemek. Özellikle doğal, elle dizilmiş görünümlü ve sıkı karışık yerleşim hedeflenir; büyük taşlar arasındaki uygun boşluklarda seçilen küçük taşlar denenir. Referans örneklerle doğrulanması gerekir.

## Görev paylaşımı
### Codex
- Yerleşim motoru, geometri ve motor testleri.
- Taş çapları, delik çapları, çakışma, boşluk ve şekil sınırı kurallarını ele almak.
- Doğal karışık yerleşim ve sonrasında diğer yerleşim türlerini aşamalı geliştirmek.
- Arayüz entegrasyonunu ve Antigravity değişikliklerini incelemek.

### Google Antigravity
- Web uygulamasının arayüzü, taş seçimi, yerleşim ve ayar panelleri, taş önizlemesi.
- Özelliklere uygun simgeler veya küçük görseller ve tutarlı bir Türkçe tasarım.
- Arayüz işlevleri, erişilebilirlik ve motor bağlantısının testleri.
- Yerleşim algoritmasını Codex ile görev sınırları netleşmeden geliştirmemek.

## Ortak çalışma
- Başlamadan önce teknoloji seçimi, klasör yapısı ve motor–arayüz veri sözleşmesi ortak belirlenir; mevcut olmayan uygulama varmış gibi varsayılmaz.
- Ortak kararlar ve açık sorular bu dosyada kısa tutulur. Her ajan görevi öncesinde ilgili güncel bölümü okur.
- İlk commit sonrasında ayrı dallarda çalışılır: örnek olarak codex/yerlesim-motoru ve antigravity/arayuz.
- Değişiklikler PR ile sunulur; test ve uyumluluk kontrolünden sonra sırayla birleştirilir. Aynı dosyaları aynı anda değiştirmekten kaçınılır; gerekirse görev sıralanır.
- Ajanlar birbirlerinin sohbetini otomatik görmez. Devir bilgisi GitHub dosyaları ve PR açıklamalarında tutulur.
- Canlıya dağıtım ayrıca planlanır.

## Token tasarrufu
- Her seferinde kapsamı açık, küçük bir görev üstlen.
- Önce bu dosyanın ilgili kısmını, sonra yalnızca görev için gerekli dosyaları oku; gereksiz tekrar taramalarından kaçın.
- Kodları sohbet yanıtına dökme. Değişen dosyaları, test sonucunu, engelleri ve sonraki adımı kısa raporla.
- Birbirinin işini tekrar yapma; ortak kararları ve görev sınırlarını güncelle.
- Önce ilgili testleri çalıştır; kapsamlı testleri değişikliğin veya mevcut riskin gerektirdiği durumlarda çalıştır.
- Eksik bilgileri uydurma; açık karar olarak kaydet.

## Açık kararlar
- Web teknolojileri ve uygulama mimarisi belirlendi: Vite + React + TypeScript + Tailwind CSS (`src/`) + bağımsız ESM motor (`engine/`) + kalıcı Web Worker.
- Taşlar arası minimum boşluk seçimi (`gapBasis`: taş veya delik çapı): Arayüzde seçilebilir ve her iki çap için ihlal sayısı ayrı gösterilir; nihai varsayılan kullanıcı kararına açıktır.
- İlk sürüm dosya giriş/çıkışı: SVG içe aktarma (`src/services/svgImport.ts`) ve milimetre tabanlı delik SVG dışa aktarma (`engine/svg-export.mjs`) eklendi; lazer yazılımında fiziksel ölçü doğrulaması beklenmektedir.
- Doğal karışık dizimin görsel kabul ölçütleri, referans örneklerle karşılaştırma ve `Sınır Takibi` (`contour`) modu açık kalmıştır.

## Durum
- Tüm işler PR zincirinde hazırlandı (`main` dalına henüz birleştirilmedi):
  - PR #3 (`codex/motor-arayuz-entegrasyonu` → `main`): Kalıcı Web Worker + gerçek motor arayüz bağlantısı (Chromium dev ve preview doğrulandı).
  - PR #4 (`codex/tas-delik-kontrolu` → PR #3): Taş ve delik aralığı ihlal göstergesi (Chromium preview doğrulandı).
  - PR #6 (`codex/cizgi-arayuz-entegrasyonu` → PR #4): Çizgi takipli yerleştirme motoru ve arayüzü (Chromium preview doğrulandı).
  - PR #8 (`antigravity/svg-ice-disa-aktar` → PR #6): SVG şekil içe aktarma + PR #7 `svg-export` kesim çıktısı entegrasyonu (`18/18` Vitest, `19/19` Node, Chromium preview doğrulandı).
  - PR #9 (`antigravity/izgara-balpetegi` → PR #8): `Düzenli Izgara` ve `Bal Peteği` motoru (`engine/grid-placement.mjs`) + arayüzü (`20/20` Vitest, `23/23` Node, Chromium preview doğrulandı).
  - PR #10 (`antigravity/cloudflare-admin-lisans` → PR #9): Cloudflare Workers + D1 kullanıcı/lisans API'si (`wrangler.jsonc`, `migrations/0001_licenses.sql`, `worker/`), yeni kullanıcılar için 5 indirme hakkı, süreli/süresiz lisans yönetimi ve Türkçe Admin Paneli (`27/27` Vitest, `23/23` Node, `wrangler deploy --dry-run`, Chromium preview doğrulandı).
- Sonraki adım: Codex incelemesi sonrasında PR zincirinin (`#3 → #4 → #6 → #8 → #9 → #10`) sırayla `main` dalına birleştirilmesi ve D1 veritabanı oluşturulup `wrangler secret put ADMIN_API_TOKEN` sonrası canlıya alınması.


- Birleşik inceleme: SVG birimleri, ayrı şekiller ve taş/delik sınır kontrolleri düzeltildi. Lisans prototipinde e-posta doğrulaması ve sunucu tarafında zorunlu çıktı üretilmesi henüz yoktur; kota güçlü erişim güvencesi sağlamaz.
