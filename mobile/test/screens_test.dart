import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:siddhi_vinayak/models.dart';
import 'package:siddhi_vinayak/screens/account.dart';
import 'package:siddhi_vinayak/screens/auth.dart';
import 'package:siddhi_vinayak/screens/cart.dart';
import 'package:siddhi_vinayak/screens/home.dart';
import 'package:siddhi_vinayak/screens/info.dart';
import 'package:siddhi_vinayak/screens/product.dart';
import 'package:siddhi_vinayak/screens/shop.dart';
import 'package:siddhi_vinayak/state.dart';

import 'helpers.dart';

/// Every screen at every size. Flutter fails the test by itself when something overflows.
///
/// Pictures: flutter test --dart-define=SHOTS=true --update-goldens test/screens_test.dart
/// They go to build/screens/.
const shots = bool.fromEnvironment('SHOTS');
const customer = '9876500001', retailer = '9876500002';
const someCart = {'ALM-PAC-600': 3, 'FIN-FR-1.5-BLUE': 2, 'SV-MWS': 1};

const sizes = {
  'phone': (Size(390, shots ? 1700 : 844), 1.0), // the pictures show a long page in one piece
  'small-phone-big-text': (Size(320, 640), 1.3),
  'large-phone': (Size(430, 932), 1.0),
  'very-big-text': (Size(390, 844), 1.8),
  'sideways': (Size(844, 390), 1.0),
  'tablet': (Size(820, 1180), 1.0),
};

typedef Setup = ({String? login, Map<String, int> cart, int tab, Widget? home, Future<void> Function(WidgetTester)? then});
Setup s(Widget? home,
        {String? login, Map<String, int> cart = const {}, int tab = 0, Future<void> Function(WidgetTester)? then}) =>
    (login: login, cart: cart, tab: tab, home: home, then: then);

const sampleBusiness = Business(
    name: 'Shaikh Electricals',
    type: 'Retail shop',
    gstin: '24ABCDE1234F1Z5',
    pan: 'ABCDE1234F',
    address: '4, Station Road',
    city: 'Surat',
    stateCode: '24',
    pincode: '395003',
    documents: {'gstCertificate': 'gst.pdf'},
    status: RetailerStatus.approved);

final screens = <String, Setup>{
  'home': s(null),
  'home-trade': s(null, login: retailer),
  'categories': s(null, tab: 1),
  'made-to-order': s(const MadeToOrderScreen(Category('panels', 'Panels & Distribution', 'panel', 0))),
  'saved': s(const SavedScreen(), then: (t) async {
    final app = App.read(t.element(find.byType(SavedScreen)));
    for (final p in ['finolex-solar-cable', 'finolex-hffr-panel-wire', 'desire-crs100-led-street-light']) {
      await app.toggleSaved(p);
    }
    await t.pumpAndSettle();
  }),
  'list-cards': s(const ListingScreen('All products', ListQuery())),
  'list-rows': s(const ListingScreen('Wires & Cables', ListQuery(category: 'wires-cables'))),
  'list-empty': s(const ListingScreen('“pump”', ListQuery(q: 'pump'))),
  'filters': s(const ListingScreen('All products', ListQuery()), then: (t) => tapText(t, 'Filters')),
  'search': s(const SearchScreen()),
  'product-wire': s(const ProductScreen('finolex-fr-house-wire')),
  'product-fan-trade': s(const ProductScreen('almonard-pedestal-air-circulator'), login: retailer),
  'product-out-of-stock':
      s(const ProductScreen('almonard-pedestal-air-circulator'), then: (t) => tapText(t, '750 mm')),
  'added': s(const ProductScreen('agni-crf60a-led-flood-light'), then: (t) => tapText(t, 'Add to cart')),
  'sizes': s(const ProductScreen('finolex-fr-house-wire'),
      cart: {'FIN-FR-1.5-RED': 2}, then: (t) => tapText(t, 'Order several at once')),
  'home-customer': s(null, login: customer, cart: someCart),
  'list-filtered': s(const ListingScreen(
      'All products', ListQuery(within: 'lighting', options: {'Colour temperature': {'5700 K'}}))),
  'list-with-cart': s(const ListingScreen('Lighting', ListQuery(category: 'lighting')), cart: someCart),
  'business': s(BusinessScreen(sampleBusiness), login: retailer),
  'order-placed-now': s(const CheckoutScreen(), login: customer, cart: someCart, then: (t) async {
    await tapText(t, 'Place order');
    await t.tap(find.textContaining('Pay ₹').last);
    await t.pumpAndSettle();
  }),
  'payment-open': s(const CheckoutScreen(), login: customer, cart: someCart, then: (t) async {
    await tapText(t, 'Place order');
    await tapText(t, 'Close without paying');
  }),
  'application-pending': s(const LoginScreen(), then: (t) => tapText(t, 'Retailer waiting for approval')),
  'cart': s(null, tab: 2, cart: someCart),
  'cart-trade': s(null, tab: 2, cart: someCart, login: retailer),
  'cart-empty': s(null, tab: 2),
  'checkout': s(const CheckoutScreen(), login: customer, cart: someCart),
  'checkout-trade': s(const CheckoutScreen(), login: retailer, cart: someCart),
  'payment': s(const CheckoutScreen(), login: customer, cart: someCart, then: (t) => tapText(t, 'Place order')),
  'login': s(const LoginScreen()),
  'signup': s(const SignUpScreen()),
  'signup-customer': s(const CustomerSignUpScreen(), then: (t) => tapText(t, 'Create account')),
  'signup-retailer': s(const RetailerSignUpScreen()),
  'application-rejected': s(const LoginScreen(), then: (t) => tapText(t, 'Rejected retailer')),
  'resubmit': s(const LoginScreen(), then: (t) async {
    await tapText(t, 'Rejected retailer');
    await tapText(t, 'Edit and re-submit');
  }),
  'forgot-password': s(const ForgotPasswordScreen()),
  'sms-code': s(const ForgotPasswordScreen(), then: (t) async {
    await t.enterText(find.byType(TextField).first, '9876500001');
    await tapText(t, 'Send code');
    await t.enterText(find.descendant(of: find.byType(CodeField), matching: find.byType(TextField)), '1234');
    await t.pumpAndSettle();
  }),
  'account-visitor': s(null, tab: 3),
  'account-trade': s(null, tab: 3, login: retailer),
  'orders': s(const OrdersScreen(), login: customer),
  'order-dispatched': s(const OrderScreen('SV-000114'), login: customer),
  'order-placed': s(const OrderScreen('SV-000119'), login: customer),
  'addresses': s(const AddressesScreen(), login: customer),
  'address-form': s(const AddressFormScreen(), login: customer),
  'profile': s(const ProfileScreen(), login: customer),
  'password': s(const PasswordScreen(), login: customer),
  'delete-account': s(const DeleteAccountScreen(), login: customer),
  'about': s(const AboutScreen()),
  'policies': s(const PoliciesScreen()),
  'policy': s(const PolicyScreen('Privacy')),
};

void main() {
  setUpAll(loadFonts);

  for (final size in sizes.entries) {
    for (final screen in screens.entries) {
      testWidgets('${screen.key} ${size.key}', (t) async {
        final x = screen.value;
        final AppState app = await newState(login: x.login, cart: x.cart);
        app.tab.value = x.tab;
        await show(t, app, x.home, size: size.value.$1, text: size.value.$2);
        await x.then?.call(t);
        // Scroll to the end, so the lower half is laid out too.
        if (!shots) {
          final list = find.byWidgetPredicate((w) => w is ScrollView || w is SingleChildScrollView);
          if (list.evaluate().isNotEmpty) {
            for (var i = 0; i < 6; i++) {
              await t.drag(list.last, const Offset(0, -500), warnIfMissed: false);
              await t.pumpAndSettle();
            }
          }
        } else {
          await expectLater(find.byType(MaterialApp),
              matchesGoldenFile('../build/screens/${screen.key}_${size.key}.png'));
        }
        expect(find.byType(Wordmark).evaluate().length, lessThan(3));
        expect(t.takeException(), isNull);
      });
    }
  }
}
