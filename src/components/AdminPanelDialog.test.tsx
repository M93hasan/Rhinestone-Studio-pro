import { startStudio } from '../test/startStudio';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

describe('Yönetim Paneli ve 5 İndirme Hakkı Akışı', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('yeni kullanıcıyı 5 indirme hakkıyla başlatır, 5 indirme sonrası engeller ve admin süresiz/süreli yapabilir', async () => {
    const user = userEvent.setup();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-svg');
    URL.revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      render(<App />);
      await startStudio();

      const licenseBtn = await screen.findByRole('button', { name: /Hak: 5\/5/i });
      expect(licenseBtn).toBeInTheDocument();

      const exportBtn = screen.getByRole('button', { name: 'DXF İndir' });
      await waitFor(() => expect(exportBtn).toHaveAttribute('aria-disabled', 'false'), { timeout: 8000 });

      // 5 indirme hakkını tüket
      for (let i = 0; i < 5; i++) {
        await user.click(exportBtn);
      }

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Hak Doldu \(0\/5\)/i })).toBeInTheDocument();
      });

      // 6. indirme engellenmeli
      await user.click(exportBtn);
      await waitFor(() => {
        expect(screen.getAllByText(/5 indirme hakkınız doldu/i).length).toBeGreaterThan(0);
      });

      // Ana ekranda normal kullanıcılar için Yönetim butonu görünmemeli
      expect(screen.queryByRole('button', { name: 'Yönetim' })).not.toBeInTheDocument();

      // Lisans penceresini kapatıp gizli /admin panelini (Ctrl+Shift+A) aç
      const closeLic = screen.getByRole('button', { name: 'Lisans penceresini kapat' });
      await user.click(closeLic);

      await user.keyboard('{Control>}{Shift>}a{/Shift}{/Control}');

      // Önce Admin Girişi görünmeli; giriş yapılmadan kullanıcı listesi/formu açılmamalı
      expect(screen.getByRole('heading', { name: 'Admin Girişi' })).toBeInTheDocument();
      expect(screen.queryByLabelText('Ad Soyad')).not.toBeInTheDocument();

      await user.type(screen.getByLabelText('Yönetici Hesabı'), 'admin@example.test');
      await user.type(screen.getByLabelText('Yönetici Şifresi'), 'gizli-admin-123');
      await user.click(screen.getByRole('button', { name: 'Giriş Yap' }));

      await waitFor(() => {
        expect(
          screen.getByRole('heading', { name: /Yönetim Paneli — Kullanıcılar, 5 İndirme Hakkı/i }),
        ).toBeInTheDocument();
      });

      // Yeni kullanıcı ekle (varsayılan 5 hak)
      await user.type(screen.getByLabelText('Ad Soyad'), 'Caner Öztürk');
      await user.type(screen.getByLabelText('E-posta'), 'caner@ornek.com');
      await user.click(screen.getByRole('button', { name: 'Kullanıcı Ekle' }));

      await waitFor(() => {
        expect(screen.getByText('Caner Öztürk')).toBeInTheDocument();
      });

      // Deneme Kullanıcısını Süresiz Yap
      const search = screen.getByLabelText('Kullanıcı veya lisans anahtarı ara');
      await user.type(search, 'Deneme Kullanıcısı');
      await user.click(screen.getByRole('button', { name: 'Süresiz Yap' }));

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Süresiz Lisans/i })).toBeInTheDocument();
      });

      // Çıkış Yap deyince yeniden Admin Girişi ekranına dönmeli
      await user.click(screen.getByRole('button', { name: 'Çıkış Yap' }));
      expect(screen.getByRole('heading', { name: 'Admin Girişi' })).toBeInTheDocument();
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      clickSpy.mockRestore();
    }
  }, 30000);
});


