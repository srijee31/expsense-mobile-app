export type GoogleIdentity = { idToken: string; email: string };

export async function getGoogleIdentity(_interactive: boolean): Promise<GoogleIdentity | null> {
  throw new Error("Google account backup is available in the installed Android app.");
}

export async function signOutGoogle(): Promise<void> {}
