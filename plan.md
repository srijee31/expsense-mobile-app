# Google account backup and sync plan

## Goal and boundaries

Add Google sign-in as an identity for the expense tracker’s private app-cloud backup. Do not access Gmail messages or Google Drive. Keep AsyncStorage as the offline-first local cache so existing records and offline use remain available. After a user links Google, upload changes automatically when online; after reinstall, signing in with the same Google account restores the saved records.

## Implementation approach

- Add native Android Google Sign-In using the Expo config plugin and a protected `GOOGLE_WEB_CLIENT_ID` runtime value. The Android OAuth credential must be registered in Google Cloud for this app’s Android package and the APK signing-certificate SHA-1.
- Verify Google ID tokens on the managed Express server with Google’s public signing keys, issuer, audience, expiry and verified-email claims. Treat the verified Google `sub` as the owner key; never trust an email or owner ID supplied by the client.
- Add an additive Drizzle table containing each account’s expense snapshot, email metadata and update timestamp. Expose authenticated GET/PUT backup routes, validate snapshot shape and size, and return no other account’s records.
- Keep the current AsyncStorage format and app mutations. On first sign-in, restore a remote backup automatically when local data is empty; upload local data when no cloud backup exists; when both have records, merge non-duplicate expenses/categories and retain local monthly-income values. Do not silently replace an existing backup.
- Keep local writes successful if the network is unavailable. Retry cloud upload when later changes are saved and when the app returns to foreground; show linked account and last-sync/status feedback in Settings.
- Add a clear Google account connect/disconnect control and privacy copy explaining that only the Google account identity is used and expense records are stored in the app’s cloud service, not Gmail or Drive.

## Main project areas

- `lib/expense-store.tsx`: existing local persistence, account state, restore/merge and automatic sync.
- `lib/google-cloud-sync.ts` and `lib/google-sign-in.android.ts`: backup API client and Android-native Google ID-token sign-in.
- `app/(tabs)/settings.tsx`: account linking and sync status UI.
- `server/_core/googleBackup.ts` and `server/_core/googleBackupDomain.ts`: token verification, account-isolated routes and payload validation.
- `drizzle/schema.ts` and `drizzle/`: snapshot table and migration.
- `app.config.ts`: native Google Sign-In plugin and public runtime client ID exposure.

## Required external setup

The owner must configure a Google OAuth Web client ID and an Android OAuth client for package `space.manus.rupeeapp.t264652043079754` using the APK signing certificate SHA-1. No Gmail or Drive API scopes are requested. Native sign-in requires a new Android build after this integration; Expo Go does not support the native Google Sign-In module.
