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
- Web teknolojileri ve uygulama mimarisi.
- Taşlar arası minimum boşluğun gerçek taş çapına mı yoksa lazer delik çapına mı göre hesaplanacağı.
- İlk sürümün dosya giriş ve çıkış biçimleri.
- Doğal karışık dizimin görsel kabul ölçütleri ve test örnekleri.

## Durum
- Repo başlangıç planı oluşturuldu; uygulama kodu henüz yok.
- Sonraki adım: teknoloji ve motor–arayüz sözleşmesini belirlemek, sonra görevleri ayrı dallarda başlatmak.
