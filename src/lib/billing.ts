import Constants from 'expo-constants';
import { Platform } from 'react-native';
import Purchases, { PurchasesPackage } from 'react-native-purchases';
import { deviceCountry } from '@/onboarding/toProfile';

// Subscriptions go through Apple / Google in-app purchase (required for digital subscriptions),
// managed by RevenueCat. Development builds use RevenueCat's Test Store key; store builds need:
//   EXPO_PUBLIC_REVENUECAT_IOS_KEY, EXPO_PUBLIC_REVENUECAT_ANDROID_KEY
// Without a key, or inside Expo Go, billing runs in TEST MODE: the app shows a clearly labelled
// test confirmation and nothing is charged or written to the server.

const IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;
const ANDROID_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
// RevenueCat Test Store: fake purchases with no App Store or Play setup. Development builds only:
// the SDK deliberately crashes a release build that contains a test_ key, so it is never used there.
const TEST_STORE_KEY = process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY ?? 'test_yfbKQgtBMqchzXKRJWgaXEOmxLa';
const STORE_KEY = Platform.OS === 'ios' ? IOS_KEY : Platform.OS === 'android' ? ANDROID_KEY : undefined;
const KEY = __DEV__ && TEST_STORE_KEY ? TEST_STORE_KEY : STORE_KEY;
const inExpoGo = Constants.appOwnership === 'expo';

export const BILLING_TEST_MODE = !KEY || inExpoGo || Platform.OS === 'web';

/** RevenueCat entitlement that unlocks premium. */
export const ENTITLEMENT = 'premium';
export const TRIAL_DAYS = 14;

export type Period = 'yearly' | 'monthly';

export interface PlanOption {
  period: Period;
  price: string; // e.g. "CA$99.00"
  perMonth?: string; // yearly only, for comparison
  trialDays: number;
  pkg?: PurchasesPackage; // real store package (not in test mode)
}

const TEST_PRICES = {
  CA: { yearly: 'CA$99', monthly: 'CA$14.99', perMonth: 'CA$8.25' },
  US: { yearly: 'US$79', monthly: 'US$11.99', perMonth: 'US$6.58' },
};

let configuredFor: string | null = null;

/** Ties purchases to her Supabase user id (the same id before and after she confirms her email). */
export async function configureBilling(userId: string) {
  if (BILLING_TEST_MODE || configuredFor === userId) return;
  if (!configuredFor) Purchases.configure({ apiKey: KEY!, appUserID: userId });
  else await Purchases.logIn(userId);
  configuredFor = userId;
}

/** Prices to show: the store's real, local prices when available, otherwise our list prices. */
export async function loadPlanOptions(): Promise<PlanOption[]> {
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
        trialDays: trialDaysOf(p.introPrice),
        pkg: cur.annual,
      });
    }
    if (cur?.monthly) {
      const p = cur.monthly.product;
      out.push({ period: 'monthly', price: p.priceString, trialDays: trialDaysOf(p.introPrice), pkg: cur.monthly });
    }
    if (out.length) return out;
    throw new Error('Subscriptions are not available right now. Please try again later.');
  }
  const t = TEST_PRICES[deviceCountry()];
  return [
    { period: 'yearly', price: t.yearly, perMonth: t.perMonth, trialDays: TRIAL_DAYS },
    { period: 'monthly', price: t.monthly, trialDays: TRIAL_DAYS },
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
  if (BILLING_TEST_MODE) return false;
  const info = await Purchases.restorePurchases();
  return !!info.entitlements.active[ENTITLEMENT];
}

export const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
// Allbody's own privacy policy. Required by Apple before submission; the link is hidden until set.
export const PRIVACY_URL: string | null = process.env.EXPO_PUBLIC_PRIVACY_URL || null;
