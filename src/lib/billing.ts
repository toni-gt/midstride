import Constants from 'expo-constants';
import { Platform } from 'react-native';
import Purchases, { PurchasesPackage } from 'react-native-purchases';
import { deviceCountry } from '@/onboarding/toProfile';

// Subscriptions go through Apple / Google in-app purchase (required for digital subscriptions),
// managed by RevenueCat. Development builds use RevenueCat's Test Store key; store builds need:
//   EXPO_PUBLIC_REVENUECAT_IOS_KEY, EXPO_PUBLIC_REVENUECAT_ANDROID_KEY
// Without a key, or inside Expo Go, a development build runs in TEST MODE: a clearly labelled stand-in
// sheet, nothing charged, and the app stays locked (access only ever comes from our server).
// A store build without a key refuses to sell rather than falling back to test mode.

const IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;
const ANDROID_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
// RevenueCat Test Store: fake purchases with no App Store or Play setup. Development builds only:
// the SDK deliberately crashes a release build that contains a test_ key, so it is never used there.
const TEST_STORE_KEY = process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY ?? 'test_yfbKQgtBMqchzXKRJWgaXEOmxLa';
const STORE_KEY = Platform.OS === 'ios' ? IOS_KEY : Platform.OS === 'android' ? ANDROID_KEY : undefined;
const KEY = __DEV__ && TEST_STORE_KEY ? TEST_STORE_KEY : STORE_KEY;
const inExpoGo = Constants.appOwnership === 'expo';

const NO_STORE = !KEY || inExpoGo || Platform.OS === 'web';
/** Development only: a stand-in payment sheet. It never unlocks the app (the server decides that). */
export const BILLING_TEST_MODE = __DEV__ && NO_STORE;
/** A store build without its RevenueCat key: subscriptions are refused, never faked. */
export const BILLING_UNAVAILABLE = !__DEV__ && NO_STORE;
/** Real store billing through RevenueCat is set up in this build. */
export const STORE_BILLING = !NO_STORE;
const UNAVAILABLE_MSG = 'Subscriptions are not available in this version of the app. Please update it from the store.';

/** RevenueCat entitlement that unlocks premium. */
export const ENTITLEMENT = 'premium';
/** The free trial comes with the yearly plan only (set the same way in both stores). */
export const TRIAL_DAYS = 14;

export type Period = 'yearly' | 'monthly';

/** The plans' names on the paywall (same names as the RevenueCat products). */
export const PLAN_NAMES: Record<Period, string> = { yearly: 'The Strong Era', monthly: 'The Glow Club' };

export interface PlanOption {
  period: Period;
  price: string; // e.g. "CA$99.00"
  perMonth?: string; // yearly only, for comparison
  amount?: number; // numeric price in the same currency, to work out the yearly saving
  trialDays: number;
  pkg?: PurchasesPackage; // real store package (not in test mode)
}

const TEST_PRICES = {
  // $19.99 a month; yearly is 50% off twelve months of that ($239.88 → $119.99, about $10 a month).
  CA: { yearly: 'CA$119.99', monthly: 'CA$19.99', perMonth: 'CA$10.00', yearlyAmount: 119.99, monthlyAmount: 19.99 },
  US: { yearly: 'US$119.99', monthly: 'US$19.99', perMonth: 'US$10.00', yearlyAmount: 119.99, monthlyAmount: 19.99 },
};

let configuredFor: string | null = null;

/** Ties purchases to her Supabase user id (the same id before and after she confirms her email). */
export async function configureBilling(userId: string) {
  if (NO_STORE || configuredFor === userId) return;
  if (!configuredFor) Purchases.configure({ apiKey: KEY!, appUserID: userId });
  else await Purchases.logIn(userId);
  configuredFor = userId;
}

/** Prices to show: the store's real, local prices when available, otherwise our list prices. */
export async function loadPlanOptions(): Promise<PlanOption[]> {
  if (BILLING_UNAVAILABLE) throw new Error(UNAVAILABLE_MSG);
  if (!BILLING_TEST_MODE) {
    const offerings = await Purchases.getOfferings();
    const cur = offerings.current;
    const out: PlanOption[] = [];
    if (cur?.annual) {
      const p = cur.annual.product;
      out.push({
        period: 'yearly',
        price: p.priceString,
        perMonth: p.pricePerMonthString ?? undefined,
        amount: p.price,
        trialDays: trialDaysOf(p.introPrice),
        pkg: cur.annual,
      });
    }
    if (cur?.monthly) {
      const p = cur.monthly.product;
      out.push({ period: 'monthly', price: p.priceString, amount: p.price, trialDays: trialDaysOf(p.introPrice), pkg: cur.monthly });
    }
    if (out.length) return out;
    throw new Error('Subscriptions are not available right now. Please try again later.');
  }
  const t = TEST_PRICES[deviceCountry()];
  return [
    { period: 'yearly', price: t.yearly, perMonth: t.perMonth, amount: t.yearlyAmount, trialDays: TRIAL_DAYS },
    { period: 'monthly', price: t.monthly, amount: t.monthlyAmount, trialDays: 0 }, // the free trial is yearly only
  ];
}

function trialDaysOf(intro: { price: number; periodUnit: string; periodNumberOfUnits: number; cycles: number } | null): number {
  if (!intro || intro.price !== 0) return 0;
  const n = intro.periodNumberOfUnits * intro.cycles;
  return intro.periodUnit === 'WEEK' ? n * 7 : intro.periodUnit === 'MONTH' ? n * 30 : intro.periodUnit === 'YEAR' ? n * 365 : n;
}

export type PurchaseResult = { ok: true; test: boolean } | { ok: false; cancelled: boolean; message?: string };

/** Opens Apple's / Google's payment sheet. In test mode the caller shows its own test confirmation first. */
export async function purchase(option: PlanOption): Promise<PurchaseResult> {
  if (BILLING_UNAVAILABLE) return { ok: false, cancelled: false, message: UNAVAILABLE_MSG };
  if (BILLING_TEST_MODE) return { ok: true, test: true };
  try {
    const { customerInfo } = await Purchases.purchasePackage(option.pkg!);
    const active = !!customerInfo.entitlements.active[ENTITLEMENT];
    return active ? { ok: true, test: false } : { ok: false, cancelled: false, message: 'The purchase did not complete. You have not been charged.' };
  } catch (e) {
    const err = e as { userCancelled?: boolean | null; message?: string };
    if (err.userCancelled) return { ok: false, cancelled: true };
    return { ok: false, cancelled: false, message: err.message ?? 'The purchase did not go through.' };
  }
}

/** Required by Apple: lets her recover a subscription bought earlier with the same Apple ID. */
export async function restore(): Promise<boolean> {
  if (NO_STORE) return false;
  const info = await Purchases.restorePurchases();
  return !!info.entitlements.active[ENTITLEMENT];
}

// Allbody's own privacy policy. Required by Apple before submission; the link is hidden until set.
export const PRIVACY_URL: string | null = process.env.EXPO_PUBLIC_PRIVACY_URL || null;

/** How much cheaper yearly is than 12 months of monthly, as a whole percent (null if unknown or no saving). */
export function yearlySavingPct(options: PlanOption[]): number | null {
  const y = options.find((o) => o.period === 'yearly')?.amount;
  const m = options.find((o) => o.period === 'monthly')?.amount;
  if (!y || !m) return null;
  const pct = Math.round((1 - y / (m * 12)) * 100); // 119.99 vs 12 × 19.99 = 49.98% → 50%
  return pct >= 5 ? pct : null;
}
