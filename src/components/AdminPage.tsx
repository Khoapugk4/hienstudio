import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Landmark,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import firebaseConfig from '../../firebase-applet-config.json';
import { formatDateTime, formatShortDate, formatVnd } from '../lib/format';
import type {
  ActivityLogRecord,
  AfterSalesStatus,
  AuthErrorState,
  ChatThreadRecord,
  CustomerCrmTag,
  CustomerNoteRecord,
  InquiryRecord,
  InquiryStatus,
  OrderRecord,
  OrderStatus,
  PaymentLedgerRecord,
  Product,
  ProductCategory,
  ProductReview,
  ProductVariant,
  ShippingEventRecord,
  StoreSettingsRecord,
  VoucherRecord,
} from '../types/store';
import { AdminAnalyticsPanel } from './admin/AdminAnalyticsPanel';
import { AdminChatPanel } from './admin/AdminChatPanel';
import { AdminCrmInquiriesPanel } from './admin/AdminCrmInquiriesPanel';
import { AdminDatabasePanel } from './admin/AdminDatabasePanel';
import { AdminVoucherPanel } from './admin/AdminVoucherPanel';

interface LedgerEntry {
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

interface AdminPageProps {
  isSignedIn: boolean;
  isAdmin: boolean;
  userEmail: string;
  authError: AuthErrorState | null;
  products: Product[];
  orders: OrderRecord[];
  reviews: ProductReview[];
  vouchers: VoucherRecord[];
  inquiries: InquiryRecord[];
  chats: ChatThreadRecord[];
  paymentLedger: PaymentLedgerRecord[];
  shippingEvents: ShippingEventRecord[];
  activityLogs: ActivityLogRecord[];
  storeSettings: StoreSettingsRecord;
  customerNotes: Record<string, CustomerNoteRecord>;
  salesByKey: Record<string, number>;
  onSignIn: () => void;
  onClearAuthError: () => void;
  onBackToStore: () => void;
  onGetAdminToken: () => Promise<string | null>;
  onUpdateOrder: (
    orderId: string,
    patch: {
      status?: OrderStatus;
      carrier?: string;
      trackingCode?: string;
      expectedDeliveryIso?: string;
      adminNote?: string;
    },
  ) => Promise<void>;
  onResolveAfterSales: (
    orderId: string,
    status: AfterSalesStatus,
    adminResponse: string,
  ) => Promise<void>;
  onConfirmOrderPayment: (
    orderId: string,
    orderCode: string,
    payment: {
      paidAmount: number;
      paidAtIso: string;
      gateway: string;
      referenceCode: string;
    },
  ) => Promise<void>;
  onAttachGhnShipment: (
    orderId: string,
    orderCode: string,
    shipment: {
      trackingCode: string;
      carrier: string;
      expectedDeliveryIso?: string;
    },
  ) => Promise<void>;
  onSyncOrdersFromGhn: (options?: {
    silent?: boolean;
  }) => Promise<{ checked: number; updated: number }>;
  onSaveProductOverride: (product: Product) => Promise<void>;
  onDeleteReview: (reviewId: string) => Promise<void>;
  onSaveVoucher: (voucher: VoucherRecord) => Promise<void>;
  onDeleteVoucher: (code: string) => Promise<void>;
  onUpdateInquiryStatus: (inquiryId: string, status: InquiryStatus) => Promise<void>;
  onDeleteInquiry: (inquiryId: string) => Promise<void>;
  onMarkChatRead: (chatId: string) => Promise<void>;
  onSendAdminReply: (input: {
    chatId: string;
    text: string;
    files: File[];
    onFileProgress?: (index: number, pct: number) => void;
  }) => Promise<void>;
  onSaveStoreSettings: (patch: {
    deletedVoucherCodes?: string[];
    announcementEnabled?: boolean;
    announcementText?: string;
  }) => Promise<void>;
  onSaveCustomerNote: (input: {
    customerKey: string;
    customerName: string;
    customerPhone: string;
    note: string;
    tag: CustomerCrmTag;
  }) => Promise<void>;
  onSyncServerDataToFirestore: () => Promise<{
    paymentSynced: number;
    shippingSynced: number;
  }>;
  onRecordDatabaseBackup: () => Promise<void>;
}

interface GhnWebhookLogEntry {
  id: string;
  trackingCode: string;
  clientOrderCode: string;
  ghnStatus: string;
  ghnStatusLabel: string;
  mappedStatus: OrderStatus | null;
  description: string;
  receivedAtIso: string;
  verified: boolean;
  source: 'ghn_webhook' | 'ghn_api' | 'ghn_test_sim';
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  PREPARING: 'Đang chuẩn bị',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã hủy',
};

const AFTER_SALES_STATUS_LABELS: Record<AfterSalesStatus, string> = {
  REQUESTED: 'Chờ duyệt',
  APPROVED: 'Đã chấp nhận',
  COMPLETED: 'Hoàn tất',
  REJECTED: 'Từ chối',
};

export function AdminPage({
  isSignedIn,
  isAdmin,
  userEmail,
  authError,
  products,
  orders,
  reviews,
  vouchers,
  inquiries,
  chats,
  paymentLedger,
  shippingEvents,
  activityLogs,
  storeSettings,
  customerNotes,
  salesByKey,
  onSignIn,
  onClearAuthError,
  onBackToStore,
  onGetAdminToken,
  onUpdateOrder,
  onResolveAfterSales,
  onConfirmOrderPayment,
  onAttachGhnShipment,
  onSyncOrdersFromGhn,
  onSaveProductOverride,
  onDeleteReview,
  onSaveVoucher,
  onDeleteVoucher,
  onUpdateInquiryStatus,
  onDeleteInquiry,
  onMarkChatRead,
  onSendAdminReply,
  onSaveStoreSettings,
  onSaveCustomerNote,
  onSyncServerDataToFirestore,
  onRecordDatabaseBackup,
}: AdminPageProps) {
  const [activeTab, setActiveTab] = useState<
    | 'analytics'
    | 'orders'
    | 'messages'
    | 'products'
    | 'vouchers'
    | 'crm'
    | 'reviews'
    | 'database'
  >('analytics');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<
    'ALL' | 'AFTER_SALES' | OrderStatus
  >('ALL');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [adminNoteDrafts, setAdminNoteDrafts] = useState<Record<string, string>>({});
  const [carrierDrafts, setCarrierDrafts] = useState<Record<string, string>>({});
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});
  const [afterSalesResponseDrafts, setAfterSalesResponseDrafts] = useState<
    Record<string, string>
  >({});
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [resolvingAfterSalesId, setResolvingAfterSalesId] = useState<string | null>(null);
  const [confirmingPayOrderId, setConfirmingPayOrderId] = useState<string | null>(null);
  const [creatingGhnOrderId, setCreatingGhnOrderId] = useState<string | null>(null);
  const [orderActionNotices, setOrderActionNotices] = useState<Record<string, string>>({});
  const [printOrder, setPrintOrder] = useState<OrderRecord | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const printBackdropMouseDownRef = useRef(false);

  // Server Integration Status & SePay Ledger
  const [integrationStatus, setIntegrationStatus] = useState<{
    sepayConfigured: boolean;
    sepayWebhookConfigured: boolean;
    sepayApiConfigured: boolean;
    sepayAccountNumber: string;
    ghnConfigured: boolean;
    ghnTokenConfigured: boolean;
    ghnShopIdConfigured: boolean;
    ghnWebhookSecretConfigured: boolean;
    ghnEnv: string;
    ghnRecentWebhookCount: number;
    fromDistrictId: number;
    fromWardCode: string;
    appUrl: string;
    runtime: string;
    vercelEnv: string;
    sepayEnvKeyCount: number;
    matchedKeys: {
      sepayWebhookKey: string | null;
      sepayApiKey: string | null;
      ghnTokenKey: string | null;
      ghnShopIdKey: string | null;
      ghnWebhookSecretKey: string | null;
    };
  }>({
    sepayConfigured: false,
    sepayWebhookConfigured: false,
    sepayApiConfigured: false,
    sepayAccountNumber: '103606120468',
    ghnConfigured: false,
    ghnTokenConfigured: false,
    ghnShopIdConfigured: false,
    ghnWebhookSecretConfigured: false,
    ghnEnv: 'production',
    ghnRecentWebhookCount: 0,
    fromDistrictId: 1463,
    fromWardCode: '21806',
    appUrl: '',
    runtime: 'node',
    vercelEnv: '',
    sepayEnvKeyCount: 0,
    matchedKeys: {
      sepayWebhookKey: null,
      sepayApiKey: null,
      ghnTokenKey: null,
      ghnShopIdKey: null,
      ghnWebhookSecretKey: null,
    },
  });
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [checkingConfig, setCheckingConfig] = useState(false);
  const [configFetchError, setConfigFetchError] = useState<string | null>(null);
  const [testingSepayApi, setTestingSepayApi] = useState(false);
  const [sepayTestResult, setSepayTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [testingGhnApi, setTestingGhnApi] = useState(false);
  const [ghnTestResult, setGhnTestResult] = useState<{
    ok: boolean;
    ghnEnv: string;
    message: string;
    shops: Array<{ shopId: number; name: string; phone: string; address: string }>;
  } | null>(null);
  const [syncingGhnOrders, setSyncingGhnOrders] = useState(false);
  const [ghnSyncSummary, setGhnSyncSummary] = useState<string | null>(null);
  const [ghnWebhookLogs, setGhnWebhookLogs] = useState<GhnWebhookLogEntry[]>([]);
  const [simOrderCode, setSimOrderCode] = useState('');
  const [simGhnStatus, setSimGhnStatus] = useState('delivering');
  const [simulatingWebhook, setSimulatingWebhook] = useState(false);
  const [showLedger, setShowLedger] = useState(false);
  const [ledgerTransactions, setLedgerTransactions] = useState<LedgerEntry[]>([]);
  const [loadingLedger, setLoadingLedger] = useState(false);

  // Review filter
  const [reviewRatingFilter, setReviewRatingFilter] = useState<number>(0);

  // Product editor state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [draftProduct, setDraftProduct] = useState<Product | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productNotice, setProductNotice] = useState<string | null>(null);

  // Create new product state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newSku, setNewSku] = useState('');
  const [newName, setNewName] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newCategory, setNewCategory] =
    useState<Exclude<ProductCategory, 'Tất cả'>>('Gốm thủ công');
  const [newPrice, setNewPrice] = useState('2500000');
  const [newImage, setNewImage] = useState('');
  const [newDimensions, setNewDimensions] = useState('');
  const [newVariantLabel, setNewVariantLabel] = useState('Phiên bản tiêu chuẩn');
  const [newVariantSwatch, setNewVariantSwatch] = useState('#141413');
  const [newVariantStock, setNewVariantStock] = useState('5');

  const unreadChatCount = useMemo(
    () => chats.reduce((s, c) => s + (c.unreadByAdmin || 0), 0),
    [chats],
  );

  const kpis = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'CANCELLED');
    const totalRevenue = validOrders.reduce((s, o) => s + o.totalAmount, 0);
    const pendingCount = orders.filter(
      (o) =>
        o.status === 'PENDING' || o.status === 'CONFIRMED' || o.status === 'PREPARING',
    ).length;
    const totalStock = products.reduce(
      (s, p) => s + p.variants.reduce((vs, v) => vs + v.stock, 0),
      0,
    );
    const lowStockVariants = products.reduce(
      (s, p) => s + p.variants.filter((v) => v.stock <= 3).length,
      0,
    );
    const newInquiries = inquiries.filter((i) => i.status === 'NEW').length;
    return {
      totalRevenue,
      totalOrders: orders.length,
      pendingCount,
      totalStock,
      lowStockVariants,
      newInquiries,
      totalInquiries: inquiries.length,
    };
  }, [orders, products, inquiries]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((ord) => {
      if (orderStatusFilter === 'AFTER_SALES') {
        if (!ord.afterSalesRequest) return false;
      } else if (orderStatusFilter !== 'ALL' && ord.status !== orderStatusFilter) {
        return false;
      }
      if (q) {
        const hay = `${ord.orderCode} ${ord.customerName} ${ord.customerPhone} ${ord.trackingCode || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const filteredReviews = useMemo(() => {
    if (reviewRatingFilter === 0) return reviews;
    return reviews.filter((r) => r.rating === reviewRatingFilter);
  }, [reviews, reviewRatingFilter]);

  const fetchIntegrationStatus = useCallback(async () => {
    setCheckingConfig(true);
    setConfigFetchError(null);
    try {
      const r = await fetch('/api/config/status');
      if (!r.ok) {
        setConfigFetchError(
          `Máy chủ API (/api/config/status) phản hồi lỗi HTTP ${r.status}. Nếu đang dùng Vercel, hãy kiểm tra lại deployment hoặc Runtime Logs trên Vercel.`,
        );
        setShowSetupGuide(true);
        return;
      }
      const data = (await r.json()) as {
        sepayConfigured?: boolean;
        sepayWebhookConfigured?: boolean;
        sepayApiConfigured?: boolean;
        sepayAccountNumber?: string;
        ghnConfigured?: boolean;
        ghnTokenConfigured?: boolean;
        ghnShopIdConfigured?: boolean;
        ghnWebhookSecretConfigured?: boolean;
        ghnEnv?: string;
        ghnRecentWebhookCount?: number;
        fromDistrictId?: number;
        fromWardCode?: string;
        appUrl?: string;
        runtime?: string;
        vercelEnv?: string;
        sepayEnvKeyCount?: number;
        matchedKeys?: {
          sepayWebhookKey?: string | null;
          sepayApiKey?: string | null;
          ghnTokenKey?: string | null;
          ghnShopIdKey?: string | null;
          ghnWebhookSecretKey?: string | null;
        };
      };
      const next = {
        sepayConfigured: Boolean(data.sepayConfigured),
        sepayWebhookConfigured: Boolean(data.sepayWebhookConfigured),
        sepayApiConfigured: Boolean(data.sepayApiConfigured),
        sepayAccountNumber: data.sepayAccountNumber || '103606120468',
        ghnConfigured: Boolean(data.ghnConfigured),
        ghnTokenConfigured: Boolean(data.ghnTokenConfigured),
        ghnShopIdConfigured: Boolean(data.ghnShopIdConfigured),
        ghnWebhookSecretConfigured: Boolean(data.ghnWebhookSecretConfigured),
        ghnEnv: data.ghnEnv || 'production',
        ghnRecentWebhookCount: Number(data.ghnRecentWebhookCount || 0),
        fromDistrictId: Number(data.fromDistrictId || 1463),
        fromWardCode: data.fromWardCode || '21806',
        appUrl: data.appUrl || '',
        runtime: data.runtime || 'node',
        vercelEnv: data.vercelEnv || '',
        sepayEnvKeyCount: Number(data.sepayEnvKeyCount || 0),
        matchedKeys: {
          sepayWebhookKey: data.matchedKeys?.sepayWebhookKey || null,
          sepayApiKey: data.matchedKeys?.sepayApiKey || null,
          ghnTokenKey: data.matchedKeys?.ghnTokenKey || null,
          ghnShopIdKey: data.matchedKeys?.ghnShopIdKey || null,
          ghnWebhookSecretKey: data.matchedKeys?.ghnWebhookSecretKey || null,
        },
      };
      setIntegrationStatus(next);
    } catch {
      setConfigFetchError(
        'Không thể kết nối tới /api/config/status trên máy chủ. Vui lòng kiểm tra lại cấu hình triển khai.',
      );
      setShowSetupGuide(true);
    } finally {
      setCheckingConfig(false);
    }
  }, []);

  const loadGhnWebhookLogs = useCallback(async () => {
    try {
      const token = await onGetAdminToken();
      if (!token) return;
      const resp = await fetch('/api/shipping/ghn/webhook-logs', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as { events?: GhnWebhookLogEntry[] };
      setGhnWebhookLogs(Array.isArray(data.events) ? data.events : []);
    } catch {
      // Ignore transient log fetch failures
    }
  }, [onGetAdminToken]);

  const handleTestSepayApi = useCallback(async () => {
    setTestingSepayApi(true);
    setSepayTestResult(null);
    try {
      const token = await onGetAdminToken();
      if (!token) {
        setSepayTestResult({
          ok: false,
          message: 'Phiên đăng nhập Quản trị viên đã hết hạn. Vui lòng đăng nhập lại.',
        });
        return;
      }
      const resp = await fetch('/api/payments/test-sepay', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        setSepayTestResult({
          ok: false,
          message: `Máy chủ phản hồi lỗi HTTP ${resp.status} khi kiểm tra SePay API.`,
        });
        return;
      }
      const data = (await resp.json()) as { ok?: boolean; message?: string };
      setSepayTestResult({
        ok: Boolean(data.ok),
        message: data.message || 'Đã hoàn tất kiểm tra kết nối SePay.',
      });
    } catch {
      setSepayTestResult({
        ok: false,
        message: 'Không thể gọi API kiểm tra SePay từ trình duyệt.',
      });
    } finally {
      setTestingSepayApi(false);
    }
  }, [onGetAdminToken]);

  const handleTestGhnApi = useCallback(async () => {
    setTestingGhnApi(true);
    setGhnTestResult(null);
    try {
      const token = await onGetAdminToken();
      if (!token) {
        setGhnTestResult({
          ok: false,
          ghnEnv: integrationStatus.ghnEnv,
          message: 'Phiên đăng nhập Quản trị viên đã hết hạn. Vui lòng đăng nhập lại.',
          shops: [],
        });
        return;
      }
      const resp = await fetch('/api/shipping/ghn/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        setGhnTestResult({
          ok: false,
          ghnEnv: integrationStatus.ghnEnv,
          message: `Máy chủ phản hồi lỗi HTTP ${resp.status} khi kiểm tra GHN API.`,
          shops: [],
        });
        return;
      }
      const data = (await resp.json()) as {
        ok?: boolean;
        ghnEnv?: string;
        message?: string;
        shops?: Array<{ shopId: number; name: string; phone: string; address: string }>;
      };
      setGhnTestResult({
        ok: Boolean(data.ok),
        ghnEnv: data.ghnEnv || integrationStatus.ghnEnv,
        message: data.message || 'Đã hoàn tất kiểm tra GHN.',
        shops: Array.isArray(data.shops) ? data.shops : [],
      });
    } catch {
      setGhnTestResult({
        ok: false,
        ghnEnv: integrationStatus.ghnEnv,
        message: 'Không thể gọi API kiểm tra GHN từ trình duyệt.',
        shops: [],
      });
    } finally {
      setTestingGhnApi(false);
    }
  }, [onGetAdminToken, integrationStatus.ghnEnv]);

  const handleSyncGhnNow = useCallback(
    async (silent = false) => {
      setSyncingGhnOrders(true);
      if (!silent) setGhnSyncSummary(null);
      try {
        const res = await onSyncOrdersFromGhn({ silent });
        if (!silent) {
          setGhnSyncSummary(
            res.updated > 0
              ? `Đã đồng bộ tự động ${res.updated} đơn hàng từ GHN.`
              : `Đã kiểm tra ${res.checked} đơn đang xử lý — trạng thái hiện đã khớp với GHN.`,
          );
        }
        if (showSetupGuide) {
          void loadGhnWebhookLogs();
        }
      } catch {
        if (!silent) {
          setGhnSyncSummary('Không thể đồng bộ trạng thái từ GHN lúc này.');
        }
      } finally {
        setSyncingGhnOrders(false);
      }
    },
    [onSyncOrdersFromGhn, showSetupGuide, loadGhnWebhookLogs],
  );

  const handleSimulateGhnWebhook = useCallback(async () => {
    const targetCode = (simOrderCode || orders[0]?.orderCode || '').trim().toUpperCase();
    if (!targetCode) {
      setGhnSyncSummary('Chưa có đơn hàng nào để chạy thử nghiệm Webhook GHN.');
      return;
    }
    const matchedOrder = orders.find((o) => o.orderCode.toUpperCase() === targetCode);
    setSimulatingWebhook(true);
    setGhnSyncSummary(null);
    try {
      const token = await onGetAdminToken();
      if (!token) return;
      const resp = await fetch('/api/shipping/ghn/simulate-webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orderCode: targetCode,
          trackingCode: matchedOrder?.trackingCode || '',
          ghnStatus: simGhnStatus,
        }),
      });
      if (!resp.ok) {
        const err = (await resp.json().catch(() => ({}))) as { message?: string };
        setGhnSyncSummary(err.message || 'Không thể chạy test mô phỏng Webhook GHN.');
        return;
      }
      const syncRes = await onSyncOrdersFromGhn({ silent: false });
      await loadGhnWebhookLogs();
      setGhnSyncSummary(
        `[TEST] Đã nhận webhook GHN "${simGhnStatus}" cho đơn #${targetCode} (${syncRes.updated > 0 ? 'đã tự động cập nhật trạng thái đơn' : 'đã ghi nhận log'}).`,
      );
    } finally {
      setSimulatingWebhook(false);
    }
  }, [simOrderCode, simGhnStatus, orders, onGetAdminToken, onSyncOrdersFromGhn, loadGhnWebhookLogs]);

  useEffect(() => {
    if (!isAdmin) return;
    void fetchIntegrationStatus();
  }, [isAdmin, fetchIntegrationStatus]);

  useEffect(() => {
    if (!isAdmin || activeTab !== 'orders') return;
    if (!simOrderCode && orders.length > 0) {
      setSimOrderCode(orders[0].orderCode);
    }
  }, [isAdmin, activeTab, orders, simOrderCode]);

  useEffect(() => {
    if (!isAdmin || activeTab !== 'orders' || !showSetupGuide) return;
    void loadGhnWebhookLogs();
  }, [isAdmin, activeTab, showSetupGuide, loadGhnWebhookLogs]);

  useEffect(() => {
    if (!isAdmin || activeTab !== 'orders') return;
    const hasSyncableOrders = orders.some(
      (o) =>
        o.status !== 'DELIVERED' &&
        o.status !== 'CANCELLED' &&
        (Boolean(o.trackingCode) || integrationStatus.ghnRecentWebhookCount > 0),
    );
    if (!hasSyncableOrders) return;

    void onSyncOrdersFromGhn({ silent: true }).catch(() => undefined);
    const timer = window.setInterval(() => {
      void onSyncOrdersFromGhn({ silent: true }).catch(() => undefined);
    }, 30000);
    return () => window.clearInterval(timer);
  }, [
    isAdmin,
    activeTab,
    orders,
    integrationStatus.ghnRecentWebhookCount,
    onSyncOrdersFromGhn,
  ]);

  const copyConfigText = (id: string, val: string) => {
    void navigator.clipboard?.writeText(val);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const loadSepayLedger = useCallback(async () => {
    setLoadingLedger(true);
    try {
      const mergedMap = new Map<string, LedgerEntry>();
      paymentLedger.forEach((tx) => {
        mergedMap.set(tx.orderCode, {
          orderCode: tx.orderCode,
          sepayTransactionId: tx.sepayTransactionId,
          gateway: tx.gateway,
          referenceCode: tx.referenceCode,
          paidAmount: tx.paidAmount,
          transactionDate: tx.transactionDate,
          content: tx.content,
          paidAtIso: tx.paidAtIso,
          source: tx.source,
        });
      });

      const token = await onGetAdminToken();
      if (token) {
        const resp = await fetch('/api/payments/ledger', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (resp.ok) {
          const data = (await resp.json()) as { transactions?: LedgerEntry[] };
          const serverList = Array.isArray(data.transactions) ? data.transactions : [];
          serverList.forEach((tx) => mergedMap.set(tx.orderCode, tx));
        }
      }

      const combined = Array.from(mergedMap.values()).sort(
        (a, b) => new Date(b.paidAtIso).getTime() - new Date(a.paidAtIso).getTime(),
      );
      setLedgerTransactions(combined);
    } finally {
      setLoadingLedger(false);
    }
  }, [onGetAdminToken, paymentLedger]);

  useEffect(() => {
    if (isAdmin && activeTab === 'orders' && showLedger) {
      void loadSepayLedger();
    }
  }, [isAdmin, activeTab, showLedger, loadSepayLedger]);

  const startEditProduct = (product: Product) => {
    setEditingProductId(product.id);
    setDraftProduct(JSON.parse(JSON.stringify(product)) as Product);
    setProductNotice(null);
  };

  const handleSaveDraftProduct = async () => {
    if (!draftProduct) return;
    if (draftProduct.variants.length === 0) {
      setProductNotice('Sản phẩm phải có ít nhất 1 phiên bản.');
      return;
    }
    setSavingProduct(true);
    setProductNotice(null);
    try {
      await onSaveProductOverride(draftProduct);
      setEditingProductId(null);
      setDraftProduct(null);
      setProductNotice(`Đã cập nhật "${draftProduct.name}" và đồng bộ tồn kho lên Firestore.`);
    } catch {
      setProductNotice('Không thể lưu thay đổi sản phẩm. Vui lòng thử lại.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    const cleanSku = newSku.trim().toUpperCase();
    const numericPrice = Math.max(0, Number(newPrice) || 0);
    const numericStock = Math.max(0, Math.min(999, Math.round(Number(newVariantStock) || 0)));
    if (cleanName.length < 2 || cleanSku.length < 2) {
      setProductNotice('Vui lòng nhập đầy đủ mã SKU và tên sản phẩm.');
      return;
    }

    const id = `custom_${Date.now()}`;
    const created: Product = {
      id,
      sku: cleanSku,
      name: cleanName,
      subtitle: newSubtitle.trim() || 'Chế tác giới hạn tại xưởng HIÊN STUDIO',
      category: newCategory,
      price: numericPrice,
      image: newImage.trim() || undefined,
      editionNote: 'Mới mở bán',
      active: true,
      featuredRank: products.length + 1,
      materials: ['Gốm sa thạch'],
      dimensions: newDimensions.trim() || 'Theo tiêu chuẩn xưởng',
      weight: '2.0 kg',
      leadTime: 'Giao trong 2–4 ngày',
      careGuide: 'Lau khô bằng khăn mềm.',
      description: newSubtitle.trim() || 'Sản phẩm mới từ xưởng chế tác HIÊN STUDIO.',
      craftStory: 'Sản xuất thủ công theo đơn đặt hàng tại xưởng.',
      variants: [
        {
          id: `${id}_v1`,
          label: newVariantLabel.trim() || 'Phiên bản tiêu chuẩn',
          material: 'Hoàn thiện tiêu chuẩn',
          swatchHex: newVariantSwatch || '#141413',
          priceDelta: 0,
          stock: numericStock,
          image: newImage.trim() || undefined,
        },
      ],
      specs: [{ label: 'Xuất xứ', value: 'HIÊN STUDIO' }],
      baseRating: 5.0,
      baseReviewCount: 0,
    };

    setSavingProduct(true);
    setProductNotice(null);
    try {
      await onSaveProductOverride(created);
      setShowCreateForm(false);
      setNewSku('');
      setNewName('');
      setNewSubtitle('');
      setNewImage('');
      setNewDimensions('');
      setProductNotice(`Đã thêm sản phẩm mới "${created.name}".`);
    } catch {
      setProductNotice('Không thể tạo sản phẩm mới.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleExportOrdersCsv = () => {
    const header = [
      'Ma don',
      'Ngay dat',
      'Trang thai',
      'Khach hang',
      'SDT',
      'Dia chi giao hang',
      'Tinh / Thanh pho',
      'Phuong thuc',
      'Trang thai thanh toan',
      'Don vi van chuyen',
      'Ma van don',
      'Ma giam gia',
      'Tong thanh toan',
    ];
    const rows = filteredOrders.map((o) => {
      const fullAddr = [o.shippingAddress, o.shippingWardName, o.shippingDistrictName]
        .filter(Boolean)
        .join(', ');
      return [
        o.orderCode,
        formatShortDate(o.createdAtIso),
        STATUS_LABELS[o.status],
        `"${o.customerName.replace(/"/g, '""')}"`,
        `"${o.customerPhone}"`,
        `"${fullAddr.replace(/"/g, '""')}"`,
        `"${o.city.replace(/"/g, '""')}"`,
        o.paymentMethod,
        o.paymentStatus || (o.paymentMethod === 'COD' ? 'COD_PENDING' : 'UNPAID'),
        `"${(o.carrier || '').replace(/"/g, '""')}"`,
        `"${(o.trackingCode || '').replace(/"/g, '""')}"`,
        o.voucherCode || '',
        o.totalAmount,
      ];
    });
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hien-studio-don-hang.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openExpandOrder = (ord: OrderRecord) => {
    if (expandedOrderId === ord.id) {
      setExpandedOrderId(null);
      return;
    }
    setExpandedOrderId(ord.id);
    setAdminNoteDrafts((prev) => ({
      ...prev,
      [ord.id]: ord.adminNote || '',
    }));
    setCarrierDrafts((prev) => ({
      ...prev,
      [ord.id]: ord.carrier || 'Giao Hàng Nhanh (GHN)',
    }));
    setTrackingDrafts((prev) => ({
      ...prev,
      [ord.id]: ord.trackingCode || '',
    }));
    setAfterSalesResponseDrafts((prev) => ({
      ...prev,
      [ord.id]: ord.afterSalesRequest?.adminResponse || '',
    }));
  };

  const handleResolveOrderAfterSales = async (
    orderId: string,
    status: AfterSalesStatus,
  ) => {
    setResolvingAfterSalesId(orderId);
    try {
      await onResolveAfterSales(
        orderId,
        status,
        afterSalesResponseDrafts[orderId] || '',
      );
      setOrderActionNotices((prev) => ({
        ...prev,
        [orderId]: `Đã cập nhật yêu cầu Đổi/Trả sang trạng thái: ${AFTER_SALES_STATUS_LABELS[status]}.`,
      }));
    } finally {
      setResolvingAfterSalesId(null);
    }
  };

  const handleSaveOrderFulfillment = async (orderId: string) => {
    const note = adminNoteDrafts[orderId];
    const carrier = carrierDrafts[orderId];
    const trackingCode = trackingDrafts[orderId];
    setSavingOrderId(orderId);
    try {
      await onUpdateOrder(orderId, {
        ...(note !== undefined ? { adminNote: note.trim() } : {}),
        ...(carrier !== undefined ? { carrier: carrier.trim() } : {}),
        ...(trackingCode !== undefined ? { trackingCode: trackingCode.trim() } : {}),
      });
      setOrderActionNotices((prev) => ({
        ...prev,
        [orderId]: 'Đã lưu thông tin vận đơn & ghi chú xưởng.',
      }));
    } finally {
      setSavingOrderId(null);
    }
  };

  const handleAdminConfirmPayment = async (ord: OrderRecord) => {
    setConfirmingPayOrderId(ord.id);
    setOrderActionNotices((prev) => ({ ...prev, [ord.id]: '' }));
    try {
      const token = await onGetAdminToken();
      if (!token) {
        setOrderActionNotices((prev) => ({
          ...prev,
          [ord.id]: 'Không lấy được phiên xác thực Quản trị viên.',
        }));
        return;
      }
      const resp = await fetch(
        `/api/payments/${encodeURIComponent(ord.orderCode)}/admin-confirm`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            amount: ord.totalAmount,
            gateway: 'VietinBank VietQR',
          }),
        },
      );
      const json = (await resp.json()) as {
        ok?: boolean;
        message?: string;
        payment?: {
          paidAmount: number;
          paidAtIso: string;
          gateway: string;
          referenceCode: string;
        };
      };
      if (!resp.ok || !json.payment) {
        setOrderActionNotices((prev) => ({
          ...prev,
          [ord.id]: json.message || 'Không thể xác nhận thanh toán.',
        }));
        return;
      }
      await onConfirmOrderPayment(ord.id, ord.orderCode, {
        paidAmount: json.payment.paidAmount || ord.totalAmount,
        paidAtIso: json.payment.paidAtIso,
        gateway: json.payment.gateway,
        referenceCode: json.payment.referenceCode,
      });
      setOrderActionNotices((prev) => ({
        ...prev,
        [ord.id]: `Đã xác nhận nhận đủ ${formatVnd(ord.totalAmount)} cho đơn #${ord.orderCode}.`,
      }));
      if (showLedger) void loadSepayLedger();
    } finally {
      setConfirmingPayOrderId(null);
    }
  };

  const handleCreateGhnWaybill = async (ord: OrderRecord) => {
    setCreatingGhnOrderId(ord.id);
    setOrderActionNotices((prev) => ({ ...prev, [ord.id]: '' }));
    try {
      const token = await onGetAdminToken();
      if (!token) {
        setOrderActionNotices((prev) => ({
          ...prev,
          [ord.id]: 'Không lấy được phiên xác thực Quản trị viên.',
        }));
        return;
      }
      const resp = await fetch('/api/shipping/ghn/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orderCode: ord.orderCode,
          customerName: ord.customerName,
          customerPhone: ord.customerPhone,
          shippingAddress: ord.shippingAddress,
          toDistrictId: ord.shippingDistrictId || 0,
          toWardCode: ord.shippingWardCode || '',
          paymentMethod: ord.paymentMethod,
          isPaid: ord.paymentStatus === 'PAID',
          totalAmount: ord.totalAmount,
          note: ord.note,
          items: ord.items,
        }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        message?: string;
        trackingCode?: string;
        expectedDeliveryTime?: string;
      };
      if (!resp.ok || !json.trackingCode) {
        setOrderActionNotices((prev) => ({
          ...prev,
          [ord.id]:
            json.message ||
            'Không thể đẩy đơn sang GHN. Bạn vẫn có thể nhập mã vận đơn thủ công bên dưới.',
        }));
        return;
      }
      const carrierName = 'Giao Hàng Nhanh (GHN)';
      await onAttachGhnShipment(ord.id, ord.orderCode, {
        trackingCode: json.trackingCode,
        carrier: carrierName,
        expectedDeliveryIso: json.expectedDeliveryTime || undefined,
      });
      setCarrierDrafts((prev) => ({ ...prev, [ord.id]: carrierName }));
      setTrackingDrafts((prev) => ({ ...prev, [ord.id]: json.trackingCode! }));
      setOrderActionNotices((prev) => ({
        ...prev,
        [ord.id]: `Đã tạo vận đơn GHN thật thành công: ${json.trackingCode}`,
      }));
    } finally {
      setCreatingGhnOrderId(null);
    }
  };

  return (
    <section className="mx-auto max-w-[1320px] px-4 sm:px-8 py-8 sm:py-12 space-y-8">
      {/* Top Admin Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCDCD6] pb-5">
        <h1 className="font-display text-3xl font-semibold text-[#141413]">
          Quản trị HIÊN STUDIO
        </h1>
        <button
          type="button"
          onClick={onBackToStore}
          className="h-10 px-4 border border-[#141413] bg-white text-xs font-medium text-[#141413] hover:bg-[#141413] hover:text-white transition-colors inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Cửa hàng</span>
        </button>
      </div>

      {/* Auth / Role Gate */}
      {!isAdmin ? (
        <div className="bg-white border border-[#DCDCD6] p-8 sm:p-12 max-w-2xl space-y-4">
          <div className="flex items-center gap-3 text-[#1B43D6]">
            <ShieldAlert className="w-6 h-6 shrink-0" />
            <h2 className="font-display text-2xl font-semibold text-[#141413]">
              Yêu cầu quyền Quản trị viên
            </h2>
          </div>
          {!isSignedIn ? (
            <p className="text-sm text-[#5A5A54] leading-relaxed">
              Vui lòng đăng nhập bằng tài khoản Google Quản trị viên được cấp quyền để truy cập
              doanh thu, điều phối đơn hàng, cập nhật tồn kho và kiểm duyệt đánh giá.
            </p>
          ) : (
            <p className="text-sm text-[#5A5A54] leading-relaxed">
              Tài khoản hiện tại (<span className="font-mono-tabular">{userEmail}</span>) không có
              quyền quản trị xưởng. Vui lòng chuyển sang tài khoản Quản trị viên được cấp quyền.
            </p>
          )}

          {authError && (
            <div className="p-4 border border-red-300 bg-red-50/70 space-y-2.5 text-xs text-[#141413]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-red-800">
                  Lỗi đăng nhập ({authError.code})
                </span>
                <button
                  type="button"
                  onClick={onClearAuthError}
                  className="text-[#5A5A54] hover:text-[#141413] cursor-pointer"
                >
                  Đóng
                </button>
              </div>
              <p className="text-[#3A3A35] leading-relaxed">{authError.message}</p>
              {authError.code === 'auth/unauthorized-domain' && (
                <div className="pt-2 border-t border-red-200 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[#5A5A54]">Tên miền cần thêm:</span>
                    <code className="px-2 py-1 bg-white border border-[#DCDCD6] font-mono-tabular">
                      {authError.domain}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(authError.domain);
                        setCopiedDomain(true);
                        setTimeout(() => setCopiedDomain(false), 1800);
                      }}
                      className="px-2.5 py-1 bg-white border border-[#DCDCD6] hover:border-[#141413] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedDomain ? 'Đã chép' : 'Chép tên miền'}</span>
                    </button>
                  </div>
                  <a
                    href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#1B43D6] font-medium hover:underline"
                  >
                    <span>Mở Firebase Authentication → Authorized domains</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={onSignIn}
              className="px-5 py-2.5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] transition-colors cursor-pointer"
            >
              Đăng nhập tài khoản Quản trị
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="px-5 py-2.5 border border-[#DCDCD6] bg-[#F4F4F1] text-xs font-medium text-[#141413] cursor-pointer"
            >
              Về trang bán hàng
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 border border-[#DCDCD6] bg-white divide-y lg:divide-y-0 min-[420px]:divide-x divide-[#DCDCD6]">
            <div className="p-4 sm:p-5 min-w-0">
              <p className="text-xs text-[#5A5A54]">Doanh thu</p>
              <p className="mt-1.5 font-mono-tabular text-lg sm:text-2xl font-semibold text-[#141413] break-words">
                {formatVnd(kpis.totalRevenue)}
              </p>
            </div>
            <div className="p-4 sm:p-5 min-w-0">
              <p className="text-xs text-[#5A5A54]">Đơn hàng</p>
              <p className="mt-1.5 font-mono-tabular text-lg sm:text-2xl font-semibold text-[#141413]">
                {kpis.totalOrders}
              </p>
              {kpis.pendingCount > 0 && (
                <p className="mt-1 text-xs text-[#1B43D6]">{kpis.pendingCount} chờ xử lý</p>
              )}
            </div>
            <div className="p-4 sm:p-5 min-w-0">
              <p className="text-xs text-[#5A5A54]">Tồn kho</p>
              <p className="mt-1.5 font-mono-tabular text-lg sm:text-2xl font-semibold text-[#141413]">
                {kpis.totalStock}
              </p>
              {kpis.lowStockVariants > 0 && (
                <p className="mt-1 text-xs text-amber-700">{kpis.lowStockVariants} sắp hết (≤ 3)</p>
              )}
            </div>
            <div className="p-4 sm:p-5 min-w-0">
              <p className="text-xs text-[#5A5A54]">Yêu cầu khách</p>
              <p className="mt-1.5 font-mono-tabular text-lg sm:text-2xl font-semibold text-[#141413]">
                {kpis.totalInquiries}
              </p>
              {kpis.newInquiries > 0 && (
                <p className="mt-1 text-xs text-[#1B43D6]">{kpis.newInquiries} chưa xử lý</p>
              )}
            </div>
          </div>

          {/* Admin Section Tabs */}
          <div className="flex flex-nowrap sm:flex-wrap items-center gap-2 border-b border-[#DCDCD6] pb-3 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'analytics', label: 'Doanh thu' },
                { id: 'orders', label: `Đơn hàng (${orders.length})` },
                {
                  id: 'messages',
                  label:
                    unreadChatCount > 0
                      ? `Tin nhắn (${unreadChatCount} mới)`
                      : `Tin nhắn (${chats.length})`,
                },
                { id: 'products', label: `Sản phẩm (${products.length})` },
                { id: 'vouchers', label: `Mã ưu đãi (${vouchers.length})` },
                { id: 'crm', label: `Khách hàng (${inquiries.length})` },
                { id: 'reviews', label: `Đánh giá (${reviews.length})` },
                { id: 'database', label: 'Cơ sở dữ liệu' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === t.id
                    ? 'bg-[#141413] text-white'
                    : t.id === 'messages' && unreadChatCount > 0
                      ? 'bg-[#1B43D6]/10 text-[#1B43D6] border border-[#1B43D6]/40 hover:bg-[#1B43D6] hover:text-white'
                      : 'bg-[#EAEAE5] text-[#4A4A44] hover:text-[#141413]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* TAB 1: ANALYTICS */}
          {activeTab === 'analytics' && (
            <AdminAnalyticsPanel
              orders={orders}
              products={products}
              onJumpToProduct={(pid) => {
                const target = products.find((p) => p.id === pid);
                setActiveTab('products');
                if (target) startEditProduct(target);
              }}
            />
          )}

          {/* TAB 2: ORDERS & FULFILLMENT */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              {/* Compact Integration Readiness + GHN Sync + SePay Ledger Toggle */}
              <div className="px-4 py-3 bg-white border border-[#DCDCD6] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="text-[#5A5A54]">
                    SePay:{' '}
                    <strong
                      className={
                        integrationStatus.sepayConfigured ? 'text-emerald-700' : 'text-amber-700'
                      }
                    >
                      {integrationStatus.sepayConfigured ? 'Đã kết nối' : 'Chưa cấu hình'}
                    </strong>
                  </span>
                  <span className="text-[#DCDCD6]">|</span>
                  <span className="text-[#5A5A54]">
                    GHN:{' '}
                    <strong
                      className={
                        integrationStatus.ghnConfigured
                          ? integrationStatus.ghnEnv === 'sandbox'
                            ? 'text-[#1B43D6]'
                            : 'text-emerald-700'
                          : 'text-[#5A5A54]'
                      }
                    >
                      {integrationStatus.ghnConfigured
                        ? integrationStatus.ghnEnv === 'sandbox'
                          ? 'Thử nghiệm (Staging)'
                          : 'Thực tế (Production)'
                        : 'Chưa cấu hình'}
                    </strong>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={syncingGhnOrders}
                    onClick={() => void handleSyncGhnNow(false)}
                    className="h-8 px-3 border border-[#DCDCD6] bg-white text-[#141413] text-xs font-medium hover:border-[#141413] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingGhnOrders ? 'animate-spin' : ''}`} />
                    <span>{syncingGhnOrders ? 'Đang đồng bộ...' : 'Đồng bộ GHN'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSetupGuide((v) => !v)}
                    className={`h-8 px-3 border text-xs font-medium cursor-pointer transition-colors ${
                      showSetupGuide
                        ? 'bg-[#1B43D6] text-white border-[#1B43D6]'
                        : 'bg-white text-[#5A5A54] border-[#DCDCD6] hover:border-[#141413] hover:text-[#141413]'
                    }`}
                  >
                    {showSetupGuide ? 'Ẩn cấu hình API' : 'Cấu hình API'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLedger((v) => !v)}
                    className={`h-8 px-3 border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      showLedger
                        ? 'bg-[#141413] text-white border-[#141413]'
                        : 'bg-white text-[#141413] border-[#141413] hover:bg-[#141413] hover:text-white'
                    }`}
                  >
                    <Landmark className="w-3.5 h-3.5" />
                    <span>{showLedger ? 'Ẩn sổ đối soát' : 'Sổ đối soát SePay'}</span>
                  </button>
                </div>
              </div>

              {ghnSyncSummary && (
                <div className="px-4 py-2.5 bg-white border border-[#1B43D6]/40 text-xs text-[#1B43D6] flex items-center justify-between gap-2">
                  <span>{ghnSyncSummary}</span>
                  <button
                    type="button"
                    onClick={() => setGhnSyncSummary(null)}
                    className="text-[#5A5A54] hover:text-[#141413] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {showSetupGuide && (
                <div className="bg-white border border-[#DCDCD6] p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#ECECE7]">
                    <span className="font-semibold text-[#141413]">
                      Trạng thái biến môi trường ({integrationStatus.runtime === 'vercel' ? `Vercel · ${integrationStatus.vercelEnv || 'production'}` : 'Server'})
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={testingSepayApi}
                        onClick={() => void handleTestSepayApi()}
                        className="h-8 px-2.5 border border-[#1B43D6] text-[#1B43D6] hover:bg-[#1B43D6] hover:text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3 h-3 ${testingSepayApi ? 'animate-spin' : ''}`} />
                        <span>Kiểm tra SePay API</span>
                      </button>
                      <button
                        type="button"
                        disabled={testingGhnApi}
                        onClick={() => void handleTestGhnApi()}
                        className="h-8 px-2.5 border border-[#141413] text-[#141413] hover:bg-[#141413] hover:text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Truck className={`w-3 h-3 ${testingGhnApi ? 'animate-pulse' : ''}`} />
                        <span>{testingGhnApi ? 'Đang kiểm tra...' : 'Kiểm tra GHN API'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={checkingConfig}
                        onClick={() => void fetchIntegrationStatus()}
                        className="h-8 px-2.5 border border-[#DCDCD6] hover:border-[#141413] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3 h-3 ${checkingConfig ? 'animate-spin' : ''}`} />
                        <span>Làm mới</span>
                      </button>
                    </div>
                  </div>

                  {sepayTestResult && (
                    <div
                      className={`p-2.5 border text-xs ${
                        sepayTestResult.ok
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-red-50 border-red-300 text-red-900'
                      }`}
                    >
                      {sepayTestResult.message}
                    </div>
                  )}

                  {ghnTestResult && (
                    <div
                      className={`p-2.5 border text-xs space-y-2 ${
                        ghnTestResult.ok
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-amber-50 border-amber-300 text-amber-900'
                      }`}
                    >
                      <p className="font-medium">{ghnTestResult.message}</p>
                      {ghnTestResult.shops.length > 0 && (
                        <div className="space-y-1 pt-1 border-t border-black/10">
                          <p className="text-[11px] font-semibold">
                            Danh sách ShopID của tài khoản GHN ({ghnTestResult.ghnEnv}):
                          </p>
                          {ghnTestResult.shops.map((sh) => (
                            <div
                              key={sh.shopId}
                              className="flex flex-wrap items-center justify-between gap-2 bg-white/80 px-2.5 py-1.5 border border-black/10"
                            >
                              <span>
                                <strong className="font-mono-tabular text-[#1B43D6]">
                                  ShopID: {sh.shopId}
                                </strong>{' '}
                                — {sh.name} {sh.phone ? `(${sh.phone})` : ''}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyConfigText(`shop-${sh.shopId}`, String(sh.shopId))}
                                className="px-2 py-0.5 bg-white border border-[#DCDCD6] hover:border-[#141413] text-[11px] cursor-pointer"
                              >
                                {copiedKey === `shop-${sh.shopId}` ? 'Đã chép' : 'Chép ShopID'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {configFetchError && (
                    <div className="p-2.5 bg-red-50 border border-red-300 text-red-900 text-xs">
                      {configFetchError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[#F9F9F7] border border-[#ECECE7]">
                      <span className="text-[#5A5A54]">Webhook SePay:</span>
                      <div className="flex items-center gap-2">
                        <code className="font-mono-tabular text-[#1B43D6] break-all">
                          {(integrationStatus.appUrl ||
                            (typeof window !== 'undefined' ? window.location.origin : '')) +
                            '/api/webhooks/sepay'}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            copyConfigText(
                              'webhook',
                              (integrationStatus.appUrl ||
                                (typeof window !== 'undefined' ? window.location.origin : '')) +
                                '/api/webhooks/sepay',
                            )
                          }
                          className="px-2 py-1 bg-white border border-[#DCDCD6] hover:border-[#141413] inline-flex items-center gap-1 cursor-pointer text-[11px]"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedKey === 'webhook' ? 'Đã chép' : 'Chép'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[#F9F9F7] border border-[#ECECE7]">
                      <span className="text-[#5A5A54]">Webhook GHN:</span>
                      <div className="flex items-center gap-2">
                        <code className="font-mono-tabular text-[#1B43D6] break-all">
                          {(integrationStatus.appUrl ||
                            (typeof window !== 'undefined' ? window.location.origin : '')) +
                            '/api/webhooks/ghn'}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            copyConfigText(
                              'ghn-webhook',
                              (integrationStatus.appUrl ||
                                (typeof window !== 'undefined' ? window.location.origin : '')) +
                                '/api/webhooks/ghn',
                            )
                          }
                          className="px-2 py-1 bg-white border border-[#DCDCD6] hover:border-[#141413] inline-flex items-center gap-1 cursor-pointer text-[11px]"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedKey === 'ghn-webhook' ? 'Đã chép' : 'Chép'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    {[
                      { key: 'SEPAY_WEBHOOK_API_KEY', ok: integrationStatus.sepayWebhookConfigured },
                      { key: 'SEPAY_API_TOKEN', ok: integrationStatus.sepayApiConfigured },
                      { key: 'GHN_TOKEN', ok: integrationStatus.ghnTokenConfigured },
                      { key: 'GHN_SHOP_ID', ok: integrationStatus.ghnShopIdConfigured },
                      {
                        key: `GHN_ENV=${integrationStatus.ghnEnv}`,
                        ok: true,
                        label: integrationStatus.ghnEnv === 'sandbox' ? 'Thử nghiệm' : 'Thực tế',
                      },
                    ].map((item) => (
                      <div
                        key={item.key}
                        className="px-3 py-2 bg-[#F9F9F7] border border-[#DCDCD6] flex items-center justify-between gap-2"
                      >
                        <code className="font-mono-tabular text-[11px] font-medium text-[#141413] truncate">
                          {item.key}
                        </code>
                        <span
                          className={`text-[11px] font-medium shrink-0 ${
                            item.ok ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {item.label || (item.ok ? 'Đã cài' : 'Thiếu')}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* GHN Sandbox Simulation + Webhook Log */}
                  <div className="pt-3 border-t border-[#ECECE7] grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-5 p-3 bg-[#F9F9F7] border border-[#DCDCD6] space-y-2.5">
                      <p className="font-semibold text-[#141413]">
                        Test thử nghiệm tự động cập nhật đơn (GHN)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={simOrderCode}
                          onChange={(e) => setSimOrderCode(e.target.value)}
                          className="h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs font-mono-tabular"
                        >
                          {orders.length === 0 ? (
                            <option value="">Chưa có đơn hàng</option>
                          ) : (
                            orders.slice(0, 20).map((o) => (
                              <option key={o.id} value={o.orderCode}>
                                #{o.orderCode} ({STATUS_LABELS[o.status]})
                              </option>
                            ))
                          )}
                        </select>
                        <select
                          value={simGhnStatus}
                          onChange={(e) => setSimGhnStatus(e.target.value)}
                          className="h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs"
                        >
                          <option value="picking">picking → Đang chuẩn bị</option>
                          <option value="delivering">delivering → Đang giao hàng</option>
                          <option value="delivered">delivered → Đã giao</option>
                          <option value="cancel">cancel → Đã hủy</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        disabled={simulatingWebhook || orders.length === 0}
                        onClick={() => void handleSimulateGhnWebhook()}
                        className="h-8 px-3 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] cursor-pointer disabled:opacity-50"
                      >
                        {simulatingWebhook ? 'Đang mô phỏng...' : 'Gửi test Webhook GHN'}
                      </button>
                    </div>

                    <div className="lg:col-span-7 p-3 bg-[#F9F9F7] border border-[#DCDCD6] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-[#141413]">
                          Nhật ký Webhook GHN gần đây ({ghnWebhookLogs.length})
                        </p>
                        <button
                          type="button"
                          onClick={() => void loadGhnWebhookLogs()}
                          className="text-[11px] text-[#1B43D6] hover:underline cursor-pointer"
                        >
                          Tải lại log
                        </button>
                      </div>
                      {ghnWebhookLogs.length === 0 ? (
                        <p className="text-[#5A5A54] py-2">
                          Chưa có sự kiện GHN Webhook nào gửi tới máy chủ.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#ECECE7] max-h-32 overflow-y-auto bg-white border border-[#ECECE7] px-2.5">
                          {ghnWebhookLogs.slice(0, 10).map((ev) => (
                            <div
                              key={ev.id}
                              className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono-tabular font-semibold text-[#141413]">
                                  {ev.clientOrderCode || ev.trackingCode || 'PING'}
                                </span>
                                <span className="text-[#8A8A82]">·</span>
                                <span className="text-[#1B43D6] font-medium">{ev.ghnStatus}</span>
                                {ev.mappedStatus && (
                                  <span className="text-[#5A5A54]">
                                    → {STATUS_LABELS[ev.mappedStatus]}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono-tabular text-[#5A5A54]">
                                {ev.source === 'ghn_test_sim'
                                  ? 'Test'
                                  : ev.verified
                                    ? 'Đã xác thực'
                                    : 'Chưa xác thực'}{' '}
                                · {formatDateTime(ev.receivedAtIso)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {showLedger && (
                <div className="bg-white border border-[#141413] p-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#141413]">
                        Nhật ký tiền vào đã xác thực (SePay Webhook &amp; Đối soát)
                      </h3>
                      <p className="text-[#5A5A54]">
                        URL Webhook cấu hình trên SePay: <code className="font-mono-tabular">/api/webhooks/sepay</code>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={loadingLedger}
                      onClick={() => void loadSepayLedger()}
                      className="h-8 px-3 border border-[#DCDCD6] hover:border-[#141413] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingLedger ? 'animate-spin' : ''}`} />
                      <span>Làm mới</span>
                    </button>
                  </div>

                  {ledgerTransactions.length === 0 ? (
                    <p className="py-4 text-center text-[#5A5A54]">
                      Chưa ghi nhận giao dịch chuyển khoản nào trên máy chủ.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#ECECE7] max-h-60 overflow-y-auto">
                      {ledgerTransactions.map((tx) => (
                        <div
                          key={`${tx.orderCode}-${tx.sepayTransactionId}`}
                          className="py-2.5 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <span className="font-mono-tabular font-semibold text-[#141413]">
                              #{tx.orderCode}
                            </span>
                            <span className="mx-2 text-[#8A8A82]">·</span>
                            <span className="text-[#5A5A54]">{tx.gateway}</span>
                            <span className="mx-2 text-[#8A8A82]">·</span>
                            <span className="font-mono-tabular text-[#1B43D6]">
                              {tx.referenceCode || tx.sepayTransactionId}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 font-mono-tabular">
                            <span className="text-[#5A5A54]">
                              {tx.source === 'sepay_webhook'
                                ? 'SePay Webhook'
                                : tx.source === 'sepay_api'
                                  ? 'SePay API'
                                  : 'Admin xác nhận'}
                            </span>
                            <span className="text-[#5A5A54]">
                              {formatDateTime(tx.paidAtIso)}
                            </span>
                            <strong className="text-emerald-700">
                              +{formatVnd(tx.paidAmount)}
                            </strong>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-[#6B6B64] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Tìm mã đơn, tên khách, SĐT, mã vận đơn..."
                    className="w-full h-10 pl-9 pr-3 bg-white border border-[#DCDCD6] text-xs focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={orderStatusFilter}
                    onChange={(e) =>
                      setOrderStatusFilter(
                        e.target.value as 'ALL' | 'AFTER_SALES' | OrderStatus,
                      )
                    }
                    className="h-10 px-3 bg-white border border-[#DCDCD6] text-xs font-medium cursor-pointer"
                  >
                    <option value="ALL">Tất cả trạng thái</option>
                    <option value="AFTER_SALES">Có yêu cầu Đổi / Trả</option>
                    <option value="PENDING">Chờ xác nhận</option>
                    <option value="CONFIRMED">Đã xác nhận</option>
                    <option value="PREPARING">Đang chuẩn bị</option>
                    <option value="SHIPPING">Đang giao hàng</option>
                    <option value="DELIVERED">Đã giao</option>
                    <option value="CANCELLED">Đã hủy</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleExportOrdersCsv}
                    className="h-10 px-3.5 border border-[#141413] bg-white text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Xuất CSV</span>
                  </button>
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="bg-white border border-[#DCDCD6] p-10 text-center text-sm text-[#5A5A54]">
                  Chưa có đơn hàng phù hợp với bộ lọc.
                </div>
              ) : (
                <div className="bg-white border border-[#DCDCD6] divide-y divide-[#ECECE7]">
                  {filteredOrders.map((ord) => {
                    const expanded = expandedOrderId === ord.id;
                    const noteDraft = adminNoteDrafts[ord.id] ?? (ord.adminNote || '');
                    const carrierDraft =
                      carrierDrafts[ord.id] ?? (ord.carrier || 'Giao Hàng Nhanh (GHN)');
                    const trackingDraft = trackingDrafts[ord.id] ?? (ord.trackingCode || '');
                    const isPaid = ord.paymentStatus === 'PAID';
                    const isRefunded = ord.paymentStatus === 'REFUNDED';
                    const fullAddr = [
                      ord.shippingAddress,
                      ord.shippingWardName,
                      ord.shippingDistrictName,
                      ord.city,
                    ]
                      .filter(Boolean)
                      .join(', ');

                    return (
                      <div key={ord.id} className="p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono-tabular font-semibold text-[#141413]">
                                #{ord.orderCode}
                              </span>
                              <span className="text-[#8A8A82]">·</span>
                              <span className="text-[#5A5A54]">
                                {formatShortDate(ord.createdAtIso)}
                              </span>
                              <span className="text-[#8A8A82]">·</span>
                              <span className="text-[#5A5A54]">
                                {ord.paymentMethod === 'BANK_TRANSFER' ? 'VietQR' : 'COD'}
                              </span>
                              <span className="text-[#8A8A82]">·</span>
                              {isRefunded ? (
                                <span className="text-[#1B43D6] font-semibold inline-flex items-center gap-1">
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Đã hoàn tiền</span>
                                </span>
                              ) : isPaid ? (
                                <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>Đã thanh toán</span>
                                </span>
                              ) : ord.paymentMethod === 'BANK_TRANSFER' ? (
                                <span className="text-amber-700 font-medium">Chờ chuyển khoản</span>
                              ) : (
                                <span className="text-[#5A5A54]">COD</span>
                              )}
                              {ord.trackingCode && (
                                <>
                                  <span className="text-[#8A8A82]">·</span>
                                  <span className="font-mono-tabular text-[#1B43D6] font-medium">
                                    {ord.trackingCode}
                                  </span>
                                </>
                              )}
                              {ord.vatInfo && (
                                <>
                                  <span className="text-[#8A8A82]">·</span>
                                  <span className="text-[#1B43D6] font-medium">VAT</span>
                                </>
                              )}
                              {ord.afterSalesRequest && (
                                <>
                                  <span className="text-[#8A8A82]">·</span>
                                  <span className="text-amber-800 font-semibold inline-flex items-center gap-1">
                                    <RotateCcw className="w-3 h-3" />
                                    <span>
                                      {ord.afterSalesRequest.type === 'EXCHANGE'
                                        ? 'Đổi hàng'
                                        : 'Trả hàng'}{' '}
                                      ({AFTER_SALES_STATUS_LABELS[ord.afterSalesRequest.status]})
                                    </span>
                                  </span>
                                </>
                              )}
                            </div>
                            <p className="text-sm font-medium text-[#141413]">
                              {ord.customerName} —{' '}
                              <span className="font-mono-tabular text-[#5A5A54]">
                                {ord.customerPhone}
                              </span>
                            </p>
                            <p className="text-xs text-[#5A5A54]">{fullAddr}</p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-tabular text-base font-semibold text-[#141413] mr-1">
                              {formatVnd(ord.totalAmount)}
                            </span>
                            {ord.paymentMethod === 'BANK_TRANSFER' &&
                              !isPaid &&
                              !isRefunded &&
                              ord.status !== 'CANCELLED' && (
                              <button
                                type="button"
                                disabled={confirmingPayOrderId === ord.id}
                                onClick={() => void handleAdminConfirmPayment(ord)}
                                className="h-9 px-3 bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>
                                  {confirmingPayOrderId === ord.id
                                    ? 'Đang xác nhận...'
                                    : 'Xác nhận tiền'}
                                </span>
                              </button>
                            )}
                            {ord.status === 'PENDING' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void onUpdateOrder(ord.id, { status: 'CONFIRMED' })
                                }
                                title="Xác nhận đơn sẽ khóa quyền tự chỉnh sửa của khách hàng"
                                className="h-9 px-3 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Xác nhận đơn</span>
                              </button>
                            )}
                            {!ord.trackingCode && ord.status !== 'CANCELLED' && (
                              <button
                                type="button"
                                disabled={creatingGhnOrderId === ord.id}
                                onClick={() => void handleCreateGhnWaybill(ord)}
                                className="h-9 px-3 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>
                                  {creatingGhnOrderId === ord.id
                                    ? 'Đang đẩy GHN...'
                                    : 'Tạo vận đơn GHN'}
                                </span>
                              </button>
                            )}
                            <select
                              value={ord.status}
                              onChange={(e) =>
                                void onUpdateOrder(ord.id, {
                                  status: e.target.value as OrderStatus,
                                })
                              }
                              className="h-9 px-3 border border-[#141413] bg-[#F4F4F1] text-xs font-medium cursor-pointer"
                            >
                              {Object.entries(STATUS_LABELS).map(([k, label]) => (
                                <option key={k} value={k}>
                                  {label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => setPrintOrder(ord)}
                              title="In hóa đơn & phiếu giao hàng"
                              className="h-9 px-3 border border-[#DCDCD6] text-xs font-medium hover:border-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>In phiếu</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openExpandOrder(ord)}
                              className="h-9 px-3 border border-[#DCDCD6] text-xs font-medium hover:border-[#141413] cursor-pointer"
                            >
                              {expanded ? 'Thu gọn' : `Chi tiết (${ord.items.length})`}
                            </button>
                          </div>
                        </div>

                        {orderActionNotices[ord.id] && (
                          <div className="p-2.5 bg-[#F4F4F1] border border-[#1B43D6]/40 text-xs text-[#1B43D6]">
                            {orderActionNotices[ord.id]}
                          </div>
                        )}

                        {expanded && (
                          <div className="pt-3 border-t border-[#ECECE7] space-y-4 text-xs bg-[#F9F9F7] p-4">
                            <div className="space-y-1.5">
                              {ord.items.map((item, idx) => (
                                <div
                                  key={`${item.productId}-${item.variantId}-${idx}`}
                                  className="flex justify-between gap-4"
                                >
                                  <div>
                                    <span className="font-medium text-[#141413]">
                                      {item.sku} · {item.name} ({item.variantLabel}) ×{' '}
                                      {item.quantity}
                                    </span>
                                    {item.customSpec && (
                                      <p className="text-[11px] text-[#1B43D6]">
                                        Tùy biến: {item.customSpec}
                                      </p>
                                    )}
                                  </div>
                                  <span className="font-mono-tabular shrink-0">
                                    {formatVnd(item.unitPrice * item.quantity)}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {/* Payment + Delivery Metadata */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div className="p-3 bg-white border border-[#DCDCD6] space-y-1">
                                <p className="font-semibold text-[#141413]">
                                  Thông tin thanh toán &amp; Đối soát
                                </p>
                                <p>
                                  Phương thức:{' '}
                                  {ord.paymentMethod === 'BANK_TRANSFER'
                                    ? 'Chuyển khoản VietinBank VietQR'
                                    : 'Thu hộ COD'}
                                </p>
                                <p>
                                  Trạng thái:{' '}
                                  <strong
                                    className={
                                      isRefunded
                                        ? 'text-[#1B43D6]'
                                        : isPaid
                                          ? 'text-emerald-700'
                                          : 'text-[#141413]'
                                    }
                                  >
                                    {isRefunded
                                      ? `Đã hoàn tiền (${formatVnd(ord.paidAmount || ord.totalAmount)})`
                                      : isPaid
                                        ? `Đã nhận ${formatVnd(ord.paidAmount || ord.totalAmount)}`
                                        : ord.paymentMethod === 'BANK_TRANSFER'
                                          ? 'Chờ tiền vào'
                                          : `Thu hộ khi giao: ${formatVnd(ord.totalAmount)}`}
                                  </strong>
                                </p>
                                {ord.paymentReferenceCode && (
                                  <p className="font-mono-tabular text-[#5A5A54]">
                                    Mã tham chiếu: {ord.paymentReferenceCode} (
                                    {ord.paymentGateway || 'VietinBank'})
                                  </p>
                                )}
                              </div>

                              <div className="p-3 bg-white border border-[#DCDCD6] space-y-1">
                                <p className="font-semibold text-[#141413]">
                                  Địa chỉ giao hàng &amp; GHN
                                </p>
                                <p>{fullAddr}</p>
                                {ord.shippingDistrictId ? (
                                  <p className="font-mono-tabular text-[#5A5A54]">
                                    Mã GHN: Tỉnh {ord.shippingProvinceId || '-'} · Huyện{' '}
                                    {ord.shippingDistrictId} · Xã {ord.shippingWardCode || '-'}
                                  </p>
                                ) : (
                                  <p className="text-[#5A5A54]">
                                    Chưa gắn mã Quận/Xã GHN (có thể nhập vận đơn thủ công bên dưới)
                                  </p>
                                )}
                                {ord.expectedDeliveryIso && (
                                  <p className="font-mono-tabular text-[#1B43D6]">
                                    Dự kiến giao: {formatDateTime(ord.expectedDeliveryIso)}
                                  </p>
                                )}
                              </div>
                            </div>

                            {ord.vatInfo && (
                              <div className="p-3 bg-white border border-[#DCDCD6] space-y-1">
                                <p className="font-semibold text-[#141413]">
                                  Thông tin xuất hóa đơn VAT
                                </p>
                                <p>Công ty: {ord.vatInfo.companyName}</p>
                                <p className="font-mono-tabular">
                                  MST: {ord.vatInfo.taxId} · Email nhận HĐ: {ord.vatInfo.email}
                                </p>
                              </div>
                            )}

                            {ord.note && (
                              <p className="text-[#5A5A54] pt-2 border-t border-[#E5E5DF]">
                                Ghi chú của khách: {ord.note}
                              </p>
                            )}

                            {ord.afterSalesRequest && (
                              <div className="p-4 bg-white border border-amber-400 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="font-semibold text-[#141413] inline-flex items-center gap-1.5">
                                    <RotateCcw className="w-4 h-4 text-[#1B43D6]" />
                                    <span>
                                      {ord.afterSalesRequest.type === 'EXCHANGE'
                                        ? 'Yêu cầu Đổi hàng từ khách'
                                        : 'Yêu cầu Trả hàng & Hoàn tiền từ khách'}
                                    </span>
                                  </p>
                                  <span className="font-mono-tabular text-[11px] text-[#5A5A54]">
                                    Gửi lúc {formatDateTime(ord.afterSalesRequest.requestedAtIso)} ·{' '}
                                    <strong className="text-[#1B43D6]">
                                      {AFTER_SALES_STATUS_LABELS[ord.afterSalesRequest.status]}
                                    </strong>
                                  </span>
                                </div>
                                <div className="space-y-1 text-[#3A3A35]">
                                  <p>
                                    <strong>Lý do:</strong> {ord.afterSalesRequest.reason}
                                  </p>
                                  {ord.afterSalesRequest.exchangeChoice && (
                                    <p>
                                      <strong>Sản phẩm / Phiên bản muốn đổi:</strong>{' '}
                                      {ord.afterSalesRequest.exchangeChoice}
                                    </p>
                                  )}
                                  {ord.afterSalesRequest.refundBankInfo && (
                                    <p className="font-mono-tabular">
                                      <strong>Tài khoản nhận hoàn tiền:</strong>{' '}
                                      {ord.afterSalesRequest.refundBankInfo}
                                    </p>
                                  )}
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end pt-2 border-t border-[#ECECE7]">
                                  <div className="md:col-span-6">
                                    <label className="block text-[11px] text-[#5A5A54] mb-1">
                                      Phản hồi gửi khách hàng
                                    </label>
                                    <input
                                      type="text"
                                      maxLength={300}
                                      value={
                                        afterSalesResponseDrafts[ord.id] ??
                                        (ord.afterSalesRequest.adminResponse || '')
                                      }
                                      onChange={(e) =>
                                        setAfterSalesResponseDrafts((prev) => ({
                                          ...prev,
                                          [ord.id]: e.target.value,
                                        }))
                                      }
                                      placeholder="VD: Đã duyệt đổi sang màu Tro Bếp / Đã chuyển khoản hoàn tiền..."
                                      className="w-full h-9 px-2.5 bg-[#F9F9F7] border border-[#DCDCD6] text-xs"
                                    />
                                  </div>
                                  <div className="md:col-span-6 flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      disabled={resolvingAfterSalesId === ord.id}
                                      onClick={() =>
                                        void handleResolveOrderAfterSales(ord.id, 'APPROVED')
                                      }
                                      className="h-9 px-3 border border-[#1B43D6] text-[#1B43D6] hover:bg-[#1B43D6] hover:text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                                    >
                                      Chấp nhận
                                    </button>
                                    <button
                                      type="button"
                                      disabled={resolvingAfterSalesId === ord.id}
                                      onClick={() =>
                                        void handleResolveOrderAfterSales(ord.id, 'COMPLETED')
                                      }
                                      className="h-9 px-3 bg-emerald-700 text-white hover:bg-emerald-800 text-xs font-medium cursor-pointer disabled:opacity-50"
                                    >
                                      {ord.afterSalesRequest.type === 'RETURN_REFUND' && isPaid
                                        ? 'Hoàn tất & Đánh dấu Đã hoàn tiền'
                                        : 'Đánh dấu Hoàn tất'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={resolvingAfterSalesId === ord.id}
                                      onClick={() =>
                                        void handleResolveOrderAfterSales(ord.id, 'REJECTED')
                                      }
                                      className="h-9 px-3 border border-red-700 text-red-700 hover:bg-red-700 hover:text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                                    >
                                      Từ chối
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* GHN / Manual Shipping & Internal Note Controls */}
                            <div className="pt-3 border-t border-[#E5E5DF] grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                              <div className="md:col-span-3">
                                <label className="block text-[11px] text-[#5A5A54] mb-1">
                                  Đơn vị vận chuyển
                                </label>
                                <div className="relative">
                                  <Truck className="w-3.5 h-3.5 text-[#6B6B64] absolute left-2.5 top-1/2 -translate-y-1/2" />
                                  <input
                                    type="text"
                                    value={carrierDraft}
                                    onChange={(e) =>
                                      setCarrierDrafts((prev) => ({
                                        ...prev,
                                        [ord.id]: e.target.value,
                                      }))
                                    }
                                    className="w-full h-9 pl-8 pr-2.5 bg-white border border-[#DCDCD6] text-xs"
                                  />
                                </div>
                              </div>

                              <div className="md:col-span-3">
                                <label className="block text-[11px] text-[#5A5A54] mb-1">
                                  Mã vận đơn
                                </label>
                                <input
                                  type="text"
                                  value={trackingDraft}
                                  onChange={(e) =>
                                    setTrackingDrafts((prev) => ({
                                      ...prev,
                                      [ord.id]: e.target.value.toUpperCase(),
                                    }))
                                  }
                                  placeholder="VD: GHN8472..."
                                  className="w-full h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs font-mono-tabular"
                                />
                              </div>

                              <div className="md:col-span-4">
                                <label className="block text-[11px] text-[#5A5A54] mb-1">
                                  Ghi chú nội bộ xưởng
                                </label>
                                <input
                                  type="text"
                                  value={noteDraft}
                                  onChange={(e) =>
                                    setAdminNoteDrafts((prev) => ({
                                      ...prev,
                                      [ord.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Ghi chú đóng gói / xử lý đơn..."
                                  className="w-full h-9 px-2.5 bg-white border border-[#DCDCD6] text-xs"
                                />
                              </div>

                              <div className="md:col-span-2">
                                <button
                                  type="button"
                                  disabled={savingOrderId === ord.id}
                                  onClick={() => void handleSaveOrderFulfillment(ord.id)}
                                  className="w-full h-9 px-3 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                  {savingOrderId === ord.id ? 'Lưu...' : 'Lưu vận đơn'}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PRODUCTS & INVENTORY */}
          {activeTab === 'products' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-semibold text-[#141413]">
                  Sản phẩm &amp; Tồn kho
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCreateForm((v) => !v)}
                  className="h-10 px-4 bg-[#1B43D6] text-white text-xs font-medium hover:bg-[#141413] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showCreateForm ? 'Đóng' : 'Thêm sản phẩm'}</span>
                </button>
              </div>

              {productNotice && (
                <div className="p-3 bg-white border border-[#1B43D6] text-xs text-[#1B43D6]">
                  {productNotice}
                </div>
              )}

              {showCreateForm && (
                <form
                  onSubmit={handleCreateProduct}
                  className="bg-white border border-[#141413] p-6 space-y-4"
                >
                  <h3 className="font-display text-2xl font-semibold text-[#141413]">
                    Thêm tác phẩm mới vào danh mục
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Mã SKU *
                      </label>
                      <input
                        type="text"
                        required
                        value={newSku}
                        onChange={(e) => setNewSku(e.target.value)}
                        maxLength={32}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Tên sản phẩm *
                      </label>
                      <input
                        type="text"
                        required
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        maxLength={120}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Danh mục
                      </label>
                      <select
                        value={newCategory}
                        onChange={(e) =>
                          setNewCategory(
                            e.target.value as Exclude<ProductCategory, 'Tất cả'>,
                          )
                        }
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm bg-white"
                      >
                        <option value="Đèn kiến trúc">Đèn kiến trúc</option>
                        <option value="Gốm thủ công">Gốm thủ công</option>
                        <option value="Nội thất gỗ">Nội thất gỗ</option>
                        <option value="Vật phẩm bàn trà">Vật phẩm bàn trà</option>
                        <option value="Dệt & Chăn gối">Dệt &amp; Chăn gối</option>
                        <option value="Tranh & Điêu khắc">Tranh &amp; Điêu khắc</option>
                        <option value="Gương & Phụ kiện tường">Gương &amp; Phụ kiện tường</option>
                        <option value="Hương & Nến thơm">Hương &amp; Nến thơm</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Giá bán (VND) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={newPrice}
                        onChange={(e) => setNewPrice(e.target.value)}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Phiên bản mặc định
                      </label>
                      <input
                        type="text"
                        value={newVariantLabel}
                        onChange={(e) => setNewVariantLabel(e.target.value)}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Màu đại diện
                      </label>
                      <input
                        type="color"
                        value={newVariantSwatch}
                        onChange={(e) => setNewVariantSwatch(e.target.value)}
                        className="w-full h-10 p-1 border border-[#DCDCD6] bg-white cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Tồn kho ban đầu
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={newVariantStock}
                        onChange={(e) => setNewVariantStock(e.target.value)}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm font-mono-tabular"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Kích thước
                      </label>
                      <input
                        type="text"
                        value={newDimensions}
                        onChange={(e) => setNewDimensions(e.target.value)}
                        maxLength={120}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Đường dẫn ảnh (URL)
                      </label>
                      <input
                        type="text"
                        value={newImage}
                        onChange={(e) => setNewImage(e.target.value)}
                        maxLength={300}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5A5A54] mb-1">
                        Mô tả ngắn
                      </label>
                      <input
                        type="text"
                        value={newSubtitle}
                        onChange={(e) => setNewSubtitle(e.target.value)}
                        maxLength={200}
                        className="w-full h-10 px-3 border border-[#DCDCD6] text-sm"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingProduct}
                    className="h-10 px-5 bg-[#141413] text-white text-xs font-medium hover:bg-[#1B43D6] cursor-pointer disabled:opacity-50"
                  >
                    {savingProduct ? 'Đang lưu...' : 'Tạo sản phẩm'}
                  </button>
                </form>
              )}

              <div className="bg-white border border-[#DCDCD6] divide-y divide-[#ECECE7]">
                {products.map((product) => {
                  const isEditing = editingProductId === product.id && draftProduct;
                  return (
                    <div key={product.id} className="p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2 text-xs text-[#5A5A54]">
                            <span className="font-mono-tabular">{product.sku}</span>
                            <span>·</span>
                            <span>{product.category}</span>
                            {product.active === false && (
                              <>
                                <span>·</span>
                                <span className="text-red-700 font-medium">Đang ẩn</span>
                              </>
                            )}
                          </div>
                          <h3 className="mt-1 text-base font-semibold text-[#141413]">
                            {product.name}
                          </h3>
                        </div>

                        <div className="flex items-center gap-4">
                          <div className="text-right">
                            <span className="font-mono-tabular text-sm font-semibold text-[#141413]">
                              {formatVnd(product.price)}
                            </span>
                            {product.compareAtPrice && product.compareAtPrice > product.price && (
                              <span className="ml-2 font-mono-tabular text-xs text-[#8A8A82] line-through">
                                {formatVnd(product.compareAtPrice)}
                              </span>
                            )}
                          </div>
                          {!isEditing ? (
                            <button
                              type="button"
                              onClick={() => startEditProduct(product)}
                              className="h-9 px-3.5 border border-[#141413] text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors cursor-pointer"
                            >
                              Chỉnh sửa
                            </button>
                          ) : (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={savingProduct}
                                onClick={() => void handleSaveDraftProduct()}
                                className="h-9 px-3.5 bg-[#1B43D6] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Lưu</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProductId(null);
                                  setDraftProduct(null);
                                }}
                                className="h-9 px-3 border border-[#DCDCD6] text-xs cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {isEditing && draftProduct ? (
                        <div className="p-4 bg-[#F9F9F7] border border-[#DCDCD6] space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="block text-xs text-[#5A5A54] mb-1">Tên sản phẩm</label>
                              <input
                                type="text"
                                value={draftProduct.name}
                                onChange={(e) =>
                                  setDraftProduct({ ...draftProduct, name: e.target.value })
                                }
                                className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-[#5A5A54] mb-1">Giá bán (VND)</label>
                              <input
                                type="number"
                                min={0}
                                value={draftProduct.price}
                                onChange={(e) =>
                                  setDraftProduct({
                                    ...draftProduct,
                                    price: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs font-mono-tabular"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-[#5A5A54] mb-1">
                                Giá gạch ngang (Flash Sale)
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={draftProduct.compareAtPrice || ''}
                                onChange={(e) =>
                                  setDraftProduct({
                                    ...draftProduct,
                                    compareAtPrice: e.target.value
                                      ? Math.max(0, Number(e.target.value) || 0)
                                      : undefined,
                                  })
                                }
                                placeholder="Không giảm"
                                className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs font-mono-tabular"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-[#5A5A54] mb-1">Nhãn ghi chú</label>
                              <input
                                type="text"
                                value={draftProduct.editionNote || ''}
                                onChange={(e) =>
                                  setDraftProduct({
                                    ...draftProduct,
                                    editionNote: e.target.value,
                                  })
                                }
                                className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs text-[#5A5A54] mb-1">Kích thước</label>
                              <input
                                type="text"
                                value={draftProduct.dimensions}
                                onChange={(e) =>
                                  setDraftProduct({
                                    ...draftProduct,
                                    dimensions: e.target.value,
                                  })
                                }
                                className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-[#5A5A54] mb-1">Ảnh chính (URL)</label>
                              <input
                                type="text"
                                value={draftProduct.image || ''}
                                onChange={(e) =>
                                  setDraftProduct({
                                    ...draftProduct,
                                    image: e.target.value || undefined,
                                  })
                                }
                                className="w-full h-9 px-3 bg-white border border-[#DCDCD6] text-xs"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs text-[#5A5A54] mb-1">Mô tả chi tiết</label>
                            <textarea
                              rows={2}
                              value={draftProduct.description}
                              onChange={(e) =>
                                setDraftProduct({
                                  ...draftProduct,
                                  description: e.target.value,
                                })
                              }
                              className="w-full p-2.5 bg-white border border-[#DCDCD6] text-xs"
                            />
                          </div>

                          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draftProduct.active !== false}
                              onChange={(e) =>
                                setDraftProduct({
                                  ...draftProduct,
                                  active: e.target.checked,
                                })
                              }
                              className="accent-[#1B43D6]"
                            />
                            <span>Hiển thị sản phẩm trên trang bán hàng</span>
                          </label>

                          {/* Variants Editor (Add / Remove / Swatch / Image / Stock / PriceDelta) */}
                          <div className="space-y-2.5 pt-2 border-t border-[#DCDCD6]">
                            <div className="flex items-center justify-between">
                              <p className="text-xs font-semibold text-[#141413]">
                                Phiên bản, màu sắc &amp; tồn kho ({draftProduct.variants.length}/10)
                              </p>
                              {draftProduct.variants.length < 10 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextIdx = draftProduct.variants.length + 1;
                                    const newVar: ProductVariant = {
                                      id: `var_${Date.now()}_${nextIdx}`,
                                      label: `Phiên bản ${nextIdx}`,
                                      material: 'Hoàn thiện xưởng',
                                      swatchHex: '#4A382B',
                                      priceDelta: 0,
                                      stock: 5,
                                    };
                                    setDraftProduct({
                                      ...draftProduct,
                                      variants: [...draftProduct.variants, newVar],
                                    });
                                  }}
                                  className="px-2.5 py-1 border border-[#141413] bg-white text-[11px] font-medium hover:bg-[#141413] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Thêm phiên bản</span>
                                </button>
                              )}
                            </div>

                            {draftProduct.variants.map((v: ProductVariant, idx: number) => (
                              <div
                                key={v.id}
                                className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center bg-white p-3 border border-[#E5E5DF] text-xs"
                              >
                                <div className="lg:col-span-3 flex items-center gap-2">
                                  <input
                                    type="color"
                                    value={v.swatchHex}
                                    onChange={(e) => {
                                      const nextVariants = [...draftProduct.variants];
                                      nextVariants[idx] = { ...v, swatchHex: e.target.value };
                                      setDraftProduct({ ...draftProduct, variants: nextVariants });
                                    }}
                                    className="w-7 h-7 p-0.5 border border-[#DCDCD6] bg-white shrink-0 cursor-pointer"
                                  />
                                  <input
                                    type="text"
                                    value={v.label}
                                    onChange={(e) => {
                                      const nextVariants = [...draftProduct.variants];
                                      nextVariants[idx] = { ...v, label: e.target.value };
                                      setDraftProduct({ ...draftProduct, variants: nextVariants });
                                    }}
                                    placeholder="Tên phiên bản"
                                    className="w-full h-8 px-2 border border-[#DCDCD6] font-medium"
                                  />
                                </div>
                                <div className="lg:col-span-3">
                                  <input
                                    type="text"
                                    value={v.image || ''}
                                    onChange={(e) => {
                                      const nextVariants = [...draftProduct.variants];
                                      nextVariants[idx] = {
                                        ...v,
                                        image: e.target.value || undefined,
                                      };
                                      setDraftProduct({ ...draftProduct, variants: nextVariants });
                                    }}
                                    placeholder="URL ảnh phiên bản (tùy chọn)"
                                    className="w-full h-8 px-2 border border-[#DCDCD6]"
                                  />
                                </div>
                                <div className="lg:col-span-3 flex items-center gap-1.5">
                                  <span className="text-[#5A5A54] shrink-0">Chênh lệch:</span>
                                  <input
                                    type="number"
                                    value={v.priceDelta}
                                    onChange={(e) => {
                                      const nextVariants = [...draftProduct.variants];
                                      nextVariants[idx] = {
                                        ...v,
                                        priceDelta: Number(e.target.value) || 0,
                                      };
                                      setDraftProduct({
                                        ...draftProduct,
                                        variants: nextVariants,
                                      });
                                    }}
                                    className="w-full h-8 px-2 border border-[#DCDCD6] font-mono-tabular"
                                  />
                                </div>
                                <div className="lg:col-span-3 flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[#5A5A54] shrink-0">Kho:</span>
                                    <input
                                      type="number"
                                      min={0}
                                      value={v.stock}
                                      onChange={(e) => {
                                        const nextVariants = [...draftProduct.variants];
                                        nextVariants[idx] = {
                                          ...v,
                                          stock: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                        };
                                        setDraftProduct({
                                          ...draftProduct,
                                          variants: nextVariants,
                                        });
                                      }}
                                      className="w-20 h-8 px-2 border border-[#DCDCD6] font-mono-tabular"
                                    />
                                  </div>
                                  {draftProduct.variants.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextVariants = draftProduct.variants.filter(
                                          (_, i) => i !== idx,
                                        );
                                        setDraftProduct({
                                          ...draftProduct,
                                          variants: nextVariants,
                                        });
                                      }}
                                      aria-label="Xóa phiên bản"
                                      className="p-1.5 text-[#5A5A54] hover:text-red-700 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-4 text-xs text-[#5A5A54]">
                          {product.variants.map((v) => (
                            <span key={v.id} className="font-mono-tabular">
                              {v.label}: {v.stock}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: VOUCHERS */}
          {activeTab === 'vouchers' && (
            <AdminVoucherPanel
              vouchers={vouchers}
              onSaveVoucher={onSaveVoucher}
              onDeleteVoucher={onDeleteVoucher}
            />
          )}

          {/* TAB 5: CRM & INQUIRIES */}
          {activeTab === 'crm' && (
            <AdminCrmInquiriesPanel
              orders={orders}
              inquiries={inquiries}
              customerNotes={customerNotes}
              onUpdateInquiryStatus={onUpdateInquiryStatus}
              onDeleteInquiry={onDeleteInquiry}
              onSaveCustomerNote={onSaveCustomerNote}
            />
          )}

          {/* TAB 2B: CUSTOMER MESSAGES & SUPPORT */}
          {activeTab === 'messages' && (
            <AdminChatPanel
              chats={chats}
              onMarkChatRead={onMarkChatRead}
              onSendAdminReply={onSendAdminReply}
              onJumpToOrder={(orderCode, orderId) => {
                setActiveTab('orders');
                setOrderStatusFilter('ALL');
                setOrderSearch(orderCode);
                setExpandedOrderId(orderId);
              }}
            />
          )}

          {/* TAB 6: REVIEWS MODERATION */}
          {activeTab === 'reviews' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-[#5A5A54]">
                  Hiển thị {filteredReviews.length} / {reviews.length} đánh giá khách hàng gửi lên hệ thống.
                </p>
                <select
                  value={reviewRatingFilter}
                  onChange={(e) => setReviewRatingFilter(Number(e.target.value))}
                  className="h-9 px-3 bg-white border border-[#DCDCD6] text-xs cursor-pointer"
                >
                  <option value={0}>Tất cả số sao</option>
                  <option value={5}>5 sao</option>
                  <option value={4}>4 sao</option>
                  <option value={3}>3 sao</option>
                  <option value={2}>2 sao</option>
                  <option value={1}>1 sao</option>
                </select>
              </div>

              <div className="bg-white border border-[#DCDCD6] divide-y divide-[#ECECE7]">
                {filteredReviews.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#5A5A54]">
                    Chưa có đánh giá phù hợp trên hệ thống.
                  </div>
                ) : (
                  filteredReviews.map((rev) => {
                    const prod = products.find((p) => p.id === rev.productId);
                    return (
                      <div
                        key={rev.id}
                        className="p-5 flex flex-wrap items-start justify-between gap-4"
                      >
                        <div className="space-y-1 max-w-2xl">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A5A54]">
                            <span className="font-semibold text-[#141413]">{rev.authorName}</span>
                            <span>·</span>
                            <span>{prod?.name || rev.productId}</span>
                            <span>·</span>
                            <span className="font-mono-tabular">★ {rev.rating}/5</span>
                            <span>·</span>
                            <span className="font-mono-tabular">
                              {formatShortDate(rev.createdAtIso)}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-[#141413]">{rev.title}</p>
                          <p className="text-xs text-[#4A4A44] leading-relaxed">{rev.comment}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onDeleteReview(rev.id)}
                          className="h-9 px-3 border border-[#DCDCD6] text-xs text-[#5A5A54] hover:text-red-700 hover:border-red-700 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 7: DATABASE & BACKUP CONSOLE */}
          {activeTab === 'database' && (
            <AdminDatabasePanel
              products={products}
              orders={orders}
              reviews={reviews}
              vouchers={vouchers}
              inquiries={inquiries}
              chats={chats}
              paymentLedger={paymentLedger}
              shippingEvents={shippingEvents}
              activityLogs={activityLogs}
              storeSettings={storeSettings}
              customerNotes={customerNotes}
              salesByKey={salesByKey}
              onSaveStoreSettings={onSaveStoreSettings}
              onSyncServerDataToFirestore={onSyncServerDataToFirestore}
              onRecordDatabaseBackup={onRecordDatabaseBackup}
            />
          )}
        </>
      )}

      {/* Printable Invoice Modal */}
      {printOrder && (
        <div
          className="fixed inset-0 z-50 bg-[#141413]/60 overflow-y-auto p-0 sm:p-10 print:bg-white print:p-0"
          role="dialog"
          aria-modal="true"
          aria-label="Hóa đơn đơn hàng"
          onMouseDown={(e) => {
            printBackdropMouseDownRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            if (printBackdropMouseDownRef.current && e.target === e.currentTarget) {
              setPrintOrder(null);
            }
            printBackdropMouseDownRef.current = false;
          }}
        >
          <div className="mx-auto max-w-2xl bg-white border-x-0 sm:border-x border-y border-[#141413] p-4 sm:p-8 space-y-6 print:border-0 print:max-w-none">
            <div className="flex items-start justify-between border-b border-[#141413] pb-4 print:hidden">
              <span className="text-xs font-medium text-[#5A5A54]">
                Xem trước Hóa đơn đơn hàng
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-9 px-4 bg-[#141413] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>In hóa đơn / Lưu PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintOrder(null)}
                  aria-label="Đóng bản in"
                  className="h-9 w-9 border border-[#DCDCD6] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-display text-2xl font-semibold text-[#141413]">HIÊN STUDIO</p>
                <p className="text-xs text-[#5A5A54]">
                  42 Xuân Thủy, Thảo Điền, TP. Thủ Đức · 028 3898 2026
                </p>
              </div>
              <div className="text-right text-xs">
                <p className="font-semibold text-[#141413]">PHIẾU XUẤT KHO &amp; GIAO HÀNG</p>
                <p className="font-mono-tabular text-[#1B43D6]">#{printOrder.orderCode}</p>
                <p className="font-mono-tabular text-[#5A5A54]">
                  {formatDateTime(printOrder.createdAtIso)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 border-y border-[#DCDCD6] py-4 text-xs">
              <div className="space-y-1">
                <p className="font-semibold text-[#5A5A54]">NGƯỜI NHẬN &amp; ĐỊA CHỈ GIAO</p>
                <p className="font-semibold text-[#141413]">{printOrder.customerName}</p>
                <p className="font-mono-tabular">{printOrder.customerPhone}</p>
                <p className="text-[#3A3A35]">
                  {[
                    printOrder.shippingAddress,
                    printOrder.shippingWardName,
                    printOrder.shippingDistrictName,
                    printOrder.city,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-[#5A5A54]">VẬN CHUYỂN &amp; THANH TOÁN</p>
                <p>
                  Thanh toán:{' '}
                  {printOrder.paymentMethod === 'BANK_TRANSFER' ? 'VietinBank VietQR' : 'COD'} ·{' '}
                  <strong>
                    {printOrder.paymentStatus === 'REFUNDED'
                      ? 'Đã hoàn tiền'
                      : printOrder.paymentStatus === 'PAID'
                        ? 'Đã nhận tiền thật'
                        : printOrder.paymentMethod === 'BANK_TRANSFER'
                          ? 'Chờ chuyển khoản'
                          : `Thu hộ ${formatVnd(printOrder.totalAmount)}`}
                  </strong>
                </p>
                <p>
                  Đơn vị vận chuyển:{' '}
                  <strong>{printOrder.carrier || 'Xưởng điều phối'}</strong>
                </p>
                {printOrder.trackingCode && (
                  <p className="font-mono-tabular text-[#1B43D6]">
                    Mã vận đơn: <strong>{printOrder.trackingCode}</strong>
                  </p>
                )}
                <p>
                  Tiến độ:{' '}
                  <strong className="font-medium text-[#141413]">
                    {STATUS_LABELS[printOrder.status]}
                  </strong>
                </p>
              </div>
            </div>

            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCDCD6] text-[#5A5A54]">
                  <th className="py-2 font-medium">SKU / Sản phẩm</th>
                  <th className="py-2 font-medium text-right">SL</th>
                  <th className="py-2 font-medium text-right">Đơn giá</th>
                  <th className="py-2 font-medium text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECE7]">
                {printOrder.items.map((item, idx) => (
                  <tr key={`${item.productId}-${idx}`}>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-[#141413]">
                        {item.sku} · {item.name}
                      </p>
                      <p className="text-[#5A5A54]">
                        {item.variantLabel}
                        {item.customSpec ? ` · ${item.customSpec}` : ''}
                      </p>
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular">{item.quantity}</td>
                    <td className="py-2.5 text-right font-mono-tabular">
                      {formatVnd(item.unitPrice)}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular font-medium">
                      {formatVnd(item.unitPrice * item.quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border-t border-[#141413] pt-3 space-y-1 text-xs max-w-xs ml-auto">
              <div className="flex justify-between">
                <span>Tạm tính:</span>
                <span className="font-mono-tabular">{formatVnd(printOrder.subtotal)}</span>
              </div>
              {printOrder.discountAmount > 0 && (
                <div className="flex justify-between">
                  <span>Giảm giá:</span>
                  <span className="font-mono-tabular">
                    -{formatVnd(printOrder.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-semibold pt-1 border-t border-[#DCDCD6]">
                <span>Tổng cộng:</span>
                <span className="font-mono-tabular">{formatVnd(printOrder.totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
