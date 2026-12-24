export type DefaultProductCategory =
  | 'Tất cả'
  | 'Đèn kiến trúc'
  | 'Gốm thủ công'
  | 'Nội thất gỗ'
  | 'Vật phẩm bàn trà'
  | 'Dệt & Chăn gối'
  | 'Tranh & Điêu khắc'
  | 'Gương & Phụ kiện tường'
  | 'Hương & Nến thơm';

export type ProductCategory = DefaultProductCategory | (string & {});

export interface ProductVariant {
  id: string;
  label: string;
  material: string;
  swatchHex: string;
  priceDelta: number;
  stock: number;
  image?: string;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export type ProductMediaStorageType = 'url' | 'embed' | 'firestore_chunked';

export interface ProductMediaItem {
  id: string;
  productId: string;
  kind: 'image' | 'video';
  name: string;
  mimeType: string;
  size: number;
  storageType: ProductMediaStorageType;
  url?: string;
  mediaId?: string;
  chunkCount?: number;
  caption?: string;
  sortOrder: number;
  createdAtIso?: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  subtitle: string;
  category: Exclude<ProductCategory, 'Tất cả'>;
  price: number;
  compareAtPrice?: number;
  image?: string;
  blueprintCode?: 'ARCH-07' | 'ARCH-08';
  editionNote?: string;
  active?: boolean;
  isPublished?: boolean;
  createdBy?: string;
  createdAtIso?: string;
  featuredRank: number;
  materials: string[];
  dimensions: string;
  weight: string;
  leadTime: string;
  careGuide: string;
  description: string;
  craftStory: string;
  variants: ProductVariant[];
  specs: ProductSpec[];
  baseRating: number;
  baseReviewCount: number;
}

export interface CartEntry {
  id: string;
  productId: string;
  variantId: string;
  quantity: number;
  customSpec?: string;
}

export type PaymentMethod = 'COD' | 'BANK_TRANSFER';

export type PaymentStatus = 'UNPAID' | 'PAID' | 'COD_PENDING' | 'REFUNDED';

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'SHIPPING'
  | 'DELIVERED'
  | 'CANCELLED';

export type AfterSalesType = 'EXCHANGE' | 'RETURN_REFUND';
export type AfterSalesStatus = 'REQUESTED' | 'APPROVED' | 'COMPLETED' | 'REJECTED';

export interface OrderAfterSalesRequest {
  type: AfterSalesType;
  reason: string;
  exchangeChoice?: string;
  refundBankInfo?: string;
  status: AfterSalesStatus;
  requestedAtIso: string;
  resolvedAtIso?: string;
  adminResponse?: string;
}

export interface OrderLineItem {
  productId: string;
  sku: string;
  name: string;
  variantId: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  image?: string;
  customSpec?: string;
}

export interface VatInvoiceInfo {
  companyName: string;
  taxId: string;
  email: string;
}

export interface OrderRecord {
  id: string;
  userId: string;
  customerId?: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  shippingProvinceId?: number;
  shippingDistrictId?: number;
  shippingWardCode?: string;
  shippingDistrictName?: string;
  shippingWardName?: string;
  note?: string;
  paymentMethod: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paidAmount?: number;
  paidAtIso?: string;
  paymentGateway?: string;
  paymentReferenceCode?: string;
  voucherCode?: string;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  status: OrderStatus;
  updatedBy?: string;
  trackingCode?: string;
  carrier?: string;
  expectedDeliveryIso?: string;
  adminNote?: string;
  vatInfo?: VatInvoiceInfo;
  afterSalesRequest?: OrderAfterSalesRequest;
  items: OrderLineItem[];
  createdAtIso: string;
}

export interface OrderTrackingRecord {
  orderCode: string;
  phoneLast4: string;
  status: OrderStatus;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  city: string;
  itemCount: number;
  totalAmount: number;
  carrier?: string;
  trackingCode?: string;
  expectedDeliveryIso?: string;
  afterSalesType?: AfterSalesType;
  afterSalesStatus?: AfterSalesStatus;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  userId: string;
  authorName: string;
  variantLabel?: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAtIso: string;
}

export type UserRole = 'admin' | 'user' | 'customer';
export type AccountStatus = 'active' | 'locked';

export interface UserProfileData {
  uid: string;
  displayName: string;
  fullName?: string;
  email: string;
  phone: string;
  defaultAddress: string;
  defaultCity: string;
  wishlist: string[];
  role: UserRole;
  status: AccountStatus;
  createdAtIso?: string;
}

export interface AuthErrorState {
  code: string;
  message: string;
  domain: string;
}

export interface VoucherRecord {
  code: string;
  label: string;
  type: 'percent' | 'fixed' | 'shipping';
  value: number;
  minSubtotal: number;
  maxUses: number;
  usedCount: number;
  active: boolean;
}

export type InquiryType = 'NEWSLETTER' | 'RESTOCK_ALERT' | 'BESPOKE';
export type InquiryStatus = 'NEW' | 'CONTACTED' | 'RESOLVED';

export interface InquiryRecord {
  id: string;
  type: InquiryType;
  email: string;
  name?: string;
  phone?: string;
  productId?: string;
  productName?: string;
  variantLabel?: string;
  message?: string;
  status: InquiryStatus;
  createdAtIso: string;
}

export type ChatSenderRole = 'CUSTOMER' | 'ADMIN';

export interface ChatAttachment {
  id: string;
  kind: 'image' | 'video';
  name: string;
  mimeType: string;
  size: number;
  storageType: 'url' | 'firestore_chunked';
  url?: string;
  mediaId?: string;
  chunkCount?: number;
}

export interface ChatOrderRef {
  orderId: string;
  orderCode: string;
  status: OrderStatus;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  totalAmount: number;
  itemCount: number;
  itemsSummary?: string;
  trackingCode?: string;
  customerName?: string;
  customerPhone?: string;
  createdAtIso?: string;
}

export interface ChatThreadRecord {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  lastMessageText: string;
  lastMessageAtIso: string;
  lastSenderRole: ChatSenderRole;
  unreadByAdmin: number;
  unreadByCustomer: number;
  createdAtIso: string;
}

export interface ChatMessageRecord {
  id: string;
  chatId: string;
  senderId: string;
  senderRole: ChatSenderRole;
  senderName: string;
  text?: string;
  attachments?: ChatAttachment[];
  orderRef?: ChatOrderRef;
  createdAtIso: string;
}

export type PaymentLedgerSource = 'sepay_webhook' | 'sepay_api' | 'admin_reconciled';

export interface PaymentLedgerRecord {
  orderCode: string;
  sepayTransactionId: string;
  gateway: string;
  referenceCode: string;
  paidAmount: number;
  transactionDate: string;
  content: string;
  paidAtIso: string;
  source: PaymentLedgerSource;
  recordedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type ShippingEventSource = 'ghn_webhook' | 'ghn_api' | 'ghn_test_sim' | 'admin_manual';

export interface ShippingEventRecord {
  id: string;
  trackingCode: string;
  clientOrderCode: string;
  ghnStatus: string;
  ghnStatusLabel: string;
  mappedStatus?: OrderStatus | null;
  description: string;
  receivedAtIso: string;
  source: ShippingEventSource;
  createdAtIso: string;
}

export interface StoreSettingsRecord {
  id: string;
  deletedVoucherCodes: string[];
  announcementEnabled: boolean;
  announcementText: string;
  storeBrandName?: string;
  heroEyebrow?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroImage?: string;
  heroCtaText?: string;
  updatedByEmail?: string;
  updatedAtIso: string;
}

export type ActivityLogAction =
  | 'ORDER_CREATED'
  | 'ORDER_UPDATED'
  | 'ORDER_EDITED_BY_CUSTOMER'
  | 'ORDER_CANCELLED'
  | 'PAYMENT_CONFIRMED'
  | 'GHN_SYNCED'
  | 'AFTER_SALES_RESOLVED'
  | 'PRODUCT_SAVED'
  | 'VOUCHER_SAVED'
  | 'VOUCHER_DELETED'
  | 'SETTINGS_UPDATED'
  | 'DB_BACKUP_EXPORTED'
  | 'CRM_NOTE_SAVED';

export type ActivityLogTargetType =
  | 'ORDER'
  | 'PAYMENT'
  | 'SHIPPING'
  | 'PRODUCT'
  | 'VOUCHER'
  | 'SETTINGS'
  | 'CRM'
  | 'DATABASE';

export interface ActivityLogRecord {
  id: string;
  actorUid: string;
  actorEmail?: string;
  actorRole: 'ADMIN' | 'STAFF' | 'CUSTOMER' | 'SYSTEM';
  action: ActivityLogAction;
  targetType: ActivityLogTargetType;
  targetId: string;
  summary: string;
  createdAtIso: string;
}

export type CustomerCrmTag = 'REGULAR' | 'VIP' | 'ARCHITECT' | 'PRIORITY';

export interface CustomerNoteRecord {
  customerKey: string;
  customerName: string;
  customerPhone: string;
  note: string;
  tag: CustomerCrmTag;
  updatedByEmail?: string;
  updatedAtIso: string;
}

export type AppNotificationType =
  | 'ORDER_NEW'
  | 'ORDER_STATUS'
  | 'PAYMENT'
  | 'CHAT'
  | 'QUOTE_NEW'
  | 'QUOTE_UPDATED';

export interface AppNotificationRecord {
  id: string;
  recipientUid: string; // User UID or 'STAFF_ADMIN'
  senderUid: string;
  type: AppNotificationType;
  title: string;
  body: string;
  linkPath: string;
  isRead: boolean;
  createdAtIso: string;
}

export type CustomQuoteStatus =
  | 'SUBMITTED'
  | 'QUOTING'
  | 'QUOTED'
  | 'APPROVED'
  | 'DECLINED';

export interface CustomQuoteRecord {
  id: string;
  quoteCode: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  category: Exclude<ProductCategory, 'Tất cả'>;
  referenceProductId?: string;
  referenceProductName?: string;
  dimensions: string;
  materialNote: string;
  quantity: number;
  budgetRange: string;
  targetDate: string;
  description: string;
  status: CustomQuoteStatus;
  quotedPrice?: number;
  quotedLeadTime?: string;
  workshopNote?: string;
  updatedBy?: string;
  createdAtIso: string;
  updatedAtIso: string;
}
