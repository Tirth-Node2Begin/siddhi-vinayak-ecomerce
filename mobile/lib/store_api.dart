import 'models.dart';
import 'rules.dart';

/// The one door to the store's data.
///
/// ponytail: runs on SAMPLE DATA held in memory, because the backend does not exist yet. Every
/// method matches an endpoint in docs/backend.md §8 and follows its rules. When the API is live,
/// replace the method bodies with HTTP calls and delete the sample half of this file. The screens
/// do not change. This is also the only file that ever sees both prices.
class StoreApi {
  StoreApi({this.latency = const Duration(milliseconds: 300)}) {
    _seedOrders();
  }

  final Duration latency;
  Future<void> _wait() => latency == Duration.zero ? Future.value() : Future.delayed(latency);

  _User? _me;
  bool get _trade => _me?.type == BuyerType.retailer;

  // ───────────── /auth ─────────────

  static const sampleOtp = '123456';
  final _otpOk = <String>{};

  Future<void> sendOtp(String mobile, {required bool signup}) async {
    await _wait();
    if (signup && _users.any((u) => u.mobile == mobile)) {
      throw const ApiError('CONFLICT',
          'This number is already registered. Log in or reset your password.',
          {'mobile': 'This number is already registered.'});
    }
  }

  Future<void> verifyOtp(String mobile, String code) async {
    await _wait();
    if (code != sampleOtp) {
      throw const ApiError('OTP_INVALID', 'That code is not right. Check the SMS and try again.');
    }
    _otpOk.add(mobile);
  }

  void _needOtp(String mobile) {
    if (!_otpOk.remove(mobile)) {
      throw const ApiError('OTP_EXPIRED', 'Verify your mobile number again.');
    }
  }

  void _needFreeEmail(String email) {
    if (_users.any((u) => u != _me && u.email == email.toLowerCase())) {
      throw const ApiError('CONFLICT', 'Please fix the highlighted fields.',
          {'email': 'This email is already registered.'});
    }
  }

  Future<Viewer> signUpCustomer(
      {required String name, required String mobile, required String email, required String password}) async {
    await _wait();
    _needFreeEmail(email);
    _needOtp(mobile);
    _me = _User(name, mobile, email.toLowerCase(), password, BuyerType.customer);
    _users.add(_me!);
    return _me!.viewer;
  }

  /// Creates the retailer as pending. They cannot shop until staff approve them.
  Future<Viewer> signUpRetailer(
      {required String name,
      required String mobile,
      required String email,
      required String password,
      required Business business}) async {
    await _wait();
    _needFreeEmail(email);
    if (_users.any((u) => u.business?.gstin == business.gstin)) {
      throw const ApiError('CONFLICT', 'Please fix the highlighted fields.',
          {'gstin': 'This GSTIN already has an account.'});
    }
    _needOtp(mobile);
    final u = _User(name, mobile, email.toLowerCase(), password, BuyerType.retailer, business);
    _users.add(u);
    _applicant = u;
    return u.viewer;
  }

  /// Throws RETAILER_PENDING or RETAILER_REJECTED for a retailer who is not approved. Those two
  /// may still open [application] and [resubmit].
  Future<Viewer> login(String identifier, String password) async {
    await _wait();
    final id = identifier.trim().toLowerCase();
    final u = _users.where((u) => u.mobile == id || u.email == id).firstOrNull;
    if (u == null || u.password != password) {
      throw const ApiError('UNAUTHENTICATED', 'Mobile/email or password is wrong.');
    }
    switch (u.business?.status) {
      case RetailerStatus.pending:
        _applicant = u;
        throw const ApiError('RETAILER_PENDING', 'Your account is under review.');
      case RetailerStatus.rejected:
        _applicant = u;
        throw const ApiError('RETAILER_REJECTED', 'Your application needs a change.');
      case RetailerStatus.suspended:
        throw const ApiError('RETAILER_SUSPENDED', 'This account is switched off. Please call us.');
      case RetailerStatus.approved || null:
        _me = u;
        return u.viewer;
    }
  }

  Future<void> logout() async => _me = null;

  Future<void> resetPassword(String mobile, String password) async {
    await _wait();
    _needOtp(mobile);
    _users.where((u) => u.mobile == mobile).firstOrNull?.password = password;
  }

  Future<void> changePassword(String current, String next) async {
    await _wait();
    if (_me!.password != current) {
      throw const ApiError('VALIDATION_FAILED', 'Please fix the highlighted fields.',
          {'current': 'This is not your current password.'});
    }
    _me!.password = next;
  }

  /// Checks a retailer document the way the server will: PDF, JPG or PNG, up to 5 MB.
  Future<String> uploadDocument(String fileName, int sizeBytes) async {
    await _wait();
    if (!RegExp(r'\.(pdf|jpe?g|png)$', caseSensitive: false).hasMatch(fileName)) {
      throw const ApiError('UNSUPPORTED_FILE_TYPE', 'Choose a PDF, JPG or PNG file.');
    }
    if (sizeBytes > 5 * 1024 * 1024) {
      throw const ApiError('PAYLOAD_TOO_LARGE', 'This file is over 5 MB. Choose a smaller one.');
    }
    return fileName;
  }

  // ───────────── /retailer-application ─────────────

  _User? _applicant;

  Future<Business> application() async {
    await _wait();
    return _applicant!.business!;
  }

  Future<Business> resubmit(Business b) async {
    await _wait();
    return _applicant!.business = b; // a new Business is pending by default
  }

  // ───────────── /store catalogue ─────────────

  /// Not in docs/backend.md yet: the website reads featured products without an endpoint.
  Future<List<Product>> featured() async {
    await _wait();
    return [for (final p in _products.where((p) => p.featured)) _view(p)];
  }

  Future<List<Category>> categories() async {
    await _wait();
    return _tree(_products);
  }

  List<Category> _tree(Iterable<_P> products) {
    int count(String slug) => products.where((p) => _inCategory(p, slug)).length;
    return [
      for (final (slug, name, art, kids) in _categoryTree)
        Category(slug, name, art, count(slug),
            [for (final (s, n, a) in kids) Category(s, n, a, count(s))]),
    ];
  }

  Future<List<String>> brands() async => _products.map((p) => p.brand).toSet().toList()..sort();

  Future<ProductPage> products(ListQuery query) async {
    await _wait();
    return _list(query);
  }

  Future<Product> product(String slug) async {
    await _wait();
    final p = _products.where((p) => p.slug == slug).firstOrNull;
    if (p == null) throw const ApiError('NOT_FOUND', 'This product is no longer available.');
    return _view(p);
  }

  Future<List<Product>> suggest(String q) async =>
      _list(ListQuery(q: q)).items.take(5).toList();

  bool _inCategory(_P p, String slug) => p.category == slug || _parentOf(p.category) == slug;

  String? _parentOf(String slug) {
    for (final (parent, _, _, kids) in _categoryTree) {
      if (kids.any((k) => k.$1 == slug)) return parent;
    }
    return null;
  }

  ProductPage _list(ListQuery q) {
    final words = q.q.toLowerCase().split(RegExp(r'\s+')).where((w) => w.isNotEmpty);
    final onPage = _products.where((p) =>
        (q.category == null || _inCategory(p, q.category!)) && words.every(p.searchText.contains));
    final base = onPage.where((p) => q.within == null || _inCategory(p, q.within!));

    bool brandOk(_P p) => q.brands.isEmpty || q.brands.contains(p.brand);
    bool priceOk(int paise) =>
        (q.minPaise == null || paise >= q.minPaise!) && (q.maxPaise == null || paise <= q.maxPaise!);
    // One variant has to satisfy every chosen spec: OR inside a spec, AND across specs.
    bool variantOk(_V v, {String? except}) => q.options.entries.every(
        (e) => e.key == except || e.value.isEmpty || e.value.contains(v.options[e.key]));
    int low(_P p) => p.variants.map((v) => _price(p, v).amountPaise).reduce((a, b) => a < b ? a : b);

    final found = base
        .where((p) => brandOk(p) && p.variants.any(variantOk) && priceOk(low(p)))
        .toList();
    switch (q.sort) {
      case Sort.priceLow:
        found.sort((a, b) => low(a).compareTo(low(b)));
      case Sort.priceHigh:
        found.sort((a, b) => low(b).compareTo(low(a)));
      case Sort.newest:
        found.sort((a, b) => _products.indexOf(b).compareTo(_products.indexOf(a)));
      case Sort.relevance:
    }

    // Each facet ignores its own filter, so its other values stay visible.
    final brandCounts = <String, int>{};
    for (final p in base.where((p) => p.variants.any(variantOk) && priceOk(low(p)))) {
      brandCounts.update(p.brand, (n) => n + 1, ifAbsent: () => 1);
    }
    final optionCounts = <String, Map<String, int>>{};
    for (final p in base.where((p) => brandOk(p) && priceOk(low(p)))) {
      final seen = <(String, String)>{};
      for (final v in p.variants) {
        for (final o in v.options.entries) {
          if (variantOk(v, except: o.key) && seen.add((o.key, o.value))) {
            (optionCounts[o.key] ??= {}).update(o.value, (n) => n + 1, ifAbsent: () => 1);
          }
        }
      }
    }
    final prices = base.map(low).toList()..sort();
    final tree = _tree(onPage);
    final narrower = q.category == null
        ? tree
        : tree.where((c) => c.slug == q.category).firstOrNull?.children ?? const <Category>[];
    return ProductPage([for (final p in found) _view(p)],
        narrower.where((c) => c.count > 0).toList(), brandCounts, optionCounts,
        prices.firstOrNull ?? 0, prices.lastOrNull ?? 0);
  }

  /// The only place a price is chosen. One price goes out, never both.
  ViewerPrice _price(_P p, _V v) => _trade
      ? ViewerPrice(
          amountPaise: v.retail,
          plusGst: true,
          gstRateBp: p.gstBp,
          retailComparePaise: withGst(v.customer, p.gstBp),
          unitLabel: p.unitLabel,
          isTradePrice: true)
      : ViewerPrice(
          amountPaise: withGst(v.customer, p.gstBp),
          plusGst: false,
          gstRateBp: p.gstBp,
          mrpPaise: v.mrp > v.customer ? withGst(v.mrp, p.gstBp) : null,
          unitLabel: p.unitLabel);

  Product _view(_P p) => Product(
        slug: p.slug,
        name: p.name,
        brand: p.brand,
        model: p.model,
        category: p.category,
        art: p.art,
        keySpecs: p.keySpecs,
        description: p.description,
        specs: p.specs,
        variants: [
          for (final v in p.variants)
            Variant(
                id: v.sku,
                sku: v.sku,
                label: v.options.values.join(' · '),
                options: v.options,
                price: _price(p, v),
                inStock: v.stock > 0,
                onlyLeft: v.stock > 0 && v.stock <= 5 ? v.stock : null),
        ],
      );

  (_P, _V) _find(String variantId) {
    for (final p in _products) {
      for (final v in p.variants) {
        if (v.sku == variantId) return (p, v);
      }
    }
    throw const ApiError('NOT_FOUND', 'This product is no longer available.');
  }

  // ───────────── /store/cart ─────────────

  Map<String, int> get _cart => _me!.cart;

  Future<CartView> cart() async {
    await _wait();
    return _cartView(_cart);
  }

  /// Prices a visitor's cart without saving anything.
  Future<CartView> cartPreview(Map<String, int> items) async => _cartView(items);

  Future<CartView> setCartItem(String variantId, int quantity) async {
    final (_, v) = _find(variantId);
    quantity <= 0 ? _cart.remove(variantId) : _cart[variantId] = quantity;
    // Quantity can never be above the stock.
    if (v.stock > 0 && quantity > v.stock) _cart[variantId] = v.stock;
    return _cartView(_cart);
  }

  Future<CartView> mergeCart(Map<String, int> guest) async {
    for (final e in guest.entries) {
      await setCartItem(e.key, (_cart[e.key] ?? 0) + e.value);
    }
    return _cartView(_cart);
  }

  CartView _cartView(Map<String, int> items) {
    final lines = <CartLine>[];
    var totals = const Totals();
    for (final e in items.entries) {
      final (p, v) = _find(e.key);
      final qty = v.stock > 0 && e.value > v.stock ? v.stock : e.value;
      final product = _view(p);
      final taxable = (_trade ? v.retail : v.customer) * qty;
      final tax = gstOn(taxable, p.gstBp); // split into CGST/SGST or IGST once there is an address
      final notice = v.stock == 0
          ? CartNotice.outOfStock
          : qty == v.stock
              ? CartNotice.onlyFewLeft
              : null;
      final variant = product.variants.firstWhere((x) => x.id == v.sku);
      // The price the buyer sees, times the quantity: 2 × ₹1,889 is ₹3,778 and not ₹3,778.01.
      lines.add(CartLine(product, variant, qty, variant.price.amountPaise * qty, notice));
      if (v.stock > 0) {
        totals = Totals(
            subtotalPaise: totals.subtotalPaise + taxable,
            igstPaise: totals.igstPaise + tax);
      }
    }
    // Whole rupees, as at checkout, so the total does not change on the way there.
    return CartView(
        lines,
        Totals(
            subtotalPaise: totals.subtotalPaise,
            igstPaise: totals.igstPaise,
            roundOffPaise: (totals.totalPaise / 100).round() * 100 - totals.totalPaise));
  }

  // ───────────── /store/checkout and /store/orders ─────────────

  Future<Quote> quote(String addressId) async {
    await _wait();
    return _quote(_me!.addresses.firstWhere((a) => a.id == addressId));
  }

  Quote _quote(Address to) {
    var sub = 0, cgst = 0, igst = 0;
    for (final e in _cart.entries) {
      final (p, v) = _find(e.key);
      final taxable = (_trade ? v.retail : v.customer) * e.value;
      sub += taxable;
      if (to.stateCode == gujarat) {
        cgst += halfGstOn(taxable, p.gstBp);
      } else {
        igst += gstOn(taxable, p.gstBp);
      }
    }
    final exact = sub + 2 * cgst + igst;
    final rounded = (exact + 50) ~/ 100 * 100;
    return Quote(
        Totals(
            subtotalPaise: sub,
            cgstPaise: cgst,
            sgstPaise: cgst,
            igstPaise: igst,
            roundOffPaise: rounded - exact),
        // Cash on delivery in Surat only (docs/info.md Q2, still to be confirmed).
        to.pincode.startsWith('394') || to.pincode.startsWith('395'));
  }

  Future<Order> placeOrder(
      {required String addressId,
      required PayMethod method,
      required int expectedTotalPaise,
      String? invoiceGstin}) async {
    await _wait();
    final to = _me!.addresses.firstWhere((a) => a.id == addressId);
    final q = _quote(to);
    if (_cart.isEmpty) throw const ApiError('VALIDATION_FAILED', 'Your cart is empty.');
    if (method == PayMethod.cod && !q.codAllowed) {
      throw const ApiError('VALIDATION_FAILED', 'Cash on delivery is not available for this pincode.');
    }
    for (final e in _cart.entries) {
      final (p, v) = _find(e.key);
      if (v.stock < e.value) {
        throw ApiError('OUT_OF_STOCK', '${p.name} is no longer available in that quantity.');
      }
    }
    if (q.totals.totalPaise != expectedTotalPaise) {
      throw const ApiError('PRICE_CHANGED', 'The total has changed. Check it and place the order again.');
    }
    final now = DateTime.now();
    final items = <OrderItem>[];
    for (final e in _cart.entries) {
      final (p, v) = _find(e.key);
      v.stock -= e.value;
      items.add(_item(p, v, e.value));
    }
    _cart.clear();
    final order = Order(
        number: 'SV-${(_nextOrder++).toString().padLeft(6, '0')}',
        items: items,
        totals: q.totals,
        address: to,
        payMethod: method,
        paid: false,
        invoiceGstin: _me!.business?.gstin ?? invoiceGstin,
        payBy: method == PayMethod.online ? now.add(const Duration(minutes: 30)) : null,
        events: [
          OrderEvent(method == PayMethod.online ? OrderStatus.awaitingPayment : OrderStatus.placed, now)
        ]);
    _me!.orders.insert(0, order);
    return order;
  }

  /// Customers see lines with GST, retailers without, the same as in the cart.
  OrderItem _item(_P p, _V v, int qty) {
    final taxable = (_trade ? v.retail : v.customer) * qty;
    return OrderItem(p.name, v.options.values.join(' · '), v.sku, p.art, qty,
        _trade ? taxable : taxable + 2 * halfGstOn(taxable, p.gstBp));
  }

  /// Stands in for the payment gateway and its verify call.
  Future<Order> confirmPayment(String number) async {
    await _wait();
    final o = _order(number);
    if (o.status != OrderStatus.awaitingPayment) return o;
    return _change(o, OrderStatus.placed, paid: true, note: 'Payment received');
  }

  // ───────────── /account ─────────────

  Future<List<Order>> orders() async {
    await _wait();
    for (final o in [..._me!.orders]) {
      _order(o.number);
    }
    return [..._me!.orders];
  }

  Future<Order> order(String number) async {
    await _wait();
    return _order(number);
  }

  /// Also cancels the order if the 30-minute payment window has passed.
  Order _order(String number) {
    final o = _me!.orders.firstWhere((o) => o.number == number,
        orElse: () => throw const ApiError('NOT_FOUND', 'Order not found.'));
    if (o.status == OrderStatus.awaitingPayment && o.payBy!.isBefore(DateTime.now())) {
      return _cancel(o, 'Not paid within 30 minutes');
    }
    return o;
  }

  Future<Order> cancelOrder(String number, String reason) async {
    await _wait();
    final o = _order(number);
    if (!o.buyerCanCancel) {
      throw const ApiError('INVALID_STATUS_TRANSITION', 'This order can no longer be cancelled.');
    }
    return _cancel(o, reason);
  }

  Order _cancel(Order o, String reason) {
    for (final i in o.items) {
      _find(i.sku).$2.stock += i.quantity;
    }
    return _change(o, OrderStatus.cancelled, note: reason);
  }

  Order _change(Order o, OrderStatus to, {bool? paid, String? note}) {
    final next = Order(
        number: o.number,
        items: o.items,
        totals: o.totals,
        address: o.address,
        payMethod: o.payMethod,
        paid: paid ?? o.paid,
        invoiceGstin: o.invoiceGstin,
        delivery: o.delivery,
        payBy: o.payBy,
        events: [...o.events, OrderEvent(to, DateTime.now(), note)]);
    _me!.orders[_me!.orders.indexOf(o)] = next;
    return next;
  }

  Future<List<Address>> addresses() async => [..._me!.addresses];

  /// Adds the address, or replaces the one with the same id. An empty id means new.
  Future<Address> saveAddress(Address a) async {
    await _wait();
    final list = _me!.addresses;
    final makeDefault = a.isDefault || list.isEmpty;
    final saved = _copy(a, a.id.isEmpty ? 'a${DateTime.now().microsecondsSinceEpoch}' : a.id, makeDefault);
    if (makeDefault) list.setAll(0, [for (final x in list) _copy(x, x.id, false)]);
    final at = list.indexWhere((x) => x.id == saved.id);
    at < 0 ? list.add(saved) : list[at] = saved;
    return saved;
  }

  Future<void> deleteAddress(String id) async {
    await _wait();
    final list = _me!.addresses..removeWhere((a) => a.id == id);
    // Checkout starts with the default address, so there is always one.
    if (list.isNotEmpty && !list.any((a) => a.isDefault)) list[0] = _copy(list[0], list[0].id, true);
  }

  Future<void> setDefaultAddress(String id) async {
    await _wait();
    final list = _me!.addresses;
    list.setAll(0, [for (final a in list) _copy(a, a.id, a.id == id)]);
  }

  Address _copy(Address a, String id, bool isDefault) => Address(
      id: id,
      label: a.label,
      name: a.name,
      mobile: a.mobile,
      line1: a.line1,
      line2: a.line2,
      city: a.city,
      stateCode: a.stateCode,
      pincode: a.pincode,
      isDefault: isDefault);

  Future<Viewer> updateProfile(String name, String email) async {
    await _wait();
    _needFreeEmail(email);
    _me!
      ..name = name
      ..email = email.toLowerCase();
    return _me!.viewer;
  }

  /// Not in docs/backend.md yet. Google Play and Apple require it in apps that have sign-up.
  Future<void> deleteAccount(String password) async {
    await _wait();
    if (_me!.password != password) {
      throw const ApiError('VALIDATION_FAILED', 'Please fix the highlighted fields.',
          {'password': 'This is not your password.'});
    }
    _users.remove(_me);
    _me = null;
  }

  // ───────────── SAMPLE DATA ─────────────
  // Product names and specs come from docs/info.md §1.1. Prices, stock, people, GSTINs and orders
  // are made up. The docs do not name the brand of the CRS70, CRS100, CRF60/A, sensor and exhaust
  // fan, so they sit under the company's own name until the client confirms.

  int _nextOrder = 131;

  late final List<_User> _users = [
    _User('Asha Patel', '9876500001', 'customer@example.com', 'demo1234', BuyerType.customer),
    _User('Imran Shaikh', '9876500002', 'retailer@example.com', 'demo1234', BuyerType.retailer,
        _business('Shaikh Electricals', RetailerStatus.approved)),
    _User('Neha Desai', '9876500003', 'pending@example.com', 'demo1234', BuyerType.retailer,
        _business('Desai Panel Works', RetailerStatus.pending)),
    _User('Ravi Solanki', '9876500004', 'rejected@example.com', 'demo1234', BuyerType.retailer,
        _business('Solanki Contractors', RetailerStatus.rejected, 'GST certificate is not clear')),
  ];

  static Business _business(String name, RetailerStatus status, [String? reason]) {
    final base = '24ABC${name[0]}E1234F1Z';
    final gstin = base + gstinCheckDigit(base);
    return Business(
        name: name,
        type: businessTypes[1],
        gstin: gstin,
        pan: panFromGstin(gstin),
        address: '12, Industrial Estate, Palsana',
        city: 'Surat',
        stateCode: gujarat,
        pincode: '394315',
        status: status,
        rejectionReason: reason,
        documents: const {
          'gstCertificate': 'gst-certificate.pdf',
          'panCard': 'pan-card.jpg',
          'shopPhoto': 'shop.jpg',
        });
  }

  void _seedOrders() {
    final now = DateTime.now();
    DateTime ago(int days, [int hours = 0]) => now.subtract(Duration(days: days, hours: hours));
    for (final u in _users.take(2)) {
      _me = u;
      u.addresses.add(Address(
          id: 'home-${u.mobile}',
          label: u.type == BuyerType.retailer ? 'Shop' : 'Factory',
          name: u.name,
          mobile: u.mobile,
          line1: '12, Industrial Estate',
          line2: 'Palsana–Bardoli Road',
          city: 'Surat',
          stateCode: gujarat,
          pincode: '394315',
          isDefault: true));
      Order make(String number, Map<String, int> cart, List<OrderEvent> events,
          {Delivery? delivery, PayMethod method = PayMethod.online}) {
        _cart
          ..clear()
          ..addAll(cart);
        final o = Order(
            number: number,
            items: [for (final e in cart.entries) _item(_find(e.key).$1, _find(e.key).$2, e.value)],
            totals: _quote(u.addresses.first).totals,
            address: u.addresses.first,
            payMethod: method,
            paid: method == PayMethod.online,
            invoiceGstin: u.business?.gstin,
            delivery: delivery,
            events: events);
        _cart.clear();
        return o;
      }

      final n = u.type == BuyerType.retailer ? 100 : 110;
      u.orders.addAll([
        make('SV-000${n + 9}', {'FIN-FR-1.5-RED': 2, 'FIN-FR-2.5-BLACK': 1},
            [OrderEvent(OrderStatus.placed, ago(0, 5), 'Payment received')]),
        make('SV-000${n + 4}', {'ALM-PAC-600': 1, 'SV-CRF60-5700': 4}, [
          OrderEvent(OrderStatus.placed, ago(3, 6), 'Payment received'),
          OrderEvent(OrderStatus.confirmed, ago(3, 2)),
          OrderEvent(OrderStatus.packed, ago(2, 4)),
          OrderEvent(OrderStatus.dispatched, ago(1, 3), '2 boxes'),
        ], delivery: Delivery('Transport', 'Shree Maruti Transport', 'LR-458812', ago(-2))),
        make('SV-000$n', {'SV-CRS70-5700': 6}, [
          OrderEvent(OrderStatus.placed, ago(21, 6)),
          OrderEvent(OrderStatus.confirmed, ago(21, 1)),
          OrderEvent(OrderStatus.packed, ago(20, 5)),
          OrderEvent(OrderStatus.dispatched, ago(19, 7)),
          OrderEvent(OrderStatus.outForDelivery, ago(18, 9)),
          OrderEvent(OrderStatus.delivered, ago(18, 3), 'Received by the store keeper'),
        ], method: PayMethod.cod,
            delivery: Delivery('Own vehicle', 'Siddhi Vinayak', 'GJ-05-XX-0000', ago(18))),
      ]);
    }
    _me = null;
  }

  static const _categoryTree = [
    ('wires-cables', 'Wires & Cables', 'coil', <(String, String, String)>[]),
    ('lighting', 'Lighting', 'flood', [
      ('street-lights', 'Street lights', 'street'),
      ('flood-lights', 'Flood lights', 'flood'),
      ('sensors', 'Sensors', 'sensor'),
    ]),
    ('fans-ventilation', 'Fans & Ventilation', 'circulator', [
      ('air-circulators', 'Air circulators', 'circulator'),
      ('exhaust-fans', 'Exhaust fans', 'exhaust'),
    ]),
    ('cooling', 'Cooling', 'cooler', [('air-coolers', 'Air coolers', 'cooler')]),
    ('panels-distribution', 'Panels & Distribution', 'panel', <(String, String, String)>[]),
  ];

  final List<_P> _products = [
    _P('finolex-fr-house-wire', 'FR PVC Insulated House Wire', 'Finolex', 'FR', 'wires-cables', 'coil',
        'FR · 1100 V · 90 m coil', 'per coil (90 m)',
        featured: true,
        description:
            'Flame-retardant PVC insulated copper wire for house, shop and light industrial wiring.',
        specs: {
          'Type': 'FR (flame retardant)',
          'Conductor': 'Copper, multi-strand',
          'Voltage grade': '1100 V',
          'Coil length': '90 m',
          'Use': 'House, panel and industrial wiring',
        },
        variants: _wires('FIN-FR', {'1': 1290, '1.5': 1890, '2.5': 2990, '4': 4390},
            ['Red', 'Black', 'Blue', 'Yellow', 'Green'])),
    _P('finolex-fr-lsh-wire', 'FR-LSH Industrial Wire', 'Finolex', 'FR-LSH', 'wires-cables', 'lsh',
        'Low smoke · 1100 V · 90 m coil', 'per coil (90 m)',
        description: 'Low-smoke, low-halogen wire for factories, offices and public buildings.',
        specs: {
          'Type': 'FR-LSH (low smoke, low halogen)',
          'Conductor': 'Copper, multi-strand',
          'Voltage grade': '1100 V',
          'Coil length': '90 m',
        },
        variants: _wires('FIN-LSH', {'1.5': 2090, '2.5': 3290, '4': 4790}, ['Red', 'Black', 'Blue'])),
    _P('finolex-hffr-panel-wire', 'HFFR Panel Wire', 'Finolex', 'HFFR', 'wires-cables', 'hffr',
        'Halogen free · 90 m coil', 'per coil (90 m)',
        description: 'Halogen-free flame-retardant wire for control panels and closed spaces.',
        specs: {'Type': 'HFFR (halogen free)', 'Conductor': 'Copper, multi-strand', 'Coil length': '90 m'},
        variants: _wires('FIN-HFFR', {'1': 1590, '1.5': 2290}, ['Black', 'Blue'])),
    _P('finolex-solar-cable', 'Solar DC Cable', 'Finolex', 'Solar', 'wires-cables', 'solar',
        'For solar panels · sold by metre', 'per metre',
        description: 'DC cable for solar panel strings and inverters. Sold by the metre.',
        specs: {'Type': 'Solar DC', 'Conductor': 'Copper', 'Use': 'Panel strings to inverter'},
        variants: _wires('FIN-SOL', {'4': 69, '6': 98}, ['Red', 'Black'])),
    _P('raw-crs70-led-street-light', 'RAW LED Street Light', 'Siddhi Vinayak', 'CRS70', 'street-lights',
        'street', '70 W · IP66 · 120° beam', 'per piece',
        featured: true,
        description:
            'Weatherproof LED street light for factory roads, compounds and society streets. IP66 body with a wide 120° beam.',
        specs: {'Power': '70 W', 'Protection': 'IP66', 'Beam angle': '120°', 'Body': 'Aluminium'},
        variants: [
          _V('SV-CRS70-4000', {'Wattage': '70 W', 'Colour temperature': '4000 K'}, 3290, 2590, 1890, 24),
          _V('SV-CRS70-5700', {'Wattage': '70 W', 'Colour temperature': '5700 K'}, 3290, 2590, 1890, 40),
        ]),
    _P('desire-crs100-led-street-light', 'DESIRE LED Street Light', 'Siddhi Vinayak', 'CRS100',
        'street-lights', 'street2', '100 W · IP66 · 120° beam', 'per piece',
        description: 'Higher-output LED street light for wide roads and yards. IP66 body, 120° beam.',
        specs: {'Power': '100 W', 'Protection': 'IP66', 'Beam angle': '120°', 'Body': 'Aluminium'},
        variants: [
          _V('SV-CRS100-4000', {'Wattage': '100 W', 'Colour temperature': '4000 K'}, 4490, 3690, 2690, 0),
          _V('SV-CRS100-5700', {'Wattage': '100 W', 'Colour temperature': '5700 K'}, 4490, 3690, 2690, 12),
        ]),
    _P('agni-crf60a-led-flood-light', 'AGNI LED Flood Light', 'Siddhi Vinayak', 'CRF60/A', 'flood-lights',
        'flood', '60 W · IP66 · 120° beam', 'per piece',
        featured: true,
        description:
            'LED flood light for yards, sheds and boards. Aluminium body with a polycarbonate cover.',
        specs: {
          'Power': '60 W',
          'Protection': 'IP66',
          'Beam angle': '120°',
          'Body': 'Aluminium',
          'Cover': 'Polycarbonate',
        },
        variants: [
          _V('SV-CRF60-4000', {'Wattage': '60 W', 'Colour temperature': '4000 K'}, 2290, 1790, 1290, 4),
          _V('SV-CRF60-5700', {'Wattage': '60 W', 'Colour temperature': '5700 K'}, 2290, 1790, 1290, 30),
        ]),
    _P('microwave-motion-sensor', 'Microwave Motion Sensor', 'Siddhi Vinayak', 'Microwave', 'sensors',
        'sensor', '1–8 m range · 3–2000 lux', 'per piece',
        description:
            'Switches lights on when someone walks in. For warehouses, corridors, staircases and restrooms.',
        specs: {
          'Detection range': '1–8 m',
          'On time': '10 seconds to 12 minutes',
          'Light level': '3–2000 lux',
          'Use': 'Warehouses, corridors, staircases, restrooms',
        },
        variants: [_V('SV-MWS', {}, 899, 649, 449, 60)]),
    _P('almonard-pedestal-air-circulator', 'Pedestal Air Circulator', 'Almonard', 'APAC',
        'air-circulators', 'circulator', '1440 rpm · 90° oscillation', 'per piece',
        featured: true,
        description:
            'Heavy-duty pedestal fan for workshops and factory floors. Aluminium blades and double ball bearings for long running hours.',
        specs: {
          'Sweep': '450 / 600 / 750 mm',
          'Power': '100 / 180 / 250 W',
          'Speed': '1440 rpm',
          'Oscillation': '90°',
          'Blades': 'Aluminium',
          'Bearings': 'Double ball bearings',
        },
        variants: [
          _V('ALM-PAC-450', {'Sweep': '450 mm'}, 6490, 5290, 3850, 9),
          _V('ALM-PAC-600', {'Sweep': '600 mm'}, 7990, 6490, 4700, 3),
          _V('ALM-PAC-750', {'Sweep': '750 mm'}, 10990, 8990, 6500, 0),
        ]),
    _P('industrial-exhaust-fan', 'Industrial Exhaust Fan', 'Siddhi Vinayak', 'Exhaust', 'exhaust-fans',
        'exhaust', 'Low noise · energy efficient', 'per piece',
        description: 'Low-noise, energy-efficient exhaust fan for sheds, kitchens and process areas.',
        specs: {'Sweep': '300 / 450 / 600 mm', 'Noise': 'Low-noise design'},
        variants: [
          _V('SV-EXF-300', {'Sweep': '300 mm'}, 3290, 2690, 1950, 14),
          _V('SV-EXF-450', {'Sweep': '450 mm'}, 5290, 4390, 3190, 8),
          _V('SV-EXF-600', {'Sweep': '600 mm'}, 7990, 6890, 4990, 5),
        ]),
    _P('siddhi-vinayak-industrial-air-cooler', 'Industrial Air Cooler', 'Siddhi Vinayak', 'Industrial',
        'air-coolers', 'cooler', 'High air throw · caster wheels', 'per piece',
        featured: true,
        description:
            'Our own industrial cooler for workshops, halls and events. High air throw, and caster wheels to move it where it is needed.',
        specs: {'Air throw': 'High', 'Movement': 'Caster wheels', 'Use': 'Workshops, halls, events'},
        variants: [_V('SV-COOLER', {}, 21990, 18490, 13900, 6)]),
  ];

  static List<_V> _wires(String sku, Map<String, int> bySize, List<String> colours) => [
        for (final s in bySize.entries)
          for (final c in colours)
            _V('$sku-${s.key}-${c.toUpperCase()}', {'Size': '${s.key} sq mm', 'Colour': c},
                (s.value * 1.25).round(), s.value, (s.value * 0.72).round(), c == 'Green' ? 0 : 60),
      ];
}

class _P {
  _P(this.slug, this.name, this.brand, this.model, this.category, this.art, this.keySpecs,
      this.unitLabel,
      {required this.description, required this.specs, required this.variants, this.featured = false});
  final String slug, name, brand, model, category, art, keySpecs, unitLabel, description;
  final Map<String, String> specs;
  final List<_V> variants;
  final bool featured;
  final int gstBp = 1800;
  late final String searchText = [
    name, brand, model, category, keySpecs,
    for (final v in variants) ...[v.sku, ...v.options.values],
  ].join(' ').toLowerCase();
}

/// Written in rupees the way a shop thinks: MRP and customer price with GST, retailer without.
/// Kept in paise without GST, like the database.
class _V {
  _V(this.sku, this.options, int mrpIncl, int customerIncl, int retailEx, this.stock)
      : mrp = _exGst(mrpIncl * 100),
        customer = _exGst(customerIncl * 100),
        retail = retailEx * 100;
  final String sku;
  final Map<String, String> options;
  final int mrp, customer, retail;
  int stock;

  /// docs/backend.md §7.1: the price without GST that gives back exactly this price with GST.
  /// Some rupee prices have none (₹2,590 comes back as ₹2,590.01); the sample then goes a rupee lower.
  static int _exGst(int incl) {
    for (;; incl -= 100) {
      final near = (incl * 10000 / 11800).round();
      if (withGst(near, 1800) == incl) return near;
    }
  }
}

class _User {
  _User(this.name, this.mobile, this.email, this.password, this.type, [this.business]);
  String name, email, password;
  final String mobile;
  final BuyerType type;
  Business? business;
  final addresses = <Address>[];
  final orders = <Order>[];
  final cart = <String, int>{};

  Viewer get viewer => Viewer(
      id: mobile, name: name, mobile: mobile, email: email, buyerType: type, business: business);
}
