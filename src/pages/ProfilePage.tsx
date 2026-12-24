import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Save, Shield } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { ACCOUNT_STATUS_LABELS, ROLE_COLORS, ROLE_LABELS } from '../lib/rbac';

interface ProfilePageProps {
  onToast: (msg: string) => void;
}

export function ProfilePage({ onToast }: ProfilePageProps) {
  const { user, profile, role, status } = useAuth();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [defaultAddress, setDefaultAddress] = useState('');
  const [defaultCity, setDefaultCity] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.fullName || profile.displayName || '');
    setPhone(profile.phone || '');
    setDefaultAddress(profile.defaultAddress || '');
    setDefaultCity(profile.defaultCity || '');
  }, [profile]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanName = fullName.trim().slice(0, 80);
    if (cleanName.length < 2) {
      onToast('Họ và tên cần tối thiểu 2 ký tự.');
      return;
    }
    setSaving(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: cleanName,
        fullName: cleanName,
        phone: phone.trim().slice(0, 24),
        defaultAddress: defaultAddress.trim().slice(0, 240),
        defaultCity: defaultCity.trim().slice(0, 80),
        updatedAt: serverTimestamp(),
      });
      onToast('Đã cập nhật hồ sơ cá nhân.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể cập nhật hồ sơ.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[820px] px-4 sm:px-8 py-10 sm:py-14 space-y-8">
      <div className="border-b border-[#DCDCD6] pb-5 space-y-1">
        <p className="text-xs font-mono-tabular uppercase tracking-wider text-[#5A5A54]">
          HIÊN STUDIO · Tài khoản
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141413]">
          Hồ sơ cá nhân
        </h1>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DCDCD6] p-5 space-y-1">
          <p className="text-xs text-[#5A5A54]">Email đăng nhập</p>
          <p className="text-sm font-medium text-[#141413] break-all">{user?.email}</p>
        </div>
        <div className="bg-white border border-[#DCDCD6] p-5 space-y-1">
          <p className="text-xs text-[#5A5A54]">Vai trò hệ thống</p>
          <p className={`text-sm font-semibold inline-flex items-center gap-1.5 ${ROLE_COLORS[role]}`}>
            <Shield className="w-3.5 h-3.5" />
            <span>{ROLE_LABELS[role]}</span>
          </p>
        </div>
        <div className="bg-white border border-[#DCDCD6] p-5 space-y-1">
          <p className="text-xs text-[#5A5A54]">Trạng thái tài khoản</p>
          <p
            className={`text-sm font-semibold ${
              status === 'active' ? 'text-[#16A34A]' : 'text-[#DC2626]'
            }`}
          >
            {ACCOUNT_STATUS_LABELS[status]}
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => void handleSave(e)}
        className="bg-white border border-[#DCDCD6] p-4 sm:p-8 space-y-5"
      >
        <h2 className="text-sm font-semibold text-[#141413]">Cập nhật thông tin liên hệ</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="profile-name" className="text-xs font-medium text-[#141413]">
              Họ và tên
            </label>
            <input
              id="profile-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full h-11 px-3.5 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="profile-phone" className="text-xs font-medium text-[#141413]">
              Số điện thoại
            </label>
            <input
              id="profile-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="09xx xxx xxx"
              className="w-full h-11 px-3.5 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="profile-address" className="text-xs font-medium text-[#141413]">
            Địa chỉ giao hàng mặc định
          </label>
          <input
            id="profile-address"
            type="text"
            value={defaultAddress}
            onChange={(e) => setDefaultAddress(e.target.value)}
            className="w-full h-11 px-3.5 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="profile-city" className="text-xs font-medium text-[#141413]">
            Tỉnh / Thành phố
          </label>
          <input
            id="profile-city"
            type="text"
            value={defaultCity}
            onChange={(e) => setDefaultCity(e.target.value)}
            className="w-full h-11 px-3.5 border border-[#DCDCD6] text-sm focus:outline-none focus:border-[#141413]"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full sm:w-auto h-11 px-6 bg-[#141413] text-white text-sm font-medium hover:bg-[#1B43D6] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
        </button>
      </form>
    </div>
  );
}
