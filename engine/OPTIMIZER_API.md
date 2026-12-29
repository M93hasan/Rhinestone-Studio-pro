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
