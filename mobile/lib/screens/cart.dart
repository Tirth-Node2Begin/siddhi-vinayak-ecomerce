import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../models.dart';
import '../product_art.dart';
import '../product_widgets.dart';
import '../rules.dart';
import '../stage.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'account.dart';
import 'auth.dart';
import 'product.dart';
import 'shop.dart';

/// What was just added, the subtotal, and where to go next.
Future<void> showAdded(BuildContext context, String variantId, {String? note}) => showModalBottomSheet(
  context: context,
  isScrollControlled: true,
  builder: (sheet) {
    final cart = App.of(sheet).cart;
    final t = Theme.of(sheet).textTheme;
    final line = cart.lines.where((l) => l.variant.id == variantId).firstOrNull;
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Semantics(liveRegion: true, child: Text('Added to cart', style: t.headlineSmall)),
            const SizedBox(height: 14),
            if (line != null)
              Row(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(10),
                    child: SizedBox(
                      width: 84,
                      child: ProductPhoto(line.product.art, colour: line.variant.options['Colour']),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(line.product.name, style: t.titleSmall),
                        if (line.variant.label.isNotEmpty) Text(line.variant.label, style: t.bodySmall),
                        Text('${line.quantity} in your cart', style: t.bodySmall),
                      ],
                    ),
                  ),
                ],
              ),
            if (note != null) ...[const SizedBox(height: 12), Notice(note, tone: Tone.waiting)],
            const SizedBox(height: 14),
            const Divider(),
            const SizedBox(height: 8),
            KeyValue('Cart total', money(cart.totals.totalPaise), bold: true),
            const SizedBox(height: 14),
            FilledButton(
              onPressed: cart.canCheckout
                  ? () {
                      Navigator.pop(sheet);
                      startCheckout(context);
                    }
                  : null,
              child: const Text('Checkout'),
            ),
            const SizedBox(height: 10),
            OutlinedButton(
              onPressed: () {
                Navigator.pop(sheet);
                openCart(context);
              },
              child: const Text('View cart'),
            ),
          ],
        ),
      ),
    );
  },
);

/// Asks a visitor to log in first, then opens checkout.
Future<void> startCheckout(BuildContext context) async {
  final app = App.read(context);
  if (app.viewer == null) {
    final loggedIn = await push<bool>(context, const LoginScreen(reason: 'Log in to place your order.'));
    if (loggedIn != true || !context.mounted) return;
  }
  // The cart may have changed when it moved into the account.
  if (!app.cart.canCheckout) {
    return toast(context, 'Something in your cart is out of stock. Remove it to continue.');
  }
  await push(context, const CheckoutScreen());
}

/// The cart tab. The same page also opens over a list or a product, with a back arrow.
class CartScreen extends StatelessWidget {
  const CartScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final app = App.of(context);
    final cart = app.cart;
    final title = AppBar(
      titleSpacing: ModalRoute.canPopOf(context) ?? false ? 0 : 16,
      toolbarHeight: 68,
      title: TabTitle(cart.count == 0 ? 'Cart' : 'Cart (${cart.count})'),
    );
    if (cart.lines.isEmpty) {
      return Scaffold(
        appBar: title,
        body: ListView(
          padding: EdgeInsets.only(bottom: 32 + MediaQuery.paddingOf(context).bottom),
          children: [
            EmptyState(
              art: 'coil',
              title: 'Your cart is empty',
              text: 'Add products to see the price with GST.',
              action: 'See all products',
              onAction: () => push(context, const ListingScreen('All products', ListQuery())),
            ),
            const RecentlyViewed(),
          ],
        ),
      );
    }
    return Scaffold(
      appBar: title,
      body: RefreshIndicator(
        color: Sv.grey900,
        backgroundColor: Sv.white,
        onRefresh: () async {
          try {
            await app.refreshCart();
          } on Exception catch (e) {
            if (context.mounted) toast(context, errorText(e));
          }
        },
        child: PageList(
          children: [
            PanelRows([for (final l in cart.lines) _CartRow(l, key: ValueKey(l.variant.id))]),
            const SizedBox(height: 6),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                onPressed: () => Navigator.canPop(context)
                    ? Navigator.pop(context)
                    : push(context, const ListingScreen('All products', ListQuery())),
                child: const Text('Add more products'),
              ),
            ),
            const SizedBox(height: 10),
            TotalsView(
              cart.totals,
              delivery: 'Calculated at checkout',
              savedPaise: cart.lines.fold(0, (sum, l) {
                final p = l.variant.price;
                return sum + ((p.mrpPaise ?? p.amountPaise) - p.amountPaise) * l.quantity;
              }),
            ),
          ],
        ),
      ),
      bottomNavigationBar: BottomBar(
        left: _BarTotal(cart.totals.totalPaise),
        button: FilledButton(
          onPressed: cart.canCheckout ? () => startCheckout(context) : null,
          child: const Text('Checkout'),
        ),
      ),
    );
  }
}

class _BarTotal extends StatelessWidget {
  const _BarTotal(this.paise);
  final int paise;
  @override
  Widget build(BuildContext context) => Expanded(
    flex: 5,
    child: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Total with GST', style: Theme.of(context).textTheme.bodySmall),
        FittedBox(
          fit: BoxFit.scaleDown,
          child: Rolling(paise, style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w600)),
        ),
      ],
    ),
  );
}

class _CartRow extends StatelessWidget {
  const _CartRow(this.line, {super.key});
  final CartLine line;

  Future<void> _set(BuildContext context, int quantity) async {
    try {
      final app = App.read(context);
      await app.setQuantity(line.variant.id, quantity);
      final got = app.quantityOf(line.variant.id);
      if (context.mounted && quantity > got) toast(context, 'Only $got in stock.');
    } on Exception catch (e) {
      if (context.mounted) toast(context, errorText(e));
    }
  }

  /// The button and a swipe to the left do the same, and both can be undone.
  Future<void> _remove(BuildContext context) async {
    final n = line.quantity, name = line.product.name;
    final app = App.read(context);
    final page = Navigator.of(context).context; // this row is gone when Undo is tapped
    HapticFeedback.lightImpact();
    await _set(context, 0);
    if (!page.mounted || app.quantityOf(line.variant.id) > 0) return;
    toast(page, 'Removed $name', action: 'Undo', onAction: () => _set(page, n));
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final p = line.product, v = line.variant;
    final (notice, tone) = switch (line.notice) {
      CartNotice.priceChanged => ('Price updated.', Tone.moving),
      CartNotice.outOfStock => ('Now out of stock. Remove it to continue.', Tone.problem),
      CartNotice.unavailable => ('No longer sold. Remove it to continue.', Tone.problem),
      CartNotice.onlyFewLeft => ('Only ${line.quantity} in stock. You have all of them.', Tone.waiting),
      null => (null, Tone.closed),
    };
    return Dismissible(
      key: ValueKey(v.id),
      direction: DismissDirection.endToStart,
      background: const ColoredBox(
        color: Sv.grey100,
        child: Align(
          alignment: Alignment.centerRight,
          child: Padding(
            padding: EdgeInsets.only(right: 24),
            child: Icon(Icons.delete_outline, color: Sv.grey700),
          ),
        ),
      ),
      confirmDismiss: (_) async {
        await _remove(context); // the cart itself takes the row away
        return false;
      },
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 14, 6, 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: InkWell(
                    onTap: () => openProduct(context, p),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        ClipRRect(
                          borderRadius: BorderRadius.circular(10),
                          child: SizedBox(width: 84, child: ProductPhoto(p.art, colour: v.options['Colour'])),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(p.name, style: t.titleSmall),
                              if (v.label.isNotEmpty) Text(v.label, style: t.bodySmall),
                              const SizedBox(height: 4),
                              Text(
                                '${money(v.price.amountPaise)}${v.price.plusGst ? ' + GST' : ''} ${v.price.unitLabel}',
                                style: t.bodyMedium!,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                IconButton(
                  tooltip: 'Remove ${p.name}',
                  onPressed: () => _remove(context),
                  icon: const Icon(Icons.delete_outline, color: Sv.grey700),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (!line.blocksCheckout)
                    Wrap(
                      alignment: WrapAlignment.spaceBetween,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      runSpacing: 8,
                      children: [
                        QuantityStepper(line.quantity, onChanged: (n) => _set(context, n)),
                        Text(
                          '${money(line.lineTotalPaise)}${v.price.plusGst ? ' + GST' : ''}',
                          style: t.titleMedium!,
                        ),
                      ],
                    ),
                  if (notice != null) ...[const SizedBox(height: 10), Notice(notice, tone: tone)],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The money part of a cart, checkout or order.
class TotalsView extends StatelessWidget {
  const TotalsView(this.t, {super.key, this.delivery, this.split = false, this.savedPaise = 0});
  final Totals t;

  /// How much less than the printed price (MRP).
  final int savedPaise;
  final String? delivery;

  /// Show CGST and SGST (or IGST) on their own lines, once the delivery state is known.
  final bool split;
  @override
  Widget build(BuildContext context) => Panel(
    child: Column(
      children: [
        KeyValue('Items before GST', money(t.subtotalPaise)),
        if (!split) KeyValue('GST', money(t.gstPaise)),
        if (split && t.igstPaise == 0) ...[
          KeyValue('CGST', money(t.cgstPaise)),
          KeyValue('SGST', money(t.sgstPaise)),
        ],
        if (split && t.igstPaise > 0) KeyValue('IGST', money(t.igstPaise)),
        KeyValue('Delivery', delivery ?? (t.deliveryPaise == 0 ? 'Free' : money(t.deliveryPaise))),
        if (t.roundOffPaise != 0) KeyValue('Round-off', money(t.roundOffPaise)),
        const Padding(padding: EdgeInsets.symmetric(vertical: 6), child: Divider()),
        KeyValue('Total', money(t.totalPaise), bold: true),
        if (savedPaise > 0)
          KeyValue(
            'You save on MRP',
            money(savedPaise),
            valueStyle: const TextStyle(color: Sv.green, fontWeight: FontWeight.w600),
          ),
      ],
    ),
  );
}

class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({super.key});
  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> with FormSubmit {
  late final Viewer _viewer = App.read(context).viewer!;
  final _gstin = TextEditingController();
  List<Address>? _addresses;
  String? _addressId;
  Quote? _quote;
  PayMethod _method = PayMethod.online;
  bool _wantsGstin = false;
  Order? _unpaid;

  /// The addresses or the total did not load.
  Object? _error;

  @override
  void initState() {
    super.initState();
    _loadAddresses();
  }

  @override
  void dispose() {
    _gstin.dispose();
    super.dispose();
  }

  Future<void> _loadAddresses([String? choose]) async {
    setState(() => _error = null);
    try {
      final list = await App.read(context).api.addresses();
      if (!mounted) return;
      setState(() => _addresses = list);
      final id = choose ?? list.where((a) => a.isDefault).firstOrNull?.id ?? list.firstOrNull?.id;
      if (id != null) await _choose(id);
    } on Exception catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _choose(String id) async {
    setState(() {
      _addressId = id;
      _quote = null;
      _error = null;
    });
    try {
      final q = await App.read(context).api.quote(id);
      if (!mounted || _addressId != id) return;
      setState(() {
        _quote = q;
        if (!q.codAllowed) _method = PayMethod.online;
      });
    } on Exception catch (e) {
      if (mounted && _addressId == id) setState(() => _error = e);
    }
  }

  Future<void> _addAddress() async {
    final a = await push<Address>(context, const AddressFormScreen());
    if (a != null && mounted) await _loadAddresses(a.id);
  }

  Future<void> _place() => submit(() async {
    final app = App.read(context);
    final Order order;
    try {
      order = await app.api.placeOrder(
        addressId: _addressId!,
        method: _method,
        expectedTotalPaise: _quote!.totals.totalPaise,
        invoiceGstin: _wantsGstin ? _gstin.text : null,
      );
    } on ApiError catch (e) {
      await app.refreshCart();
      if (!mounted) return;
      if (e.code == 'OUT_OF_STOCK') {
        toast(context, e.message);
        return goToTab(context, 2);
      }
      if (e.code == 'PRICE_CHANGED') await _choose(_addressId!);
      rethrow;
    }
    HapticFeedback.mediumImpact();
    app.ordersChanged();
    try {
      await app.refreshCart();
    } on Exception {
      // The order is placed. A cart that did not load must not look like a failed order.
    }
    if (!mounted) return;
    if (_method == PayMethod.cod) return showOrderPlaced(context, order);
    setState(() => _unpaid = order);
    unawaited(_pay());
  });

  Future<void> _pay() async {
    final paid = await payFor(context, _unpaid!);
    if (paid != null && mounted) showOrderPlaced(context, paid);
  }

  @override
  Widget build(BuildContext context) {
    final cart = App.of(context).cart;
    final t = Theme.of(context).textTheme;
    if (_unpaid != null) {
      return Scaffold(
        appBar: AppBar(title: Text('Order ${_unpaid!.number}')),
        body: PageList(
          children: [
            Text('Payment not completed', style: t.headlineLarge),
            const SizedBox(height: 6),
            Text(
              'We keep your items until ${dateTimeIst(_unpaid!.payBy!)}.',
              style: t.bodyLarge!.copyWith(color: Sv.grey600),
            ),
            const SizedBox(height: 16),
            _HoldTime(_unpaid!, onPay: _pay),
            const SizedBox(height: 12),
            PanelRows([
              for (final i in _unpaid!.items)
                Padding(
                  padding: const EdgeInsets.all(12),
                  child: Row(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(8),
                        child: SizedBox(width: 60, child: OrderPicture(i)),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(i.name, style: t.titleSmall),
                            Text(
                              [if (i.variantLabel.isNotEmpty) i.variantLabel, 'Quantity ${i.quantity}'].join(' · '),
                              style: t.bodySmall,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
            ]),
            const SizedBox(height: 16),
            OutlinedButton(
              onPressed: () {
                goToTab(context, 3);
                push(context, OrderScreen(_unpaid!.number));
              },
              child: const Text('See the order'),
            ),
          ],
        ),
      );
    }
    final quote = _quote;
    final business = _viewer.business;
    return Scaffold(
      appBar: AppBar(title: const Text('Checkout')),
      body: _addresses == null
          ? _error == null
                ? const Skeleton()
                : EmptyState(
                    title: 'This did not load',
                    text: errorText(_error!),
                    action: 'Try again',
                    onAction: _loadAddresses,
                  )
          : FormPage(
              formKey: formKey,
              banner: banner,
              children: [
                const SectionLabel('1. Delivery address', top: 0),
                RadioGroup<String>(
                  groupValue: _addressId,
                  onChanged: (id) => _choose(id!),
                  child: PanelRows([
                    for (final a in _addresses!)
                      RadioListTile<String>(
                        value: a.id,
                        title: Text(
                          '${a.name}${a.label.isEmpty ? '' : ' · ${a.label}'}',
                          style: t.titleSmall,
                        ),
                        subtitle: Text(addressText(a)),
                      ),
                    ListTile(
                      minTileHeight: 52,
                      leading: const Padding(padding: EdgeInsets.only(left: 8), child: Icon(Icons.add)),
                      title: Text(
                        _addresses!.isEmpty ? 'Add a delivery address' : 'Add another address',
                        style: t.titleSmall,
                      ),
                      onTap: _addAddress,
                    ),
                  ]),
                ),
                const SectionLabel('2. Invoice'),
                if (business != null)
                  Panel(
                    child: Column(
                      children: [
                        KeyValue('Business', business.name),
                        KeyValue('GSTIN', business.gstin, valueStyle: mono.copyWith(fontSize: 14)),
                      ],
                    ),
                  )
                else ...[
                  Panel(
                    padding: EdgeInsets.zero,
                    child: CheckboxListTile(
                      value: _wantsGstin,
                      onChanged: (v) => setState(() => _wantsGstin = v!),
                      controlAffinity: ListTileControlAffinity.leading,
                      title: Text('Add a GSTIN to the invoice', style: t.bodyLarge),
                    ),
                  ),
                  if (_wantsGstin) ...[const SizedBox(height: 14), GstinField(_gstin)],
                ],
                const SectionLabel('3. Payment'),
                RadioGroup<PayMethod>(
                  groupValue: _method,
                  onChanged: (m) => setState(() => _method = m!),
                  child: PanelRows([
                    RadioListTile(
                      value: PayMethod.online,
                      title: Text('Pay online', style: t.titleSmall),
                      subtitle: const Text('UPI, card or net banking'),
                    ),
                    RadioListTile(
                      value: PayMethod.cod,
                      enabled: quote?.codAllowed ?? false,
                      title: Text('Cash on delivery', style: t.titleSmall),
                      subtitle: Text(
                        quote == null || quote.codAllowed
                            ? 'Pay when the goods arrive'
                            : 'Not available for this pincode',
                      ),
                    ),
                  ]),
                ),
                const SectionLabel('4. Check your order'),
                Panel(
                  padding: EdgeInsets.zero,
                  child: ExpansionTile(
                    initiallyExpanded: cart.lines.length <= 3,
                    shape: const Border(),
                    collapsedShape: const Border(),
                    iconColor: Sv.grey700,
                    collapsedIconColor: Sv.grey700,
                    textColor: Sv.grey900,
                    title: Text(cart.count == 1 ? '1 item' : '${cart.count} items', style: t.titleSmall),
                    childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 10),
                    children: [
                      for (final l in cart.lines)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          child: Row(
                            children: [
                              ClipRRect(
                                borderRadius: BorderRadius.circular(8),
                                child: SizedBox(
                                  width: 52,
                                  child: ProductPhoto(l.product.art, colour: l.variant.options['Colour']),
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(l.product.name, style: t.titleSmall),
                                    Text(
                                      '${l.quantity} × ${l.variant.label.isEmpty ? l.variant.price.unitLabel.replaceFirst('per ', '') : l.variant.label}',
                                      style: t.bodySmall,
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 12),
                              Text(money(l.lineTotalPaise), style: t.titleSmall),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                if (_error != null) ...[
                  Notice(
                    'The total did not load. ${errorText(_error!)}',
                    tone: Tone.problem,
                    icon: Icons.error_outline,
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton(onPressed: () => _choose(_addressId!), child: const Text('Try again')),
                ] else if (quote != null)
                  TotalsView(quote.totals, split: true)
                else if (_addressId != null)
                  const Skeleton(shape: Shape.block, height: 190),
              ],
            ),
      bottomNavigationBar: BottomBar(
        left: quote == null
            ? Expanded(flex: 5, child: Text('Choose an address to see the total', style: t.bodySmall))
            : _BarTotal(quote.totals.totalPaise),
        button: ActionButton('Place order', onPressed: quote == null ? null : _place),
      ),
    );
  }
}

/// How long the items are still kept, and the way to pay. When the time is over: order again.
class _HoldTime extends StatefulWidget {
  const _HoldTime(this.order, {required this.onPay});
  final Order order;
  final Future<void> Function() onPay;
  @override
  State<_HoldTime> createState() => _HoldTimeState();
}

class _HoldTimeState extends State<_HoldTime> {
  late final Timer _tick = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));

  @override
  void initState() {
    super.initState();
    _tick;
  }

  @override
  void dispose() {
    _tick.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final until = widget.order.payBy!;
    final left = until.difference(DateTime.now());
    if (left <= Duration.zero) {
      _tick.cancel();
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Notice('The time is over, so this order is cancelled.', tone: Tone.waiting),
          const SizedBox(height: 16),
          ActionButton('Order again', icon: Icons.replay, onPressed: () => orderAgain(context, widget.order)),
        ],
      );
    }
    final all = until.difference(widget.order.events.first.at);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // A screen reader reads the end time above. A number that changes every second would only disturb.
        ExcludeSemantics(
          child: Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Time left to pay', style: t.bodyMedium!.copyWith(color: Sv.grey600)),
                // Every figure has its own place, so the time does not shake when a 1 comes by.
                Row(
                  children: [
                    for (final c in '${left.inMinutes}:${'${left.inSeconds % 60}'.padLeft(2, '0')}'.characters)
                      SizedBox(
                        width: MediaQuery.textScalerOf(context).scale(c == ':' ? 11 : 22),
                        child: Text(c, textAlign: TextAlign.center, style: t.headlineLarge!.copyWith(fontSize: 33)),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                LinearProgressIndicator(
                  value: (left.inSeconds / all.inSeconds).clamp(0, 1),
                  minHeight: 5,
                  color: left.inMinutes < 5 ? Sv.amber : Sv.copper,
                  backgroundColor: Sv.sand,
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        FilledButton(onPressed: widget.onPay, child: Text('Pay ${money(widget.order.totals.totalPaise)}')),
      ],
    );
  }
}

/// Takes the payment for an order that is waiting for it. Null if the buyer closed it.
///
/// ponytail: a test sheet. The real payment window (Razorpay) opens here once the backend can create
/// and verify payments (docs/backend.md §7.5); the app alone must never decide an order is paid.
Future<Order?> payFor(BuildContext context, Order order) async {
  final app = App.read(context);
  final paid = await showModalBottomSheet<Order>(
    context: context,
    isScrollControlled: true,
    builder: (sheet) {
      final t = Theme.of(sheet).textTheme;
      return SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Test payment', style: t.headlineSmall),
              const SizedBox(height: 6),
              Text(
                'No money is taken. The real payment page opens here once the backend is ready.',
                style: t.bodyMedium!.copyWith(color: Sv.grey600),
              ),
              const SizedBox(height: 16),
              KeyValue('Order', order.number, valueStyle: mono.copyWith(fontSize: 14)),
              KeyValue('To pay', money(order.totals.totalPaise), bold: true),
              const SizedBox(height: 16),
              ActionButton(
                'Pay ${money(order.totals.totalPaise)}',
                onPressed: () async {
                  final o = await app.api.confirmPayment(order.number);
                  if (sheet.mounted) Navigator.pop(sheet, o);
                },
              ),
              const SizedBox(height: 10),
              OutlinedButton(
                onPressed: () => Navigator.pop(sheet),
                child: const Text('Close without paying'),
              ),
            ],
          ),
        ),
      );
    },
  );
  if (paid == null) return null;
  app.ordersChanged();
  if (paid.status == OrderStatus.placed) return paid;
  if (context.mounted) toast(context, 'This order was cancelled because it was not paid in time.');
  return null;
}

void showOrderPlaced(BuildContext context, Order order) => Navigator.of(
  context,
).pushAndRemoveUntil(MaterialPageRoute<void>(builder: (_) => OrderPlacedScreen(order)), (r) => r.isFirst);

class OrderPlacedScreen extends StatelessWidget {
  const OrderPlacedScreen(this.order, {super.key});
  final Order order;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Order placed')),
      body: PageList(
        children: [
          const _Thanks('Thank you. We have your order.'),
          const SizedBox(height: 12),
          Panel(
            child: Column(
              children: [
                KeyValue('Order number', order.number, valueStyle: mono),
                KeyValue('Payment', order.paid ? 'Paid online' : 'Cash on delivery'),
                KeyValue('Total', money(order.totals.totalPaise), bold: true),
              ],
            ),
          ),
          const SectionLabel('What happens next'),
          OrderProgress(order.status),
          const SizedBox(height: 12),
          Text(
            'We check the stock and confirm your order. When it leaves our shop you will see the transporter '
            'and tracking number in Account, under Orders.',
            style: t.bodyLarge,
          ),
          const SizedBox(height: 24),
          FilledButton(
            onPressed: () => Navigator.of(
              context,
            ).pushReplacement(MaterialPageRoute<void>(builder: (_) => OrderScreen(order.number))),
            child: const Text('See the order'),
          ),
          const SizedBox(height: 10),
          OutlinedButton(onPressed: () => goToTab(context, 0), child: const Text('Keep shopping')),
        ],
      ),
    );
  }
}

/// The order is in.
class _Thanks extends StatelessWidget {
  const _Thanks(this.title);
  final String title;
  @override
  Widget build(BuildContext context) => NightCard(
    padding: const EdgeInsets.fromLTRB(22, 30, 22, 26),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const WireTick(),
        const SizedBox(height: 26),
        Semantics(
          header: true,
          child: Text(title, style: Theme.of(context).textTheme.headlineLarge!.copyWith(color: Sv.white)),
        ),
      ],
    ),
  );
}
