import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';

const ADMIN_EMAIL = 'traigautchin1983@gmail.com';
const DEFAULT_FIREBASE_PROJECT_ID = 'project-test-1-476518';
const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function resolveWritableDataDir(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join('/tmp', 'hien-studio-data');
  }
  return path.resolve(process.cwd(), '.data');
}

function sanitizeEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  let s = raw.trim();
  if (
    (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function readEnvWithAliases(...keys: string[]): { value: string; matchedKey: string | null } {
  for (const key of keys) {
    const cleaned = sanitizeEnvValue(process.env[key]);
    if (cleaned) {
      return { value: cleaned, matchedKey: key };
    }
  }
  return { value: '', matchedKey: null };
}

function readAllUniqueEnvValues(...keys: string[]): string[] {
  const seen = new Set<string>();
  for (const key of keys) {
    const cleaned = sanitizeEnvValue(process.env[key]);
    if (cleaned) seen.add(cleaned);
  }
  return Array.from(seen);
}

const SEPAY_WEBHOOK_ENV_KEYS = [
  'SEPAY_WEBHOOK_API_KEY',
  'SEPAY_WEBHOOK_SECRET',
  'SEPAY_SECRET_KEY',
  'SEPAY_WEBHOOK_KEY',
  'SEPAY_API_KEY',
  'VITE_SEPAY_WEBHOOK_API_KEY',
  'VITE_SEPAY_WEBHOOK_SECRET',
];

const SEPAY_API_TOKEN_ENV_KEYS = [
  'SEPAY_API_TOKEN',
  'SEPAY_TOKEN',
  'SEPAY_ACCESS_TOKEN',
  'VITE_SEPAY_API_TOKEN',
  'VITE_SEPAY_TOKEN',
];

function getSePayRuntimeConfig() {
  const webhook = readEnvWithAliases(...SEPAY_WEBHOOK_ENV_KEYS);
  const apiToken = readEnvWithAliases(...SEPAY_API_TOKEN_ENV_KEYS);
  const account = readEnvWithAliases('SEPAY_ACCOUNT_NUMBER', 'VITE_SEPAY_ACCOUNT_NUMBER');
  return {
    webhookSecrets: readAllUniqueEnvValues(...SEPAY_WEBHOOK_ENV_KEYS),
    webhookMatchedKey: webhook.matchedKey,
    apiToken: apiToken.value || webhook.value,
    apiTokenMatchedKey: apiToken.matchedKey,
    hasWebhookSecret: Boolean(webhook.value),
    hasApiToken: Boolean(apiToken.value),
    accountNumber: (account.value || '103606120468').replace(/\s+/g, ''),
  };
}

const DATA_DIR = resolveWritableDataDir();
const LEDGER_PATH = path.join(DATA_DIR, 'sepay-ledger.json');

interface FirebaseConfigFile {
  projectId?: string;
}

function loadFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
      'utf8',
    );
    const parsed = JSON.parse(raw) as FirebaseConfigFile;
    return parsed.projectId || process.env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
  } catch {
    return process.env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  if (Object.keys(cachedGoogleCerts.certs).length > 0 && Date.now() < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(GOOGLE_SECURETOKEN_CERTS_URL, {
    signal: AbortSignal.timeout(5000),
  });
  if (!resp.ok) {
    throw new Error('Không thể tải chứng chỉ xác thực Google.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number.parseInt(maxAgeMatch[1], 10) : 3600;
  cachedGoogleCerts = {
    certs,
    expiresAt: Date.now() + Math.max(300, maxAgeSec) * 1000,
  };
  return certs;
}

function decodeBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

interface VerifiedFirebasePayload {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebasePayload> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Token không đúng định dạng JWT.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Thuật toán token không hợp lệ.');
  }

  const certs = await getGoogleSecureTokenCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Không tìm thấy khóa công khai phù hợp.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureValid = verifier.verify(certPem, decodeBase64Url(signatureB64));
  if (!signatureValid) {
    throw new Error('Chữ ký token không hợp lệ.');
  }

  const payload = JSON.parse(
    decodeBase64Url(payloadB64).toString('utf8'),
  ) as VerifiedFirebasePayload;
  const nowSec = Math.floor(Date.now() / 1000);

  if (
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300 ||
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0
  ) {
    throw new Error('Token Firebase đã hết hạn hoặc sai dự án.');
  }

  return payload;
}

interface ExpectedOrderEntry {
  orderCode: string;
  totalAmount: number;
  createdAtIso: string;
}

export interface VerifiedPaymentRecord {
  orderCode: string;
  sepayTransactionId: string;
  gateway: string;
  referenceCode: string;
  paidAmount: number;
  transactionDate: string;
  content: string;
  paidAtIso: string;
  source: 'sepay_webhook' | 'sepay_api' | 'admin_reconciled';
}

interface PaymentLedgerState {
  expectedOrders: Record<string, ExpectedOrderEntry>;
  transactionsByOrder: Record<string, VerifiedPaymentRecord>;
  processedTransactionIds: string[];
}

function readLedger(): PaymentLedgerState {
  try {
    if (!fs.existsSync(LEDGER_PATH)) {
      return { expectedOrders: {}, transactionsByOrder: {}, processedTransactionIds: [] };
    }
    const raw = fs.readFileSync(LEDGER_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PaymentLedgerState>;
    return {
      expectedOrders: parsed.expectedOrders || {},
      transactionsByOrder: parsed.transactionsByOrder || {},
      processedTransactionIds: Array.isArray(parsed.processedTransactionIds)
        ? parsed.processedTransactionIds
        : [],
    };
  } catch {
    return { expectedOrders: {}, transactionsByOrder: {}, processedTransactionIds: [] };
  }
}

function writeLedger(state: PaymentLedgerState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Ephemeral serverless environments may disallow persistent writes outside /tmp
  }
}

const ledger: PaymentLedgerState = readLedger();

function safeCompareSecret(provided: string, expected: string): boolean {
  const h1 = crypto.createHash('sha256').update(provided).digest();
  const h2 = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(h1, h2);
}

function isValidOrderCode(code: string): boolean {
  return /^[A-Z0-9\-]{4,32}$/.test(code);
}

function extractOrderCode(rawCode?: unknown, rawContent?: unknown): string | null {
  const candidates = [String(rawCode || ''), String(rawContent || '')];
  for (const text of candidates) {
    const upper = text.toUpperCase();
    const match = upper.match(/HS[- ]?(\d{6})[- ]?(\d{4})/);
    if (match) {
      return `HS-${match[1]}-${match[2]}`;
    }
  }
  const registeredCodes = Object.keys(ledger.expectedOrders);
  const contentUpper = String(rawContent || '').toUpperCase();
  for (const reg of registeredCodes) {
    if (contentUpper.includes(reg.toUpperCase())) {
      return reg;
    }
  }
  return null;
}

function parseSePayDateToIso(rawDate: unknown): string {
  const s = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}$/.test(s)) {
    return `${s.replace(/\s+/, 'T')}+07:00`;
  }
  const d = s ? new Date(s) : new Date();
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function verifySePayWebhookRequest(
  req: Request & { rawBody?: Buffer },
  configuredSecrets: string[],
): boolean {
  const secrets = configuredSecrets.filter(Boolean);
  if (secrets.length === 0) return false;

  // 1. API Key mode: Authorization: Apikey <key> / Bearer <key> / x-api-key
  const authHeader = String(req.headers.authorization || '').trim();
  const xApiKey = String(req.headers['x-api-key'] || '').trim();
  const providedKey = (
    authHeader
      .replace(/^Apikey\s+/i, '')
      .replace(/^Bearer\s+/i, '')
      .trim() || xApiKey
  ).trim();

  if (providedKey) {
    for (const secret of secrets) {
      if (safeCompareSecret(providedKey, secret)) {
        return true;
      }
    }
  }

  // 2. HMAC-SHA256 mode: X-SePay-Signature (+ optional X-SePay-Timestamp)
  const rawSig = String(
    req.headers['x-sepay-signature'] || req.headers['x-signature'] || '',
  ).trim();
  if (!rawSig) return false;

  const normalizedSig = rawSig.replace(/^sha256=/i, '').trim().toLowerCase();
  const timestamp = String(req.headers['x-sepay-timestamp'] || '').trim();
  const rawBodyStr = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body || {});
  const payloadsToCheck = timestamp
    ? [`${timestamp}.${rawBodyStr}`, rawBodyStr]
    : [rawBodyStr];

  for (const secret of secrets) {
    for (const payload of payloadsToCheck) {
      const digest = crypto.createHmac('sha256', secret).update(payload).digest('hex').toLowerCase();
      if (safeCompareSecret(normalizedSig, digest)) {
        return true;
      }
    }
  }

  return false;
}

let lastSePaySyncAt = 0;
let activeSePaySync: Promise<void> | null = null;
const SEPAY_SYNC_COOLDOWN_MS = 2500;
const SEPAY_FORCE_COOLDOWN_MS = 800;

async function syncSePayTransactionsFromApi(force = false): Promise<void> {
  const sepayCfg = getSePayRuntimeConfig();
  const apiToken = sepayCfg.apiToken;
  if (!apiToken) return;

  const now = Date.now();
  const cooldown = force ? SEPAY_FORCE_COOLDOWN_MS : SEPAY_SYNC_COOLDOWN_MS;
  if (now - lastSePaySyncAt < cooldown) {
    return activeSePaySync ?? Promise.resolve();
  }
  if (activeSePaySync) return activeSePaySync;

  activeSePaySync = (async () => {
    lastSePaySyncAt = Date.now();
    const expectedAccount = (process.env.SEPAY_ACCOUNT_NUMBER || '103606120468').trim();

    interface NormalizedSePayTx {
      id: string;
      accountNumber: string;
      va: string;
      amountIn: number;
      content: string;
      code: string;
      referenceNumber: string;
      bankName: string;
      transactionDate: string;
    }

    let items: NormalizedSePayTx[] = [];

    try {
      const v2Resp = await fetch(
        'https://userapi.sepay.vn/v2/transactions?per_page=30&transfer_type=in',
        {
          headers: { Authorization: `Bearer ${apiToken}` },
          signal: AbortSignal.timeout(6000),
        },
      );
      if (v2Resp.ok) {
        const v2Json = (await v2Resp.json()) as {
          status?: string;
          data?: Array<Record<string, unknown>>;
        };
        if (v2Json.status === 'success' && Array.isArray(v2Json.data)) {
          items = v2Json.data.map((tx) => ({
            id: String(tx.id || '').trim(),
            accountNumber: String(tx.account_number || '').trim(),
            va: String(tx.va || '').trim(),
            amountIn: Number(tx.amount_in || 0),
            content: String(tx.transaction_content || ''),
            code: String(tx.code || ''),
            referenceNumber: String(tx.reference_number || ''),
            bankName: String(tx.bank_brand_name || 'VietinBank'),
            transactionDate: String(tx.transaction_date || ''),
          }));
        }
      }
    } catch {
      // Fallback to v1 endpoint below
    }

    if (items.length === 0) {
      try {
        const v1Resp = await fetch('https://my.sepay.vn/userapi/transactions/list?limit=30', {
          headers: { Authorization: `Bearer ${apiToken}` },
          signal: AbortSignal.timeout(6000),
        });
        if (v1Resp.ok) {
          const v1Json = (await v1Resp.json()) as {
            status?: number;
            transactions?: Array<Record<string, unknown>>;
          };
          if (Array.isArray(v1Json.transactions)) {
            items = v1Json.transactions.map((tx) => ({
              id: String(tx.id || '').trim(),
              accountNumber: String(tx.account_number || '').trim(),
              va: String(tx.sub_account || '').trim(),
              amountIn: Number(tx.amount_in || 0),
              content: String(tx.transaction_content || ''),
              code: String(tx.code || ''),
              referenceNumber: String(tx.reference_number || ''),
              bankName: String(tx.bank_brand_name || 'VietinBank'),
              transactionDate: String(tx.transaction_date || ''),
            }));
          }
        }
      } catch {
        // Ignore transient SePay API errors
      }
    }

    if (items.length === 0) return;

    let mutated = false;
    const normalizedExpectedAccount = expectedAccount.replace(/\s+/g, '');
    for (const tx of items) {
      if (!Number.isFinite(tx.amountIn) || tx.amountIn <= 0) continue;
      const normalizedTxAccount = tx.accountNumber.replace(/\s+/g, '');
      const normalizedTxVa = tx.va.replace(/\s+/g, '');
      if (
        normalizedExpectedAccount &&
        normalizedTxAccount &&
        normalizedTxAccount !== normalizedExpectedAccount &&
        normalizedTxVa !== normalizedExpectedAccount
      ) {
        continue;
      }

      const orderCode = extractOrderCode(tx.code, tx.content);
      if (!orderCode) continue;
      if (ledger.transactionsByOrder[orderCode]) continue;

      const expected = ledger.expectedOrders[orderCode];
      if (expected && tx.amountIn < expected.totalAmount) continue;

      ledger.transactionsByOrder[orderCode] = {
        orderCode,
        sepayTransactionId: tx.id || `SPAPI-${Date.now()}`,
        gateway: `${tx.bankName || 'VietinBank'} · SePay`,
        referenceCode: tx.referenceNumber.slice(0, 64),
        paidAmount: Math.round(tx.amountIn),
        transactionDate: tx.transactionDate.slice(0, 48),
        content: tx.content.slice(0, 200),
        paidAtIso: parseSePayDateToIso(tx.transactionDate),
        source: 'sepay_api',
      };
      if (tx.id && !ledger.processedTransactionIds.includes(tx.id)) {
        ledger.processedTransactionIds.push(tx.id);
        if (ledger.processedTransactionIds.length > 500) {
          ledger.processedTransactionIds = ledger.processedTransactionIds.slice(-500);
        }
      }
      mutated = true;
    }

    if (mutated) {
      writeLedger(ledger);
    }
  })().finally(() => {
    activeSePaySync = null;
  });

  return activeSePaySync;
}

async function verifyAdminRequest(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ message: 'Thiếu token xác thực Quản trị viên.' });
    return;
  }
  try {
    const decoded = await verifyFirebaseIdToken(match[1]);
    if (
      decoded.email?.toLowerCase() !== ADMIN_EMAIL ||
      decoded.email_verified !== true
    ) {
      res.status(403).json({ message: 'Tài khoản không có quyền Quản trị viên.' });
      return;
    }
    next();
  } catch {
    res.status(401).json({ message: 'Phiên đăng nhập Quản trị viên không hợp lệ hoặc đã hết hạn.' });
  }
}

// GHN API Helpers & 6-hour Master Data Cache
const GHN_EVENTS_PATH = path.join(DATA_DIR, 'ghn-events.json');

type StoreOrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'SHIPPING'
  | 'DELIVERED'
  | 'CANCELLED';

export interface GhnWebhookEventRecord {
  id: string;
  trackingCode: string;
  clientOrderCode: string;
  shopId: number;
  ghnStatus: string;
  ghnStatusLabel: string;
  mappedStatus: StoreOrderStatus | null;
  type: string;
  description: string;
  reason: string;
  codAmount: number;
  expectedDeliveryTime: string;
  eventTimeIso: string;
  receivedAtIso: string;
  verified: boolean;
  source: 'ghn_webhook' | 'ghn_api' | 'ghn_test_sim';
}

interface GhnLedgerState {
  byTrackingCode: Record<string, GhnWebhookEventRecord>;
  byOrderCode: Record<string, GhnWebhookEventRecord>;
  recentEvents: GhnWebhookEventRecord[];
}

function readGhnLedger(): GhnLedgerState {
  try {
    if (!fs.existsSync(GHN_EVENTS_PATH)) {
      return { byTrackingCode: {}, byOrderCode: {}, recentEvents: [] };
    }
    const raw = fs.readFileSync(GHN_EVENTS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<GhnLedgerState>;
    return {
      byTrackingCode: parsed.byTrackingCode || {},
      byOrderCode: parsed.byOrderCode || {},
      recentEvents: Array.isArray(parsed.recentEvents) ? parsed.recentEvents.slice(0, 80) : [],
    };
  } catch {
    return { byTrackingCode: {}, byOrderCode: {}, recentEvents: [] };
  }
}

function writeGhnLedger(state: GhnLedgerState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(GHN_EVENTS_PATH, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Ephemeral serverless environments may disallow persistent writes outside /tmp
  }
}

const ghnLedger: GhnLedgerState = readGhnLedger();

const GHN_STATUS_LABELS: Record<string, string> = {
  ready_to_pick: 'Chờ bưu tá GHN lấy hàng',
  picking: 'Bưu tá đang đến lấy hàng',
  money_collect_picking: 'Đang tương tác người gửi lấy hàng',
  picked: 'GHN đã nhận kiện hàng',
  storing: 'Hàng đang lưu kho trung chuyển GHN',
  transporting: 'Đang luân chuyển liên vùng',
  sorting: 'Đang phân loại tại bưu cục giao',
  delivering: 'Bưu tá đang đi giao cho khách',
  money_collect_delivering: 'Đang giao hàng & thu hộ COD',
  delivered: 'GHN đã giao thành công',
  delivery_fail: 'Giao hàng chưa thành công (sẽ hẹn lại)',
  waiting_to_return: 'Chờ xác nhận hoàn hàng',
  return: 'Đang chuyển hoàn',
  return_transporting: 'Đang luân chuyển hoàn hàng',
  return_sorting: 'Đang phân loại hoàn hàng',
  returning: 'Đang giao trả lại xưởng',
  return_fail: 'Chuyển hoàn chưa thành công',
  returned: 'Đã hoàn về xưởng',
  cancel: 'Vận đơn đã hủy',
  exception: 'Đơn gặp ngoại lệ xử lý',
  damage: 'Hàng hóa hư hỏng',
  lost: 'Thất lạc hàng hóa',
};

function getGhnStatusLabel(rawStatus: string): string {
  const key = rawStatus.trim().toLowerCase();
  return GHN_STATUS_LABELS[key] || (rawStatus ? `GHN: ${rawStatus}` : 'Cập nhật GHN');
}

function mapGhnStatusToOrderStatus(rawStatus: string): StoreOrderStatus | null {
  const key = rawStatus.trim().toLowerCase();
  if (!key) return null;
  if (key === 'ready_to_pick' || key === 'picking' || key === 'money_collect_picking') {
    return 'PREPARING';
  }
  if (
    key === 'picked' ||
    key === 'storing' ||
    key === 'transporting' ||
    key === 'sorting' ||
    key === 'delivering' ||
    key === 'money_collect_delivering' ||
    key === 'delivery_fail' ||
    key === 'waiting_to_return' ||
    key === 'return' ||
    key === 'return_transporting' ||
    key === 'return_sorting' ||
    key === 'returning' ||
    key === 'return_fail' ||
    key === 'exception' ||
    key === 'damage' ||
    key === 'lost'
  ) {
    return 'SHIPPING';
  }
  if (key === 'delivered') {
    return 'DELIVERED';
  }
  if (key === 'cancel' || key === 'returned') {
    return 'CANCELLED';
  }
  return null;
}

function recordGhnEvent(event: GhnWebhookEventRecord): void {
  if (event.verified) {
    if (event.trackingCode) {
      ghnLedger.byTrackingCode[event.trackingCode] = event;
    }
    if (event.clientOrderCode) {
      ghnLedger.byOrderCode[event.clientOrderCode] = event;
    }
  }
  ghnLedger.recentEvents.unshift(event);
  if (ghnLedger.recentEvents.length > 80) {
    ghnLedger.recentEvents = ghnLedger.recentEvents.slice(0, 80);
  }
  writeGhnLedger(ghnLedger);
}

const GHN_WEBHOOK_SECRET_KEYS = [
  'GHN_WEBHOOK_SECRET',
  'GHN_WEBHOOK_API_KEY',
  'VITE_GHN_WEBHOOK_SECRET',
];

function getGhnConfig() {
  const tokenRes = readEnvWithAliases('GHN_TOKEN', 'VITE_GHN_TOKEN');
  const shopIdRes = readEnvWithAliases('GHN_SHOP_ID', 'VITE_GHN_SHOP_ID');
  const webhookSecrets = readAllUniqueEnvValues(...GHN_WEBHOOK_SECRET_KEYS);
  const webhookSecretRes = readEnvWithAliases(...GHN_WEBHOOK_SECRET_KEYS);
  const token = tokenRes.value;
  const shopIdRaw = shopIdRes.value;
  const shopId = Number.parseInt(shopIdRaw, 10);
  const env = (sanitizeEnvValue(process.env.GHN_ENV) || 'production').toLowerCase();
  const baseUrl =
    env === 'sandbox'
      ? 'https://dev-online-gateway.ghn.vn/shiip/public-api'
      : 'https://online-gateway.ghn.vn/shiip/public-api';
  const fromDistrictId = Number.parseInt(process.env.GHN_FROM_DISTRICT_ID || '1463', 10) || 1463;
  const fromWardCode = (process.env.GHN_FROM_WARD_CODE || '21806').trim();
  return {
    configured: Boolean(token && Number.isFinite(shopId) && shopId > 0),
    hasToken: Boolean(token),
    hasWebhookSecret: webhookSecrets.length > 0,
    webhookSecrets,
    webhookSecretMatchedKey: webhookSecretRes.matchedKey,
    tokenMatchedKey: tokenRes.matchedKey,
    shopIdMatchedKey: shopIdRes.matchedKey,
    token,
    shopId: Number.isFinite(shopId) ? shopId : 0,
    env,
    baseUrl,
    fromDistrictId,
    fromWardCode,
  };
}

function verifyGhnWebhookSecretHeader(req: Request, configuredSecrets: string[]): boolean {
  if (configuredSecrets.length === 0) return false;
  const authHeader = String(req.headers.authorization || '').trim();
  const candidates = [
    String(req.headers['x-ghn-webhook-secret'] || '').trim(),
    String(req.headers['x-webhook-secret'] || '').trim(),
    String(req.headers['x-api-key'] || '').trim(),
    String(req.headers.token || '').trim(),
    authHeader.replace(/^Bearer\s+/i, '').replace(/^Apikey\s+/i, '').trim(),
  ].filter(Boolean);

  for (const provided of candidates) {
    for (const secret of configuredSecrets) {
      if (safeCompareSecret(provided, secret)) {
        return true;
      }
    }
  }
  return false;
}

async function fetchLiveGhnOrderDetail(
  ghn: ReturnType<typeof getGhnConfig>,
  trackingCode: string,
): Promise<{
  ok: boolean;
  status?: string;
  leadtime?: string;
  log?: Array<{ status?: string; updated_date?: string }>;
}> {
  if (!ghn.hasToken || !trackingCode) {
    return { ok: false };
  }
  try {
    const resp = await fetch(`${ghn.baseUrl}/v2/shipping-order/detail`, {
      method: 'POST',
      headers: {
        Token: ghn.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ order_code: trackingCode }),
      signal: AbortSignal.timeout(5500),
    });
    const json = (await resp.json()) as {
      code?: number;
      data?: {
        status?: string;
        leadtime?: string;
        log?: Array<{ status?: string; updated_date?: string }>;
      };
    };
    if (resp.ok && json.code === 200 && json.data) {
      return {
        ok: true,
        status: json.data.status || '',
        leadtime: json.data.leadtime || '',
        log: Array.isArray(json.data.log) ? json.data.log : [],
      };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

interface GhnProvince {
  ProvinceID: number;
  ProvinceName: string;
}
interface GhnDistrict {
  DistrictID: number;
  DistrictName: string;
}
interface GhnWard {
  WardCode: string;
  WardName: string;
}

const FALLBACK_PROVINCES: GhnProvince[] = [
  { ProvinceID: 202, ProvinceName: 'TP. Hồ Chí Minh' },
  { ProvinceID: 201, ProvinceName: 'Hà Nội' },
  { ProvinceID: 203, ProvinceName: 'Đà Nẵng' },
  { ProvinceID: 204, ProvinceName: 'Đồng Nai' },
  { ProvinceID: 205, ProvinceName: 'Bình Dương' },
  { ProvinceID: 224, ProvinceName: 'Hải Phòng' },
  { ProvinceID: 220, ProvinceName: 'Cần Thơ' },
  { ProvinceID: 248, ProvinceName: 'Khánh Hòa' },
];

const cacheProvinces: { data: GhnProvince[] | null; expiresAt: number } = {
  data: null,
  expiresAt: 0,
};
const cacheDistricts = new Map<number, { data: GhnDistrict[]; expiresAt: number }>();
const cacheWards = new Map<number, { data: GhnWard[]; expiresAt: number }>();
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    express.json({
      limit: '512kb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
  app.use(express.urlencoded({ extended: true, limit: '512kb' }));

  // 1. Public Integration Status (no secret values exposed)
  app.get('/api/config/status', (_req, res) => {
    const ghn = getGhnConfig();
    const sepay = getSePayRuntimeConfig();
    const sepayEnvKeyCount = Object.keys(process.env).filter(
      (k) => k.toUpperCase().includes('SEPAY') && Boolean(sanitizeEnvValue(process.env[k])),
    ).length;

    res.json({
      sepayConfigured: sepay.hasWebhookSecret || sepay.hasApiToken,
      sepayWebhookConfigured: sepay.hasWebhookSecret,
      sepayApiConfigured: sepay.hasApiToken,
      sepayAccountNumber: sepay.accountNumber,
      ghnConfigured: ghn.configured,
      ghnTokenConfigured: ghn.hasToken,
      ghnShopIdConfigured: ghn.shopId > 0,
      ghnWebhookSecretConfigured: ghn.hasWebhookSecret,
      ghnEnv: ghn.env,
      fromDistrictId: ghn.fromDistrictId,
      fromWardCode: ghn.fromWardCode,
      appUrl: sanitizeEnvValue(process.env.APP_URL),
      webhookPath: '/api/webhooks/sepay',
      ghnWebhookPath: '/api/webhooks/ghn',
      ghnRecentWebhookCount: ghnLedger.recentEvents.length,
      runtime: process.env.VERCEL ? 'vercel' : 'node',
      vercelEnv: sanitizeEnvValue(process.env.VERCEL_ENV),
      vercelUrl: sanitizeEnvValue(process.env.VERCEL_URL),
      sepayEnvKeyCount,
      matchedKeys: {
        sepayWebhookKey: sepay.webhookMatchedKey,
        sepayApiKey: sepay.apiTokenMatchedKey,
        ghnTokenKey: ghn.tokenMatchedKey,
        ghnShopIdKey: ghn.shopIdMatchedKey,
        ghnWebhookSecretKey: ghn.webhookSecretMatchedKey,
      },
    });
  });

  // 2. Register Order Total for Exact SePay Verification
  app.post('/api/payments/register-order', (req, res) => {
    const orderCode = String(req.body?.orderCode || '').trim().toUpperCase();
    const totalAmount = Number(req.body?.totalAmount);
    if (!isValidOrderCode(orderCode) || !Number.isFinite(totalAmount) || totalAmount < 0) {
      res.status(400).json({ message: 'Thông tin đơn hàng không hợp lệ.' });
      return;
    }
    ledger.expectedOrders[orderCode] = {
      orderCode,
      totalAmount: Math.round(totalAmount),
      createdAtIso: new Date().toISOString(),
    };
    writeLedger(ledger);
    res.json({ ok: true, payment: ledger.transactionsByOrder[orderCode] || null });
  });

  // 3. SePay Webhook Receiver (Supports both API Key & HMAC-SHA256)
  app.post('/api/webhooks/sepay', (req, res) => {
    const sepay = getSePayRuntimeConfig();
    const configuredSecrets = sepay.webhookSecrets;

    if (configuredSecrets.length === 0) {
      res.status(503).json({
        success: false,
        message: 'SEPAY_WEBHOOK_API_KEY chưa được cấu hình trên máy chủ.',
      });
      return;
    }

    if (!verifySePayWebhookRequest(req as Request & { rawBody?: Buffer }, configuredSecrets)) {
      res.status(401).json({
        success: false,
        message: 'Unauthorized SePay Webhook (API Key hoặc chữ ký HMAC-SHA256 không khớp).',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const transferType = String(body.transferType || '').toLowerCase();
    const transferAmount = Number(body.transferAmount || 0);
    const sepayId = String(body.id || '').trim();

    if (transferType !== 'in' || !Number.isFinite(transferAmount) || transferAmount <= 0) {
      res.status(200).json({ success: true, ignored: true });
      return;
    }

    if (sepayId && ledger.processedTransactionIds.includes(sepayId)) {
      res.status(200).json({ success: true, duplicate: true });
      return;
    }

    const orderCode = extractOrderCode(body.code, body.content);
    if (!orderCode) {
      res.status(200).json({ success: true, unmatched: true });
      return;
    }

    const expected = ledger.expectedOrders[orderCode];
    if (expected && transferAmount < expected.totalAmount) {
      res.status(200).json({
        success: true,
        underpaid: true,
        expectedAmount: expected.totalAmount,
        receivedAmount: transferAmount,
      });
      return;
    }

    const verified: VerifiedPaymentRecord = {
      orderCode,
      sepayTransactionId: sepayId || `SP-${Date.now()}`,
      gateway: String(body.gateway || 'VietinBank · SePay').slice(0, 64),
      referenceCode: String(body.referenceCode || '').slice(0, 64),
      paidAmount: Math.round(transferAmount),
      transactionDate: String(body.transactionDate || new Date().toISOString()).slice(0, 48),
      content: String(body.content || '').slice(0, 200),
      paidAtIso: parseSePayDateToIso(body.transactionDate),
      source: 'sepay_webhook',
    };

    ledger.transactionsByOrder[orderCode] = verified;
    if (sepayId) {
      ledger.processedTransactionIds.push(sepayId);
      if (ledger.processedTransactionIds.length > 500) {
        ledger.processedTransactionIds = ledger.processedTransactionIds.slice(-500);
      }
    }
    writeLedger(ledger);
    res.status(200).json({ success: true, orderCode });
  });

  // 4. Buyer / Order Payment Status Polling (Webhook cache + live SePay API sync)
  app.get('/api/payments/:orderCode/status', async (req, res) => {
    const orderCode = String(req.params.orderCode || '').trim().toUpperCase();
    if (!isValidOrderCode(orderCode)) {
      res.status(400).json({ message: 'Mã đơn không hợp lệ.' });
      return;
    }
    const forceSync = String(req.query.force || '') === '1';
    let payment = ledger.transactionsByOrder[orderCode] || null;
    if (!payment) {
      await syncSePayTransactionsFromApi(forceSync);
      payment = ledger.transactionsByOrder[orderCode] || null;
    }
    const sepay = getSePayRuntimeConfig();
    res.json({
      paid: Boolean(payment),
      payment,
      sepayConfigured: sepay.hasWebhookSecret || sepay.hasApiToken,
    });
  });

  // 5. Admin Payment Ledger & Manual Reconciliation Fallback
  app.get('/api/payments/ledger', verifyAdminRequest, async (_req, res) => {
    await syncSePayTransactionsFromApi(true);
    const sepay = getSePayRuntimeConfig();
    const transactions = Object.values(ledger.transactionsByOrder).sort(
      (a, b) => new Date(b.paidAtIso).getTime() - new Date(a.paidAtIso).getTime(),
    );
    res.json({
      sepayConfigured: sepay.hasWebhookSecret || sepay.hasApiToken,
      transactions,
    });
  });

  // 5b. Admin Live SePay API Self-Test (does not expose token values)
  app.post('/api/payments/test-sepay', verifyAdminRequest, async (_req, res) => {
    const sepay = getSePayRuntimeConfig();
    if (!sepay.hasApiToken) {
      res.status(200).json({
        ok: false,
        webhookSecretPresent: sepay.hasWebhookSecret,
        webhookMatchedKey: sepay.webhookMatchedKey,
        apiTokenPresent: false,
        apiMatchedKey: null,
        httpStatus: 0,
        transactionCount: 0,
        message: process.env.VERCEL
          ? `Máy chủ Vercel (${sanitizeEnvValue(process.env.VERCEL_ENV) || 'unknown'}) chưa nhận được biến SEPAY_API_TOKEN.`
          : 'Máy chủ chưa có biến SEPAY_API_TOKEN.',
      });
      return;
    }

    try {
      const v2Resp = await fetch(
        'https://userapi.sepay.vn/v2/transactions?per_page=5&transfer_type=in',
        {
          headers: { Authorization: `Bearer ${sepay.apiToken}` },
          signal: AbortSignal.timeout(7000),
        },
      );
      if (v2Resp.ok) {
        const json = (await v2Resp.json()) as {
          status?: string;
          data?: Array<Record<string, unknown>>;
        };
        if (json.status === 'success' && Array.isArray(json.data)) {
          res.json({
            ok: true,
            webhookSecretPresent: sepay.hasWebhookSecret,
            webhookMatchedKey: sepay.webhookMatchedKey,
            apiTokenPresent: true,
            apiMatchedKey: sepay.apiTokenMatchedKey,
            httpStatus: v2Resp.status,
            transactionCount: json.data.length,
            message: `Kết nối SePay API v2 thành công · Đọc được ${json.data.length} giao dịch tiền vào gần nhất.`,
          });
          return;
        }
      }

      const v1Resp = await fetch('https://my.sepay.vn/userapi/transactions/list?limit=5', {
        headers: { Authorization: `Bearer ${sepay.apiToken}` },
        signal: AbortSignal.timeout(7000),
      });
      if (v1Resp.ok) {
        const v1Json = (await v1Resp.json()) as {
          transactions?: Array<Record<string, unknown>>;
        };
        const count = Array.isArray(v1Json.transactions) ? v1Json.transactions.length : 0;
        res.json({
          ok: true,
          webhookSecretPresent: sepay.hasWebhookSecret,
          webhookMatchedKey: sepay.webhookMatchedKey,
          apiTokenPresent: true,
          apiMatchedKey: sepay.apiTokenMatchedKey,
          httpStatus: v1Resp.status,
          transactionCount: count,
          message: `Kết nối SePay API thành công · Đọc được ${count} giao dịch gần nhất.`,
        });
        return;
      }

      res.json({
        ok: false,
        webhookSecretPresent: sepay.hasWebhookSecret,
        webhookMatchedKey: sepay.webhookMatchedKey,
        apiTokenPresent: true,
        apiMatchedKey: sepay.apiTokenMatchedKey,
        httpStatus: v2Resp.status || v1Resp.status,
        transactionCount: 0,
        message: `SePay từ chối API Token (HTTP ${v2Resp.status || v1Resp.status}). Vui lòng kiểm tra lại giá trị token lấy từ My.SePay.vn → API Access.`,
      });
    } catch {
      res.json({
        ok: false,
        webhookSecretPresent: sepay.hasWebhookSecret,
        webhookMatchedKey: sepay.webhookMatchedKey,
        apiTokenPresent: true,
        apiMatchedKey: sepay.apiTokenMatchedKey,
        httpStatus: 502,
        transactionCount: 0,
        message: 'Không thể kết nối tới máy chủ SePay (timeout hoặc lỗi mạng).',
      });
    }
  });

  app.post('/api/payments/:orderCode/admin-confirm', verifyAdminRequest, (req, res) => {
    const orderCode = String(req.params.orderCode || '').trim().toUpperCase();
    if (!isValidOrderCode(orderCode)) {
      res.status(400).json({ message: 'Mã đơn không hợp lệ.' });
      return;
    }
    const paidAmount = Math.max(0, Math.round(Number(req.body?.amount || 0)));
    const referenceCode = String(req.body?.referenceCode || '').trim().slice(0, 64);
    const gateway = String(req.body?.gateway || 'VietinBank VietQR').trim().slice(0, 64);

    const record: VerifiedPaymentRecord = {
      orderCode,
      sepayTransactionId: `ADM-${Date.now()}`,
      gateway,
      referenceCode: referenceCode || `VIETIN-${orderCode}`,
      paidAmount,
      transactionDate: new Date().toISOString(),
      content: `SEVQR ${orderCode}`,
      paidAtIso: new Date().toISOString(),
      source: 'admin_reconciled',
    };
    ledger.transactionsByOrder[orderCode] = record;
    writeLedger(ledger);
    res.json({ ok: true, payment: record });
  });

  // 6. GHN Master Data Proxies
  app.get('/api/shipping/ghn/provinces', async (_req, res) => {
    const ghn = getGhnConfig();
    if (!ghn.hasToken) {
      res.json({ configured: false, provinces: FALLBACK_PROVINCES });
      return;
    }
    if (cacheProvinces.data && Date.now() < cacheProvinces.expiresAt) {
      res.json({ configured: true, provinces: cacheProvinces.data });
      return;
    }
    try {
      const resp = await fetch(`${ghn.baseUrl}/master-data/province`, {
        headers: { Token: ghn.token, 'Content-Type': 'application/json' },
      });
      const json = (await resp.json()) as { code?: number; data?: GhnProvince[] };
      if (resp.ok && json.code === 200 && Array.isArray(json.data)) {
        const sorted = [...json.data].sort((a, b) =>
          a.ProvinceName.localeCompare(b.ProvinceName, 'vi'),
        );
        cacheProvinces.data = sorted;
        cacheProvinces.expiresAt = Date.now() + CACHE_TTL_MS;
        res.json({ configured: true, provinces: sorted });
        return;
      }
      res.json({ configured: false, provinces: FALLBACK_PROVINCES });
    } catch {
      res.json({ configured: false, provinces: FALLBACK_PROVINCES });
    }
  });

  app.get('/api/shipping/ghn/districts', async (req, res) => {
    const provinceId = Number.parseInt(String(req.query.province_id || ''), 10);
    if (!Number.isFinite(provinceId) || provinceId <= 0) {
      res.status(400).json({ message: 'province_id không hợp lệ.' });
      return;
    }
    const ghn = getGhnConfig();
    if (!ghn.hasToken) {
      res.json({ configured: false, districts: [] });
      return;
    }
    const cached = cacheDistricts.get(provinceId);
    if (cached && Date.now() < cached.expiresAt) {
      res.json({ configured: true, districts: cached.data });
      return;
    }
    try {
      const resp = await fetch(`${ghn.baseUrl}/master-data/district`, {
        method: 'POST',
        headers: { Token: ghn.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ province_id: provinceId }),
      });
      const json = (await resp.json()) as { code?: number; data?: GhnDistrict[] };
      if (resp.ok && json.code === 200 && Array.isArray(json.data)) {
        const sorted = [...json.data].sort((a, b) =>
          a.DistrictName.localeCompare(b.DistrictName, 'vi'),
        );
        cacheDistricts.set(provinceId, { data: sorted, expiresAt: Date.now() + CACHE_TTL_MS });
        res.json({ configured: true, districts: sorted });
        return;
      }
      res.json({ configured: false, districts: [] });
    } catch {
      res.json({ configured: false, districts: [] });
    }
  });

  app.get('/api/shipping/ghn/wards', async (req, res) => {
    const districtId = Number.parseInt(String(req.query.district_id || ''), 10);
    if (!Number.isFinite(districtId) || districtId <= 0) {
      res.status(400).json({ message: 'district_id không hợp lệ.' });
      return;
    }
    const ghn = getGhnConfig();
    if (!ghn.hasToken) {
      res.json({ configured: false, wards: [] });
      return;
    }
    const cached = cacheWards.get(districtId);
    if (cached && Date.now() < cached.expiresAt) {
      res.json({ configured: true, wards: cached.data });
      return;
    }
    try {
      const resp = await fetch(`${ghn.baseUrl}/master-data/ward`, {
        method: 'POST',
        headers: { Token: ghn.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ district_id: districtId }),
      });
      const json = (await resp.json()) as { code?: number; data?: GhnWard[] };
      if (resp.ok && json.code === 200 && Array.isArray(json.data)) {
        const sorted = [...json.data].sort((a, b) =>
          a.WardName.localeCompare(b.WardName, 'vi'),
        );
        cacheWards.set(districtId, { data: sorted, expiresAt: Date.now() + CACHE_TTL_MS });
        res.json({ configured: true, wards: sorted });
        return;
      }
      res.json({ configured: false, wards: [] });
    } catch {
      res.json({ configured: false, wards: [] });
    }
  });

  // 7. GHN Real Shipping Fee Calculation
  app.post('/api/shipping/ghn/fee', async (req, res) => {
    const toDistrictId = Number.parseInt(String(req.body?.toDistrictId || '0'), 10);
    const toWardCode = String(req.body?.toWardCode || '').trim();
    const provinceId = Number.parseInt(String(req.body?.provinceId || '0'), 10);
    const weightGrams = Math.min(50000, Math.max(500, Number(req.body?.weightGrams || 2500)));
    const insuranceValue = Math.min(5000000, Math.max(0, Number(req.body?.insuranceValue || 0)));
    const freeShippingApplied = Boolean(req.body?.freeShippingApplied);

    const ghn = getGhnConfig();

    if (freeShippingApplied) {
      res.json({ configured: ghn.configured, fee: 0, source: 'free_threshold' });
      return;
    }

    const fallbackFee = provinceId === 202 || provinceId === 201 ? 45000 : 85000;

    if (!ghn.configured || !Number.isFinite(toDistrictId) || toDistrictId <= 0 || !toWardCode) {
      res.json({ configured: ghn.configured, fee: fallbackFee, source: 'studio_fallback' });
      return;
    }

    try {
      const resp = await fetch(`${ghn.baseUrl}/v2/shipping-order/fee`, {
        method: 'POST',
        headers: {
          Token: ghn.token,
          ShopId: String(ghn.shopId),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from_district_id: ghn.fromDistrictId,
          from_ward_code: ghn.fromWardCode,
          to_district_id: toDistrictId,
          to_ward_code: toWardCode,
          service_type_id: 2,
          weight: Math.round(weightGrams),
          length: 35,
          width: 30,
          height: 25,
          insurance_value: Math.round(insuranceValue),
        }),
      });
      const json = (await resp.json()) as {
        code?: number;
        data?: { total?: number; service_fee?: number };
      };
      if (resp.ok && json.code === 200 && typeof json.data?.total === 'number') {
        res.json({
          configured: true,
          fee: Math.round(json.data.total),
          serviceFee: json.data.service_fee || json.data.total,
          source: 'ghn_api',
        });
        return;
      }
      res.json({ configured: true, fee: fallbackFee, source: 'studio_fallback' });
    } catch {
      res.json({ configured: true, fee: fallbackFee, source: 'studio_fallback' });
    }
  });

  // 8. Admin: Create Real GHN Waybill
  app.post('/api/shipping/ghn/create', verifyAdminRequest, async (req, res) => {
    const ghn = getGhnConfig();
    if (!ghn.configured) {
      res.status(400).json({
        configured: false,
        message:
          'Chưa cấu hình GHN_TOKEN và GHN_SHOP_ID trên máy chủ. Vui lòng thêm để tạo vận đơn GHN thật.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const orderCode = String(body.orderCode || '').trim();
    const toName = String(body.customerName || '').trim();
    const toPhone = String(body.customerPhone || '').trim();
    const toAddress = String(body.shippingAddress || '').trim();
    const toDistrictId = Number.parseInt(String(body.toDistrictId || '0'), 10);
    const toWardCode = String(body.toWardCode || '').trim();
    const paymentMethod = String(body.paymentMethod || 'COD');
    const isPaid =
      body.isPaid !== undefined ? Boolean(body.isPaid) : paymentMethod === 'BANK_TRANSFER';
    const totalAmount = Math.max(0, Math.round(Number(body.totalAmount || 0)));
    const note = String(body.note || 'Sản phẩm gốm & đèn kiến trúc dễ vỡ, xin nhẹ tay.').slice(
      0,
      200,
    );
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (
      !isValidOrderCode(orderCode) ||
      toName.length < 2 ||
      toPhone.length < 8 ||
      toAddress.length < 5 ||
      !Number.isFinite(toDistrictId) ||
      toDistrictId <= 0 ||
      !toWardCode
    ) {
      res.status(400).json({
        message:
          'Đơn hàng thiếu thông tin Quận/Huyện hoặc Phường/Xã chuẩn GHN để tạo vận đơn tự động.',
      });
      return;
    }

    const ghnItems = rawItems.slice(0, 20).map((it) => {
      const item = it as Record<string, unknown>;
      return {
        name: String(item.name || 'Tác phẩm HIÊN STUDIO').slice(0, 100),
        code: String(item.sku || 'HS').slice(0, 32),
        quantity: Math.max(1, Number(item.quantity || 1)),
        price: Math.max(0, Math.round(Number(item.unitPrice || 0))),
        weight: 1200,
      };
    });

    const totalWeight = Math.min(
      50000,
      Math.max(1000, ghnItems.reduce((s, i) => s + i.quantity * i.weight, 0)),
    );

    try {
      const resp = await fetch(`${ghn.baseUrl}/v2/shipping-order/create`, {
        method: 'POST',
        headers: {
          Token: ghn.token,
          ShopId: String(ghn.shopId),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          payment_type_id: isPaid ? 1 : 2,
          note,
          required_note: 'CHOXEMHANGKHONGTHU',
          client_order_code: orderCode,
          to_name: toName,
          to_phone: toPhone,
          to_address: toAddress,
          to_ward_code: toWardCode,
          to_district_id: toDistrictId,
          cod_amount: isPaid ? 0 : Math.min(50000000, totalAmount),
          weight: totalWeight,
          length: 35,
          width: 30,
          height: 25,
          service_type_id: 2,
          items: ghnItems,
        }),
      });
      const json = (await resp.json()) as {
        code?: number;
        message?: string;
        data?: {
          order_code?: string;
          total_fee?: number;
          expected_delivery_time?: string;
        };
      };
      if (!resp.ok || json.code !== 200 || !json.data?.order_code) {
        res.status(400).json({
          configured: true,
          message: json.message || 'GHN từ chối tạo vận đơn. Vui lòng kiểm tra lại địa chỉ/ShopId.',
        });
        return;
      }
      res.json({
        ok: true,
        trackingCode: json.data.order_code,
        totalFee: json.data.total_fee || 0,
        expectedDeliveryTime: json.data.expected_delivery_time || '',
      });
    } catch {
      res.status(502).json({
        configured: true,
        message: 'Không thể kết nối máy chủ Giao Hàng Nhanh (GHN). Vui lòng thử lại.',
      });
    }
  });

  // 9. Public: Live GHN Order Tracking Detail
  app.post('/api/shipping/ghn/detail', async (req, res) => {
    const trackingCode = String(req.body?.trackingCode || '').trim().toUpperCase();
    if (!/^[A-Z0-9\-]{4,32}$/.test(trackingCode)) {
      res.status(400).json({ message: 'Mã vận đơn không hợp lệ.' });
      return;
    }
    const ghn = getGhnConfig();
    const webhookMatch = ghnLedger.byTrackingCode[trackingCode];

    if (!ghn.hasToken) {
      if (webhookMatch) {
        res.json({
          configured: true,
          status: webhookMatch.ghnStatus,
          ghnStatusLabel: webhookMatch.ghnStatusLabel,
          mappedStatus: webhookMatch.mappedStatus,
          expectedDeliveryTime: webhookMatch.expectedDeliveryTime || '',
          log: [
            {
              status: webhookMatch.ghnStatus,
              updated_date: webhookMatch.eventTimeIso,
            },
          ],
          source: webhookMatch.source,
        });
        return;
      }
      res.json({ configured: false });
      return;
    }

    const detail = await fetchLiveGhnOrderDetail(ghn, trackingCode);
    if (detail.ok && detail.status) {
      const mapped = mapGhnStatusToOrderStatus(detail.status);
      res.json({
        configured: true,
        status: detail.status,
        ghnStatusLabel: getGhnStatusLabel(detail.status),
        mappedStatus: mapped,
        expectedDeliveryTime: detail.leadtime || webhookMatch?.expectedDeliveryTime || '',
        log: detail.log || [],
        source: 'ghn_api',
      });
      return;
    }

    if (webhookMatch) {
      res.json({
        configured: true,
        status: webhookMatch.ghnStatus,
        ghnStatusLabel: webhookMatch.ghnStatusLabel,
        mappedStatus: webhookMatch.mappedStatus,
        expectedDeliveryTime: webhookMatch.expectedDeliveryTime || '',
        log: [
          {
            status: webhookMatch.ghnStatus,
            updated_date: webhookMatch.eventTimeIso,
          },
        ],
        source: webhookMatch.source,
      });
      return;
    }

    res.json({ configured: true, notFound: true });
  });

  // 10. GHN Webhook Receiver (Order Status Callback)
  const handleGhnWebhook = async (req: Request, res: Response) => {
    const ghn = getGhnConfig();
    if (ghn.hasWebhookSecret && !verifyGhnWebhookSecretHeader(req, ghn.webhookSecrets)) {
      res.status(401).json({
        success: false,
        message: 'Unauthorized GHN Webhook (GHN_WEBHOOK_SECRET không khớp).',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rawTracking = String(body.OrderCode || body.order_code || '').trim().toUpperCase();
    const rawClientCode = String(
      body.ClientOrderCode || body.client_order_code || '',
    )
      .trim()
      .toUpperCase();
    const rawStatus = String(body.Status || body.status || '').trim().toLowerCase();
    const bodyShopId = Number(body.ShopID || body.shop_id || 0);

    if (!rawTracking && !rawClientCode && !rawStatus) {
      // Allow GHN portal URL reachability ping
      res.status(200).json({ success: true, ping: true });
      return;
    }

    if (ghn.shopId > 0 && Number.isFinite(bodyShopId) && bodyShopId > 0 && bodyShopId !== ghn.shopId) {
      res.status(403).json({
        success: false,
        message: 'ShopID trong webhook không khớp với GHN_SHOP_ID đang cấu hình.',
      });
      return;
    }

    const safeTracking = /^[A-Z0-9\-]{2,32}$/.test(rawTracking) ? rawTracking : '';
    const safeClientCode = isValidOrderCode(rawClientCode) ? rawClientCode : '';
    let authoritativeStatus = rawStatus.slice(0, 48);
    let expectedDeliveryTime = '';
    let verified = ghn.hasWebhookSecret;

    // Cross-verify against GHN API when GHN_WEBHOOK_SECRET is not set
    if (!verified && ghn.hasToken && safeTracking) {
      const liveDetail = await fetchLiveGhnOrderDetail(ghn, safeTracking);
      if (liveDetail.ok && liveDetail.status) {
        authoritativeStatus = liveDetail.status.trim().toLowerCase().slice(0, 48);
        expectedDeliveryTime = liveDetail.leadtime || '';
        verified = true;
      }
    }

    const mappedStatus = mapGhnStatusToOrderStatus(authoritativeStatus);
    const eventTimeRaw = String(body.Time || body.time || '').trim();
    const parsedTime = eventTimeRaw ? new Date(eventTimeRaw) : new Date();
    const eventTimeIso = Number.isNaN(parsedTime.getTime())
      ? new Date().toISOString()
      : parsedTime.toISOString();

    const eventRecord: GhnWebhookEventRecord = {
      id: `GHN-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
      trackingCode: safeTracking,
      clientOrderCode: safeClientCode,
      shopId: Number.isFinite(bodyShopId) ? bodyShopId : 0,
      ghnStatus: authoritativeStatus || 'unknown',
      ghnStatusLabel: getGhnStatusLabel(authoritativeStatus),
      mappedStatus,
      type: String(body.Type || body.type || 'switch_status').slice(0, 32),
      description: String(body.Description || body.description || '').slice(0, 200),
      reason: String(body.Reason || body.reason || '').slice(0, 200),
      codAmount: Math.max(0, Math.round(Number(body.CODAmount || 0) || 0)),
      expectedDeliveryTime,
      eventTimeIso,
      receivedAtIso: new Date().toISOString(),
      verified,
      source: 'ghn_webhook',
    };

    recordGhnEvent(eventRecord);
    res.status(200).json({
      success: true,
      verified,
      trackingCode: eventRecord.trackingCode,
      clientOrderCode: eventRecord.clientOrderCode,
      ghnStatus: eventRecord.ghnStatus,
      mappedStatus: eventRecord.mappedStatus,
    });
  };

  app.post('/api/webhooks/ghn', (req, res) => {
    void handleGhnWebhook(req, res);
  });

  // Compatibility alias if developer.ghn.vn still points to /api/webhooks
  app.post('/api/webhooks', (req, res) => {
    void handleGhnWebhook(req, res);
  });

  // 11. Admin: GHN Connection & ShopID Diagnostic Self-Test
  app.post('/api/shipping/ghn/test', verifyAdminRequest, async (_req, res) => {
    const ghn = getGhnConfig();
    if (!ghn.hasToken) {
      res.json({
        ok: false,
        ghnEnv: ghn.env,
        tokenValid: false,
        shopIdConfigured: ghn.shopId > 0,
        shopIdMatched: false,
        shops: [],
        message: process.env.VERCEL
          ? `Máy chủ Vercel (${sanitizeEnvValue(process.env.VERCEL_ENV) || 'unknown'}) chưa nhận được biến GHN_TOKEN.`
          : 'Máy chủ chưa có biến GHN_TOKEN.',
      });
      return;
    }

    try {
      const shopResp = await fetch(`${ghn.baseUrl}/v2/shop/all?offset=0&limit=20`, {
        method: 'GET',
        headers: { Token: ghn.token, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(7000),
      });
      const shopJson = (await shopResp.json()) as {
        code?: number;
        message?: string;
        data?: {
          shops?: Array<{
            _id?: number;
            name?: string;
            phone?: string;
            address?: string;
            status?: number;
          }>;
        };
      };

      if (!shopResp.ok || shopJson.code !== 200) {
        res.json({
          ok: false,
          ghnEnv: ghn.env,
          tokenValid: false,
          shopIdConfigured: ghn.shopId > 0,
          shopIdMatched: false,
          shops: [],
          message:
            ghn.env === 'production'
              ? `GHN Production từ chối token (${shopJson.message || `HTTP ${shopResp.status}`}). Nếu bạn đang dùng token từ developer.ghn.vn (Staging), hãy thêm biến GHN_ENV=sandbox trên Vercel.`
              : `GHN ${ghn.env} từ chối token (${shopJson.message || `HTTP ${shopResp.status}`}).`,
        });
        return;
      }

      const rawShops = Array.isArray(shopJson.data?.shops) ? shopJson.data.shops : [];
      const shops = rawShops.map((s) => ({
        shopId: Number(s._id || 0),
        name: String(s.name || 'Cửa hàng GHN'),
        phone: String(s.phone || ''),
        address: String(s.address || ''),
      }));
      const shopIdMatched = ghn.shopId > 0 && shops.some((s) => s.shopId === ghn.shopId);

      let message = `Kết nối GHN (${ghn.env === 'sandbox' ? 'Thử nghiệm Staging' : 'Thực tế Production'}) thành công · Tìm thấy ${shops.length} cửa hàng.`;
      if (ghn.shopId <= 0) {
        message += ' Chưa nhập GHN_SHOP_ID — hãy chọn đúng ShopID trong danh sách bên dưới.';
      } else if (!shopIdMatched && shops.length > 0) {
        message += ` Lưu ý: GHN_SHOP_ID hiện tại (${ghn.shopId}) chưa khớp danh sách shop của token này.`;
      }

      res.json({
        ok: ghn.shopId > 0 ? shopIdMatched || shops.length === 0 : false,
        ghnEnv: ghn.env,
        tokenValid: true,
        shopIdConfigured: ghn.shopId > 0,
        shopIdMatched,
        shops,
        message,
      });
    } catch {
      res.json({
        ok: false,
        ghnEnv: ghn.env,
        tokenValid: false,
        shopIdConfigured: ghn.shopId > 0,
        shopIdMatched: false,
        shops: [],
        message: 'Không thể kết nối tới máy chủ Giao Hàng Nhanh (timeout hoặc lỗi mạng).',
      });
    }
  });

  // 12. Admin: Recent GHN Webhook Events Log
  app.get('/api/shipping/ghn/webhook-logs', verifyAdminRequest, (_req, res) => {
    const ghn = getGhnConfig();
    res.json({
      ghnEnv: ghn.env,
      ghnConfigured: ghn.configured,
      ghnWebhookSecretConfigured: ghn.hasWebhookSecret,
      events: ghnLedger.recentEvents.slice(0, 25),
    });
  });

  // 13. Admin: Sync Orders From Verified GHN Webhooks & Live GHN API
  app.post('/api/shipping/ghn/sync', verifyAdminRequest, async (req, res) => {
    const ghn = getGhnConfig();
    interface SyncTarget {
      orderId: string;
      orderCode: string;
      trackingCode: string;
      currentStatus: string;
    }
    const rawOrders: unknown[] = Array.isArray(req.body?.orders) ? req.body.orders : [];
    const targets: SyncTarget[] = rawOrders.slice(0, 40).map((item: unknown) => {
      const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        orderId: String(rec.orderId || '').trim(),
        orderCode: String(rec.orderCode || '').trim().toUpperCase(),
        trackingCode: String(rec.trackingCode || '').trim().toUpperCase(),
        currentStatus: String(rec.status || '').trim().toUpperCase(),
      };
    });

    interface SyncUpdateItem {
      orderId: string;
      orderCode: string;
      trackingCode: string;
      ghnStatus: string;
      ghnStatusLabel: string;
      mappedStatus: StoreOrderStatus | null;
      expectedDeliveryTime: string;
      updatedAtIso: string;
      source: 'ghn_webhook' | 'ghn_api' | 'ghn_test_sim';
    }

    const updates: SyncUpdateItem[] = [];
    const batchSize = 5;

    for (let i = 0; i < targets.length; i += batchSize) {
      const slice = targets.slice(i, i + batchSize);
      const batchResults = await Promise.all(
        slice.map(async (ord: SyncTarget): Promise<SyncUpdateItem | null> => {
          if (!ord.orderId || !ord.orderCode) return null;

          const webhookByTrack = ord.trackingCode
            ? ghnLedger.byTrackingCode[ord.trackingCode]
            : undefined;
          const webhookByCode = ghnLedger.byOrderCode[ord.orderCode];
          const webhookEvent = webhookByTrack || webhookByCode;

          let liveDetail: Awaited<ReturnType<typeof fetchLiveGhnOrderDetail>> | null = null;
          if (ghn.hasToken && ord.trackingCode) {
            liveDetail = await fetchLiveGhnOrderDetail(ghn, ord.trackingCode);
          }

          if (liveDetail?.ok && liveDetail.status) {
            const liveMapped = mapGhnStatusToOrderStatus(liveDetail.status);
            // If a test simulation event is newer than live API for the same order in sandbox, prefer test sim
            if (
              webhookEvent &&
              webhookEvent.source === 'ghn_test_sim' &&
              ghn.env === 'sandbox'
            ) {
              return {
                orderId: ord.orderId,
                orderCode: ord.orderCode,
                trackingCode: ord.trackingCode || webhookEvent.trackingCode,
                ghnStatus: webhookEvent.ghnStatus,
                ghnStatusLabel: webhookEvent.ghnStatusLabel,
                mappedStatus: webhookEvent.mappedStatus,
                expectedDeliveryTime: webhookEvent.expectedDeliveryTime || liveDetail.leadtime || '',
                updatedAtIso: webhookEvent.receivedAtIso,
                source: 'ghn_test_sim',
              };
            }
            return {
              orderId: ord.orderId,
              orderCode: ord.orderCode,
              trackingCode: ord.trackingCode,
              ghnStatus: liveDetail.status,
              ghnStatusLabel: getGhnStatusLabel(liveDetail.status),
              mappedStatus: liveMapped,
              expectedDeliveryTime: liveDetail.leadtime || '',
              updatedAtIso: new Date().toISOString(),
              source: 'ghn_api',
            };
          }

          if (webhookEvent && webhookEvent.verified) {
            return {
              orderId: ord.orderId,
              orderCode: ord.orderCode,
              trackingCode: ord.trackingCode || webhookEvent.trackingCode,
              ghnStatus: webhookEvent.ghnStatus,
              ghnStatusLabel: webhookEvent.ghnStatusLabel,
              mappedStatus: webhookEvent.mappedStatus,
              expectedDeliveryTime: webhookEvent.expectedDeliveryTime || '',
              updatedAtIso: webhookEvent.receivedAtIso,
              source: webhookEvent.source,
            };
          }

          return null;
        }),
      );

      for (const item of batchResults) {
        if (item) updates.push(item);
      }
    }

    res.json({
      ok: true,
      configured: ghn.configured,
      ghnEnv: ghn.env,
      checkedCount: targets.length,
      updates,
    });
  });

  // 14. Admin: Safe Webhook Test Simulation (for Staging / Dry-Run Testing)
  app.post('/api/shipping/ghn/simulate-webhook', verifyAdminRequest, (req, res) => {
    const ghn = getGhnConfig();
    const body = (req.body || {}) as Record<string, unknown>;
    const orderCode = String(body.orderCode || '').trim().toUpperCase();
    const trackingCode = String(body.trackingCode || '').trim().toUpperCase();
    const ghnStatus = String(body.ghnStatus || '').trim().toLowerCase();

    if (!isValidOrderCode(orderCode)) {
      res.status(400).json({ message: 'Mã đơn hàng thử nghiệm không hợp lệ.' });
      return;
    }
    const mappedStatus = mapGhnStatusToOrderStatus(ghnStatus);
    if (!mappedStatus) {
      res.status(400).json({ message: 'Trạng thái GHN thử nghiệm không hợp lệ.' });
      return;
    }

    const safeTracking = /^[A-Z0-9\-]{2,32}$/.test(trackingCode)
      ? trackingCode
      : `TEST-${orderCode.slice(-6)}`;

    const eventRecord: GhnWebhookEventRecord = {
      id: `SIM-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
      trackingCode: safeTracking,
      clientOrderCode: orderCode,
      shopId: ghn.shopId || 0,
      ghnStatus,
      ghnStatusLabel: getGhnStatusLabel(ghnStatus),
      mappedStatus,
      type: 'switch_status',
      description: `[TEST MÔ PHỎNG] ${getGhnStatusLabel(ghnStatus)}`,
      reason: '',
      codAmount: 0,
      expectedDeliveryTime: '',
      eventTimeIso: new Date().toISOString(),
      receivedAtIso: new Date().toISOString(),
      verified: true,
      source: 'ghn_test_sim',
    };

    recordGhnEvent(eventRecord);
    res.json({
      ok: true,
      event: eventRecord,
    });
  });

  return app;
}

const app = createApiApp();

export default app;
