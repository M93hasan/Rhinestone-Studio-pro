import { startStudio } from '../test/startStudio';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { AdminPanelDialog } from './AdminPanelDialog';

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

  it('Cloudflare modunda yönetici girişi, listeleme, yeni kullanıcı/lisans oluşturma ve hata mesajlarını çalıştırır', async () => {
    const user = userEvent.setup();
    const licenses: Array<Record<string, unknown>> = [
      {
        id: 'lic-1',
        userId: 'usr-1',
        fullName: 'Mevcut Kullanıcı',
        email: 'mevcut@ornek.com',
        company: 'Serula',
        userStatus: 'active',
        licenseKey: 'RSP-MEVC-0001-TEST',
        licenseType: 'quota',
        status: 'active',
        effectiveState: 'active',
        canDownload: true,
        downloadLimit: 5,
        downloadsUsed: 1,
        remainingDownloads: 4,
        startsAt: '2026-12-01T00:00:00.000Z',
        expiresAt: null,
        remainingDays: null,
        notes: '',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ];

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const method = init?.method ?? 'GET';
      if (url === '/api/admin/me') {
        return new Response(JSON.stringify({ error: 'Oturum yok' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
      }
      if (url === '/api/admin/login' && method === 'POST') {
        return new Response(JSON.stringify({ ok: true, account: 'admin@serula.site' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url === '/api/admin/overview' && method === 'GET') {
        return new Response(JSON.stringify({ licenses }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url === '/api/admin/users' && method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}')) as { fullName: string; email: string; company?: string };
        if (body.email === 'hata@ornek.com') {
          return new Response('Bad Gateway', { status: 502, headers: { 'Content-Type': 'text/plain' } });
        }
        const created = {
          id: 'lic-2',
          userId: 'usr-2',
          fullName: body.fullName,
          email: body.email,
          company: body.company ?? '',
          userStatus: 'active',
          licenseKey: 'RSP-YENI-0002-CF99',
          licenseType: 'quota',
          status: 'active',
          effectiveState: 'active',
          canDownload: true,
          downloadLimit: 5,
          downloadsUsed: 0,
          remainingDownloads: 5,
          startsAt: '2026-12-30T00:00:00.000Z',
          expiresAt: null,
          remainingDays: null,
          notes: '',
          createdAt: '2026-12-30T00:00:00.000Z',
          updatedAt: '2026-12-30T00:00:00.000Z',
        };
        licenses.unshift(created);
        return new Response(JSON.stringify({ license: created }), { status: 201, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ error: 'Bulunamadı' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
    });

    try {
      render(
        <AdminPanelDialog
          open={true}
          onClose={() => {}}
          backendMode="cloudflare"
          onChangeBackendMode={() => {}}
          activeLicenseKey={null}
          onUseLicenseKey={async () => {}}
          onRefreshActiveLicense={async () => {}}
        />,
      );

      await user.type(screen.getByLabelText('Yönetici Hesabı'), 'admin@serula.site');
      await user.type(screen.getByLabelText('Yönetici Şifresi'), 'super-secret-1234');
      await user.click(screen.getByRole('button', { name: 'Giriş Yap' }));

      await waitFor(() => {
        expect(screen.getByText('Mevcut Kullanıcı')).toBeInTheDocument();
      });

      // Cloudflare modunda form görünür olmalı
      expect(screen.getByLabelText('Ad Soyad')).toBeInTheDocument();

      // Hatalı non-JSON sunucu yanıtında açıklayıcı hata mesajı gösterilmeli
      await user.type(screen.getByLabelText('Ad Soyad'), 'Hata Testi');
      await user.type(screen.getByLabelText('E-posta'), 'hata@ornek.com');
      await user.click(screen.getByRole('button', { name: 'Kullanıcı Ekle' }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(/HTTP 502/i);
      });

      // Başarılı kullanıcı oluşturma
      await user.clear(screen.getByLabelText('Ad Soyad'));
      await user.clear(screen.getByLabelText('E-posta'));
      await user.type(screen.getByLabelText('Ad Soyad'), 'Ayşe Kaya');
      await user.type(screen.getByLabelText('E-posta'), 'ayse@ornek.com');
      await user.click(screen.getByRole('button', { name: 'Kullanıcı Ekle' }));

      await waitFor(() => {
        expect(screen.getByText('Ayşe Kaya')).toBeInTheDocument();
        expect(screen.getAllByText(/RSP-YENI-0002-CF99/).length).toBeGreaterThan(0);
      });
    } finally {
      fetchMock.mockRestore();
    }
  });
});


