/**
 * Security Rules Adversarial Verification Suite ("Dirty Dozen")
 * Verifies identity integrity, PII isolation, status locking, and payload boundaries.
 */
export interface RulesTestScenario {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  authUid: string | null;
  emailVerified?: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_SCENARIOS: RulesTestScenario[] = [
  {
    id: 1,
    name: 'Unauthenticated Order Read',
    operation: 'get',
    path: '/orders/ord_1',
    authUid: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-User PII Theft',
    operation: 'get',
    path: '/users/victim_uid',
    authUid: 'attacker_uid',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Blanket Order Scraping',
    operation: 'list',
    path: '/orders',
    authUid: 'attacker_uid',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Profile',
    operation: 'create',
    path: '/users/u1',
    authUid: 'u1',
    emailVerified: true,
    payload: { uid: 'u1', displayName: 'User', wishlist: [], isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity Spoofing on Order',
    operation: 'create',
    path: '/orders/ord_2',
    authUid: 'u1',
    emailVerified: true,
    payload: { userId: 'victim_uid', orderCode: 'HS-1002', status: 'CONFIRMED' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Status Shortcutting on Order Create',
    operation: 'create',
    path: '/orders/ord_3',
    authUid: 'u1',
    emailVerified: true,
    payload: { userId: 'u1', orderCode: 'HS-1003', status: 'DELIVERED' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Price Tampering on Order Update',
    operation: 'update',
    path: '/orders/ord_1',
    authUid: 'u1',
    emailVerified: true,
    payload: { totalAmount: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Terminal State Bypass',
    operation: 'update',
    path: '/orders/ord_delivered',
    authUid: 'u1',
    emailVerified: true,
    payload: { status: 'CANCELLED' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/orders/ord_4',
    authUid: 'u1',
    emailVerified: true,
    payload: { userId: 'u1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'ID Poisoning',
    operation: 'create',
    path: '/orders/invalid$id!spaces',
    authUid: 'u1',
    emailVerified: true,
    payload: { userId: 'u1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unbounded Wishlist Exhaustion',
    operation: 'create',
    path: '/users/u1',
    authUid: 'u1',
    emailVerified: true,
    payload: {
      uid: 'u1',
      displayName: 'User',
      wishlist: Array.from({ length: 51 }, (_, i) => `prod_${i}`),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Review Ownership & Rating Spoof',
    operation: 'update',
    path: '/reviews/rev_1',
    authUid: 'attacker_uid',
    emailVerified: true,
    payload: { rating: 99 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Chat Admin Role Spoof',
    operation: 'create',
    path: '/chats/u1/messages/m1',
    authUid: 'u1',
    emailVerified: true,
    payload: { chatId: 'u1', senderId: 'u1', senderRole: 'ADMIN', senderName: 'Fake Admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 14,
    name: 'Non-Admin Store Settings Mutation',
    operation: 'update',
    path: '/store_settings/default',
    authUid: 'u1',
    emailVerified: true,
    payload: { id: 'default', deletedVoucherCodes: [], announcementEnabled: true, announcementText: 'Hacked' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 15,
    name: 'Admin Audit Log Spoof by Customer',
    operation: 'create',
    path: '/activity_logs/log_spoof',
    authUid: 'u1',
    emailVerified: true,
    payload: {
      id: 'log_spoof',
      actorUid: 'u1',
      actorRole: 'ADMIN',
      action: 'PAYMENT_CONFIRMED',
      targetType: 'PAYMENT',
      targetId: 'HS-9999',
      summary: 'Spoofed payment log',
    },
    expected: 'PERMISSION_DENIED',
  },
];

