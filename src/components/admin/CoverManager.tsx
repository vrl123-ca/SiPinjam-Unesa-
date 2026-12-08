import React, { useState } from 'react';
import { ImagePlus, RotateCcw, Save, Sparkles } from 'lucide-react';
import type { AppSettings } from '../../types';
import { apiRequest } from '../../utils/api';
import { fileToDataUrl } from '../../utils/format';

interface CoverManagerProps {
  settings: AppSettings;
  onSettingsUpdated: (settings: AppSettings) => void;
}

export const CoverManager: React.FC<CoverManagerProps> = ({
  settings,
  onSettingsUpdated,
}) => {
  const [previewUrl, setPreviewUrl] = useState('');
  const [caption, setCaption] = useState(settings.coverCaption);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setMsg({ type: 'err', text: 'Ukuran gambar cover maksimal 6 MB.' });
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      setPreviewUrl(dataUrl);
      setMsg(null);
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal membaca gambar.' });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await apiRequest<{ message: string; settings: AppSettings }>(
        '/api/admin/settings/cover',
        {
          method: 'PUT',
          body: JSON.stringify({
            coverImageDataUrl: previewUrl || undefined,
            coverCaption: caption,
          }),
        }
      );
      onSettingsUpdated(res.settings);
      setPreviewUrl('');
      setMsg({ type: 'ok', text: res.message });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan cover.' });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await apiRequest<{ message: string; settings: AppSettings }>(
        '/api/admin/settings/cover',
        {
          method: 'PUT',
          body: JSON.stringify({
            resetToDefault: true,
            coverCaption: 'Kampus Unesa Magetan • Layanan Peminjaman Terpadu',
          }),
        }
      );
      onSettingsUpdated(res.settings);
      setCaption(res.settings.coverCaption);
      setPreviewUrl('');
      setMsg({ type: 'ok', text: res.message });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal mereset cover.' });
    } finally {
      setSaving(false);
    }
  };

  const activePreview = previewUrl || settings.coverImageUrl || '/assets/default-cover.svg';

  return (
    <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div>
        <h3 className="text-base font-extrabold text-[#0B1F3A] sm:text-lg">
          Pengaturan Cover Aplikasi SiPinjam Unesa
        </h3>
        <p className="mt-1 text-sm text-slate-600">
          Unggah gambar banner cover kampus atau logo baru agar langsung tampil di halaman utama
          Peminjam, atau kembalikan ke cover default Logo Unesa.
        </p>
      </div>

      {/* Live Banner Preview */}
      <div>
        <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
          Pratinjau Tampilan Cover Aplikasi
        </div>
        <div className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/40 bg-[#0B1F3A] p-6 text-white shadow-md">
          <img
            src={activePreview}
            alt="Pratinjau Cover SiPinjam Unesa"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#07162B]/90 via-[#0B1F3A]/80 to-[#0B1F3A]/55" />
          <div className="relative z-10 flex items-center gap-4">
            <img
              src="/assets/logo-unesa.svg"
              alt="Logo Unesa"
              className="h-14 w-14 rounded-xl border border-[#D4AF37]/60 bg-white/10 p-1.5"
            />
            <div>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#D4AF37]/50 bg-[#0B1F3A]/70 px-2.5 py-0.5 text-[11px] font-semibold text-[#F3D36B]">
                <Sparkles className="h-3 w-3" /> {caption}
              </span>
              <h4 className="mt-1 text-xl font-extrabold">
                SiPinjam <span className="text-[#EAB308]">Unesa</span>
              </h4>
            </div>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Unggah Gambar Cover Baru (JPG / PNG / WebP / SVG)
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center transition hover:border-[#0B1F3A] hover:bg-slate-100">
              <ImagePlus className="h-6 w-6 text-[#0B1F3A]" />
              <span className="mt-1.5 text-xs font-semibold text-slate-700">
                {previewUrl ? 'Gambar baru siap disimpan (klik untuk ganti)' : 'Pilih file gambar cover baru'}
              </span>
              <span className="mt-0.5 text-[11px] text-slate-500">
                Rekomendasi rasio landscape (mis. 1200×420 px)
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/svg+xml"
                onChange={handleFilePick}
                className="hidden"
              />
            </label>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Teks Keterangan Cover (Badge Atas)
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
              Status Cover Saat Ini:{' '}
              <strong className="text-[#0B1F3A]">
                {settings.coverIsCustom ? 'Cover Kustom Admin' : 'Cover Default Logo Unesa'}
              </strong>
            </div>
          </div>
        </div>

        {msg && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-medium ${
              msg.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {msg.text}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <button
            type="button"
            disabled={saving}
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset ke Default Logo Unesa</span>
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#153864] disabled:opacity-50"
          >
            <Save className="h-4 w-4 text-[#EAB308]" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Cover Aplikasi'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
