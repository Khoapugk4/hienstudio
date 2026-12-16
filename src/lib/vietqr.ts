import QRCode from 'qrcode';
import { BanksObject, QRPay } from 'vietnam-qr-pay';

const vietinBank = BanksObject.vietinbank;

export const USER_RECEIVING_INFO = {
  providerLabel: `${vietinBank?.shortName || 'VietinBank'} (VietQR)`,
  bankFullName: vietinBank?.name || 'Ngân hàng TMCP Công thương Việt Nam',
  bankCode: vietinBank?.code || 'CTG',
  bankBin: vietinBank?.bin || '970415',
  accountNumber: '103606120468',
  accountHolder: 'MAI DUC DANG KHOA',
  contactEmail: 'traigautchin1983@gmail.com',
} as const;

export function buildVietQrPayload(amount: number, purpose: string): string {
  const rounded = Math.max(0, Math.round(amount));
  const cleanPurpose = purpose.trim().slice(0, 50);
  const qr = QRPay.initVietQR({
    bankBin: USER_RECEIVING_INFO.bankBin,
    bankNumber: USER_RECEIVING_INFO.accountNumber,
    ...(rounded > 0 ? { amount: String(rounded) } : {}),
    ...(cleanPurpose ? { purpose: cleanPurpose } : {}),
  });
  return qr.build();
}

export function createQrMatrix(payload: string): { size: number; rows: boolean[][] } {
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const rows: boolean[][] = [];
  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) {
      row.push(Boolean(qr.modules.get(r, c)));
    }
    rows.push(row);
  }
  return { size, rows };
}
