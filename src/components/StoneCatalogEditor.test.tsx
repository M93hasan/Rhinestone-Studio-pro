import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StoneCatalogEditor } from './StoneCatalogEditor';
import { loadStoneCatalog, saveStoneCatalog } from '../services/stoneCatalog';

afterEach(() => { cleanup(); localStorage.clear(); });

describe('Taş ölçüleri', () => {
  it('seçilen taşın tek çapını kaydeder', async () => {
    const user = userEvent.setup(), onSave = vi.fn(), catalog = loadStoneCatalog();
    render(<StoneCatalogEditor form="round" catalog={catalog} onSave={onSave} />);
    await user.click(screen.getByText('Yuvarlak taş düzenle / ekle'));
    await user.selectOptions(screen.getByLabelText('Düzenlenecek taş boyu'), 'ss20');
    const stone = screen.getByLabelText('Gerçek taş çapı (mm)');
    expect(screen.getByLabelText('Delik çapı (mm)')).toHaveValue(null);
    await user.clear(stone); await user.type(stone, '5.2');
    await user.click(screen.getByRole('button', { name: 'Ölçüleri kaydet' }));
    expect(stone).toHaveValue(5.2);
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ id: 'ss20', stoneDiameter: 5.2, holeDiameter: 5.2 }));
  });

  it('kullanıcıya özel boy ekler ve kaydedilmiş kataloğu geri yükler', async () => {
    const user = userEvent.setup(), onSave = vi.fn(), catalog = loadStoneCatalog();
    render(<StoneCatalogEditor form="round" catalog={catalog} onSave={onSave} />);
    await user.click(screen.getByText('Yuvarlak taş düzenle / ekle'));
    await user.type(screen.getByLabelText('Taş adı'), 'Özel 3.2');

    await user.type(screen.getByLabelText('Gerçek taş çapı (mm)'), '3.2');
    await user.type(screen.getByLabelText('Delik çapı (mm)'), '3.4');

    await user.click(screen.getByRole('button', { name: 'Kataloğa ekle' }));
    const added = onSave.mock.calls[0][0];
    expect(added).toMatchObject({ ssCode: 'Özel 3.2', stoneDiameter: 3.2, holeDiameter: 3.4 });
    expect(saveStoneCatalog([...catalog, added])).toBe(true);
    expect(loadStoneCatalog()).toContainEqual(added);
  });

  it('renk seçimini kaydeder ve işlem iptal edilirse girilenleri korur', async () => {
    const user = userEvent.setup(), onSave = vi.fn().mockReturnValue(false);
    render(<StoneCatalogEditor form="round" catalog={loadStoneCatalog()} onSave={onSave} />);
    await user.click(screen.getByText('Yuvarlak taş düzenle / ekle'));
    await user.type(screen.getByLabelText('Taş adı'), 'Kırmızı');
    await user.type(screen.getByLabelText('Gerçek taş çapı (mm)'), '3.2');
    await user.type(screen.getByLabelText('Delik çapı (mm)'), '3.4');

    fireEvent.change(screen.getByLabelText('Taş rengi'), { target: { value: '#ff0000' } });
    await user.click(screen.getByRole('button', { name: 'Kataloğa ekle' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ ssCode: 'Kırmızı', colorHex: '#ff0000', stoneDiameter: 3.2 }));
    expect(screen.getByLabelText('Taş adı')).toHaveValue('Kırmızı');
  });

  it('bozuk kayıtla güvenli varsayılan kataloğu kullanır', () => {
    localStorage.setItem('rhinestone-stone-catalog-v1', '[{"id":"bad","stoneDiameter":-1}]');
    expect(loadStoneCatalog().map((item) => item.id)).toContain('ss10');
  });
});
