import { ArrowRight, Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { formatVnd } from '../lib/format';
import type { Product } from '../types/store';

interface ShopTheRoomSectionProps {
  products: Product[];
  onOpenDetail: (product: Product, variantId?: string) => void;
  onAddBundleToCart: (items: { product: Product; variantId: string }[]) => void;
  onSubmitBespokeInquiry: (payload: {
    name: string;
    email: string;
    phone: string;
    message: string;
  }) => Promise<void>;
}

interface RoomHotspot {
  code: string;
  productId: string;
  xPct: number;
  yPct: number;
  placementNote: string;
}

const ROOM_HOTSPOTS: RoomHotspot[] = [
  {
    code: '01',
    productId: 'pendant-vong-03',
    xPct: 50,
    yPct: 26,
    placementNote: 'Đèn thả trung tâm ánh sáng opal dịu 2700K',
  },
  {
    code: '02',
    productId: 'lamp-nori-01',
    xPct: 36,
    yPct: 54,
    placementNote: 'Đèn bàn gốm nếp gấp trên kệ óc chó',
  },
  {
    code: '03',
    productId: 'vase-khe-02',
    xPct: 55,
    yPct: 56,
    placementNote: 'Bình gốm gân xoắn men tro celadon',
  },
  {
    code: '04',
    productId: 'teaset-thach-06',
    xPct: 17,
    yPct: 72,
    placementNote: 'Bộ ấm chén sa thạch đen 280 ml',
  },
  {
    code: '05',
    productId: 'stool-mong-04',
    xPct: 11,
    yPct: 83,
    placementNote: 'Băng / đôn gỗ óc chó ghép mộng thủ công',
  },
];

export function ShopTheRoomSection({
  products,
  onOpenDetail,
  onAddBundleToCart,
  onSubmitBespokeInquiry,
}: ShopTheRoomSectionProps) {
  const [selectedCode, setSelectedCode] = useState<string>('02');
  const [showBespokeForm, setShowBespokeForm] = useState(false);
  const [bespokeName, setBespokeName] = useState('');
  const [bespokeEmail, setBespokeEmail] = useState('');
  const [bespokePhone, setBespokePhone] = useState('');
  const [bespokeMsg, setBespokeMsg] = useState('');
  const [bespokeSending, setBespokeSending] = useState(false);
  const [bespokeDone, setBespokeDone] = useState(false);

  const resolvedSpots = ROOM_HOTSPOTS.map((spot) => ({
    ...spot,
    product: products.find((p) => p.id === spot.productId),
  })).filter((s): s is RoomHotspot & { product: Product } => Boolean(s.product));

  const activeSpot =
    resolvedSpots.find((s) => s.code === selectedCode) ?? resolvedSpots[0];

  if (!activeSpot) return null;

  const bundleItems = resolvedSpots
    .filter((s) => (s.product.variants[0]?.stock ?? 0) > 0)
    .map((s) => ({
      product: s.product,
      variantId: s.product.variants[0].id,
    }));

  const bundleTotal = bundleItems.reduce((sum, i) => sum + i.product.price, 0);

  const handleBespokeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bespokeEmail.trim() || !bespokeMsg.trim()) return;
    setBespokeSending(true);
    try {
      await onSubmitBespokeInquiry({
        name: bespokeName.trim(),
        email: bespokeEmail.trim(),
        phone: bespokePhone.trim(),
        message: bespokeMsg.trim(),
      });
      setBespokeDone(true);
      setBespokeName('');
      setBespokeEmail('');
      setBespokePhone('');
      setBespokeMsg('');
    } finally {
      setBespokeSending(false);
    }
  };

  return (
    <section
      id="lookbook"
      className="mx-auto max-w-[1320px] px-4 sm:px-8 pb-16 sm:pb-24 space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCDCD6] pb-5">
        <div>
          <p className="text-xs font-medium text-[#5A5A54]">
            Phối cảnh không gian thực tế · Căn hộ Thảo Điền
          </p>
          <h2 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#141413]">
            Mua theo không gian (Shop the Room)
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowBespokeForm((v) => !v);
            setBespokeDone(false);
          }}
          className="h-10 px-4 border border-[#141413] bg-white text-xs font-medium text-[#141413] hover:bg-[#141413] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          {showBespokeForm ? 'Đóng yêu cầu đặt riêng' : 'Đặt kích thước riêng tại xưởng'}
        </button>
      </div>

      {/* Bespoke Request Drawer/Form */}
      {showBespokeForm && (
        <form
          onSubmit={handleBespokeSubmit}
          className="bg-white border border-[#141413] p-6 sm:p-8 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-2xl font-semibold text-[#141413]">
                Gửi yêu cầu chế tác theo kích thước riêng
              </h3>
              <p className="text-xs text-[#5A5A54] mt-1">
                Kiến trúc sư và thợ mộc tại xưởng sẽ phản hồi bản vẽ sơ bộ và báo giá trong 24 giờ.
              </p>
            </div>
          </div>

          {bespokeDone ? (
            <div className="p-4 bg-[#F4F4F1] border border-[#1B43D6] flex items-center gap-3 text-xs text-[#141413]">
              <Check className="w-4 h-4 text-[#1B43D6] shrink-0" />
              <span>
                Yêu cầu đặt chế tác riêng đã được chuyển thẳng đến bộ phận điều hành xưởng HIÊN STUDIO.
              </span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                    Họ và tên *
                  </label>
                  <input
                    type="text"
                    required
                    value={bespokeName}
                    onChange={(e) => setBespokeName(e.target.value)}
                    maxLength={100}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                    Email liên hệ *
                  </label>
                  <input
                    type="email"
                    required
                    value={bespokeEmail}
                    onChange={(e) => setBespokeEmail(e.target.value)}
                    maxLength={160}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                    Số điện thoại *
                  </label>
                  <input
                    type="tel"
                    required
                    value={bespokePhone}
                    onChange={(e) => setBespokePhone(e.target.value)}
                    maxLength={24}
                    className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                  Mô tả kích thước, chất liệu hoặc không gian dự án *
                </label>
                <textarea
                  rows={3}
                  required
                  value={bespokeMsg}
                  onChange={(e) => setBespokeMsg(e.target.value)}
                  maxLength={500}
                  placeholder="VD: Cần đặt bàn console dài 1800mm gỗ óc chó hoặc cặp đèn thả dây dài 3.2m cho thông tầng..."
                  className="w-full p-3 border border-[#DCDCD6] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={bespokeSending}
                className="h-10 px-6 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] transition-colors cursor-pointer disabled:opacity-50"
              >
                {bespokeSending ? 'Đang gửi...' : 'Gửi yêu cầu cho xưởng'}
              </button>
            </>
          )}
        </form>
      )}

      {/* Interactive Room Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border border-[#DCDCD6] bg-white items-stretch">
        {/* Left: Room Photo with Interactive Hotspots */}
        <div className="lg:col-span-8 relative bg-[#EAEAE5] overflow-hidden min-h-[280px]">
          <img
            src="/src/assets/images/lookbook_atelier_room_1797386974719.jpg"
            alt="Phối cảnh phòng khách tối giản sử dụng đèn, gốm và nội thất HIÊN STUDIO"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover aspect-[16/9]"
          />
          {resolvedSpots.map((spot) => {
            const active = spot.code === activeSpot.code;
            return (
              <button
                key={spot.code}
                type="button"
                aria-label={`Xem ${spot.product.name}`}
                onClick={() => setSelectedCode(spot.code)}
                style={{ left: `${spot.xPct}%`, top: `${spot.yPct}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 h-8 w-8 font-mono-tabular text-[11px] font-semibold flex items-center justify-center border transition-transform cursor-pointer shadow-md ${
                  active
                    ? 'bg-[#1B43D6] border-white text-white scale-115 z-10'
                    : 'bg-[#141413]/85 border-white/80 text-white hover:scale-110'
                }`}
              >
                {spot.code}
              </button>
            );
          })}
        </div>

        {/* Right: Active Hotspot Inspector & Full Room Bundle */}
        <div className="lg:col-span-4 p-6 sm:p-8 flex flex-col justify-between gap-6 border-t lg:border-t-0 lg:border-l border-[#DCDCD6]">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {resolvedSpots.map((spot) => (
                <button
                  key={spot.code}
                  type="button"
                  onClick={() => setSelectedCode(spot.code)}
                  className={`px-2.5 py-1 text-[11px] font-mono-tabular border cursor-pointer transition-colors ${
                    spot.code === activeSpot.code
                      ? 'bg-[#141413] border-[#141413] text-white'
                      : 'bg-[#F4F4F1] border-[#DCDCD6] text-[#5A5A54] hover:border-[#141413]'
                  }`}
                >
                  {spot.code}
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-[#ECECE7] space-y-2">
              <p className="text-xs text-[#1B43D6] font-medium">
                Vị trí {activeSpot.code} · {activeSpot.placementNote}
              </p>
              <h3 className="font-display text-2xl font-semibold text-[#141413]">
                {activeSpot.product.name}
              </h3>
              <p className="text-xs text-[#5A5A54] leading-relaxed">
                {activeSpot.product.subtitle}
              </p>
              <p className="font-mono-tabular text-lg font-semibold text-[#141413] pt-1">
                {formatVnd(activeSpot.product.price)}
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={(activeSpot.product.variants[0]?.stock ?? 0) === 0}
                onClick={() =>
                  onAddBundleToCart([
                    {
                      product: activeSpot.product,
                      variantId: activeSpot.product.variants[0].id,
                    },
                  ])
                }
                className="flex-1 h-10 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm món này</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenDetail(activeSpot.product, activeSpot.product.variants[0]?.id)
                }
                className="h-10 px-4 border border-[#DCDCD6] bg-white text-xs font-medium text-[#141413] hover:border-[#141413] inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Chi tiết</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Complete Room Bundle CTA */}
          <div className="p-4 bg-[#F4F4F1] border border-[#DCDCD6] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#141413]">
                Trọn bộ phối cảnh ({bundleItems.length} món)
              </span>
              <span className="font-mono-tabular font-semibold text-[#141413]">
                {formatVnd(bundleTotal)}
              </span>
            </div>
            <p className="text-[11px] text-[#5A5A54]">
              Thêm đồng thời toàn bộ sản phẩm còn hàng trong phối cảnh phòng khách vào giỏ (nhập thêm mã HIEN10 giảm 10%).
            </p>
            <button
              type="button"
              disabled={bundleItems.length === 0}
              onClick={() => onAddBundleToCart(bundleItems)}
              className="w-full h-10 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] transition-colors cursor-pointer disabled:opacity-40"
            >
              Thêm trọn bộ {bundleItems.length} món vào giỏ
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
