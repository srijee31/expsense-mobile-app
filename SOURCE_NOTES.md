# Source review notes

Source website: https://expense-calculator-by-srijee.onrender.com/

Source repository: https://github.com/srijee31/Expense_calculator

The live site presents a rupee expense tracker with dashboard totals, monthly income, date-based category entry, month calendar, daily chart, category progress, day/week/month/year summary, CSV export, custom categories, a welcome tour, and Google sign-in/offline mode.

The supplied repository is a small Flask shell (`app.py` renders `templates/index.html`; `/health` returns a status). Its substantive logic is client-side JavaScript in `templates/index.html`; `static/manifest.json` and `static/sw.js` provide PWA metadata and a minimal cache-first shell. Expense and income records are stored in browser localStorage. The page contains a Firebase authentication/Firestore script, but the Flask app has no API or account/sync handlers, so the service behavior depends on external Firebase configuration.

Conversion decisions: implement an Android-oriented Expo/React Native app with local AsyncStorage, a direct quick-add flow, monthly balance/calendar, selected-period-correct reports, reusable custom categories, and CSV export. Do not require login or imply that this release synchronizes with the website or other devices. The app is a new project; the supplied GitHub repository remains unchanged.
