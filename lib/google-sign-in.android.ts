import Constants from "expo-constants";
import {
  GoogleOneTapSignIn,
  isCancelledResponse,
  isNoSavedCredentialFoundResponse,
  isSuccessResponse,
} from "react-native-nitro-google-signin";

export type GoogleIdentity = { idToken: string; email: string };

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;
const webClientId = extra.googleWebClientId ?? "";
if (webClientId) GoogleOneTapSignIn.configure({ webClientId });

export function getCachedGoogleEmail(): string | null {
  return GoogleOneTapSignIn.getCurrentUser()?.user.email ?? null;
}

export async function getGoogleIdentity(interactive: boolean): Promise<GoogleIdentity | null> {
  if (!webClientId) throw new Error("Google sign-in setup is incomplete. Configure the Google Web Client ID first.");
  if (interactive) {
    try {
      await GoogleOneTapSignIn.checkPlayServices();
      let response = await GoogleOneTapSignIn.signIn();
      if (isNoSavedCredentialFoundResponse(response)) response = await GoogleOneTapSignIn.createAccount();
      if (isNoSavedCredentialFoundResponse(response)) response = await GoogleOneTapSignIn.presentExplicitSignIn();
      if (!isSuccessResponse(response)) {
        if (isCancelledResponse(response)) {
          throw new Error("Google sign-in did not complete. If you selected an account before seeing this message, check that Google Cloud has an Android OAuth client for this APK's package name and signing-certificate SHA-1.");
        }
        throw new Error(`Google sign-in returned an unexpected response (${response.type}). Try again or check the Android OAuth setup.`);
      }
      const idToken = response.data.idToken;
      const email = response.data.user.email;
      if (!idToken || !email) throw new Error("Google did not return an account token.");
      return { idToken, email };
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.includes("PLAY_SERVICES_NOT_AVAILABLE")) {
        throw new Error("Google Play services is missing or out of date. Update it, then try again.");
      }
      if (message.includes("DEVELOPER_ERROR") || message.includes("ONE_TAP_START_FAILED")) {
        throw new Error("Google sign-in setup does not match this APK. Verify the Android OAuth package name and signing-certificate SHA-1 in Google Cloud.");
      }
      throw error;
    }
  }

  const current = GoogleOneTapSignIn.getCurrentUser();
  if (!current) return null;
  const { idToken } = await GoogleOneTapSignIn.getTokens();
  const email = current.user.email;
  if (!idToken || !email) return null;
  return { idToken, email };
}

export async function signOutGoogle(): Promise<void> {
  await GoogleOneTapSignIn.signOut();
}
