import { startStudio } from './test/startStudio';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from './data/presets';
import { calculatePlacement } from './services/realPlacement';
import { serializeProject } from './services/projectFile';
import type { PlacementSettings } from './types/studio';

// jsdom runs the real optimizer without a Web Worker. Use quick previews
// for interaction tests, and exercise the full defaults in the quality test.
configure({ asyncUtilTimeout: 8000 });
beforeEach(() => {
  localStorage.setItem('rhinestone-placement-preferences-v1', JSON.stringify({ optimizationLevel: 'quick' }));
});
afterEach(() => localStorage.clear());

describe('Rhinestone Studio Pro Arayüzü', () => {
  it('proje dosyasını açıp kaydedilen yerleşimi ve yoğunluğu geri getirir', async () => {
    const user = userEvent.setup();
    const settings: PlacementSettings = { shapeId: 'heart', selectedSizeIds: ['ss10'], lineSizeId: 'ss10', layoutMode: 'free-mix', gap: 0.4, edgeGap: 0.8, gapBasis: 'hole', step: 1.5, seed: 1, density: 50 };
    const shape = SHAPE_PRESETS.find(item => item.id === 'heart')!;
    const result = calculatePlacement(shape, STONE_SIZE_CATALOG.filter(item => item.id === 'ss10'), settings);
    const text = serializeProject({ shape, settings, catalog: STONE_SIZE_CATALOG, result, rawDxfSource: null });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    await user.upload(screen.getByLabelText('Proje dosyası seç'), new File([text], 'tasarim.rhinestone', { type: 'application/json' }));
    await waitFor(() => expect(screen.getByText('Proje açıldı.')).toBeInTheDocument());
    expect(screen.getByLabelText(/Taş sıklığı/i)).toHaveValue('50');
    await waitFor(() => expect(screen.getByRole('img', { name: new RegExp(`Klasik Kalp şekli içinde ${result.totalStones} adet taş önizlemesi`, 'i') })).toBeInTheDocument());
    confirm.mockRestore();
  }, 15000);
  it('düzenlenen taş ölçüsünü yenileme sonrası korur', async () => {
    const user = userEvent.setup();
    const view = render(<App />);
    await startStudio();
    await user.click(screen.getByRole('button', {name:'SS20 ölçüsünü düzenle'}));
    const hole = screen.getByLabelText('Gerçek taş çapı (mm)');
    await user.clear(hole); await user.type(hole, '5.2');
    await user.click(screen.getByRole('button', { name: 'Ölçüleri kaydet' }));
    expect(JSON.parse(localStorage.getItem('rhinestone-stone-catalog-v1') ?? '[]')).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'ss20', stoneDiameter: 5.2, holeDiameter: 5.2 })]));
    view.unmount();
    render(<App />);
    await startStudio();
    expect(screen.getByRole('checkbox', {name:/SS20/i}).closest('label')).toHaveTextContent(/Ø\s*5\.2\s*mm/i);
  }, 15000);
  it('Türkçe ana başlıkları, görünüm araç çubuğunu ve taş özeti tablosunu gösterir', async () => {
    render(<App />);
    await startStudio();

    expect(screen.getByRole('heading', { level: 1, name: /Rhinestone Studio Pro/i })).toBeInTheDocument();
    expect(screen.getByRole('toolbar', { name: /Önizleme ve tuval araçları/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gerçekçi taş' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Teknik taş' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Lazer kesim' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Taş ve kesim' })).toBeNull();

    await waitFor(() => {
      expect(screen.getByRole('table')).toBeInTheDocument();
      expect(screen.getByText(/Boya göre taş adet ve oran dağılımı/i)).toBeInTheDocument();
      expect(screen.getByText(/Taş aralığı ihlali:/i)).toBeInTheDocument();
    });
  }, 15000);

  it('şekil değiştirildiğinde önizleme başlığını günceller ve iç boşluklu şekli destekler', async () => {
    render(<App />);
    await startStudio();
    expect(screen.getByRole('button', { name: /Çift Halka/i })).toBeInTheDocument();
    await waitFor(()=>expect(screen.getByText('Projeyi kaydet')).toBeEnabled(),{timeout:8000});
    await startStudio('Çift Halka');
    await waitFor(() => {
      expect(
        screen.getByRole('img', { name: /Çift Halka şekli içinde .* taş önizlemesi/i }),
      ).toBeInTheDocument();
    });
  }, 25000);

  it('lazer görünümünde tek taş ölçüsü kullanır', async () => {
    const user = userEvent.setup();
    render(<App />);
    await startStudio();

    const holesBtn = screen.getByRole('button', { name: 'Lazer kesim' });
    await user.click(holesBtn);
    expect(holesBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Gerçekçi taş' })).toHaveAttribute('aria-pressed', 'false');

    expect(screen.queryByRole('radio', {name:/Delik çapı|Taş çapı/i})).not.toBeInTheDocument();
    expect(screen.getByText(/Yerleşim ve lazer kesimi aynı taş ölçüsünü/)).toBeInTheDocument();
  }, 15000);

  it('hiç taş boyu seçilmediğinde uyarı gösterir', async () => {
    const user = userEvent.setup();
    render(<App />);
    await startStudio();

    await user.click(screen.getByRole('checkbox', { name: /SS16/i }));
    await user.click(screen.getByRole('checkbox', { name: /SS10/i }));
    await user.click(screen.getByRole('checkbox', { name: /SS6/i }));

    await waitFor(() => {
      expect(screen.getAllByRole('alert').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/Önizleme için en az bir taş boyu seçin/i).length).toBeGreaterThan(0);
    });
  }, 15000);

  it('sınır takibi modunu etkinleştirir ve tek taş seçimiyle yerleşim üretir', async () => {
    const user = userEvent.setup();
    render(<App />);
    await startStudio();
    const contourBtn = screen.getByRole('button', { name: /^Sınır Takibi/i });
    expect(contourBtn).toHaveAttribute('aria-disabled', 'false');
    await user.click(contourBtn);
    expect(contourBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Yerleşimde kullanılacak taş')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('img', { name: /Klasik Kalp şekli içinde [1-9]/i })).toBeInTheDocument();
    });
  }, 15000);

  it('düzenli ızgara ve bal peteği yerleşim modlarına geçiş yapar', async () => {
    const user = userEvent.setup();
    render(<App />);
    await startStudio();

    const gridBtn = screen.getByRole('button', { name: /^Düzenli Izgara/i });
    await user.click(gridBtn);
    expect(gridBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Yerleşimde kullanılacak taş')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('img', { name: /Klasik Kalp şekli içinde [1-9]/i })).toBeInTheDocument());

    const hexBtn = screen.getByRole('button', { name: /^Bal Peteği/i });
    await user.click(hexBtn);
    expect(hexBtn).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(screen.getByRole('img', { name: /Klasik Kalp şekli içinde [1-9]/i })).toBeInTheDocument());
  }, 15000);

  it('açık çizgi seçildiğinde çizgi takibini ve tek taş seçimini gösterir', async () => {
    render(<App />);
    await startStudio('Açık Çizgi');
    expect(screen.getByRole('button', {name:/^Çizgi Takibi/i})).toHaveAttribute('aria-pressed','true');
    expect(screen.getByLabelText('Çizgide kullanılacak taş')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('img', {name:/Açık Çizgi şekli içinde [1-9]/i})).toBeInTheDocument());
  });

  it('SVG yükler, hedef genişliği gösterir ve DXF İndir butonunu yönetir', async () => {
    const user = userEvent.setup();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    const createMock = vi.fn(() => 'blob:mock-svg');
    const revokeMock = vi.fn();
    URL.createObjectURL = createMock;
    URL.revokeObjectURL = revokeMock;
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      render(<App />);
    await startStudio();

      const exportBtn = screen.getByRole('button', { name: 'DXF İndir' });
      await waitFor(() => expect(exportBtn).toHaveAttribute('aria-disabled', 'false'));
      fireEvent.change(screen.getByLabelText('Taşlar arası boşluk sayısal değer (mm)'), {target:{value:'0.9'}});
      expect(exportBtn).toHaveAttribute('aria-disabled','true');
      await waitFor(() => expect(exportBtn).toHaveAttribute('aria-disabled', 'false'));

      const svgContent =
        '<svg xmlns="http://www.w3.org/2000/svg" width="50mm" height="50mm" viewBox="0 0 50 50"><rect x="0" y="0" width="50" height="50" /></svg>';
      const file = new File([svgContent], 'kare-rozet.svg', { type: 'image/svg+xml' });
      const fileInput = screen.getByLabelText('SVG veya DXF dosyası seç');
      await user.upload(fileInput, file);

      await waitFor(() => {
        expect(screen.getByRole('img', { name: /kare-rozet şekli içinde [1-9]/i })).toBeInTheDocument();
        expect(screen.getByLabelText('Yüklenen şekil genişliği (mm)')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'DXF İndir' })).toHaveAttribute('aria-disabled', 'false');
      }, { timeout: 3000 });

      await user.click(screen.getByRole('button', { name: 'DXF İndir' }));
      await waitFor(() => {
        expect(createMock).toHaveBeenCalledTimes(1);
        expect(anchorClickSpy).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('status')).toHaveTextContent(/kare-rozet-delikler\.dxf/i);
      });
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      anchorClickSpy.mockRestore();
    }
  }, 15000);

  it('DXF yükler, detay/çizgi rozetlerini gösterir ve DXF İndir butonunu çalıştırır', async () => {
    const user = userEvent.setup();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    const createMock = vi.fn(() => 'blob:mock-dxf');
    const revokeMock = vi.fn();
    URL.createObjectURL = createMock;
    URL.revokeObjectURL = revokeMock;
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      render(<App />);
    await startStudio();

      const dxfContent = [
        '0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC',
        '0', 'SECTION', '2', 'ENTITIES',
        '0', 'LWPOLYLINE', '8', 'CUT', '90', '4', '70', '1',
        '10', '0', '20', '0', '10', '60', '20', '0', '10', '60', '20', '40', '10', '0', '20', '40',
        '0', 'LINE', '8', 'STITCH', '10', '10', '20', '20', '11', '50', '21', '20',
        '0', 'ENDSEC', '0', 'EOF',
      ].join('\n');
      const dxfFile = new File([dxfContent], 'kalip-ornek.dxf', { type: 'application/dxf' });
      const fileInput = screen.getByLabelText('SVG veya DXF dosyası seç');
      await user.upload(fileInput, dxfFile);

      await waitFor(() => {
        expect(screen.getByRole('img', { name: /kalip-ornek şekli içinde [1-9]/i })).toBeInTheDocument();
        expect(screen.getByText('1 açık çizgi')).toBeInTheDocument();
        expect(screen.getByText(/DXF Katmanları \(2\)/i)).toBeInTheDocument();
      });

      const dxfExportBtn = screen.getByRole('button', { name: 'DXF İndir' });
      await waitFor(() => expect(dxfExportBtn).toHaveAttribute('aria-disabled', 'false'));
      await user.click(dxfExportBtn);

      await waitFor(() => {
        expect(createMock).toHaveBeenCalledTimes(1);
        expect(anchorClickSpy).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('status')).toHaveTextContent(/kalip-ornek-delikler\.dxf/i);
      });
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      anchorClickSpy.mockRestore();
    }
  }, 15000);

  it('yeni yerleşim türlerine geçildiğinde yalnızca o türe ait ayarları gösterir ve önizlemeyi günceller', async () => {
    const user = userEvent.setup();
    render(<App />);
    await startStudio();

    // Serbest Karışım başlangıçta seçili ve adım/tohum ayarları görünür
    expect(screen.getByLabelText('Izgara adımı (mm)')).toBeInTheDocument();
    expect(screen.queryByLabelText('Sıra açısı (derece)')).not.toBeInTheDocument();

    // Çapraz Sıralar: açı ve satır aralığı görünür, yoğunluk veya geçiş yönü gizli
    const diagonalBtn = screen.getByRole('button', { name: /^Çapraz Sıralar/i });
    await user.click(diagonalBtn);
    expect(diagonalBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Sıra açısı (derece)')).toBeInTheDocument();
    expect(screen.getByLabelText('Satırlar arası boşluk (mm)')).toBeInTheDocument();
    expect(screen.queryByLabelText('Izgara adımı (mm)')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Sıra açısı (derece)'), { target: { value: '30' } });
    expect(screen.getByText('30°')).toBeInTheDocument();

    // Yoğundan Seyreğe Geçiş: yön ve başlangıç/bitiş yoğunluğu görünür
    const gradBtn = screen.getByRole('button', { name: /^Yoğundan Seyreğe Geçiş/i });
    await user.click(gradBtn);
    expect(screen.getByLabelText('Başlangıç yoğunluğu')).toBeInTheDocument();
    expect(screen.getByLabelText('Bitiş yoğunluğu')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Aşağı doğru' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Sıra açısı (derece)')).not.toBeInTheDocument();

    // Kenar ve İç Dolgu: kenar taşı, iç dolgu türü ve tek boy dolgu seçici
    const borderFillBtn = screen.getByRole('button', { name: /^Kenar ve İç Dolgu/i });
    await user.click(borderFillBtn);
    expect(screen.getByLabelText('Kenar sırası taşı')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Bal Peteği \(Tek boy\)/i }));
    expect(screen.getByLabelText('İç dolgu taşı')).toBeInTheDocument();

    // Çalışma sırasında bir taş boyunu kaldırınca tasarım kalan boylarla yeniden hesaplanır
    await user.click(screen.getByRole('checkbox', { name: /SS16/i }));
    await waitFor(() => {
      expect(screen.getByRole('img', { name: /Klasik Kalp şekli içinde [1-9]/i })).toBeInTheDocument();
    });

    // Dairesel / Spiral / Merkezden Dışa ve Çift Çizgi Takibi
    await user.click(screen.getByRole('button', { name: /^Spiral Dizim/i }));
    expect(screen.getByLabelText('Sıralar arası boşluk (mm)')).toBeInTheDocument();
    expect(screen.getByLabelText('Merkez X')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Merkezden Dışa/i }));
    expect(screen.getByRole('radio', { name: /Merkez sık/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Çift Çizgi Takibi/i }));
    expect(screen.getByLabelText('Çizgiden uzaklık (mm)')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /İki taraf/i })).toBeInTheDocument();
  }, 15000);

  it('dalga, bölgesel, mozaik, kademeli halka ve çok sıralı çizgi ayarlarını gösterir', async () => {
    const user = userEvent.setup();
    render(<App />);
    await startStudio();

    await user.click(screen.getByRole('button', { name: /^Dalga Dizimi/i }));
    expect(screen.getByLabelText('Dalga yüksekliği (mm)')).toBeInTheDocument();
    expect(screen.getByLabelText('Dalga uzunluğu (mm)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Bölgesel Dizim/i }));
    await user.selectOptions(screen.getByLabelText('İlk bölge'), 'honeycomb');
    expect(screen.getByLabelText('İlk bölge')).toHaveValue('honeycomb');
    expect(screen.getByLabelText('İkinci bölge')).toBeInTheDocument();
    expect(screen.getByLabelText('Bölme noktası (%)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Çok Sıralı Çizgi Takibi/i }));
    expect(screen.getByLabelText('Her taraftaki sıra sayısı')).toHaveValue(2);

    await user.click(screen.getByRole('button', { name: /^Kademeli Halka/i }));
    expect(screen.getByLabelText('Sıralar arası boşluk (mm)')).toBeInTheDocument();
  }, 15000);

  it('elle düzenlenmiş projeyi açar ve yeniden hesaplamadan önce onay ister', async () => {
    const user = userEvent.setup();
    const settings: PlacementSettings = {
      shapeId: 'heart',
      selectedSizeIds: ['ss10'],
      lineSizeId: 'ss10',
      layoutMode: 'free-mix',
      gap: 0.4,
      edgeGap: 0.8,
      gapBasis: 'stone',
      step: 1.5,
      seed: 1,
      density: 50,
    };
    const shape = SHAPE_PRESETS.find((item) => item.id === 'heart')!;
    const initial = calculatePlacement(shape, STONE_SIZE_CATALOG.filter((item) => item.id === 'ss10'), settings);
    const trimmed = { ...initial, stones: initial.stones.slice(1), totalStones: initial.stones.length - 1 };
    const text = serializeProject({ shape, settings, catalog: STONE_SIZE_CATALOG, result: trimmed, rawDxfSource: null, manualEdits: true });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    try {
      render(<App />);
      await user.upload(screen.getByLabelText('Proje dosyası seç'), new File([text], 'manuel.rhinestone', { type: 'application/json' }));
      await waitFor(() =>
        expect(screen.getByRole('img', { name: new RegExp(`Klasik Kalp şekli içinde ${trimmed.totalStones} adet`, 'i') })).toBeInTheDocument(),
      );
      const grid = screen.getByRole('button', { name: /^Düzenli Izgara/i });
      await user.click(grid);
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(grid).toHaveAttribute('aria-pressed', 'false');
      await user.click(grid);
      expect(confirm).toHaveBeenCalledTimes(2);
      expect(grid).toHaveAttribute('aria-pressed', 'true');
    } finally {
      confirm.mockRestore();
    }
  }, 15000);

  it('manuel taş dağılım oranlarını günceller, %100e tamamlar, taş çıkarınca kalanlarla hesaplar ve görünüm değişiminde yerleşimi sıfırlamaz', async () => {
    const user = userEvent.setup();
    render(<App />);
    await startStudio();

    await waitFor(() => {
      expect(screen.getByTestId('ratio-total-badge')).toHaveTextContent('Toplam: %100');
      expect(screen.getByRole('img', { name: /Klasik Kalp şekli içinde [1-9]/i })).toBeInTheDocument();
    });

    const previewImgBefore = screen.getByRole('img', { name: /Klasik Kalp şekli içinde [1-9]/i });
    const ariaBefore = previewImgBefore.getAttribute('aria-label');

    // Görünüm modu değiştirmek yerleşimi yeniden hesaplamaz
    await user.click(screen.getByRole('button', { name: 'Lazer kesim' }));
    expect(document.querySelector('canvas[data-display-mode="holes"]')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Klasik Kalp şekli içinde/i }).getAttribute('aria-label')).toBe(ariaBefore);

    await user.click(screen.getByRole('button', { name: 'Gerçekçi taş' }));
    expect(document.querySelector('canvas[data-display-mode="realistic"]')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Klasik Kalp şekli içinde/i }).getAttribute('aria-label')).toBe(ariaBefore);

    // Sayısal oran değiştirildiğinde toplam güncellenir ve %100'e orantılı tamamla çalışır
    const ss6Number = screen.getByLabelText('SS6 oranı sayısal (%)');
    fireEvent.change(ss6Number, { target: { value: '80' } });
    expect(screen.getByTestId('ratio-total-badge')).toHaveTextContent('Toplam: %130');

    await user.click(screen.getByRole('button', { name: /%100'e orantılı tamamla/i }));
    await waitFor(() => {
      expect(screen.getByTestId('ratio-total-badge')).toHaveTextContent('Toplam: %100');
    });

    // Taş boyu kaldırıldığında oran kontrolünden çıkar ve kalanlarla %100'e uyarlanır
    await user.click(screen.getByRole('checkbox', { name: /SS16/i }));
    await waitFor(() => {
      expect(screen.queryByLabelText('SS16 oranı sayısal (%)')).not.toBeInTheDocument();
      expect(screen.getByTestId('ratio-total-badge')).toHaveTextContent('Toplam: %100');
    });
  }, 15000);

  it('Yerleşim Kalitesi, Oran Hassasiyeti, Yerleşim Analizi ve Doluluğu Optimize Et akışını çalıştırır', async () => {
    const user = userEvent.setup();
    localStorage.removeItem('rhinestone-placement-preferences-v1');
    render(<App />);
    await startStudio();

    // Yerleşim Kalitesi varsayılan olarak Sık seçili olmalı ve tüm seçenekler bulunmalı
    expect(screen.getByText('Yerleşim Kalitesi')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Sık' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Hızlı' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio', { name: 'Dengeli' })).toHaveLength(2);
    expect(screen.getByRole('radio', { name: 'Maksimum' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Ultra' })).toBeInTheDocument();
    expect(screen.getByText(/Hesaplama süresi tasarıma ve cihazın performansına göre değişebilir/i)).toBeInTheDocument();

    // Oran Hassasiyeti seçenekleri
    expect(screen.getByText('Oran Hassasiyeti')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Kesin oran' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Doluluk öncelikli' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Serbest boşluk doldurma' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Yerleşim Analizi')).toBeInTheDocument();
      expect(screen.getByText('Alan doluluğu')).toBeInTheDocument();
      expect(screen.getByText('Boş alan yüzdesi')).toBeInTheDocument();
      expect(screen.getByText('Minimum taş aralığı')).toBeInTheDocument();
      expect(screen.getByText('Tamamlanan varyasyon')).toBeInTheDocument();
    });

    // %0 yapılan taş kullanılmamalı
    fireEvent.change(screen.getByLabelText('SS16 oranı sayısal (%)'), { target: { value: '0' } });
    await waitFor(() => {
      expect(screen.getByText(/%0 yapılan taşlar yerleşimde kullanılmaz/i)).toBeInTheDocument();
    });

    // Doluluğu Optimize Et butonu çalıştırılır ve karşılaştırma / geri alma gösterilir
    const optimizeBtn = screen.getByRole('button', { name: 'Doluluğu Optimize Et' });
    await waitFor(() => expect(optimizeBtn).toHaveAttribute('aria-disabled', 'false'));
    await user.click(optimizeBtn);

    await waitFor(() => {
      expect(screen.getByText('Yerleşim Karşılaştırması')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Önceki Yerleşim' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Optimize Edilmiş Yerleşim' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Geri Al' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Optimize Edilmiş Sonucu Kullan' })).toBeInTheDocument();
    }, { timeout: 18000 });

    await user.click(screen.getByRole('button', { name: 'Geri Al' }));
    expect(screen.queryByText('Yerleşim Karşılaştırması')).not.toBeInTheDocument();
  }, 40000);
});






it('uygulama açıldığında doğrudan çalışma alanına girer, dosya yükler ve konturu bağımsız değiştirir',async()=>{
  render(<App/>);
  expect(screen.getByText('Taş Boyları')).toBeInTheDocument();
  expect(screen.queryByText('Yerleşimi oluştur')).toBeNull();
  const text='<svg xmlns="http://www.w3.org/2000/svg" width="50mm" height="50mm" viewBox="0 0 50 50"><rect width="50" height="50"/></svg>';
  await userEvent.upload(screen.getByLabelText('SVG veya DXF dosyası seç'),new File([text],'test.svg',{type:'image/svg+xml'}));
  await screen.findByRole('img',{name:/test şekli içinde [1-9]/});
  fireEvent.click(screen.getByRole('button',{name:/^Düzenli Izgara/}));
  fireEvent.click(screen.getByLabelText('Kontura da taş diz'));
  fireEvent.change(screen.getByLabelText('Kontur taşı'),{target:{value:'ss10'}});
  expect(screen.getByLabelText('Kontur taşı')).toHaveValue('ss10');
  fireEvent.change(screen.getByLabelText('Kontur taşı'),{target:{value:'ss6'}});
  expect(screen.getByLabelText('Kontur taşı')).toHaveValue('ss6');
  fireEvent.click(screen.getByRole('button',{name:/^Serbest Karışım/}));
  expect(screen.getByLabelText('Kontur taşı')).toHaveValue('ss6');
  await waitFor(()=>expect(screen.getByText('Projeyi kaydet')).toBeEnabled());
},15000);

it('parametre değişikliklerini geri alır ve yineler', async () => {
  const user = userEvent.setup();
  render(<App />);
  await waitFor(() => expect(screen.getByText('Projeyi kaydet')).toBeEnabled(), { timeout: 8000 });

  const undoBtn = screen.getByRole('button', { name: 'Ayarları geri al' });
  const redoBtn = screen.getByRole('button', { name: 'Ayarları yinele' });
  expect(undoBtn).toBeDisabled();

  await user.click(screen.getByRole('button', { name: /^Düzenli Izgara/ }));
  expect(undoBtn).toBeEnabled();

  await user.click(undoBtn);
  expect(redoBtn).toBeEnabled();
  expect(screen.getByRole('button', { name: /^Serbest Karışım/ })).toHaveAttribute('aria-pressed', 'true');

  await user.click(redoBtn);
  expect(screen.getByRole('button', { name: /^Düzenli Izgara/ })).toHaveAttribute('aria-pressed', 'true');
}, 15000);

it('otomatik kayıtlı çalışmayı açılışta kurtarır', async () => {
  const user = userEvent.setup();
  const shape = SHAPE_PRESETS.find((item) => item.id === 'heart')!;
  const settings: PlacementSettings = { shapeId: 'heart', selectedSizeIds: ['ss10'], lineSizeId: 'ss10', layoutMode: 'free-mix', gap: 0.4, edgeGap: 0.8, gapBasis: 'stone', step: 1.5, seed: 1, density: 45 };
  const result = calculatePlacement(shape, STONE_SIZE_CATALOG.filter((item) => item.id === 'ss10'), settings);
  localStorage.setItem(
    'rhinestone-autosave-v1',
    JSON.stringify({
      savedAt: '2026-12-30T12:00:00.000Z',
      project: serializeProject({ shape, settings, catalog: STONE_SIZE_CATALOG, result, rawDxfSource: null }),
    }),
  );

  render(<App />);
  const restoreBtn = await screen.findByRole('button', { name: 'Çalışmayı Kurtar' });
  await user.click(restoreBtn);

  await waitFor(() => expect(screen.getByLabelText(/Taş sıklığı/i)).toHaveValue('45'));
  expect(screen.queryByRole('button', { name: 'Çalışmayı Kurtar' })).toBeNull();
}, 15000);
