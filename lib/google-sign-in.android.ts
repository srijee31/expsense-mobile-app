import Constants from "expo-constants";
import {
  GoogleOneTapSignIn,
  isNoSavedCredentialFoundResponse,
  isSuccessResponse,
} from "react-native-nitro-google-signin";

export type GoogleIdentity = { idToken: string; email: string };

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;
const webClientId = extra.googleWebClientId ?? "";
if (webClientId) GoogleOneTapSignIn.configure({ webClientId });

export async function getGoogleIdentity(interactive: boolean): Promise<GoogleIdentity | null> {
  if (!webClientId) throw new Error("Google sign-in setup is incomplete. Configure the Google Web Client ID first.");
  if (interactive) {
    await GoogleOneTapSignIn.checkPlayServices();
    let response = await GoogleOneTapSignIn.signIn();
    if (isNoSavedCredentialFoundResponse(response)) response = await GoogleOneTapSignIn.createAccount();
    if (isNoSavedCredentialFoundResponse(response)) response = await GoogleOneTapSignIn.presentExplicitSignIn();
    if (!isSuccessResponse(response)) throw new Error("Google sign-in was cancelled.");
    const idToken = response.data.idToken;
    const email = response.data.user.email;
    if (!idToken || !email) throw new Error("Google did not return an account token.");
    return { idToken, email };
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
