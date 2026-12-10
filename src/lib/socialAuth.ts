// Web and anything without native sign-in: Apple and Google buttons are hidden.
import type { SocialMode, SocialProvider, SocialResult } from './socialConfig';

export const appleAvailable = async () => false;
export const googleAvailable = () => false;

export async function continueWith(_provider: SocialProvider, _mode: SocialMode): Promise<SocialResult> {
  throw new Error('Sign in with Apple or Google works in the phone app.');
}
