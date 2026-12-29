# Yerleşim motoru

Worker içinde çağırın. Tüm uzunluklar mm, yoğunluk 0–100 (varsayılan 100).
Koordinatlar aynı yerel sistemde kalır. Halkalar basit çokgenlerdir.
Tam tipler için optimization/index.d.mts dosyasına bakın.

```js
import { optimizePlacement } from './optimization/index.mjs'
const result = await optimizePlacement({
  outer, holes: [], sizes, gap: 0.4, edgeGap: 0, gapBasis: 'hole',
  step: 1.25, seed: 1, ratios: { SS10: 43, SS16: 43, SS20: 14 }, density: 100
}, {
  optimizationLevel: 'dense', ratioMode: 'balanced',
  onProgress: data => postMessage({ type: 'progress', data }),
  shouldCancel: () => cancelled
})
if (result.valid && !cancelled) postMessage({ type: 'result', result })
```

Her boyut id, stoneDiameter ve holeDiameter içerir. Çıktıda x ve y eklenir.
Oranlar id bazında adet ağırlıklarıdır. Eksik veya sıfır ağırlık o boyutu kapatır.
Oran nesnesi verilmezse eşit ağırlık uygulanır. strict en büyük kalanla yuvarlar,
balanced (varsayılan) ±2 puan, density ±5 puan, free-fill serbest ekleme kullanır.
gapBasis hem kenar hem ikili mesafe kontrolünü belirler. İki çap için de
ölçümler döner. İkiden az taşta minimum mesafeler null olur.
initialStoneCount ilk geçerli başlangıçtaki adettir.
Hatalı girdiler Promise reddi üretir. warnings listesini kullanıcıya gösterin.

| Seviye | Varyasyon | Hedef ms |
|---|---:|---:|
| quick | 1 | 500 |
| balanced | 3 | 2000 |
| dense (varsayılan) | 8 | 5000 |
| maximum | 20 | 15000 |
| ultra | 50 | 60000 |

timeBudgetMs ve maxVariants bu hedefleri değiştirir. Süre yumuşak sınırdır.
Fonksiyonları Worker içinde oluşturun. İptal için shouldCancel kullanın.

## Entegrasyon ve sınırlar

- Eski placeStones eşzamanlı kalır. Yeni doğal sık seçeneğinde Worker'dan
  engine/optimization/index.mjs içindeki fonksiyonu await ile çağırın.
  İptal mesajları varyasyonlar arasındaki olay döngüsünde işlenir.
  Anında iptal için Worker sonlandırılabilir. Eski işlerin sonuçlarını iş kimliğiyle eleyin.
- valid yalnızca dönen geometrinin kontrolünü belirtir. cancelled, time-budget,
  no-active-sizes, no-feasible-placement ve ratio-target-unmet uyarılarını kontrol edin.
  Boş sonuç da geometrik olarak geçerlidir. Boş diziyi kesime göndermeyin.
  free-fill modunda 5 puanı aşan sapma bildirilir.
- Yoğunluk 100 altında tahmini adedin yüzdesi üst sınırdır. 100'de motor
  bu tahmini aşabilir. Öncelik geçerli taş sayısı, eşitlikte gerçek taş alanıdır.
  Varyasyonlar ve süre üst sınırdır. Beş sonuçsuz turda arama durur.
  Sınırlı süreli aramada aynı tohumla tamamlanabilen tur sayısı donanıma bağlıdır.
- Dışa aktarma için koordinatlar altı ondalık basamağa yuvarlanır. Ayrı bir
  tarama tüm sınırları ve iki çap için en küçük mesafeleri denetler.
  Delik modunda yukarı yuvarlanan kesim yarıçapı da kontrol edilir.
  İçe aktarılan SVG önceden çokgene çevrilmiş olmalıdır. Toplam 2000 köşe,
  tahmini 100000 taş ve eksen başına 500000 hücre sınırı vardır.
- 1000 ve üzeri taşta tek tek boşlukları gevşetmek yerine toplu adaylar denenir.
  Büyük ve karmaşık şekillerde süre bütçesine göre başlangıç dizilimi dönebilir.

## Yöntem ve kaynaklar

Özgün uygulama, yeni bağımlılık yok.

- [diskpack](https://github.com/semajyllek/diskpack/blob/main/src/diskpack/packer.py)
  (MIT) çok aşamalı örnekleme ve iki çembere teğet adaylar.
- [d3-force](https://github.com/d3/d3-force/blob/main/src/collide.js)
  (ISC) komşu çiftlerde çakışma düzeltmesi. Burada ivmeli ceza minimizasyonu
  ve hücrelere ayrılmış komşuluk kullanılır.
- [poisson-disk-sampling](https://github.com/kchapelier/poisson-disk-sampling)
  (MIT) değişken uzaklıkla komşuluk kontrolü ve aday eleme.

Ağırlıksız Voronoi/Delaunay merkezleri farklı çaplarda açıklığı doğrudan
vermez. Yerel minimum kenar ve komşu mesafesini farklı çözünürlüklerde
ençokluyoruz. Sabit etkileşim mesafesi için hareketli ağaçlar yerine hücre
tablosu, L-BFGS geçmişi yerine hız ve kuvvet dizileri kullanılıyor.
Küçük düzeltmeler sürekli, tek hareket en fazla 0,5 mm. Denemeler ayrı
kopyalarda yapılır. Küresel maksimum garanti edilmez.

## Kontrol

```sh
node --test engine/*.test.mjs engine/optimization/*.test.mjs
node engine/optimization/benchmark.mjs
```

## PR #28 önizleme uyumu

metrics.emptySpacePercent gerçek taş doluluğundan hesaplanır (iki basamak).
Aktif boyutların tamamında ssCode ve colorHex dizgeleri varsa onProgress
iyileşen geçerli dizilimi bestStones kopyasında sunar. Motorun id alanı
boyut anahtarıdır. Köprü bu anahtarı kullanarak benzersiz önizleme kimliklerini
üretir. Sadece ilerleme bildiren olaylarda bestStones eksik olabilir.
Son geçerli önizlemeyi bu olaylarda koruyun.

## Büyük taşların dağılımı

İsteğe bağlı input.spreadLarge seçeneği en büyük etkin çapın kendi
aralarındaki mesafeyi artırır. Ek aralık, adet oranına göre sınırlanır.
Tek boyda etkisizdir. Çaplar ve diğer çiftler için minimum aralık değişmez.
Stüdyo kataloğu, gerçek taş çapını kesim çapı olarak da gönderir.
