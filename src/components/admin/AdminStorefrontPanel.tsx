import { Loader2, Save, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { productMediaToUri, uploadProductMediaFile } from '../../lib/productMedia';
import type { StoreSettingsRecord } from '../../types/store';
import { StorefrontHeroMedia } from '../ProductVisual';

interface AdminStorefrontPanelProps {
  storeSettings: StoreSettingsRecord;
  userId: string;
  onSaveStoreSettings: (patch: Partial<StoreSettingsRecord>) => Promise<void>;
  onToast: (msg: string) => void;
}

export function AdminStorefrontPanel({
  storeSettings,
  userId,
  onSaveStoreSettings,
  onToast,
}: AdminStorefrontPanelProps) {
  const [announcementEnabled, setAnnouncementEnabled] = useState(
    storeSettings.announcementEnabled,
  );
  const [announcementText, setAnnouncementText] = useState(storeSettings.announcementText);
  const [storeBrandName, setStoreBrandName] = useState(storeSettings.storeBrandName || '');
  const [heroEyebrow, setHeroEyebrow] = useState(storeSettings.heroEyebrow || '');
  const [heroTitle, setHeroTitle] = useState(storeSettings.heroTitle || '');
  const [heroSubtitle, setHeroSubtitle] = useState(storeSettings.heroSubtitle || '');
  const [heroCtaText, setHeroCtaText] = useState(storeSettings.heroCtaText || '');
  const [heroImage, setHeroImage] = useState(storeSettings.heroImage || '');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setAnnouncementEnabled(storeSettings.announcementEnabled);
    setAnnouncementText(storeSettings.announcementText);
    setStoreBrandName(storeSettings.storeBrandName || '');
    setHeroEyebrow(storeSettings.heroEyebrow || '');
    setHeroTitle(storeSettings.heroTitle || '');
    setHeroSubtitle(storeSettings.heroSubtitle || '');
    setHeroCtaText(storeSettings.heroCtaText || '');
    setHeroImage(storeSettings.heroImage || '');
  }, [storeSettings]);

  const handleUploadHero = async (file: File) => {
    if (!userId) return;
    setUploading(true);
    setUploadPct(0);
    try {
      const saved = await uploadProductMediaFile(
        'storefront_hero',
        userId,
        file,
        0,
        (pct) => setUploadPct(pct),
      );
      setHeroImage(productMediaToUri(saved));
      onToast('Đã tải ảnh/video trang chủ thành công. Bấm Lưu giao diện để áp dụng.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể tải tệp lên.');
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleUploadHero(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveStoreSettings({
        announcementEnabled,
        announcementText: announcementText.trim(),
        storeBrandName: storeBrandName.trim(),
        heroEyebrow: heroEyebrow.trim(),
        heroTitle: heroTitle.trim(),
        heroSubtitle: heroSubtitle.trim(),
        heroCtaText: heroCtaText.trim(),
        heroImage: heroImage.trim(),
      });
      onToast('Đã lưu và cập nhật giao diện cửa hàng.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể lưu tùy biến giao diện.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="bg-white border border-[#DCDCD6] p-4 sm:p-8 space-y-6"
    >
      <div className="border-b border-[#E5E5DF] pb-4">
        <h2 className="font-display text-2xl font-semibold text-[#141413]">
          Tùy biến giao diện &amp; Nội dung trang chủ
        </h2>
        <p className="text-xs text-[#5A5A54] mt-1">
          Chỉnh sửa banner thông báo, tiêu đề, mô tả, nút kêu gọi hành động và ảnh/video bìa trang
          chủ theo thời gian thực.
        </p>
      </div>

      {/* Announcement Banner */}
      <div className="space-y-3 border-b border-[#E5E5DF] pb-6">
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#141413] cursor-pointer">
          <input
            type="checkbox"
            checked={announcementEnabled}
            onChange={(e) => setAnnouncementEnabled(e.target.checked)}
            className="accent-[#1B43D6]"
          />
          <span>Bật thanh thông báo trên cùng trang chủ</span>
        </label>
        <input
          value={announcementText}
          onChange={(e) => setAnnouncementText(e.target.value)}
          placeholder="VD: Miễn phí vận chuyển toàn quốc cho đơn hàng từ 3.000.000đ"
          className="w-full h-10 px-3 border border-[#DCDCD6] text-xs"
        />
      </div>

      {/* Brand & Hero Copy */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#141413]">Tên thương hiệu hiển thị</label>
          <input
            value={storeBrandName}
            onChange={(e) => setStoreBrandName(e.target.value)}
            placeholder="Mặc định: HIÊN STUDIO"
            className="w-full h-10 px-3 border border-[#DCDCD6] text-xs"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-[#141413]">Dòng phụ nhỏ phía trên tiêu đề</label>
          <input
            value={heroEyebrow}
            onChange={(e) => setHeroEyebrow(e.target.value)}
            placeholder="Mặc định: Sài Gòn & Gia Lâm"
            className="w-full h-10 px-3 border border-[#DCDCD6] text-xs"
          />
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-[#141413]">Tiêu đề lớn trang chủ</label>
        <input
          value={heroTitle}
          onChange={(e) => setHeroTitle(e.target.value)}
          placeholder="Mặc định: Ánh sáng, đất nung và cấu trúc tĩnh lặng."
          className="w-full h-10 px-3 border border-[#DCDCD6] text-sm"
        />
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-[#141413]">Mô tả dưới tiêu đề</label>
        <textarea
          rows={3}
          value={heroSubtitle}
          onChange={(e) => setHeroSubtitle(e.target.value)}
          placeholder="Mặc định: Đèn kiến trúc, gốm sa thạch nung khử và nội thất gỗ mộng rời chế tác thủ công tại xưởng."
          className="w-full p-3 border border-[#DCDCD6] text-xs leading-relaxed"
        />
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-[#141413]">Chữ trên nút hành động chính</label>
        <input
          value={heroCtaText}
          onChange={(e) => setHeroCtaText(e.target.value)}
          placeholder="Mặc định: Khám phá bộ sưu tập"
          className="w-full h-10 px-3 border border-[#DCDCD6] text-xs max-w-md"
        />
      </div>

      {/* Hero Visual Drag & Drop or URL */}
      <div className="space-y-2.5">
        <label className="text-xs font-medium text-[#141413]">
          Ảnh / Video bìa trang chủ (kéo thả không giới hạn dung lượng hoặc dán URL)
        </label>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleUploadHero(file);
            e.target.value = '';
          }}
        />
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed p-5 text-center transition-colors ${
            dragging
              ? 'border-[#1B43D6] bg-[#1B43D6]/5'
              : 'border-[#C6C6BE] bg-[#F4F4F1] hover:border-[#141413]'
          }`}
        >
          <p className="text-xs text-[#4A4A44] mb-2">
            Kéo thả ảnh hoặc video bìa vào đây, hoặc bấm chọn từ thiết bị
          </p>
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="h-9 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
          >
            {uploading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Đang tải {uploadPct}%...</span>
              </>
            ) : (
              <>
                <Upload className="w-3.5 h-3.5" />
                <span>Chọn ảnh / video bìa</span>
              </>
            )}
          </button>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={heroImage}
            onChange={(e) => setHeroImage(e.target.value)}
            placeholder="https://..., /src/assets/..., hoặc video trực tiếp"
            className="flex-1 min-w-0 h-10 px-3 border border-[#DCDCD6] text-xs"
          />
          {heroImage && (
            <button
              type="button"
              onClick={() => setHeroImage('')}
              className="h-10 px-3 border border-[#DCDCD6] text-xs hover:border-[#141413] cursor-pointer whitespace-nowrap shrink-0"
            >
              Đặt lại mặc định
            </button>
          )}
        </div>
        {heroImage && (
          <div className="border border-[#DCDCD6] bg-[#EAEAE5] max-w-lg overflow-hidden">
            <StorefrontHeroMedia
              src={heroImage}
              fallbackSrc="/src/assets/images/hero_atelier_lamp_1796780157551.jpg"
              alt="Xem trước ảnh/video bìa trang chủ"
              className="w-full aspect-[16/9] object-cover"
            />
          </div>
        )}
      </div>

      <div className="flex justify-end pt-4 border-t border-[#E5E5DF]">
        <button
          type="submit"
          disabled={saving || uploading}
          className="w-full sm:w-auto h-10 px-5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          <span>{saving ? 'Đang lưu...' : 'Lưu giao diện cửa hàng'}</span>
        </button>
      </div>
    </form>
  );
}
