# Siddhi Vinayak: buyer app (Flutter)

The store for customers and retailers on Android and iPhone. No CRM screens: staff use the web CRM.
Rules, prices and wording follow `../docs`. If the app and the docs disagree, the docs win.

**It runs on sample data.** There is no backend yet, so prices, stock, people and orders are made up,
no SMS is sent and no money is taken. Everything resets when the app restarts, except a visitor's cart.

## Run and test

```
flutter pub get
flutter run
flutter test
```

Pictures of every screen, written to `build/screens/`:

```
flutter test --dart-define=SHOTS=true --update-goldens test/screens_test.dart
```

## Sample accounts

The login page has a button for each. Password `demo1234`, SMS code `123456`.

| Account | Mobile |
|---|---|
| Customer | 9876500001 |
| Approved retailer (trade prices) | 9876500002 |
| Retailer waiting for approval | 9876500003 |
| Rejected retailer | 9876500004 |

## Where things are

| File | What it holds |
|---|---|
| `lib/store_api.dart` | The only door to data. One method per endpoint in `docs/backend.md` §8. Sample data for now. |
| `lib/rules.dart` | GST, rounding, GSTIN and PAN checks, money and dates |
| `lib/models.dart` | The shapes the screens use |
| `lib/state.dart` | Who is logged in, and the cart |
| `lib/theme.dart` | Colours from `docs/color-theme.md`, plus ivory, copper and night |
| `lib/widgets.dart` | Shared pieces: loading, errors, forms, buttons, chips, quantity |
| `lib/product_widgets.dart` | Everything that shows a product: price, stock, card, row, + button, sizes sheet, cart bar |
| `lib/stage.dart` | The page head, the order wire, wire ends, amounts that count |
| `lib/product_art.dart` | The product pictures, which stand in for photos |
| `design/` | `pictures.py` draws those pictures, `icon.py` the app icon |
| `lib/screens/` | The screens |
| `docs/redesign-plan.md` | The redesign: screen list, problems, design rules, navigation map |

## Connecting the real API

Replace the method bodies in `lib/store_api.dart` and delete its sample half. The screens do not change.
The API needs these first, because the docs were written for a browser:

1. Login with a token. Today it is cookies plus a same-site check.
2. An endpoint for featured products and one for policy text.
3. An endpoint to delete an account. Google Play and Apple require it.
4. Push notifications, if wanted. Only email, SMS and WhatsApp are planned.

## Needed before publishing

- From the client: logo, product photos, product and price list, policy texts, and the brand of the
  CRS70, CRS100 and CRF60/A lights, the sensor and the exhaust fan (shown as "Siddhi Vinayak" for now).
- Razorpay in place of the test payment sheet, and invoice PDFs from the server.
- The final app ID, app icon (now SV on red, until the logo comes) and release signing key. The app ID cannot be changed after publishing.
- Remove the sample accounts from the login page and the "Preview app" line on the home page.
