import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import RevenueCatUI from 'react-native-purchases-ui';
import { configureBilling, STORE_BILLING } from './billing';

// "Manage or cancel" opens RevenueCat's Customer Center: her plan, restore, and a cancel path.
// When she taps Cancel and picks a reason, it can show a save offer before sending her to the
// store. The offer itself lives in the stores and is attached to Cancel in the RevenueCat
// dashboard (Customer Center → Cancellation Retention Discount), so it changes without an app update.

export const SUBSCRIPTIONS_URL =
  Platform.OS === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions?package=com.allbody.app';

export async function openMembership(userId: string, onChanged: () => void) {
  if (!STORE_BILLING) {
    // Expo Go, web, or a build without store billing: the store's own page is all there is.
    await Linking.openURL(SUBSCRIPTIONS_URL);
    return;
  }
  try {
    await configureBilling(userId);
    await RevenueCatUI.presentCustomerCenter({
      callbacks: {
        onPromotionalOfferSucceeded: () => onChanged(),
        onRestoreCompleted: () => onChanged(),
      },
    });
  } catch {
    await Linking.openURL(SUBSCRIPTIONS_URL);
  } finally {
    // Whatever she did (kept the offer, cancelled, restored), re-check access with our server.
    onChanged();
  }
}
