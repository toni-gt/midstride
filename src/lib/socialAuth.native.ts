// Sign in with Apple (iPhone) and Google (iPhone and Android), with the phone's own sign-in sheets.
// mode 'link': a guest saves her plan, so the Apple or Google account is added to the guest account
// she already has (her plan, trial and progress stay). mode 'signin': a returning member signs in.
import * as AppleAuthentication from 'expo-apple-authentication';
import { GoogleSignin, isCancelledResponse, isErrorWithCode, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID, type SocialMode, type SocialProvider, type SocialResult } from './socialConfig';

let googleReady = false;
function setUpGoogle() {
  if (googleReady) return;
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID, scopes: ['email', 'profile'] });
  googleReady = true;
}

export const appleAvailable = async () => (Platform.OS === 'ios' ? AppleAuthentication.isAvailableAsync() : false);
export const googleAvailable = () => Platform.OS === 'android' && !!GOOGLE_WEB_CLIENT_ID;

const ALREADY_USED = (who: string) =>
  `This ${who} account already has an Allbody+ account. Use “I already have an account” to sign in to it, or save your plan with your email instead.`;

async function applyToken(provider: SocialProvider, token: string, mode: SocialMode) {
  const { data } = await supabase.auth.getSession();
  const guest = data.session?.user.is_anonymous;
  if (mode === 'link' && guest) {
    const { error } = await supabase.auth.linkIdentity({ provider, token });
    if (error) {
      if (/already|exists|linked/i.test(error.message)) throw new Error(ALREADY_USED(provider === 'apple' ? 'Apple' : 'Google'));
      throw error;
    }
    // Pick up the now-permanent account (is_anonymous false, email set).
    await supabase.auth.refreshSession();
    return;
  }
  const { error } = await supabase.auth.signInWithIdToken({ provider, token });
  if (error) throw error;
}

async function withApple(mode: SocialMode): Promise<SocialResult> {
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return { cancelled: true };
    throw e;
  }
  if (!credential.identityToken) throw new Error('Apple didn’t send a sign-in token. Please try again.');
  await applyToken('apple', credential.identityToken, mode);
  // Apple shares her name only the first time she signs in to the app.
  return { cancelled: false, name: credential.fullName?.givenName ?? null };
}

async function withGoogle(mode: SocialMode): Promise<SocialResult> {
  setUpGoogle();
  try {
    if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (isCancelledResponse(res)) return { cancelled: true };
    if (!isSuccessResponse(res) || !res.data.idToken) throw new Error('Google didn’t send a sign-in token. Please try again.');
    await applyToken('google', res.data.idToken, mode);
    return { cancelled: false, name: res.data.user.givenName ?? null };
  } catch (e) {
    if (isErrorWithCode(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS)) return { cancelled: true };
    throw e;
  }
}

export function continueWith(provider: SocialProvider, mode: SocialMode): Promise<SocialResult> {
  return provider === 'apple' ? withApple(mode) : withGoogle(mode);
}
