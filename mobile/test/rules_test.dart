import 'package:flutter_test/flutter_test.dart';
import 'package:siddhi_vinayak/models.dart';
import 'package:siddhi_vinayak/rules.dart';
import 'package:siddhi_vinayak/store_api.dart';

StoreApi api() => StoreApi(latency: Duration.zero);
Future<ApiError> fails(Future<Object?> f) async {
  try {
    await f;
  } on ApiError catch (e) {
    return e;
  }
  fail('expected an ApiError');
}

void main() {
  test('money, GST and rounding', () {
    expect(money(12345600), '₹1,23,456');
    expect(money(118050), '₹1,180.50');
    expect(gstOn(100000, 1800), 18000);
    expect(gstOn(3, 1800), 1); // 0.54 rounds up
    expect(halfGstOn(100000, 1800), 9000);
    expect(withGst(550000, 1800), 649000); // the example in docs/backend.md §9.1
  });

  test('GSTIN and PAN', () {
    const good = '27AAPFU0939F1ZV'; // the published example number
    expect(checkGstin(good), isNull);
    expect(checkGstin('27AAPFU0939F1ZW'), isNotNull); // wrong check digit
    expect(checkGstin('99AAPFU0939F1ZV'), isNotNull); // no such state
    expect(checkGstin('27AAPFU'), isNotNull);
    expect(panFromGstin(good), 'AAPFU0939F');
    expect(checkPan('AAPFU0939F', good), isNull);
    expect(checkPan('ABCDE1234F', good), isNotNull);
    expect(checkMobile('9998320254'), isNull);
    expect(checkMobile('1998320254'), isNotNull);
    expect(checkPincode('094315'), isNotNull);
  });

  test('each viewer gets one price, and only a retailer gets the trade price', () async {
    final a = api();
    Future<ViewerPrice> price() async =>
        (await a.product('almonard-pedestal-air-circulator')).variants[1].price;

    final visitor = await price();
    expect((visitor.amountPaise, visitor.plusGst, visitor.isTradePrice), (649000, false, false));
    expect(visitor.retailComparePaise, isNull);

    await a.login('9876500001', 'demo1234');
    expect((await price()).amountPaise, 649000);

    await a.login('9876500002', 'demo1234');
    final trade = await price();
    expect((trade.amountPaise, trade.plusGst, trade.retailComparePaise), (470000, true, 649000));

    await a.logout();
    expect((await price()).isTradePrice, isFalse);
  });

  test('retailers who are not approved cannot log in, and can re-submit', () async {
    final a = api();
    expect((await fails(a.login('9876500003', 'demo1234'))).code, 'RETAILER_PENDING');
    expect((await fails(a.login('9876500004', 'demo1234'))).code, 'RETAILER_REJECTED');
    final b = await a.application();
    expect(b.rejectionReason, isNotNull);
    await a.resubmit(Business(
        name: b.name,
        type: b.type,
        gstin: b.gstin,
        pan: b.pan,
        address: b.address,
        city: b.city,
        stateCode: b.stateCode,
        pincode: b.pincode,
        documents: b.documents));
    expect((await a.application()).status, RetailerStatus.pending);
    expect((await fails(a.login('9876500004', 'wrong'))).code, 'UNAUTHENTICATED');
  });

  test('order: stock goes down, cancel puts it back, never below zero', () async {
    final a = api();
    await a.login('9876500001', 'demo1234');
    Future<Variant> fan() async => (await a.product('almonard-pedestal-air-circulator')).variants[1];
    expect((await fan()).onlyLeft, 3);

    // Asking for more than the stock gives the stock.
    final cart = await a.setCartItem('ALM-PAC-600', 10);
    expect(cart.lines.single.quantity, 3);
    expect(cart.lines.single.notice, CartNotice.onlyFewLeft);

    final to = (await a.addresses()).first;
    final q = await a.quote(to.id);
    expect(q.totals.cgstPaise, q.totals.sgstPaise);
    expect(q.totals.igstPaise, 0);
    expect(q.totals.totalPaise, 3 * 649000);

    expect(
        (await fails(a.placeOrder(addressId: to.id, method: PayMethod.online, expectedTotalPaise: 1))).code,
        'PRICE_CHANGED');
    expect((await fan()).onlyLeft, 3); // nothing was taken

    final o = await a.placeOrder(
        addressId: to.id, method: PayMethod.online, expectedTotalPaise: q.totals.totalPaise);
    expect(o.status, OrderStatus.awaitingPayment);
    expect((await fan()).inStock, isFalse);
    expect((await a.cart()).lines, isEmpty);

    final paid = await a.confirmPayment(o.number);
    expect((paid.status, paid.paid), (OrderStatus.placed, true));
    await a.cancelOrder(o.number, 'Ordered by mistake');
    expect((await fan()).onlyLeft, 3);
    expect((await fails(a.cancelOrder(o.number, 'x'))).code, 'INVALID_STATUS_TRANSITION');
  });

  test('another state pays IGST and gets no cash on delivery', () async {
    final a = api();
    await a.login('9876500001', 'demo1234');
    await a.setCartItem('SV-MWS', 2);
    final mumbai = await a.saveAddress(const Address(
        id: '', label: '', name: 'A', mobile: '9876500001', line1: 'x', line2: '',
        city: 'Mumbai', stateCode: '27', pincode: '400001'));
    final q = await a.quote(mumbai.id);
    expect((q.totals.cgstPaise, q.totals.igstPaise > 0, q.codAllowed), (0, true, false));
    expect(
        (await fails(a.placeOrder(
                addressId: mumbai.id, method: PayMethod.cod, expectedTotalPaise: q.totals.totalPaise)))
            .code,
        'VALIDATION_FAILED');
  });

  test('filters, facets, sort and search', () async {
    final a = api();
    final all = await a.products(const ListQuery());
    expect(all.items.length, 11);
    expect(all.categories.map((c) => c.name), isNot(contains('Panels & Distribution')));

    final lights = await a.products(const ListQuery().withCategory('lighting'));
    expect(lights.items.length, 4);
    final p70 = await a.products(const ListQuery(category: 'lighting', options: {'Wattage': {'70 W'}}));
    expect(p70.items.single.model, 'CRS70');
    expect(p70.optionCounts['Wattage']!.keys, containsAll(['70 W', '100 W', '60 W']));
    final both = await a.products(const ListQuery(category: 'lighting', options: {'Wattage': {'70 W', '100 W'}}));
    expect(both.items.length, 2);

    final cheap = await a.products(const ListQuery(sort: Sort.priceLow));
    final prices = [for (final p in cheap.items) p.cheapest.price.amountPaise];
    expect(prices, [...prices]..sort());
    expect((await a.products(const ListQuery(q: 'ALM-PAC-600'))).items.single.brand, 'Almonard');
    expect((await a.products(const ListQuery(q: 'zzz'))).items, isEmpty);
  });

  test('documents: type and size', () async {
    final a = api();
    expect(await a.uploadDocument('gst.PDF', 1000), 'gst.PDF');
    expect((await fails(a.uploadDocument('gst.svg', 1000))).code, 'UNSUPPORTED_FILE_TYPE');
    expect((await fails(a.uploadDocument('gst.pdf', 6 * 1024 * 1024))).code, 'PAYLOAD_TOO_LARGE');
  });

  test('option values on one short line', () {
    expect(optionRange(['1 sq mm', '1.5 sq mm', '2.5 sq mm', '4 sq mm']), '1 to 4 sq mm');
    expect(optionRange(['450 mm', '600 mm', '750 mm']), '450 / 600 / 750 mm');
    expect(optionRange(['Small', 'Large']), 'Small / Large');
    expect(optionRange(['70 W', '2 kW']), '70 W / 2 kW');
  });

  test('filter choices with a number go from small to large, names keep their order', () {
    expect(inOrder({'70 W': 1, '100 W': 1, '60 W': 1}).map((e) => e.key), ['60 W', '70 W', '100 W']);
    expect(inOrder({'Red': 3, 'Black': 4}).map((e) => e.key), ['Red', 'Black']);
  });

  test('cart: a line is the price on screen times the quantity, and the total is whole rupees', () async {
    final cart = await api().cartPreview({'FIN-FR-1.5-BLUE': 2, 'ALM-PAC-600': 3});
    for (final l in cart.lines) {
      expect(l.lineTotalPaise, l.variant.price.amountPaise * l.quantity);
    }
    expect(cart.totals.totalPaise % 100, 0);
    expect(cart.totals.totalPaise, cart.lines.fold(0, (sum, l) => sum + l.lineTotalPaise));
  });
}
