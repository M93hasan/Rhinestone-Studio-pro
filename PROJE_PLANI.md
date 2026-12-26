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
- Motor, arayüz, SVG giriş/çıkış, ızgara, bal peteği ve yönetim prototipi birleşik PR #11 üzerinden main dalına alındı ve Cloudflare Workers üzerinde yayınlandı.
- Eski PR'ların kodları birleşik sürüme dahil edildi; eski PR kayıtları kapatıldı.
- Google hesabıyla giriş, hesap başına beş indirme ve lisans yönetimi yayınlandı; D1 oturum tabloları ve Worker ayarları oluşturuldu. Canlı denemede Google `no registered origin` hatası verdi: OAuth istemcisine uygulamanın HTTPS kaynağı eklenmeden giriş ve indirme çalışmaz.
- SVG sunucuda üretilir; önizleme koordinatları tarayıcıda da bulunduğundan kota mutlak kopyalama engeli değildir.
- Gerçek lazer ölçüsü, doğal karışık dizimin referansla görsel kalitesi ve sınır takibi geliştirmesi tamamlanmayı bekliyor.


- Normal kullanıcılar için e-posta ve şifreyle kayıt/giriş ile Google girişi desteklenir. E-posta doğrulama ve şifre sıfırlama beklemektedir; kullanıcı şifre oturumları yönetici yetkisi vermez.

- Yönetici girişi /admin adresinde ayrı e-posta ve şifre oturumu kullanır; ADMIN_EMAIL ve ADMIN_PASSWORD Worker ayarları gerekir. Normal kullanıcı oturumları yönetici yetkisi vermez.
