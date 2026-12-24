import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Eye,
  Film,
  GripVertical,
  ImagePlus,
  Layers,
  Link2,
  Loader2,
  Palette,
  Plus,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react';
import { formatVnd } from '../../lib/format';
import {
  addProductMediaUrl,
  deleteProductMediaItem,
  detectMediaKind,
  formatFileSize,
  getEmbedVideoInfo,
  isDirectVideoUrl,
  listProductMedia,
  parseHienMediaUri,
  productMediaToUri,
  resolveProductMediaUrl,
  updateProductMediaItem,
  uploadProductMediaFile,
} from '../../lib/productMedia';
import type {
  Product,
  ProductMediaItem,
  ProductSpec,
  ProductVariant,
} from '../../types/store';

interface AdminProductEditorModalProps {
  open: boolean;
  isNew: boolean;
  product: Product | null;
  categorySuggestions: string[];
  materialSuggestions: string[];
  userId: string;
  onClose: () => void;
  onSave: (product: Product, isNew: boolean) => Promise<void>;
  onToast: (msg: string) => void;
}

interface UploadTask {
  tempId: string;
  name: string;
  size: number;
  kind: 'image' | 'video';
  progress: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
}

type EditorTab = 'general' | 'media' | 'variants' | 'specs';

function MediaThumb({
  src,
  alt,
  className = 'w-full h-full object-cover',
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const hienRef = useMemo(() => parseHienMediaUri(src), [src]);
  const embed = useMemo(() => getEmbedVideoInfo(src), [src]);
  const [resolved, setResolved] = useState<string | null>(hienRef ? null : src || null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!src) {
      setResolved(null);
      return;
    }
    if (!hienRef) {
      setResolved(src);
      return;
    }
    let cancelled = false;
    setResolved(null);
    resolveProductMediaUrl(hienRef.productId, hienRef.mediaId, hienRef.mimeType)
      .then((url) => {
        if (!cancelled) setResolved(url);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [src, hienRef]);

  if (!src || failed) {
    return (
      <div className="w-full h-full bg-[#ECECE7] flex items-center justify-center text-[#8A8A82]">
        <ImagePlus className="w-5 h-5" />
      </div>
    );
  }

  if (embed) {
    return embed.thumbnailUrl ? (
      <div className="relative w-full h-full bg-black">
        <img src={embed.thumbnailUrl} alt={alt} className={className} />
        <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
          <Film className="w-5 h-5" />
        </span>
      </div>
    ) : (
      <div className="w-full h-full bg-[#141413] text-white flex flex-col items-center justify-center gap-1 text-[10px]">
        <Film className="w-5 h-5" />
        <span>{embed.provider.toUpperCase()}</span>
      </div>
    );
  }

  if (!resolved) {
    return (
      <div className="w-full h-full bg-[#ECECE7] flex items-center justify-center">
        <Loader2 className="w-4 h-4 animate-spin text-[#1B43D6]" />
      </div>
    );
  }

  if (isDirectVideoUrl(src)) {
    return (
      <div className="relative w-full h-full bg-black">
        <video
          src={resolved}
          muted
          playsInline
          preload="metadata"
          className={className}
        />
        <span className="absolute top-1.5 right-1.5 bg-black/75 text-white px-1.5 py-0.5 text-[10px] inline-flex items-center gap-1">
          <Film className="w-3 h-3" />
          Video
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function AdminProductEditorModal({
  open,
  isNew,
  product,
  categorySuggestions,
  materialSuggestions,
  userId,
  onClose,
  onSave,
  onToast,
}: AdminProductEditorModalProps) {
  const [activeTab, setActiveTab] = useState<EditorTab>('general');
  const [saving, setSaving] = useState(false);

  // Draft Product ID (created immediately for new product so media uploads work before Save)
  const [draftId, setDraftId] = useState('');

  // General fields
  const [fName, setFName] = useState('');
  const [fSku, setFSku] = useState('');
  const [fCategory, setFCategory] = useState('Đèn kiến trúc');
  const [fPrice, setFPrice] = useState('0');
  const [fComparePrice, setFComparePrice] = useState('');
  const [fEditionNote, setFEditionNote] = useState('');
  const [fFeaturedRank, setFFeaturedRank] = useState('99');
  const [fBlueprint, setFBlueprint] = useState<'' | 'ARCH-07' | 'ARCH-08'>('');
  const [fSubtitle, setFSubtitle] = useState('');
  const [fImage, setFImage] = useState('');
  const [fDimensions, setFDimensions] = useState('');
  const [fWeight, setFWeight] = useState('');
  const [fLeadTime, setFLeadTime] = useState('');
  const [fDescription, setFDescription] = useState('');
  const [fCraftStory, setFCraftStory] = useState('');
  const [fCareGuide, setFCareGuide] = useState('');
  const [fMaterials, setFMaterials] = useState<string[]>([]);
  const [fMaterialInput, setFMaterialInput] = useState('');
  const [fPublished, setFPublished] = useState(true);
  const [fActive, setFActive] = useState(true);

  // Variants & Specs
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [specs, setSpecs] = useState<ProductSpec[]>([]);

  // Media gallery state
  const [gallery, setGallery] = useState<ProductMediaItem[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [uploadQueue, setUploadQueue] = useState<UploadTask[]>([]);
  const [isDraggingZone, setIsDraggingZone] = useState(false);
  const [draggedMediaIdx, setDraggedMediaIdx] = useState<number | null>(null);
  const [mediaUrlInput, setMediaUrlInput] = useState('');
  const [mediaUrlKind, setMediaUrlKind] = useState<'auto' | 'image' | 'video'>('auto');
  const [addingUrl, setAddingUrl] = useState(false);
  const [variantUploadIdx, setVariantUploadIdx] = useState<number | null>(null);
  const [pickerVariantIdx, setPickerVariantIdx] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const variantFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveTab('general');
    setUploadQueue([]);
    setMediaUrlInput('');
    setPickerVariantIdx(null);

    if (isNew || !product) {
      const nextId = `prod_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`;
      setDraftId(nextId);
      setFName('');
      setFSku(`HS-${String(Date.now()).slice(-4)}`);
      setFCategory(categorySuggestions[0] || 'Đèn kiến trúc');
      setFPrice('2500000');
      setFComparePrice('');
      setFEditionNote('');
      setFFeaturedRank('99');
      setFBlueprint('');
      setFSubtitle('');
      setFImage('');
      setFDimensions('');
      setFWeight('');
      setFLeadTime('Giao trong 2–4 ngày');
      setFDescription('');
      setFCraftStory('');
      setFCareGuide('');
      setFMaterials([]);
      setFPublished(true);
      setFActive(true);
      setVariants([
        {
          id: `${nextId}_v1`,
          label: 'Phiên bản tiêu chuẩn',
          material: 'Hoàn thiện xưởng',
          swatchHex: '#141413',
          priceDelta: 0,
          stock: 10,
        },
      ]);
      setSpecs([{ label: 'Xuất xứ', value: 'HIÊN STUDIO' }]);
      setGallery([]);
      return;
    }

    setDraftId(product.id);
    setFName(product.name);
    setFSku(product.sku);
    setFCategory(product.category);
    setFPrice(String(product.price));
    setFComparePrice(product.compareAtPrice ? String(product.compareAtPrice) : '');
    setFEditionNote(product.editionNote || '');
    setFFeaturedRank(String(product.featuredRank ?? 99));
    setFBlueprint(product.blueprintCode || '');
    setFSubtitle(product.subtitle || '');
    setFImage(product.image || '');
    setFDimensions(product.dimensions || '');
    setFWeight(product.weight || '');
    setFLeadTime(product.leadTime || '');
    setFDescription(product.description || '');
    setFCraftStory(product.craftStory || '');
    setFCareGuide(product.careGuide || '');
    setFMaterials(Array.isArray(product.materials) ? [...product.materials] : []);
    setFPublished(product.isPublished !== false);
    setFActive(product.active !== false);
    setVariants(
      product.variants?.length
        ? product.variants.map((v) => ({ ...v }))
        : [
            {
              id: `${product.id}_v1`,
              label: 'Phiên bản tiêu chuẩn',
              material: 'Hoàn thiện xưởng',
              swatchHex: '#141413',
              priceDelta: 0,
              stock: 10,
            },
          ],
    );
    setSpecs(product.specs?.length ? product.specs.map((s) => ({ ...s })) : []);

    let cancelled = false;
    setGalleryLoading(true);
    listProductMedia(product.id)
      .then((items) => {
        if (!cancelled) setGallery(items);
      })
      .finally(() => {
        if (!cancelled) setGalleryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, isNew, product, categorySuggestions]);

  // All selectable images/videos for variants (gallery + existing base/variant urls)
  const selectableMedia = useMemo(() => {
    const list: { uri: string; label: string; kind: 'image' | 'video' }[] = [];
    const seen = new Set<string>();
    const push = (uri: string | undefined, label: string, kind: 'image' | 'video') => {
      if (!uri || seen.has(uri)) return;
      seen.add(uri);
      list.push({ uri, label, kind });
    };
    gallery.forEach((m) => push(productMediaToUri(m), m.caption || m.name, m.kind));
    if (fImage) push(fImage, 'Ảnh đại diện chính', isDirectVideoUrl(fImage) ? 'video' : 'image');
    variants.forEach((v) => {
      if (v.image) push(v.image, v.label, isDirectVideoUrl(v.image) ? 'video' : 'image');
    });
    return list;
  }, [gallery, fImage, variants]);

  const handleUploadFiles = useCallback(
    async (fileList: FileList | File[], assignToVariantIndex?: number) => {
      const files = Array.from(fileList);
      if (files.length === 0 || !draftId || !userId) return;

      const baseOrder = gallery.length;
      const newTasks: UploadTask[] = files.map((file, idx) => ({
        tempId: `up_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name || `media_${idx + 1}`,
        size: file.size,
        kind: detectMediaKind(file),
        progress: 0,
        status: 'uploading',
      }));
      setUploadQueue((prev) => [...newTasks, ...prev]);

      let firstUploadedUri: string | null = null;

      await Promise.all(
        files.map(async (file, idx) => {
          const task = newTasks[idx];
          try {
            const saved = await uploadProductMediaFile(
              draftId,
              userId,
              file,
              baseOrder + idx,
              (pct) => {
                setUploadQueue((prev) =>
                  prev.map((t) => (t.tempId === task.tempId ? { ...t, progress: pct } : t)),
                );
              },
            );
            const uri = productMediaToUri(saved);
            if (!firstUploadedUri) firstUploadedUri = uri;

            setGallery((prev) => [...prev, saved].sort((a, b) => a.sortOrder - b.sortOrder));
            setFImage((cur) => cur || uri);
            setUploadQueue((prev) =>
              prev.map((t) =>
                t.tempId === task.tempId ? { ...t, progress: 100, status: 'done' } : t,
              ),
            );
            if (assignToVariantIndex !== undefined) {
              setVariants((prev) =>
                prev.map((v, vi) => (vi === assignToVariantIndex ? { ...v, image: uri } : v)),
              );
            }
          } catch (err) {
            setUploadQueue((prev) =>
              prev.map((t) =>
                t.tempId === task.tempId
                  ? {
                      ...t,
                      status: 'error',
                      error: err instanceof Error ? err.message : 'Tải lên thất bại',
                    }
                  : t,
              ),
            );
            onToast(`Không thể tải "${file.name}": ${err instanceof Error ? err.message : 'Lỗi'}`);
          }
        }),
      );

      onToast(`Đã xử lý ${files.length} tệp hình ảnh/video.`);
      setTimeout(() => {
        setUploadQueue((prev) => prev.filter((t) => t.status !== 'done'));
      }, 3500);
    },
    [draftId, userId, gallery.length, onToast],
  );

  const handleZoneDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingZone(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleUploadFiles(e.dataTransfer.files);
    }
  };

  const handleAddMediaUrl = async () => {
    const trimmed = mediaUrlInput.trim();
    if (!trimmed || !draftId || !userId) return;
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/')) {
      onToast('Vui lòng nhập link bắt đầu bằng https://, http:// hoặc /');
      return;
    }
    setAddingUrl(true);
    try {
      const saved = await addProductMediaUrl(draftId, userId, trimmed, gallery.length, {
        kind: mediaUrlKind === 'auto' ? undefined : mediaUrlKind,
      });
      const uri = productMediaToUri(saved);
      setGallery((prev) => [...prev, saved]);
      setFImage((cur) => cur || uri);
      setMediaUrlInput('');
      onToast(`Đã thêm ${saved.kind === 'video' ? 'video' : 'hình ảnh'} vào thư viện.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể thêm đường dẫn media.');
    } finally {
      setAddingUrl(false);
    }
  };

  const handleReorderMedia = async (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= gallery.length) return;
    const next = [...gallery];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    const reindexed = next.map((item, idx) => ({ ...item, sortOrder: idx }));
    setGallery(reindexed);
    try {
      await Promise.all(
        reindexed.map((item) =>
          updateProductMediaItem(draftId, item.id, { sortOrder: item.sortOrder }),
        ),
      );
    } catch {
      // Keep UI order; toast only on hard failure
    }
  };

  const handleDeleteMedia = async (item: ProductMediaItem) => {
    try {
      await deleteProductMediaItem(draftId, item.id);
      const removedUri = productMediaToUri(item);
      const remaining = gallery.filter((m) => m.id !== item.id);
      setGallery(remaining);
      if (fImage === removedUri) {
        setFImage(remaining[0] ? productMediaToUri(remaining[0]) : '');
      }
      onToast('Đã xóa tệp khỏi thư viện.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể xóa tệp.');
    }
  };

  const handleAddMaterial = (raw?: string) => {
    const val = (raw ?? fMaterialInput).trim();
    if (!val) return;
    if (!fMaterials.includes(val)) {
      setFMaterials((prev) => [...prev, val]);
    }
    if (!raw) setFMaterialInput('');
  };

  const handleAddVariant = () => {
    const id = `${draftId}_v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    setVariants((prev) => [
      ...prev,
      {
        id,
        label: `Biến thể ${prev.length + 1}`,
        material: fMaterials[0] || 'Hoàn thiện xưởng',
        swatchHex: '#141413',
        priceDelta: 0,
        stock: 10,
      },
    ]);
  };

  const handleDuplicateVariant = (idx: number) => {
    const src = variants[idx];
    if (!src) return;
    const id = `${draftId}_v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const clone: ProductVariant = { ...src, id, label: `${src.label} (bản sao)` };
    setVariants((prev) => [...prev.slice(0, idx + 1), clone, ...prev.slice(idx + 1)]);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = fName.trim();
    const cleanSku = fSku.trim();
    const cleanCategory = fCategory.trim() || 'Danh mục chung';
    const parsedPrice = Number(fPrice);
    const parsedCompare = fComparePrice.trim() ? Number(fComparePrice) : undefined;
    const parsedRank = Number(fFeaturedRank);

    if (!cleanName) {
      setActiveTab('general');
      onToast('Vui lòng nhập tên sản phẩm.');
      return;
    }
    if (!cleanSku) {
      setActiveTab('general');
      onToast('Vui lòng nhập mã SKU.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setActiveTab('general');
      onToast('Giá bán phải là số hợp lệ lớn hơn hoặc bằng 0.');
      return;
    }
    if (variants.length === 0) {
      setActiveTab('variants');
      onToast('Sản phẩm cần ít nhất 1 biến thể.');
      return;
    }
    const uploadingCount = uploadQueue.filter((t) => t.status === 'uploading').length;
    if (uploadingCount > 0) {
      onToast(`Đang còn ${uploadingCount} tệp đang tải lên, vui lòng đợi hoàn tất rồi bấm Lưu.`);
      return;
    }

    setSaving(true);
    try {
      const cleanedVariants = variants.map((v, idx) => ({
        id: (v.id || `${draftId}_v${idx + 1}`).replace(/[^a-zA-Z0-9_\-]/g, '_'),
        label: v.label.trim() || `Biến thể ${idx + 1}`,
        material: v.material.trim() || 'Tiêu chuẩn',
        swatchHex: v.swatchHex || '#141413',
        priceDelta: Number.isFinite(Number(v.priceDelta)) ? Number(v.priceDelta) : 0,
        stock: Math.max(0, Math.round(Number(v.stock) || 0)),
        ...(v.image?.trim() ? { image: v.image.trim() } : {}),
      }));

      const cleanedSpecs = specs
        .map((s) => ({ label: s.label.trim(), value: s.value.trim() }))
        .filter((s) => s.label && s.value);

      const primaryImage =
        fImage.trim() ||
        (gallery[0] ? productMediaToUri(gallery[0]) : '') ||
        cleanedVariants.find((v) => v.image)?.image ||
        undefined;

      const payload: Product = {
        id: draftId,
        sku: cleanSku.slice(0, 64),
        name: cleanName.slice(0, 300),
        subtitle: fSubtitle.trim().slice(0, 500),
        category: cleanCategory.slice(0, 80),
        price: Math.round(parsedPrice),
        compareAtPrice:
          parsedCompare !== undefined && Number.isFinite(parsedCompare) && parsedCompare > 0
            ? Math.round(parsedCompare)
            : undefined,
        image: primaryImage,
        blueprintCode: fBlueprint || undefined,
        editionNote: fEditionNote.trim().slice(0, 120) || undefined,
        active: fActive,
        isPublished: fPublished,
        createdBy: product?.createdBy || userId,
        featuredRank: Number.isFinite(parsedRank) ? Math.max(0, Math.round(parsedRank)) : 99,
        materials: fMaterials.length > 0 ? fMaterials : ['Thủ công'],
        dimensions: fDimensions.trim() || 'Theo tiêu chuẩn xưởng',
        weight: fWeight.trim() || '2.0 kg',
        leadTime: fLeadTime.trim() || 'Giao trong 2–4 ngày',
        careGuide: fCareGuide.trim() || 'Lau khô bằng khăn mềm.',
        description: fDescription.trim() || fSubtitle.trim(),
        craftStory: fCraftStory.trim() || 'Chế tác thủ công tại xưởng HIÊN STUDIO.',
        variants: cleanedVariants,
        specs: cleanedSpecs,
        baseRating: product?.baseRating ?? 5,
        baseReviewCount: product?.baseReviewCount ?? 0,
      };

      await onSave(payload, isNew);
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể lưu sản phẩm.');
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const uploadingCount = uploadQueue.filter((t) => t.status === 'uploading').length;
  const tabs: { key: EditorTab; label: string; icon: typeof Layers; badge?: number }[] = [
    { key: 'general', label: 'Thông tin & Nội dung', icon: SlidersHorizontal },
    { key: 'media', label: 'Ảnh & Video', icon: ImagePlus, badge: gallery.length },
    { key: 'variants', label: 'Biến thể', icon: Palette, badge: variants.length },
    { key: 'specs', label: 'Thông số & Xem trước', icon: Eye, badge: specs.length },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-5xl bg-white border-0 sm:border sm:border-[#141413] h-[100dvh] sm:h-auto sm:max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Sticky Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[#DCDCD6] bg-[#F4F4F1] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-mono-tabular text-[#1B43D6] font-semibold">
              {isNew ? 'TẠO MỚI KHÔNG GIỚI HẠN' : `CHỈNH SỬA · ${product?.sku || draftId}`}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#141413] truncate">
              {isNew ? 'Thêm sản phẩm mới' : fName || 'Chỉnh sửa sản phẩm'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trình chỉnh sửa"
            className="h-9 w-9 border border-[#DCDCD6] bg-white hover:border-[#141413] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 sm:px-6 border-b border-[#DCDCD6] bg-white flex items-center gap-1 overflow-x-auto shrink-0">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`h-11 px-3 sm:px-4 text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#1B43D6] text-[#1B43D6]'
                    : 'border-transparent text-[#5A5A54] hover:text-[#141413]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`font-mono-tabular text-[10px] px-1.5 py-0.5 ${
                      active ? 'bg-[#1B43D6] text-white' : 'bg-[#EAEAE5] text-[#4A4A44]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Hidden file inputs */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              void handleUploadFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <input
          ref={variantFileInputRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && variantUploadIdx !== null) {
              void handleUploadFiles(e.target.files, variantUploadIdx);
              e.target.value = '';
            }
            setVariantUploadIdx(null);
          }}
        />

        {/* Scrollable Body */}
        <form
          id="admin-product-editor-form"
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6"
        >
          {/* TAB 1: GENERAL */}
          {activeTab === 'general' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-8 space-y-1">
                  <label className="text-xs font-medium text-[#141413]">Tên sản phẩm *</label>
                  <input
                    required
                    value={fName}
                    onChange={(e) => setFName(e.target.value)}
                    placeholder="Nhập bất kỳ tên sản phẩm nào"
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-sm focus:border-[#141413] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-4 space-y-1">
                  <label className="text-xs font-medium text-[#141413]">Mã SKU *</label>
                  <input
                    required
                    value={fSku}
                    onChange={(e) => setFSku(e.target.value)}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs font-mono-tabular focus:border-[#141413] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#141413]">
                    Danh mục (chọn hoặc tự gõ mới) *
                  </label>
                  <input
                    list="hien-category-suggestions"
                    required
                    value={fCategory}
                    onChange={(e) => setFCategory(e.target.value)}
                    placeholder="Chọn hoặc gõ danh mục mới..."
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs focus:border-[#141413] focus:outline-none"
                  />
                  <datalist id="hien-category-suggestions">
                    {categorySuggestions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#141413]">Giá bán (VNĐ) *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={fPrice}
                    onChange={(e) => setFPrice(e.target.value)}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs font-mono-tabular focus:border-[#141413] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#141413]">
                    Giá gốc gạch ngang (tùy chọn)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={fComparePrice}
                    onChange={(e) => setFComparePrice(e.target.value)}
                    placeholder="Để trống nếu không giảm giá"
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs font-mono-tabular focus:border-[#141413] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#141413]">
                    Nhãn phiên bản / Ghi chú nổi bật
                  </label>
                  <input
                    value={fEditionNote}
                    onChange={(e) => setFEditionNote(e.target.value)}
                    placeholder="VD: Bán chạy, Độc bản, Mới..."
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs focus:border-[#141413] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#141413]">
                    Thứ tự ưu tiên hiển thị
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={fFeaturedRank}
                    onChange={(e) => setFFeaturedRank(e.target.value)}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs font-mono-tabular focus:border-[#141413] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#141413]">Chế độ hiển thị chính</label>
                  <select
                    value={fBlueprint}
                    onChange={(e) => setFBlueprint(e.target.value as '' | 'ARCH-07' | 'ARCH-08')}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs bg-white cursor-pointer"
                  >
                    <option value="">Thư viện ảnh &amp; video thực tế</option>
                    <option value="ARCH-07">Bản vẽ kỹ thuật ARCH-07</option>
                    <option value="ARCH-08">Bản vẽ kỹ thuật ARCH-08</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#141413]">Mô tả ngắn</label>
                <input
                  value={fSubtitle}
                  onChange={(e) => setFSubtitle(e.target.value)}
                  className="w-full h-10 px-3 border border-[#DCDCD6] text-xs focus:border-[#141413] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#141413]">
                  Đường dẫn ảnh / video đại diện chính (hoặc kéo thả ở tab Ảnh &amp; Video)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={fImage}
                    onChange={(e) => setFImage(e.target.value)}
                    placeholder="https://..., /src/assets/..., hoặc tải trực tiếp ở tab Ảnh & Video"
                    className="flex-1 min-w-0 h-10 px-3 border border-[#DCDCD6] text-xs focus:border-[#141413] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setActiveTab('media')}
                    className="h-10 px-3 border border-[#141413] bg-[#F4F4F1] text-xs font-medium hover:bg-[#141413] hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Kéo thả ảnh/video</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#141413]">Kích thước</label>
                  <input
                    value={fDimensions}
                    onChange={(e) => setFDimensions(e.target.value)}
                    placeholder="VD: Ø 320 × C 445 mm"
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#141413]">Khối lượng</label>
                  <input
                    value={fWeight}
                    onChange={(e) => setFWeight(e.target.value)}
                    placeholder="VD: 3.4 kg"
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#141413]">Thời gian giao / chế tác</label>
                  <input
                    value={fLeadTime}
                    onChange={(e) => setFLeadTime(e.target.value)}
                    placeholder="VD: Giao trong 24–48 giờ"
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-xs"
                  />
                </div>
              </div>

              {/* Custom Materials Tags */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-[#141413]">
                  Chất liệu / Thẻ lọc (tự thêm bất kỳ)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {fMaterials.map((m) => (
                    <span
                      key={m}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#141413] text-white text-[11px]"
                    >
                      <span>{m}</span>
                      <button
                        type="button"
                        onClick={() => setFMaterials((prev) => prev.filter((x) => x !== m))}
                        className="hover:text-red-300 cursor-pointer"
                        aria-label={`Xóa chất liệu ${m}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap sm:flex-nowrap gap-2">
                  <input
                    value={fMaterialInput}
                    onChange={(e) => setFMaterialInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddMaterial();
                      }
                    }}
                    placeholder="Nhập tên chất liệu rồi Enter..."
                    className="flex-1 min-w-[160px] h-9 px-3 border border-[#DCDCD6] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddMaterial()}
                    className="h-9 px-3 border border-[#DCDCD6] bg-[#F4F4F1] text-xs font-medium hover:border-[#141413] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    + Thêm
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {materialSuggestions
                    .filter((m) => !fMaterials.includes(m))
                    .map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handleAddMaterial(m)}
                        className="px-2 py-0.5 text-[11px] border border-[#DCDCD6] text-[#4A4A44] hover:border-[#141413] hover:text-[#141413] cursor-pointer"
                      >
                        + {m}
                      </button>
                    ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#141413]">Mô tả chi tiết</label>
                <textarea
                  rows={4}
                  value={fDescription}
                  onChange={(e) => setFDescription(e.target.value)}
                  className="w-full p-3 border border-[#DCDCD6] text-xs leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#141413]">Câu chuyện chế tác</label>
                  <textarea
                    rows={3}
                    value={fCraftStory}
                    onChange={(e) => setFCraftStory(e.target.value)}
                    className="w-full p-3 border border-[#DCDCD6] text-xs leading-relaxed"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#141413]">Hướng dẫn bảo quản</label>
                  <textarea
                    rows={3}
                    value={fCareGuide}
                    onChange={(e) => setFCareGuide(e.target.value)}
                    className="w-full p-3 border border-[#DCDCD6] text-xs leading-relaxed"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 pt-2 border-t border-[#E5E5DF]">
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fPublished}
                    onChange={(e) => setFPublished(e.target.checked)}
                    className="accent-[#1B43D6]"
                  />
                  <span>Hiển thị công khai trên cửa hàng</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fActive}
                    onChange={(e) => setFActive(e.target.checked)}
                    className="accent-[#1B43D6]"
                  />
                  <span>Kích hoạt kinh doanh</span>
                </label>
              </div>
            </div>
          )}

          {/* TAB 2: UNLIMITED MEDIA GALLERY (IMAGES + VIDEOS) */}
          {activeTab === 'media' && (
            <div className="space-y-5">
              {/* Drag & Drop Upload Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingZone(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingZone(false);
                }}
                onDrop={handleZoneDrop}
                className={`border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
                  isDraggingZone
                    ? 'border-[#1B43D6] bg-[#1B43D6]/5'
                    : 'border-[#B8B8AE] bg-[#F4F4F1] hover:border-[#141413]'
                }`}
              >
                <div className="mx-auto w-12 h-12 bg-white border border-[#DCDCD6] flex items-center justify-center mb-3">
                  <Upload className="w-5 h-5 text-[#1B43D6]" />
                </div>
                <p className="text-sm font-semibold text-[#141413]">
                  Kéo thả nhiều hình ảnh hoặc video vào đây
                </p>
                <p className="mt-1 text-xs text-[#5A5A54]">
                  Hỗ trợ tải không giới hạn số lượng, không giới hạn dung lượng ảnh &amp; video,
                  không giới hạn thời lượng (JPG, PNG, WebP, GIF, AVIF, MP4, MOV, WebM, MKV...)
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-10 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>Chọn nhiều ảnh / video từ máy</span>
                  </button>
                </div>
              </div>

              {/* Add External Image / Video / YouTube / Vimeo URL */}
              <div className="bg-white border border-[#DCDCD6] p-4 space-y-2.5">
                <p className="text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[#1B43D6]" />
                  <span>Hoặc thêm nhanh bằng đường dẫn (ảnh, video trực tiếp, YouTube, Vimeo)</span>
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={mediaUrlInput}
                    onChange={(e) => setMediaUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddMediaUrl();
                      }
                    }}
                    placeholder="https://... (link ảnh, .mp4, YouTube, Vimeo)"
                    className="flex-1 h-10 px-3 border border-[#DCDCD6] text-xs"
                  />
                  <select
                    value={mediaUrlKind}
                    onChange={(e) =>
                      setMediaUrlKind(e.target.value as 'auto' | 'image' | 'video')
                    }
                    className="h-10 px-3 border border-[#DCDCD6] text-xs bg-white cursor-pointer"
                  >
                    <option value="auto">Tự nhận diện</option>
                    <option value="image">Hình ảnh</option>
                    <option value="video">Video</option>
                  </select>
                  <button
                    type="button"
                    disabled={addingUrl || !mediaUrlInput.trim()}
                    onClick={() => void handleAddMediaUrl()}
                    className="h-10 px-4 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {addingUrl ? 'Đang thêm...' : 'Thêm vào thư viện'}
                  </button>
                </div>
              </div>

              {/* Active Upload Progress Queue */}
              {uploadQueue.length > 0 && (
                <div className="space-y-2 border border-[#DCDCD6] bg-white p-4">
                  <p className="text-xs font-semibold text-[#141413]">
                    Tiến trình tải lên ({uploadQueue.length})
                  </p>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {uploadQueue.map((task) => (
                      <div key={task.tempId} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-[#141413]">
                            {task.kind === 'video' ? '🎬 ' : '🖼️ '}
                            {task.name}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-[#5A5A54] shrink-0">
                            {formatFileSize(task.size)} ·{' '}
                            {task.status === 'error'
                              ? 'Lỗi'
                              : task.status === 'done'
                                ? 'Hoàn tất'
                                : `${task.progress}%`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-[#EAEAE5] overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              task.status === 'error'
                                ? 'bg-[#DC2626]'
                                : task.status === 'done'
                                  ? 'bg-[#16A34A]'
                                  : 'bg-[#1B43D6]'
                            }`}
                            style={{ width: `${task.status === 'error' ? 100 : task.progress}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Reorderable Gallery Grid */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#141413]">
                    Thư viện sản phẩm ({gallery.length} tệp)
                  </h3>
                  <span className="text-[11px] text-[#5A5A54]">
                    Kéo các thẻ để sắp xếp thứ tự hiển thị
                  </span>
                </div>

                {galleryLoading ? (
                  <div className="p-10 text-center text-xs text-[#5A5A54] border border-[#DCDCD6] bg-[#F4F4F1]">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#1B43D6]" />
                    Đang tải thư viện ảnh &amp; video...
                  </div>
                ) : gallery.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#5A5A54] border border-[#DCDCD6] bg-white">
                    Chưa có tệp nào trong thư viện mở rộng. Kéo thả ảnh hoặc video vào khung phía
                    trên để bắt đầu.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {gallery.map((item, idx) => {
                      const uri = productMediaToUri(item);
                      const isCover = fImage === uri;
                      return (
                        <div
                          key={item.id}
                          draggable
                          onDragStart={() => setDraggedMediaIdx(idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (draggedMediaIdx !== null && draggedMediaIdx !== idx) {
                              void handleReorderMedia(draggedMediaIdx, idx);
                            }
                            setDraggedMediaIdx(null);
                          }}
                          className={`border bg-white flex flex-col transition-all ${
                            isCover ? 'border-[#1B43D6] ring-1 ring-[#1B43D6]' : 'border-[#DCDCD6]'
                          } ${draggedMediaIdx === idx ? 'opacity-50' : ''}`}
                        >
                          <div className="relative aspect-[4/3] bg-[#EAEAE5] overflow-hidden">
                            <MediaThumb src={uri} alt={item.caption || item.name} />
                            <div className="absolute top-2 left-2 flex items-center gap-1">
                              <span className="bg-black/70 text-white px-1.5 py-0.5 text-[10px] font-mono-tabular inline-flex items-center gap-1 cursor-grab">
                                <GripVertical className="w-3 h-3" />#{idx + 1}
                              </span>
                              {isCover && (
                                <span className="bg-[#1B43D6] text-white px-1.5 py-0.5 text-[10px] font-medium inline-flex items-center gap-1">
                                  <Star className="w-3 h-3 fill-current" />
                                  Ảnh chính
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-[10px] text-[#5A5A54] font-mono-tabular">
                                <span className="truncate">{item.name}</span>
                                <span className="shrink-0">
                                  {item.size > 0 ? formatFileSize(item.size) : item.storageType}
                                </span>
                              </div>
                              <input
                                defaultValue={item.caption || ''}
                                onBlur={(e) => {
                                  const nextCaption = e.target.value.trim();
                                  if (nextCaption !== (item.caption || '')) {
                                    setGallery((prev) =>
                                      prev.map((m) =>
                                        m.id === item.id ? { ...m, caption: nextCaption } : m,
                                      ),
                                    );
                                    void updateProductMediaItem(draftId, item.id, {
                                      caption: nextCaption,
                                    });
                                  }
                                }}
                                placeholder="Chú thích hiển thị (tùy chọn)"
                                className="w-full h-8 px-2 border border-[#DCDCD6] text-[11px]"
                              />
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-[#F0F0EC]">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => void handleReorderMedia(idx, idx - 1)}
                                  className="h-7 w-7 border border-[#DCDCD6] hover:border-[#141413] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                                  title="Di chuyển lên"
                                >
                                  <ArrowLeft className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === gallery.length - 1}
                                  onClick={() => void handleReorderMedia(idx, idx + 1)}
                                  className="h-7 w-7 border border-[#DCDCD6] hover:border-[#141413] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                                  title="Di chuyển xuống"
                                >
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => setFImage(uri)}
                                className={`h-7 px-2 text-[11px] font-medium border cursor-pointer ${
                                  isCover
                                    ? 'bg-[#1B43D6] border-[#1B43D6] text-white'
                                    : 'border-[#DCDCD6] hover:border-[#141413]'
                                }`}
                              >
                                {isCover ? 'Đang chọn' : 'Đặt chính'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteMedia(item)}
                                className="h-7 w-7 border border-[#DC2626] text-[#DC2626] hover:bg-[#FEF2F2] flex items-center justify-center cursor-pointer"
                                title="Xóa tệp"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: UNLIMITED VARIANTS */}
          {activeTab === 'variants' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#141413]">
                    Danh sách biến thể ({variants.length})
                  </h3>
                  <p className="text-xs text-[#5A5A54]">
                    Mỗi biến thể có thể gắn màu, chất liệu, chênh lệch giá, tồn kho và ảnh/video
                    riêng.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddVariant}
                  className="h-9 px-3.5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm biến thể</span>
                </button>
              </div>

              <div className="space-y-3">
                {variants.map((v, idx) => (
                  <div
                    key={v.id}
                    className="border border-[#DCDCD6] bg-[#F9F9F6] p-4 space-y-3"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                        void handleUploadFiles(e.dataTransfer.files, idx);
                      }
                    }}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                      <div className="w-24 h-24 sm:w-20 sm:h-20 shrink-0 border border-[#DCDCD6] bg-white overflow-hidden">
                        <MediaThumb src={v.image || fImage} alt={v.label} />
                      </div>
                      <div className="flex-1 min-w-0 w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-[#4A4A44]">
                            Tên biến thể *
                          </label>
                          <input
                            value={v.label}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, label: e.target.value } : it,
                                ),
                              )
                            }
                            className="w-full h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-[#4A4A44]">Chất liệu</label>
                          <input
                            value={v.material}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, material: e.target.value } : it,
                                ),
                              )
                            }
                            className="w-full h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-[#4A4A44]">Màu swatch</label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={/^#[0-9a-fA-F]{6}$/.test(v.swatchHex) ? v.swatchHex : '#141413'}
                              onChange={(e) =>
                                setVariants((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, swatchHex: e.target.value } : it,
                                  ),
                                )
                              }
                              className="h-9 w-10 border border-[#DCDCD6] bg-white cursor-pointer p-0.5"
                            />
                            <input
                              value={v.swatchHex}
                              onChange={(e) =>
                                setVariants((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, swatchHex: e.target.value } : it,
                                  ),
                                )
                              }
                              className="flex-1 h-9 px-2 bg-white border border-[#DCDCD6] text-xs font-mono-tabular"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-[#4A4A44]">
                            Chênh lệch giá (VNĐ)
                          </label>
                          <input
                            type="number"
                            value={v.priceDelta}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? { ...it, priceDelta: Number(e.target.value) || 0 }
                                    : it,
                                ),
                              )
                            }
                            className="w-full h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs font-mono-tabular"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-[#4A4A44]">Tồn kho</label>
                          <input
                            type="number"
                            min={0}
                            value={v.stock}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, stock: Number(e.target.value) || 0 } : it,
                                ),
                              )
                            }
                            className="w-full h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs font-mono-tabular"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-[#4A4A44]">
                            Ảnh / Video biến thể
                          </label>
                          <input
                            value={v.image || ''}
                            onChange={(e) =>
                              setVariants((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, image: e.target.value } : it,
                                ),
                              )
                            }
                            placeholder="URL hoặc chọn/tải bên dưới"
                            className="w-full h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E5DF]">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setVariantUploadIdx(idx);
                            variantFileInputRef.current?.click();
                          }}
                          className="h-8 px-2.5 border border-[#DCDCD6] bg-white text-[11px] font-medium hover:border-[#141413] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>Tải ảnh/video riêng</span>
                        </button>
                        {selectableMedia.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPickerVariantIdx(pickerVariantIdx === idx ? null : idx)
                            }
                            className="h-8 px-2.5 border border-[#1B43D6] text-[#1B43D6] bg-white text-[11px] font-medium hover:bg-[#1B43D6] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Layers className="w-3 h-3" />
                            <span>Chọn từ thư viện</span>
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDuplicateVariant(idx)}
                          className="h-8 px-2.5 border border-[#DCDCD6] bg-white text-[11px] hover:border-[#141413] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Nhân bản</span>
                        </button>
                        <button
                          type="button"
                          disabled={variants.length <= 1}
                          onClick={() =>
                            setVariants((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="h-8 px-2.5 border border-[#DC2626] text-[#DC2626] bg-white text-[11px] hover:bg-[#FEF2F2] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </div>

                    {pickerVariantIdx === idx && (
                      <div className="p-3 bg-white border border-[#1B43D6] space-y-2">
                        <p className="text-[11px] font-medium text-[#141413]">
                          Chọn ảnh/video gắn cho biến thể &ldquo;{v.label}&rdquo;:
                        </p>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 max-h-40 overflow-y-auto">
                          {selectableMedia.map((m) => (
                            <button
                              key={m.uri}
                              type="button"
                              onClick={() => {
                                setVariants((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, image: m.uri } : it,
                                  ),
                                );
                                setPickerVariantIdx(null);
                              }}
                              className={`relative aspect-square border overflow-hidden cursor-pointer ${
                                v.image === m.uri ? 'border-[#1B43D6] ring-2 ring-[#1B43D6]' : 'border-[#DCDCD6]'
                              }`}
                              title={m.label}
                            >
                              <MediaThumb src={m.uri} alt={m.label} />
                              {v.image === m.uri && (
                                <span className="absolute bottom-1 right-1 bg-[#1B43D6] text-white p-0.5">
                                  <Check className="w-3 h-3" />
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: SPECS & LIVE STOREFRONT PREVIEW */}
          {activeTab === 'specs' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#141413]">
                    Thông số kỹ thuật tùy chỉnh ({specs.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSpecs((prev) => [...prev, { label: '', value: '' }])}
                    className="h-9 px-3 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm dòng thông số</span>
                  </button>
                </div>

                {specs.length === 0 ? (
                  <p className="text-xs text-[#5A5A54] p-4 border border-[#DCDCD6] bg-[#F4F4F1]">
                    Chưa có thông số kỹ thuật nào. Bấm &ldquo;Thêm dòng thông số&rdquo; để bổ sung.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {specs.map((sp, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-center p-2 sm:p-0 border border-[#E5E5DF] sm:border-0 bg-[#F9F9F6] sm:bg-transparent">
                        <input
                          value={sp.label}
                          onChange={(e) =>
                            setSpecs((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, label: e.target.value } : it,
                              ),
                            )
                          }
                          placeholder="Tên thông số (VD: Bảo hành)"
                          className="w-full min-w-0 h-9 px-2.5 border border-[#DCDCD6] bg-white text-xs"
                        />
                        <input
                          value={sp.value}
                          onChange={(e) =>
                            setSpecs((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, value: e.target.value } : it,
                              ),
                            )
                          }
                          placeholder="Giá trị (VD: 36 tháng)"
                          className="w-full min-w-0 h-9 px-2.5 border border-[#DCDCD6] bg-white text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setSpecs((prev) => prev.filter((_, i) => i !== idx))}
                          className="h-9 w-full sm:w-9 border border-[#DC2626] text-[#DC2626] hover:bg-[#FEF2F2] flex items-center justify-center gap-1 cursor-pointer shrink-0 text-xs"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="sm:hidden">Xóa thông số</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Live Storefront Card Preview */}
              <div className="lg:col-span-5 space-y-3">
                <h3 className="text-sm font-semibold text-[#141413]">
                  Xem trước hiển thị ngoài cửa hàng
                </h3>
                <div className="border border-[#DCDCD6] bg-white max-w-sm">
                  <div className="aspect-[4/3] bg-[#EAEAE5] overflow-hidden border-b border-[#EAEAE5]">
                    <MediaThumb
                      src={fImage || (gallery[0] ? productMediaToUri(gallery[0]) : '')}
                      alt={fName || 'Xem trước'}
                    />
                  </div>
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#64645E]">
                      <span className="truncate">{fCategory || 'Danh mục'}</span>
                      <span className="font-mono-tabular shrink-0">★ 5.0</span>
                    </div>
                    <p className="text-base font-semibold text-[#141413] leading-snug line-clamp-2 break-words">
                      {fName || 'Tên sản phẩm mới'}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {variants.slice(0, 12).map((v) => (
                        <span
                          key={v.id}
                          className="w-4 h-4 border border-[#C6C6BE]"
                          style={{ backgroundColor: v.swatchHex }}
                          title={v.label}
                        />
                      ))}
                    </div>
                    <div className="flex items-baseline justify-between pt-2 border-t border-[#F0F0EC]">
                      <span className="font-mono-tabular text-sm font-semibold text-[#141413]">
                        {formatVnd(Number(fPrice) || 0)}
                      </span>
                      {fEditionNote && (
                        <span className="text-[11px] text-[#1B43D6] font-medium truncate max-w-[140px]">
                          {fEditionNote}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </form>

        {/* Sticky Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-[#DCDCD6] bg-[#F4F4F1] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-[#5A5A54] font-mono-tabular">
            {uploadingCount > 0
              ? `Đang tải ${uploadingCount} tệp lên kho lưu trữ...`
              : `${gallery.length} ảnh/video · ${variants.length} biến thể · ${specs.length} thông số`}
          </p>
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none h-10 px-4 border border-[#DCDCD6] bg-white text-xs font-medium hover:border-[#141413] cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              form="admin-product-editor-form"
              disabled={saving || uploadingCount > 0}
              className="flex-1 sm:flex-none h-10 px-5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{saving ? 'Đang lưu...' : 'Lưu sản phẩm'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
