# App outcomes

- [x] **Monthly dashboard and income budget** — The home dashboard shows total expenses for the selected month and the remaining balance against that month's income. Monthly income settings are saved separately for each month, and changing the displayed month loads that month's income.
- [x] **Fast expense entry and editing** — A user can add or edit an expense for a chosen date and category, enter a positive amount, optionally add a note, and receive clear validation and save feedback. The main dashboard exposes a direct add-expense action.
- [x] **Monthly calendar** — The user can navigate between months in a calendar that marks dates with logged spending and shows the daily amount; selecting a date starts expense entry for that date.
- [x] **Period analytics** — Day, week, month, and year reports show totals and category breakdowns for the period currently selected in the report, rather than silently using the current date.
- [x] **Reusable custom categories** — Users can add a custom expense category, and it remains available for future entries on that device.
- [x] **Offline-first local data** — Expense, income, and category data are stored locally on the device and remain available without an internet connection. The app does not require sign-in or imply cross-device synchronization.
- [x] **CSV export** — Users can export their expense records as a CSV file using the device's native share flow.
- [x] **Mobile-friendly navigation and feedback** — The app uses portrait-friendly, one-handed navigation and clear empty states and feedback for actions.

## Validation evidence

- `pnpm check` and `pnpm lint` passed.
- `pnpm exec vitest run tests/expense-domain.test.ts` passed (5 tests).
- `npx expo install --check` reported dependencies up to date; `npx expo-doctor@latest` passed all 20 checks.
- Expo config resolved the app's native icon assets with no Android permissions requested.
- API health and managed Preview each returned HTTP 200; the Preview served server-rendered app HTML.
