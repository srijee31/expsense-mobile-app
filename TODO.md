# App outcomes

- [x] **Monthly dashboard and income budget** — The home dashboard shows total expenses for the selected month and the remaining balance against that month's income. Monthly income settings are saved separately for each month, and changing the displayed month loads that month's income.
- [x] **Fast expense entry and editing** — A user can add or edit an expense for a chosen date and category, enter a positive amount, optionally add a note, and receive clear validation and save feedback. The main dashboard exposes a direct add-expense action.
- [x] **Monthly calendar** — The user can navigate between months in a calendar that marks dates with logged spending and shows the daily amount; selecting a date starts expense entry for that date.
- [x] **Period analytics** — Day, week, month, and year reports show totals and category breakdowns for the period currently selected in the report, rather than silently using the current date.
- [x] **Reusable custom categories** — Users can add a custom expense category, and it remains available for future entries on that device.
- [x] **Offline-first local data** — Expense, income, and category data are stored locally on the device and remain available without an internet connection.
- [ ] **Google account cloud backup and restore** — The user can sign in with a Google account, automatically back up expense, monthly income, and category data to the app's private cloud, and restore it by signing in with the same account after reinstalling. Local changes remain usable offline and sync when connectivity returns. Google is used only for account identity; the app does not read Gmail or Google Drive. Existing local records are preserved during first-time linking, and an existing cloud backup is not silently overwritten. **Implementation and Web client configuration are present; Android OAuth registration and real sign-in, backup and reinstall restore still require device verification.**
- [x] **CSV export** — Users can export their expense records as a CSV file using the device's native share flow.
- [x] **Mobile-friendly navigation and feedback** — The app uses portrait-friendly, one-handed navigation and clear empty states and feedback for actions.

## Validation evidence

- `pnpm check`, `pnpm lint`, and `pnpm test` passed; the full test suite reported 38 passed and 1 skipped.
- `npx expo install --check` reported dependencies up to date; `npx expo-doctor@latest` passed all 20 checks.
- The additive `expense_backups` migration was applied; a read-only schema check confirmed `googleSub`, `email`, `data`, `revision`, and `updatedAt` columns.
- Google backup route tests exercise real Express HTTP handling with an injected in-memory repository. Live Drizzle writes were not tested because the isolated database runner could not start (`tidb-server` unavailable); no backup rows were written to the shared database.
- Managed API health returned HTTP 200. Unauthenticated backup requests returned 401. After setting `GOOGLE_WEB_CLIENT_ID` for all environments and restarting API/Metro, an invalid bearer token also returned 401 rather than the previous 503 configuration error. A real Google ID token has not yet been tested.
- The Settings Preview rendered after a clean Metro restart. A previous Fast Refresh had logged a missing `ExpenseProvider` context error; that transient Preview failure is not evidence of Google sign-in or backup functionality.
- Google native sign-in and restore remain unverified until the Android OAuth client is registered and a newly built Android APK is tested on a device. Expo Go cannot exercise the native sign-in module.

## Remaining external setup

- Register an Android OAuth client for package `space.manus.rupeeapp.t264652043079754` with the APK signing-certificate SHA-1 supplied by the user, unless this Android client has already been created.
- The public Web client ID is configured for all environments. The app does not use a Web client secret; no Gmail or Drive scopes are used.
- Build and install a fresh Android APK, sign in, complete the first backup, then verify restoration after reinstall using the same Google account.
