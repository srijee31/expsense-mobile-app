export type GoogleIdentity = { idToken: string; email: string };

export function getCachedGoogleEmail(): string | null {
  return null;
}

export async function getGoogleIdentity(_interactive: boolean): Promise<GoogleIdentity | null> {
  throw new Error("Google account backup is available in the installed Android app.");
}

export async function signOutGoogle(): Promise<void> {}
