import { PolicyView } from '@/components/PolicyView';
import { TERMS_SECTIONS } from '@/content/terms';

// Readable without an account: linked from the paywall and Settings, like the privacy policy.
export default function TermsOfUse() {
  return (
    <PolicyView
      title="Terms of Use"
      summary="The short version: Allbody Plus is fitness coaching, not medical advice, so check with your doctor and train within your limits. Membership renews until you cancel in your app store, the yearly plan starts with 14 days free, payments are non-refundable, and your data and photos stay yours."
      sections={TERMS_SECTIONS}
    />
  );
}
