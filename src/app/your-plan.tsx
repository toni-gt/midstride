import { Redirect } from 'expo-router';

// "Your plan is ready" now lives at the top of the paywall. Kept so older links still land somewhere.
export default function YourPlan() {
  return <Redirect href="/paywall" />;
}
