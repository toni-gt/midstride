import { PolicyView } from '@/components/PolicyView';
import { PRIVACY_SECTIONS } from '@/content/privacy';

// Readable without an account (Apple guideline 5.1.1(i)): linked from the paywall, sign-up and Settings.
export default function PrivacyPolicy() {
  return (
    <PolicyView
      title="Privacy Policy"
      summary="The short version: we use your information only to coach you, we never sell it or use it for ads, health answers are optional where possible, and you can delete your account in Settings at any time."
      sections={PRIVACY_SECTIONS}
    />
  );
}
