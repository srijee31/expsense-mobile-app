# Architecture

The mobile app uses Expo Router, React Native, TypeScript, NativeWind, and AsyncStorage for offline-first local persistence. The existing Express/tRPC backend and Drizzle/MySQL managed database remain the server layer. Keep the current application screens and visual system; the backup feature is an additive Settings flow rather than a replacement for the offline store.

Google Sign-In runs through the Android native Credential Manager integration and returns a Google ID token. The server verifies its signature and standard issuer, expiry, audience, and verified-email claims using Google's JWKS. The verified Google `sub` is the only backup ownership key. A new `expense_backups` table holds the JSON snapshot, email label, revision, and update time. API reads and writes derive ownership from the verified token; clients never supply a user identifier.

AsyncStorage remains the primary offline cache. Local data is merged with a remote snapshot on restore; local versions win for duplicate expense IDs and local monthly income values win duplicate months. Existing local and cloud data require an explicit user confirmation before the merged snapshot is uploaded. Revision checks reject stale writes. Sync requests are serialized, local edits continue offline, and connectivity restoration queues the latest local snapshot.

Google is identity only: no Gmail or Drive scope is requested. The Google Web OAuth client ID is public app configuration, while the server uses the same ID as the token audience. Native sign-in requires the Google Cloud Android OAuth client to match the app package and APK signing-certificate SHA-1; Expo Go does not contain the native module.
