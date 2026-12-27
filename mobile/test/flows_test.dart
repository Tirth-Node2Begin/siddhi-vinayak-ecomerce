import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:siddhi_vinayak/models.dart';
import 'package:siddhi_vinayak/product_widgets.dart';
import 'package:siddhi_vinayak/rules.dart';
import 'package:siddhi_vinayak/screens/account.dart';
import 'package:siddhi_vinayak/screens/auth.dart';
import 'package:siddhi_vinayak/screens/cart.dart';
import 'package:siddhi_vinayak/screens/product.dart';
import 'package:siddhi_vinayak/screens/shop.dart';
import 'package:siddhi_vinayak/store_api.dart';
import 'package:siddhi_vinayak/theme.dart';
import 'package:siddhi_vinayak/widgets.dart';

import 'helpers.dart';

Finder field(String label) =>
    find.descendant(of: find.byWidgetPredicate((w) => w is Field && w.label == label), matching: find.byType(TextFormField));

Future<void> type(WidgetTester t, String label, String text) async {
  await t.ensureVisible(field(label));
  await t.enterText(field(label), text);
  await t.pumpAndSettle();
}

void main() {
  setUpAll(loadFonts);

  testWidgets('visitor adds to cart, logs in at checkout, pays, sees the order', (t) async {
    final app = await newState();
    await show(t, app, null);
    await tapText(t, 'Lighting');
    await tapText(t, 'Sensors');
    await t.tap(find.bySemanticsLabel('Add Microwave Motion Sensor to cart').first);
    await t.pumpAndSettle();
    expect(app.cart.count, 1);
    expect(t.getSize(find.byType(CartBar)).height, lessThan(90)); // it must not cover the list
    await tapText(t, 'View cart'); // the bar under the list
    await t.tap(find.byTooltip('Back'));
    await t.pumpAndSettle();
    expect(find.text('Sensors'), findsOneWidget); // still on the list
    await tapText(t, 'View cart');

    await tapText(t, 'Checkout', last: true);
    expect(find.text('Log in to place your order.'), findsOneWidget);
    await tapText(t, 'Customer');

    expect(find.text('1. Delivery address'), findsOneWidget);
    await tapText(t, 'Place order');
    expect(find.text('Test payment'), findsOneWidget);
    await tapText(t, 'Close without paying');
    expect(find.text('Payment not completed'), findsOneWidget);
    await tapText(t, 'Pay ₹649');
    await tapText(t, 'Pay ₹649', last: true); // in the payment sheet
    expect(find.text('Thank you. We have your order.'), findsOneWidget);
    expect(app.cart.count, 0);

    await tapText(t, 'See the order');
    expect(find.text('Placed'), findsWidgets);
    await tapText(t, 'Cancel order');
    await tapText(t, 'Ordered by mistake');
    await tapText(t, 'Cancel this order');
    expect(find.text('Cancelled'), findsWidgets);
    expect(t.takeException(), isNull);
  });

  testWidgets('the tabs stay under lists and search, and Cart comes back to the list', (t) async {
    final app = await newState();
    await show(t, app, null);
    await tapText(t, 'Lighting');
    await tapText(t, 'Sensors');
    Finder tab(String name) => find.descendant(of: find.byType(NavigationBar), matching: find.text(name));

    await t.tap(tab('Cart'));
    await t.pumpAndSettle();
    expect(find.byType(CartScreen), findsOneWidget);
    expect(find.byType(NavigationBar), findsNothing); // the bar is not on the cart over a list
    await t.tap(find.byTooltip('Back'));
    await t.pumpAndSettle();
    expect(find.text('Sensors'), findsOneWidget); // still on the list

    await t.tap(find.text('Microwave Motion Sensor').first);
    await t.pumpAndSettle();
    expect(find.byType(ProductScreen), findsOneWidget);
    expect(find.byType(NavigationBar), findsNothing); // the product page keeps its own bar
    await t.tap(find.byTooltip('Back').first);
    await t.pumpAndSettle();

    await t.tap(tab('Account')); // one tap, no Back first
    await t.pumpAndSettle();
    expect(app.tab.value, 3);
    expect(find.byType(ListingScreen), findsNothing);
    expect(find.byType(AccountScreen), findsOneWidget);
    expect(t.takeException(), isNull);

    t.state<NavigatorState>(find.byType(Navigator)).push(MaterialPageRoute(builder: (_) => const SearchScreen()));
    await t.pumpAndSettle();
    await t.tap(tab('Home'));
    await t.pumpAndSettle();
    expect(app.tab.value, 0);
    expect(find.byType(SearchScreen), findsNothing);
  });

  testWidgets('home: a wire size opens the wires of that size, a popular product opens its page', (t) async {
    final app = await newState();
    await show(t, app, null);
    final size = find.bySemanticsLabel('Wires & Cables, 6 sq mm');
    await t.ensureVisible(size);
    await t.pumpAndSettle();
    await t.tap(size);
    await t.pumpAndSettle();
    expect(find.text('1 product'), findsOneWidget); // only the solar cable is sold in 6
    expect(find.text('Filters (1)'), findsOneWidget);
    await t.pageBack();
    await t.pumpAndSettle();
    await tapText(t, 'RAW LED Street Light');
    expect(find.byType(ProductScreen), findsOneWidget);
  });

  testWidgets('products tab: a category picture narrows the list, All brings everything back', (t) async {
    final app = await newState();
    await show(t, app, null);
    app.tab.value = 1;
    await t.pumpAndSettle();
    expect(find.text('11 products'), findsOneWidget);
    await t.tap(find.bySemanticsLabel('Fans & Ventilation').last);
    await t.pumpAndSettle();
    expect(find.text('2 products'), findsOneWidget);
    await t.tap(find.bySemanticsLabel('All'));
    await t.pumpAndSettle();
    expect(find.text('11 products'), findsOneWidget);
    await t.drag(find.bySemanticsLabel('Lighting').last, const Offset(-300, 0));
    await t.pumpAndSettle();
    await t.tap(find.bySemanticsLabel('Panels & Distribution').last);
    await t.pumpAndSettle();
    expect(find.byType(MadeToOrderScreen), findsOneWidget);
  });

  testWidgets('the heart keeps a product, and logging out forgets it', (t) async {
    final app = await newState(login: '9876500001');
    await show(t, app, const ProductScreen('microwave-motion-sensor'));
    await t.tap(find.byTooltip('Save Microwave Motion Sensor for later'));
    await t.pumpAndSettle();
    expect(app.saved, ['microwave-motion-sensor']);
    t.state<NavigatorState>(find.byType(Navigator)).pop();
    await show(t, app, const SavedScreen());
    expect(find.text('Microwave Motion Sensor'), findsOneWidget);
    await t.tap(find.byTooltip('Remove Microwave Motion Sensor from saved'));
    await t.pumpAndSettle();
    expect(find.text('Nothing saved yet'), findsOneWidget);
    await app.toggleSaved('finolex-solar-cable');
    await app.logout();
    expect(app.saved, isEmpty);
  });

  testWidgets('wire: the colour next to the coil and the size with its price go into the cart', (t) async {
    final app = await newState();
    await show(t, app, const ProductScreen('finolex-fr-house-wire'));
    await t.tap(find.bySemanticsLabel('Colour Blue'));
    await t.pumpAndSettle();
    await t.tap(find.bySemanticsLabel('2.5 sq mm, ₹2,990'));
    await t.pumpAndSettle();
    expect(find.bySemanticsLabel('Colour Green, out of stock'), findsOneWidget);
    await tapText(t, 'Add to cart');
    expect(app.quantityOf('FIN-FR-2.5-BLUE'), 1);
  });

  testWidgets('the cart tab keeps its margin when something is added on a page above it', (t) async {
    final app = await newState();
    app.tab.value = 2;
    await show(t, app, const ProductScreen('finolex-fr-house-wire'));
    await app.setQuantity('ALM-PAC-600', 1);
    await t.pumpAndSettle();
    t.state<NavigatorState>(find.byType(Navigator)).pop();
    await t.pumpAndSettle();
    expect(t.getTopLeft(find.text('Cart (1)')).dx, 16);
  });

  testWidgets('the bottom bar shows an open order until log out, and colours the strip under it', (t) async {
    final app = await newState();
    await show(t, app, null);
    final dot = find.bySemanticsLabel(RegExp('You have an open order'));
    expect(dot, findsNothing);
    await app.signedIn(await app.api.login('9876500001', 'demo1234'));
    await t.pumpAndSettle();
    expect(dot, findsOneWidget);
    expect(SystemChrome.latestStyle!.systemNavigationBarColor, Sv.ivory);
    await t.tap(find.text('Cart'));
    await t.pumpAndSettle();
    expect(find.byIcon(Icons.shopping_cart), findsOneWidget);
    await app.logout();
    await t.pumpAndSettle();
    expect(dot, findsNothing);
  });

  testWidgets('retailer sees trade prices, and they are gone after logging out', (t) async {
    final app = await newState();
    await show(t, app, const ProductScreen('almonard-pedestal-air-circulator'));
    expect(find.textContaining('₹4,700'), findsNothing);
    await app.signedIn(await app.api.login('9876500002', 'demo1234'));
    await t.pumpAndSettle();
    expect(find.text('Trade price'), findsOneWidget);
    await tapText(t, '600 mm');
    expect(find.textContaining('₹4,700'), findsWidgets);
    await app.logout();
    await t.pumpAndSettle();
    expect(find.text('Trade price'), findsNothing);
    expect(find.textContaining('₹4,700'), findsNothing);
  });

  testWidgets('customer signs up with a code', (t) async {
    final app = await newState(cart: {'SV-MWS': 2});
    await show(t, app, const CustomerSignUpScreen());
    await tapText(t, 'Create account');
    expect(find.text('Enter your name.'), findsOneWidget);
    expect(find.text('Verify your mobile number to continue.'), findsOneWidget);

    await type(t, 'Your name', 'Meera Shah');
    await type(t, 'Mobile number', '9876500001');
    await tapText(t, 'Send code');
    expect(find.textContaining('already registered'), findsOneWidget);
    await type(t, 'Mobile number', '9876511111');
    await tapText(t, 'Send code');
    await t.enterText(find.descendant(of: find.byType(CodeField), matching: find.byType(TextField)), '000000');
    await t.pumpAndSettle();
    expect(find.textContaining('That code is not right'), findsOneWidget);
    await t.enterText(find.descendant(of: find.byType(CodeField), matching: find.byType(TextField)), '123456');
    await t.pumpAndSettle();
    expect(find.text('Mobile number verified'), findsOneWidget);
    await type(t, 'Email', 'customer@example.com');
    await type(t, 'Password', 'longenough');
    await tapText(t, 'Create account');
    expect(find.text('This email is already registered.'), findsOneWidget);
    await type(t, 'Email', 'meera@example.com');
    await tapText(t, 'Create account');
    expect(app.viewer?.name, 'Meera Shah');
    expect(app.cart.count, 2); // the visitor's cart came along
  });

  testWidgets('retailer form: step 2 checks GSTIN, fills PAN, needs documents', (t) async {
    final app = await newState();
    await show(t, app, const RetailerSignUpScreen());
    await type(t, 'Contact person', 'Kiran Rana');
    await type(t, 'Mobile number', '9876522222');
    await tapText(t, 'Send code');
    await t.enterText(find.descendant(of: find.byType(CodeField), matching: find.byType(TextField)), '123456');
    await t.pumpAndSettle();
    await type(t, 'Email', 'kiran@example.com');
    await type(t, 'Password', 'longenough');
    await tapText(t, 'Next: your business');
    expect(find.text('Step 2 of 2'), findsOneWidget);
    await type(t, 'GSTIN', '27aapfu0939f1zv');
    expect(find.text('AAPFU0939F'), findsOneWidget);
    await tapText(t, 'Submit for review');
    expect(find.text('Add this document.'), findsNWidgets(3));
    expect(find.text('Choose your business type.'), findsOneWidget);
    expect(app.viewer, isNull);
  });

  testWidgets('rejected retailer sees the reason and re-submits', (t) async {
    final app = await newState();
    await show(t, app, const LoginScreen());
    await tapText(t, 'Rejected retailer');
    expect(find.textContaining('GST certificate is not clear'), findsOneWidget);
    await tapText(t, 'Edit and re-submit');
    await tapText(t, 'Submit again');
    expect(find.text('We are checking your documents'), findsOneWidget);
    expect((await app.api.application()).status, RetailerStatus.pending);
    expect(app.viewer, isNull);
  });

  testWidgets('filter by category from all products, then clear', (t) async {
    final app = await newState();
    await show(t, app, null);
    await tapText(t, 'See all products');
    expect(find.textContaining('11 products'), findsOneWidget);
    await tapText(t, 'Filters');
    await t.tap(find.bySemanticsLabel('Lighting, 4 products').last);
    await t.pumpAndSettle();
    await tapText(t, 'Show 4 products');
    expect(find.text('4 products'), findsOneWidget);
    expect(find.text('Filters (1)'), findsOneWidget);
    // The next filter is one tap, and an active one is taken away with one tap.
    await t.tap(find.bySemanticsLabel('Remove filter Lighting').first);
    await t.pumpAndSettle();
    expect(find.text('11 products'), findsOneWidget);
  });

  testWidgets('addresses: another default, and deleting the default keeps one', (t) async {
    final app = await newState(login: '9876500001');
    final first = (await app.api.addresses()).first;
    await app.api.saveAddress(Address(
        id: '', label: 'Shop', name: first.name, mobile: first.mobile, line1: '9, Ring Road', line2: '',
        city: 'Surat', stateCode: gujarat, pincode: '395002', isDefault: false));
    await show(t, app, const AddressesScreen());
    await tapText(t, 'Use as default');
    expect((await app.api.addresses()).where((a) => a.isDefault).single.label, 'Shop');
    await tapText(t, 'Delete');
    await tapText(t, 'Delete', last: true); // in the question
    expect((await app.api.addresses()).where((a) => a.isDefault), hasLength(1));
    expect(t.takeException(), isNull);
  });

  testWidgets('delete account signs out', (t) async {
    final app = await newState(login: '9876500001');
    await show(t, app, null);
    app.tab.value = 3;
    await t.pumpAndSettle();
    await tapText(t, 'Profile and password');
    await tapText(t, 'Delete my account');
    await type(t, 'Your password', 'wrong-one');
    await t.tap(find.widgetWithText(FilledButton, 'Delete my account'));
    await t.pumpAndSettle();
    expect(find.text('This is not your password.'), findsOneWidget);
    await type(t, 'Your password', 'demo1234');
    await t.tap(find.widgetWithText(FilledButton, 'Delete my account'));
    await t.pumpAndSettle();
    expect(app.viewer, isNull);
    expect(t.takeException(), isNull);
  });

  testWidgets('a preview price never outlives its viewer', (t) async {
    final app = await newState(login: '9876500002');
    final p = await app.api.product('almonard-pedestal-air-circulator');
    await show(t, app, ProductScreen(p.slug, preview: p, previewFor: app.viewerKey));
    expect(find.textContaining('₹3,850'), findsWidgets);
    await app.logout();
    await t.pump(); // before the fresh price arrives
    expect(find.textContaining('₹3,850'), findsNothing);
    await t.pumpAndSettle();
    expect(find.textContaining('₹3,850'), findsNothing);
  });

  testWidgets('several sizes go into the cart in one step', (t) async {
    final app = await newState(cart: {'FIN-FR-1-RED': 1});
    await show(t, app, const ProductScreen('finolex-fr-house-wire'));
    await tapText(t, 'Order several at once');
    final plus = find.descendant(of: find.byType(SizesSheet), matching: find.byTooltip('One more'));
    await t.tap(plus.at(1)); // 1.5 red
    await t.pumpAndSettle();
    await t.tap(find.bySemanticsLabel('Blue').last);
    await t.pumpAndSettle();
    await t.tap(plus.at(2)); // 2.5 blue
    await t.pumpAndSettle();
    await t.tap(plus.at(2));
    await t.pumpAndSettle();
    await tapText(t, 'Update cart');
    expect({for (final l in app.cart.lines) l.variant.id: l.quantity},
        {'FIN-FR-1-RED': 1, 'FIN-FR-1.5-RED': 1, 'FIN-FR-2.5-BLUE': 2});
  });

  testWidgets('order again fills the cart and opens it', (t) async {
    final app = await newState(login: '9876500001');
    await show(t, app, const OrderScreen('SV-000114'));
    await tapText(t, 'Order again');
    expect(find.text('Cart (5)'), findsOneWidget);
    expect(app.quantityOf('ALM-PAC-600'), 1);
    expect(app.quantityOf('SV-CRF60-5700'), 4);
  });

  testWidgets('checkout says when the addresses did not load, and tries again', (t) async {
    final api = _Flaky();
    final app = await newState(login: '9876500001', cart: {'SV-MWS': 1}, api: api);
    api.down = true;
    await show(t, app, const CheckoutScreen());
    expect(find.text('This did not load'), findsOneWidget);
    api.down = false;
    await tapText(t, 'Try again');
    expect(find.text('Total with GST'), findsOneWidget);
  });

  testWidgets('a new customer who signs up at checkout lands in checkout', (t) async {
    final app = await newState(cart: {'SV-MWS': 1});
    await show(t, app, const CartScreen());
    await tapText(t, 'Checkout');
    await tapText(t, 'Create an account');
    await tapText(t, 'For myself');
    await type(t, 'Your name', 'Meera Shah');
    await type(t, 'Mobile number', '9876511111');
    await tapText(t, 'Send code');
    await t.enterText(find.descendant(of: find.byType(CodeField), matching: find.byType(TextField)), '123456');
    await t.pumpAndSettle();
    await type(t, 'Email', 'meera@example.com');
    await type(t, 'Password', 'longenough');
    await tapText(t, 'Create account');
    expect(find.text('Add a delivery address'), findsOneWidget);
  });

  testWidgets('swipe removes a cart line and Undo brings it back', (t) async {
    final app = await newState(cart: {'SV-MWS': 3, 'FIN-FR-1-RED': 1});
    await show(t, app, const CartScreen());
    await t.drag(find.text('Microwave Motion Sensor'), const Offset(-360, 0));
    await t.pumpAndSettle();
    expect(app.quantityOf('SV-MWS'), 0);
    await tapText(t, 'Undo');
    expect(app.quantityOf('SV-MWS'), 3);
    expect(t.takeException(), isNull);
  });

  testWidgets('an error in the payment sheet is written in the sheet', (t) async {
    final api = _Flaky();
    final app = await newState(login: '9876500001', cart: {'SV-MWS': 1}, api: api);
    await show(t, app, const CheckoutScreen());
    await tapText(t, 'Place order');
    api.down = true;
    await tapText(t, 'Pay ₹649', last: true);
    expect(find.text('Test payment'), findsOneWidget);
    expect(find.text('No answer from the shop.'), findsOneWidget);
  });

  testWidgets('when the time to pay is over, the order can only be made again', (t) async {
    final app = await newState(login: '9876500001', cart: {'SV-MWS': 1}, api: _Late());
    await show(t, app, const CheckoutScreen());
    await tapText(t, 'Place order');
    await tapText(t, 'Close without paying');
    expect(find.text('Pay ₹649'), findsNothing);
    await tapText(t, 'Order again');
    expect(app.cart.count, 1);
    expect(find.byType(CartScreen), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('recent searches and products are kept, and cleared at log out', (t) async {
    final app = await newState(login: '9876500001');
    await show(t, app, const SearchScreen());
    await t.enterText(find.byType(TextField), 'ip66');
    await t.testTextInput.receiveAction(TextInputAction.search);
    await t.pumpAndSettle();
    expect(app.recentSearches, ['ip66']);
    await tapText(t, 'RAW LED Street Light');
    expect(app.recentProducts, ['raw-crs70-led-street-light']);
    await app.logout();
    expect(app.recentSearches, isEmpty);
    expect(app.recentProducts, isEmpty);
    await t.pumpAndSettle();
  });

  testWidgets('tapping the open tab goes to its top', (t) async {
    await show(t, await newState(), null);
    await t.drag(find.byType(CustomScrollView), const Offset(0, -700));
    await t.pumpAndSettle();
    expect(find.byTooltip('Call us').hitTestable(), findsNothing);
    await tapText(t, 'Home');
    expect(find.byTooltip('Call us').hitTestable(), findsOneWidget);
  });
}

class _Flaky extends StoreApi {
  _Flaky() : super(latency: Duration.zero);
  bool down = false;
  static const _no = ApiError('INTERNAL', 'No answer from the shop.');

  @override
  Future<List<Address>> addresses() async => down ? throw _no : super.addresses();
  @override
  Future<Order> confirmPayment(String number) async => down ? throw _no : super.confirmPayment(number);
}

/// Every order here ran out of time a minute ago.
class _Late extends StoreApi {
  _Late() : super(latency: Duration.zero);
  @override
  Future<Order> placeOrder(
      {required String addressId,
      required PayMethod method,
      required int expectedTotalPaise,
      String? invoiceGstin}) async {
    final o = await super.placeOrder(
        addressId: addressId, method: method, expectedTotalPaise: expectedTotalPaise, invoiceGstin: invoiceGstin);
    return Order(
        number: o.number,
        items: o.items,
        totals: o.totals,
        address: o.address,
        payMethod: o.payMethod,
        events: o.events,
        paid: false,
        payBy: DateTime.now().subtract(const Duration(minutes: 1)));
  }
}
