# Product requirements

The app is an easy-to-use Android expense tracker adapted from the user's prior web product. It supports a monthly dashboard and income budget, quick expense entry/edit/delete, a monthly calendar, period analytics, reusable categories, CSV export, and portrait-friendly navigation.

Expense, income, and category data must remain usable offline and be stored locally. Users may optionally sign in with Google solely as account identity to back up the same data to the app's private cloud and restore it after reinstalling. The app must not request Gmail or Google Drive access. While offline, local edits must continue to save and should sync when connectivity returns. First-time linking with local data must preserve that data; when both device and cloud contain user data, the app must explain the merge and get confirmation before replacing the cloud snapshot. Disconnecting sync must keep the device data and existing cloud backup.

Google sign-in is supported in a built native Android build, not Expo Go. Sign-in cannot be represented as production-ready until the Google Web OAuth client, matching Android package/SHA-1 registration, server audience configuration, and an installed APK flow are verified.
