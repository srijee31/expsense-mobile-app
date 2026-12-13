# Google account backup and sync — implementation references

| Source | Relevant documented guidance |
| --- | --- |
| [Expo Google authentication](https://docs.expo.dev/guides/google-authentication/) | Native Google Sign-In needs a custom native/development build rather than Expo Go; Android OAuth registration uses the signing-certificate SHA-1. |
| [Nitro Google Sign-In Expo setup](https://react-native-google-sign-in.github.io/docs/setup/expo/) | Documents the native config plugin and build requirements, including the no-Firebase path using an explicit Web Client ID. |
| [Nitro Google Cloud setup](https://react-native-google-sign-in.github.io/docs/setup/google-cloud/) | Web and Android OAuth clients should belong to the same Cloud project; the Android client uses the app package and SHA-1, and the Web client is the backend ID-token audience. |
| [Nitro usage guide](https://react-native-google-sign-in.github.io/docs/guide/usage) | Use the returned Google ID token; verify its signature and issuer, audience, and expiry on the server using Google's JWKS. Request identity/profile only, not Gmail or Drive scopes. |
| [Google Android client authentication](https://developers.google.com/android/guides/client-auth) | OAuth Android clients require the app package and signing-certificate SHA-1; Play App Signing can use a different certificate from the upload key. |
| [Nitro Google Sign-In issue #42](https://github.com/react-native-nitro-google-sign-in/google-signin/issues/42) | A release APK can return from Google account selection as “cancelled” when the Android OAuth registration omits the certificate SHA-1 that actually signs the installed APK; Play App Signing may use a different certificate from a local or upload key. |

Implementation choice: Android Credential Manager sign-in supplies a Google ID token; the server verifies it and scopes backup rows by verified `sub`. AsyncStorage remains the offline cache, while the private app database stores the cloud copy. A Web OAuth Client ID plus an Android OAuth client for the actual APK certificate are still required before sign-in can be exercised. Google is used for identity only; records are not stored in Google Drive and Gmail is not accessed.
