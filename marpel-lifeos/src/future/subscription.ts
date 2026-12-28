/**
 * Shapes reserved for the future subscription system. NOTHING here is active: no gateway, no prices, no
 * charges. `BILLING_ENABLED` stays false until the production build is approved.
 */
export const BILLING_ENABLED = false as const;

export type PlanInterval = 'trial' | 'month' | 'year';
export type SubscriptionStatus = 'trialing' | 'active' | 'past-due' | 'cancelled' | 'expired';
export interface Plan { id: string; name: string; interval: PlanInterval; priceMinor: number; currency: string; modules: string[] }
export interface Subscription { userId: string; planId: string; status: SubscriptionStatus; startedAt: string; renewsAt: string | null; expiresAt: string | null; autoRenew: boolean }
export interface PaymentRecord { id: string; userId: string; amountMinor: number; currency: string; paidAt: string; receiptUrl: string }
/** To be implemented on the server against a payment gateway; the browser only ever opens its hosted pages. */
export interface BillingService {
  startTrial(userId: string): Promise<Subscription>;
  changePlan(userId: string, planId: string): Promise<Subscription>;
  cancel(userId: string): Promise<Subscription>;
  payments(userId: string): Promise<PaymentRecord[]>;
  portalUrl(userId: string): Promise<string>;
}

export const FUTURE_PLANS = [
  { title: 'Free trial', detail: 'Try every module before choosing a plan.' },
  { title: 'Monthly and annual plans', detail: 'Two billing intervals, with module access tied to the plan.' },
  { title: 'Upgrade and downgrade', detail: 'Change plans with a fair adjustment to the next bill.' },
  { title: 'Automatic renewal and expiration', detail: 'Clear renewal dates, reminders and a grace period.' },
  { title: 'Payment history', detail: 'Receipts and past charges in one list.' },
  { title: 'Customer billing portal', detail: 'A secure hosted page for cards, invoices and cancellation.' },
];
