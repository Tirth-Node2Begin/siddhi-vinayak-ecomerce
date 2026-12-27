import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../models.dart';
import '../product_art.dart';
import '../product_widgets.dart';
import '../rules.dart';
import '../stage.dart';
import '../state.dart';
import '../store_api.dart';
import '../theme.dart';
import '../widgets.dart';
import 'auth.dart';
import 'cart.dart';
import 'info.dart';
import 'shop.dart';

String addressText(Address a) => [
      a.line1,
      if (a.line2.isNotEmpty) a.line2,
      '${a.city}, ${states[a.stateCode]} ${a.pincode}',
      '+91 ${a.mobile}',
    ].join('\n');

/// Where an order is, in words.
String orderHeadline(OrderStatus s) => switch (s) {
      OrderStatus.awaitingPayment => 'Waiting for your payment',
      OrderStatus.placed => 'We have your order',
      OrderStatus.confirmed => 'Your order is confirmed',
      OrderStatus.packed => 'Packed and ready to leave',
      OrderStatus.dispatched => 'On the way to you',
      OrderStatus.outForDelivery => 'Out for delivery',
      OrderStatus.delivered => 'Delivered',
      OrderStatus.cancelled => 'This order is cancelled',
    };

/// The one line under the headline: the date that matters now.
String orderWhen(Order o) => switch (o.status) {
      OrderStatus.awaitingPayment => 'Pay before ${dateTimeIst(o.payBy!)}',
      OrderStatus.dispatched || OrderStatus.outForDelivery when o.delivery != null =>
        'Expected by ${dateIst(o.delivery!.expected)}',
      OrderStatus.delivered || OrderStatus.cancelled => 'On ${dateIst(o.events.last.at)}',
      _ => 'Ordered ${dateIst(o.events.first.at)}',
    };

/// Placed, confirmed, packed, dispatched, delivered: how far the current has come along the wire.
class OrderProgress extends StatelessWidget {
  const OrderProgress(this.status, {super.key});
  final OrderStatus status;
  @override
  Widget build(BuildContext context) {
    final done = switch (status) {
      OrderStatus.awaitingPayment || OrderStatus.cancelled => 0,
      OrderStatus.placed => 1,
      OrderStatus.confirmed => 2,
      OrderStatus.packed => 3,
      OrderStatus.dispatched || OrderStatus.outForDelivery => 4,
      OrderStatus.delivered => 5,
    };
    return WireLine(done);
  }
}

/// The picture of something in an old order, in the colour that was ordered.
class OrderPicture extends StatelessWidget {
  const OrderPicture(this.i, {super.key});
  final OrderItem i;
  @override
  Widget build(BuildContext context) =>
      ProductPhoto(i.art, colour: i.variantLabel.split(' · ').where(wireColours.containsKey).firstOrNull);
}

/// Puts everything from an old order in the cart, at today's prices.
Future<void> orderAgain(BuildContext context, Order o) async {
  final app = App.read(context);
  final gone = <String>[];
  for (final i in o.items) {
    try {
      await app.setQuantity(i.sku, app.quantityOf(i.sku) + i.quantity);
    } on ApiError catch (e) {
      if (e.code != 'NOT_FOUND') rethrow;
      gone.add(i.name);
    }
  }
  if (!context.mounted) return;
  if (gone.length == o.items.length) return toast(context, 'We no longer sell these products.');
  toast(context, gone.isEmpty ? 'Added at today’s prices' : 'Added. No longer sold: ${gone.join(', ')}');
  await openCart(context);
}

/// One order in a list. [short] leaves out the button: nobody orders again what has not come yet.
class OrderCard extends StatelessWidget {
  const OrderCard(this.o, {super.key, this.short = false});
  final Order o;
  final bool short;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final closed = o.status == OrderStatus.cancelled;
    return Panel(
      padding: EdgeInsets.zero,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        InkWell(
          onTap: () => push(context, OrderScreen(o.number)),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(orderHeadline(o.status),
                        style: t.titleMedium!.copyWith(
                            color: closed
                                ? Sv.grey600
                                : o.status == OrderStatus.delivered
                                    ? Sv.green
                                    : Sv.grey900)),
                    Text(orderWhen(o), style: t.bodySmall!),
                  ]),
                ),
                const Icon(Icons.chevron_right, color: Sv.grey500),
              ]),
              if (!closed && o.status != OrderStatus.awaitingPayment) ...[
                const SizedBox(height: 8),
                OrderProgress(o.status),
              ],
              const SizedBox(height: 12),
              Row(children: [
                for (final i in o.items.take(3))
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ClipRRect(
                        borderRadius: BorderRadius.circular(14),
                        child: SizedBox(width: 56, child: OrderPicture(i))),
                  ),
                const SizedBox(width: 4),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(
                        o.items.length == 1
                            ? o.items.single.name
                            : '${o.items.first.name} and ${o.items.length - 1} more',
                        style: t.titleSmall,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis),
                    Text.rich(
                        TextSpan(children: [
                          TextSpan(text: o.number, style: mono),
                          TextSpan(text: ' · ${money(o.totals.totalPaise)}'),
                        ]),
                        style: t.bodySmall!),
                  ]),
                ),
              ]),
            ]),
          ),
        ),
        if (!short) ...[
          const Divider(),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            child: ActionButton('Order again',
                secondary: true, icon: Icons.replay, style: _low, onPressed: () => orderAgain(context, o)),
          ),
        ],
      ]),
    );
  }

  static const _low = ButtonStyle(minimumSize: WidgetStatePropertyAll(Size(48, 44)));
}

class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final app = App.of(context);
    final viewer = app.viewer;
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(titleSpacing: 16, toolbarHeight: 68, title: const TabTitle('Account')),
      body: PageList(children: [
        if (viewer == null) ...[
          const PageHead('Order and track deliveries',
              text: 'Log in to buy, see your orders and download GST invoices.', art: 'flood'),
          const SizedBox(height: 16),
          FilledButton(onPressed: () => push(context, const LoginScreen()), child: const Text('Log in')),
          const SizedBox(height: 10),
          OutlinedButton(
              onPressed: () => push(context, const SignUpScreen()), child: const Text('Create an account')),
        ] else ...[
          // The card of a trade buyer: the business in large, and what it is worth here.
          NightCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Text('Siddhi Vinayak', style: t.titleSmall!.copyWith(color: Sv.white))),
                if (viewer.isTrade)
                  Text('Trade account', style: t.titleSmall!.copyWith(color: Sv.copperLight)),
              ]),
              SizedBox(height: viewer.isTrade ? 22 : 34),
              if (viewer.isTrade) ...[const CopperChip(), const SizedBox(height: 18)],
              Text(viewer.business?.name ?? viewer.name,
                  style: t.headlineLarge!.copyWith(height: 1.12, color: Sv.white)),
              if (viewer.business != null) ...[
                const SizedBox(height: 4),
                Text(viewer.name, style: t.bodyLarge!.copyWith(color: Sv.white)),
              ],
              const SizedBox(height: 10),
              Text('+91 ${viewer.mobile}', style: t.bodyMedium!.copyWith(color: Sv.grey300)),
              Text(viewer.email, style: t.bodyMedium!.copyWith(color: Sv.grey300)),
            ]),
          ),
          const SizedBox(height: 12),
          Loader(
            key: ValueKey(app.viewerKey),
            dep: app.ordersVersion,
            skeleton: const Padding(
                padding: EdgeInsets.only(bottom: 12), child: Skeleton(shape: Shape.block, height: 128)),
            load: app.api.orders,
            builder: (_, orders) => orders.isEmpty
                ? const SizedBox()
                : Padding(
                    padding: const EdgeInsets.only(bottom: 12), child: OrderCard(orders.first, short: true)),
          ),
          TileGrid(least: 140, gap: 10, [
            _Door(Icons.receipt_long_outlined, 'All orders', () => push(context, const OrdersScreen())),
            _Door(Icons.favorite_border, 'Saved products', () => push(context, const SavedScreen())),
            _Door(Icons.location_on_outlined, 'Addresses', () => push(context, const AddressesScreen())),
            if (viewer.isTrade)
              _Door(Icons.storefront_outlined, 'Business details',
                  () => push(context, BusinessScreen(viewer.business!))),
            _Door(Icons.person_outline, 'Profile and password', () => push(context, const ProfileScreen())),
          ]),
        ],
        const SectionLabel('Help'),
        PanelRows([
          NavRow(Icons.call_outlined, 'Call us', subtitle: companyPhoneShown, onTap: () => callUs(context)),
          NavRow(Icons.chat_outlined, 'WhatsApp us',
              onTap: () => whatsApp(context, 'Hi, I need help with an order.')),
          NavRow(Icons.info_outline, 'About and contact', onTap: () => push(context, const AboutScreen())),
          NavRow(Icons.description_outlined, 'Policies', onTap: () => push(context, const PoliciesScreen())),
        ]),
        if (viewer != null) ...[
          const SizedBox(height: 24),
          ActionButton('Log out', secondary: true, onPressed: app.logout),
        ],
      ]),
    );
  }
}

/// A page of the account as a tile.
class _Door extends StatelessWidget {
  const _Door(this.icon, this.title, this.onTap);
  final IconData icon;
  final String title;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Panel(
        padding: EdgeInsets.zero,
        child: Tappable(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Container(
                  padding: const EdgeInsets.all(9),
                  decoration: const BoxDecoration(color: Sv.copperBg, shape: BoxShape.circle),
                  child: Icon(icon, size: 22, color: Sv.copperInk)),
              const SizedBox(height: 14),
              Text(title, style: Theme.of(context).textTheme.titleSmall!.copyWith(fontSize: 15)),
            ]),
          ),
        ),
      );
}

/// The first letter of a name in a dark square.
class Initial extends StatelessWidget {
  const Initial(this.name, {super.key});
  final String name;
  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: Container(
          constraints: const BoxConstraints(minWidth: 52, minHeight: 52),
          alignment: Alignment.center,
          decoration: BoxDecoration(color: Sv.grey900, borderRadius: BorderRadius.circular(10)),
          child: Text(name.characters.first.toUpperCase(),
              style: Theme.of(context).textTheme.headlineSmall!.copyWith(color: Sv.white)),
        ),
      );
}

class OrdersScreen extends StatelessWidget {
  const OrdersScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final app = App.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Orders')),
      body: Loader(
        dep: app.ordersVersion,
        wholePage: true,
        load: app.api.orders,
        builder: (context, orders) => orders.isEmpty
            ? EmptyState(
                art: 'coil',
                title: 'No orders yet',
                text: 'Your orders and their tracking will be here.',
                action: 'See all products',
                onAction: () => push(context, const ListingScreen('All products', ListQuery())))
            : PageList(children: [
                for (final (name, group) in [
                  ('Open orders', orders.where((o) => o.status.isOpen)),
                  ('Earlier', orders.where((o) => !o.status.isOpen)),
                ])
                  if (group.isNotEmpty) ...[
                    SectionLabel(name, top: name == 'Earlier' ? 16 : 0),
                    for (final o in group)
                      Padding(padding: const EdgeInsets.only(bottom: 12), child: OrderCard(o, short: o.status.isOpen)),
                  ],
              ]),
      ),
    );
  }
}

class OrderScreen extends StatelessWidget {
  const OrderScreen(this.number, {super.key});
  final String number;

  static const _reasons = [
    'Ordered by mistake',
    'Need a different product',
    'Need a different quantity',
    'Delivery takes too long',
    'Other',
  ];

  Future<void> _cancel(BuildContext context) async {
    final app = App.read(context);
    final cancelled = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _CancelSheet(_reasons, (reason) => app.api.cancelOrder(number, reason)),
    );
    if (cancelled != true) return;
    app.ordersChanged();
    if (!context.mounted) return;
    // The button is at the end of the page and the answer is at the top.
    final page = PrimaryScrollController.maybeOf(context);
    if (page?.hasClients ?? false) page!.jumpTo(0);
    toast(context, 'Order cancelled');
  }

  @override
  Widget build(BuildContext context) {
    final app = App.of(context);
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(
          backgroundColor: Sv.night,
          foregroundColor: Sv.white,
          systemOverlayStyle: phoneBars(Sv.ivory, light: true),
          title: Text(number, style: mono.copyWith(fontSize: 16, color: Sv.white))),
      body: Loader(
        dep: app.ordersVersion,
        wholePage: true,
        load: () => app.api.order(number),
        builder: (context, o) => PageList(top: OrderTimeline(o), children: [
          if (o.status == OrderStatus.awaitingPayment) ...[
            const SizedBox(height: 16),
            FilledButton(
                onPressed: () async {
                  final paid = await payFor(context, o);
                  if (paid != null && context.mounted) toast(context, 'Payment received');
                },
                child: Text('Pay ${money(o.totals.totalPaise)}')),
          ],
          if (o.status == OrderStatus.cancelled && o.paid) ...[
            const SizedBox(height: 16),
            const Notice('You paid for this order. Our team will send the refund.', tone: Tone.waiting),
          ],
          const SectionLabel('Items', top: 4),
          PanelRows([
            for (final i in o.items)
              Padding(
                padding: const EdgeInsets.all(12),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  ClipRRect(
                      borderRadius: BorderRadius.circular(14),
                      child: SizedBox(width: 68, child: OrderPicture(i))),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(i.name, style: t.titleSmall),
                      if (i.variantLabel.isNotEmpty) Text(i.variantLabel, style: t.bodySmall),
                      Text('Quantity ${i.quantity}', style: t.bodySmall),
                    ]),
                  ),
                  const SizedBox(width: 12),
                  Text(money(i.totalPaise), style: t.titleSmall!),
                ]),
              ),
          ]),
          const SizedBox(height: 12),
          TotalsView(o.totals, split: true),
          const SectionLabel('Delivery and invoice'),
          Panel(
            child: Column(children: [
              Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Icon(_placeIcon(o.address.label), size: 22, color: Sv.grey700),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(o.address.name, style: t.titleSmall),
                    Text(addressText(o.address), style: t.bodyMedium!.copyWith(color: Sv.grey700)),
                  ]),
                ),
              ]),
              const Padding(padding: EdgeInsets.symmetric(vertical: 10), child: Divider()),
              KeyValue('Payment',
                  o.paid ? 'Paid online' : o.payMethod == PayMethod.cod ? 'Cash on delivery' : 'Not paid'),
              if (o.invoiceGstin != null)
                KeyValue('GSTIN', o.invoiceGstin!, valueStyle: mono.copyWith(fontSize: 14)),
            ]),
          ),
          const SizedBox(height: 20),
          ActionButton('Order again',
              icon: Icons.replay,
              secondary: o.status != OrderStatus.delivered,
              onPressed: () => orderAgain(context, o)),
          const SizedBox(height: 10),
          if (o.hasInvoice) ...[
            // ponytail: the server makes this PDF (docs/backend.md §7.8). Open its link here later.
            OutlinedButton.icon(
                onPressed: () => toast(context, 'Invoices work once the backend is ready. The server makes the PDF.'),
                icon: const Icon(Icons.download_outlined, size: 20),
                label: const Text('Download GST invoice')),
            const SizedBox(height: 10),
          ],
          OutlinedButton.icon(
              onPressed: () => whatsApp(context, 'Hi, I need help with order $number.'),
              icon: const Icon(Icons.chat_outlined, size: 20, color: Sv.whatsapp),
              label: const Text('Get help on WhatsApp')),
          if (o.buyerCanCancel) ...[
            const SizedBox(height: 10),
            OutlinedButton(onPressed: () => _cancel(context), child: const Text('Cancel order')),
          ],
        ]),
      ),
    );
  }
}

class _CancelSheet extends StatefulWidget {
  const _CancelSheet(this.reasons, this.cancel);
  final List<String> reasons;
  final Future<void> Function(String reason) cancel;
  @override
  State<_CancelSheet> createState() => _CancelSheetState();
}

class _CancelSheetState extends State<_CancelSheet> {
  String? _reason;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.only(bottom: 16),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Text('Why are you cancelling?', style: t.headlineSmall)),
          const SizedBox(height: 8),
          RadioGroup<String>(
            groupValue: _reason,
            onChanged: (r) => setState(() => _reason = r),
            child: Column(children: [
              for (final r in widget.reasons) RadioListTile(value: r, title: Text(r, style: t.bodyLarge)),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              ActionButton('Cancel this order',
                  onPressed: _reason == null
                      ? null
                      : () async {
                          await widget.cancel(_reason!);
                          if (context.mounted) Navigator.pop(context, true);
                        }),
              const SizedBox(height: 10),
              OutlinedButton(onPressed: () => Navigator.pop(context), child: const Text('Keep the order')),
            ]),
          ),
        ]),
      ),
    );
  }
}

/// Where the order is, on the dark part of its page. The wire grows from step to step, with the delivery
/// details at Dispatched, and lights the lamp when it is delivered.
class OrderTimeline extends StatelessWidget {
  const OrderTimeline(this.order, {super.key});
  final Order order;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final done = order.events;
    // Out for delivery is optional, so it is not promised in advance.
    final ahead = order.status == OrderStatus.cancelled
        ? const <OrderStatus>[]
        : [
            for (final s in const [
              OrderStatus.placed,
              OrderStatus.confirmed,
              OrderStatus.packed,
              OrderStatus.dispatched,
              OrderStatus.delivered,
            ])
              if (s.index > order.status.index) s
          ];
    final d = order.delivery;
    final small = t.bodyMedium!.copyWith(color: Sv.grey300);

    return IconButtonTheme(
      data: IconButtonThemeData(style: IconButton.styleFrom(foregroundColor: Sv.white)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Semantics(
            header: true,
            child: Text(orderHeadline(order.status), style: t.headlineLarge!.copyWith(fontSize: 32, color: Sv.white))),
        const SizedBox(height: 6),
        Text(orderWhen(order), style: t.bodyLarge!.copyWith(color: Sv.grey300)),
        const SizedBox(height: 26),
        TweenAnimationBuilder(
          tween: Tween(begin: 0.0, end: done.length.toDouble()),
          duration: motion(context, 300 + 180 * done.length),
          curve: Curves.easeOutCubic,
          builder: (_, v, _) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (final (i, e) in done.indexed)
              _step(
                e.status,
                (v - i).clamp(0, 1),
                first: i == 0,
                now: i == done.length - 1,
                last: i == done.length - 1 && ahead.isEmpty,
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(e.status.label, style: t.titleSmall!.copyWith(fontSize: 16.5, color: Sv.white)),
                  Text(dateTimeIst(e.at), style: small),
                  if (e.note != null) Text(e.note!, style: small),
                  if (e.status == OrderStatus.dispatched && d != null) ...[
                    const SizedBox(height: 8),
                    Text('${d.method}: ${d.carrier}', style: small.copyWith(color: Sv.white)),
                    Row(children: [
                      Flexible(
                          child: Text(d.trackingNumber, style: mono.copyWith(fontSize: 14, color: Sv.white))),
                      CopyButton(d.trackingNumber, 'Tracking number'),
                    ]),
                    if (order.status != OrderStatus.delivered)
                      Text('Expected by ${dateIst(d.expected)}', style: small.copyWith(color: Sv.white)),
                  ],
                ]),
              ),
            for (final (i, s) in ahead.indexed)
              _step(s, 0,
                  last: i == ahead.length - 1,
                  child: Text(s.label,
                      semanticsLabel: '${s.label}, not yet',
                      style: t.bodyLarge!.copyWith(fontSize: 16.5, color: Sv.grey400))),
          ]),
        ),
      ]),
    );
  }

  Widget _step(OrderStatus s, double v,
          {required Widget child, bool first = false, bool now = false, bool last = false}) =>
      CustomPaint(
        painter: _WireStep(s, v, first: first, now: now, last: last),
        child: Padding(
            padding: EdgeInsets.fromLTRB(46, 4, 0, last ? 12 : 0),
            child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: last ? 40 : 62),
                child: Padding(padding: EdgeInsets.only(bottom: last ? 0 : 16), child: child))),
      );
}

/// The piece of wire next to one step.
class _WireStep extends CustomPainter {
  const _WireStep(this.status, this.v, {required this.first, required this.now, required this.last});
  final OrderStatus status;

  /// How far the wire has come here: 0 is not yet, 1 is on to the next step.
  final double v;
  final bool first, now, last;

  @override
  void paint(Canvas c, Size s) {
    const x = 16.0, y = 16.0, r = 12.0;
    final red = wireColours['Red']!, reached = v > 0, bulb = status == OrderStatus.delivered;
    final dots = Paint()..color = Sv.grey500;
    void wire(double from, double to) => paintWire(c, Path()..moveTo(x, from)..lineTo(x, to), red, 8);

    if (reached && !first) wire(-1, y);
    if (!last) {
      final far = now ? min(y + r + 12, s.height) : s.height + 1;
      final end = y + (far - y) * v;
      if (reached) {
        wire(y, end);
        if (now) paintTip(c, Offset(x, end), pi / 2, 8, 9);
      }
      for (var d = reached ? end + 18 : y + r + 7; d < s.height; d += 9) {
        c.drawCircle(Offset(x, d), 1.6, dots);
      }
    }
    if (bulb) {
      // Its cap stands under it, so the wire goes in at the top.
      return paintBulb(c, const Offset(x, y - 1), r, lit: reached, line: Sv.grey400);
    }
    if (!reached) {
      c
        ..drawCircle(const Offset(x, y), 7, Paint()..color = Sv.night)
        ..drawCircle(
            const Offset(x, y),
            7,
            dots
              ..style = PaintingStyle.stroke
              ..strokeWidth = 2);
      return;
    }
    final ended = status == OrderStatus.cancelled;
    c
      ..drawCircle(const Offset(x, y), r, Paint()..color = Sv.ivory)
      ..drawPath(
          ended
              ? (Path()..moveTo(x - 4, y - 4)..lineTo(x + 4, y + 4)..moveTo(x + 4, y - 4)..lineTo(x - 4, y + 4))
              : (Path()..moveTo(x - 5, y)..lineTo(x - 1.5, y + 3.8)..lineTo(x + 5, y - 4)),
          Paint()
            ..color = ended ? Sv.grey700 : Sv.red600
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2.6
            ..strokeCap = StrokeCap.round
            ..strokeJoin = StrokeJoin.round);
  }

  @override
  bool shouldRepaint(_WireStep old) =>
      old.v != v || old.status != status || old.now != now || old.last != last || old.first != first;
}

class AddressesScreen extends StatefulWidget {
  const AddressesScreen({super.key});
  @override
  State<AddressesScreen> createState() => _AddressesScreenState();
}

class _AddressesScreenState extends State<AddressesScreen> {
  int _version = 0;

  Future<void> _edit([Address? a]) async {
    if (await push<Address>(context, AddressFormScreen(existing: a)) != null && mounted) {
      setState(() => _version++);
    }
  }

  Future<void> _change(Future<void> Function(StoreApi api) work) async {
    try {
      await work(App.read(context).api);
    } on Exception catch (e) {
      if (mounted) toast(context, errorText(e));
      return;
    }
    if (mounted) setState(() => _version++);
  }

  Future<void> _delete(Address a) async {
    if (!await confirm(context, 'Delete this address?', 'Past orders keep their own copy.', 'Delete')) return;
    await _change((api) => api.deleteAddress(a.id));
  }

  Widget _card(Address a) {
    final t = Theme.of(context).textTheme;
    Widget link(String text, VoidCallback onTap) => TextButton(
        style: const ButtonStyle(
            padding: WidgetStatePropertyAll(EdgeInsets.zero), alignment: Alignment.centerLeft),
        onPressed: onTap,
        child: Text(text, semanticsLabel: '$text ${a.label.isEmpty ? a.line1 : a.label}'));
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Panel(
        padding: const EdgeInsets.fromLTRB(16, 14, 8, 4),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(_placeIcon(a.label), size: 24, color: Sv.grey700),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(a.label.isEmpty ? a.name : a.label, style: t.titleMedium),
              if (a.label.isNotEmpty) Text(a.name, style: t.titleSmall),
              const SizedBox(height: 2),
              Text(addressText(a), style: t.bodyMedium!.copyWith(color: Sv.grey700)),
              Wrap(spacing: 20, children: [
                link('Edit', () => _edit(a)),
                if (!a.isDefault) link('Use as default', () => _change((api) => api.setDefaultAddress(a.id))),
                link('Delete', () => _delete(a)),
              ]),
            ]),
          ),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Addresses')),
        body: Loader(
          dep: _version,
          wholePage: true,
          load: App.read(context).api.addresses,
          builder: (context, list) {
            if (list.isEmpty) {
              return const EmptyState(
                  icon: Icons.add_location_alt_outlined,
                  title: 'No addresses saved yet',
                  text: 'Save your shop, factory or site once. Checkout fills it in for you.');
            }
            final others = list.where((a) => !a.isDefault).toList();
            return PageList(children: [
              const SectionLabel('Checkout starts with', top: 0),
              for (final a in list.where((a) => a.isDefault)) _card(a),
              if (others.isNotEmpty) const SectionLabel('Other addresses', top: 12),
              for (final a in others) _card(a),
            ]);
          },
        ),
        bottomNavigationBar: AnnotatedRegion<SystemUiOverlayStyle>(
          value: phoneBars(Sv.white),
          child: ColoredBox(
          color: Sv.white,
          child: SafeArea(
            child: LayoutBuilder(
              builder: (_, box) => Padding(
                padding: EdgeInsets.symmetric(horizontal: sideMargin(box.maxWidth, 640), vertical: 12),
                child: FilledButton.icon(
                    onPressed: _edit, icon: const Icon(Icons.add, size: 20), label: const Text('Add an address')),
              ),
            ),
          ),
        )),
      );
}

/// What buyers call their places. They can also type their own.
const _places = {
  'Factory': Icons.factory_outlined,
  'Shop': Icons.storefront_outlined,
  'Site': Icons.construction,
  'Home': Icons.home_outlined,
};

IconData _placeIcon(String label) =>
    _places.entries.where((p) => label.toLowerCase().contains(p.key.toLowerCase())).firstOrNull?.value ??
    Icons.location_on_outlined;

/// Pops with the saved address.
class AddressFormScreen extends StatefulWidget {
  const AddressFormScreen({super.key, this.existing});
  final Address? existing;
  @override
  State<AddressFormScreen> createState() => _AddressFormScreenState();
}

class _AddressFormScreenState extends State<AddressFormScreen> with FormSubmit {
  late final Address? _a = widget.existing;
  late final Viewer _viewer = App.read(context).viewer!;
  late final _name = TextEditingController(text: _a?.name ?? _viewer.name);
  late final _mobile = TextEditingController(text: _a?.mobile ?? _viewer.mobile);
  late final _pincode = TextEditingController(text: _a?.pincode);
  late final _city = TextEditingController(text: _a?.city);
  late final _line1 = TextEditingController(text: _a?.line1);
  late final _line2 = TextEditingController(text: _a?.line2);
  late final _label = TextEditingController(text: _a?.label);
  late String _state = _a?.stateCode ?? gujarat;
  late bool _default = _a?.isDefault ?? false;

  @override
  void dispose() {
    for (final c in [_name, _mobile, _pincode, _city, _line1, _line2, _label]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() => submit(() async {
        final saved = await App.read(context).api.saveAddress(Address(
            id: _a?.id ?? '',
            label: _label.text.trim(),
            name: _name.text.trim(),
            mobile: _mobile.text,
            line1: _line1.text.trim(),
            line2: _line2.text.trim(),
            city: _city.text.trim(),
            stateCode: _state,
            pincode: _pincode.text,
            isDefault: _default));
        if (mounted) Navigator.pop(context, saved);
      });

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(_a == null ? 'Add an address' : 'Edit address')),
        body: FormPage(formKey: formKey, banner: banner, children: [
          const SectionLabel('Where is it?', top: 0),
          PlaceFields(_pincode, _city, _state, (v) => _state = v),
          Field('Building, plot or shop number', _line1,
              capitals: TextCapitalization.sentences,
              autofill: const [AutofillHints.streetAddressLine1],
              validator: needs('the building, plot or shop number')),
          Field('Road or area (optional)', _line2,
              capitals: TextCapitalization.sentences, autofill: const [AutofillHints.streetAddressLine2]),
          const SectionLabel('Who receives it?', top: 8),
          Field('Contact name', _name,
              capitals: TextCapitalization.words,
              autofill: const [AutofillHints.name],
              validator: needs('a contact name')),
          Field('Mobile number', _mobile,
              prefix: '+91 ',
              keyboard: TextInputType.phone,
              formatters: digitsOnly,
              maxLength: 10,
              helper: 'We call this number about the delivery.',
              validator: checkMobile),
          const SectionLabel('What do you call it?', top: 8),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final p in _places.entries)
              Choice(
                  label: p.key,
                  icon: p.value,
                  selected: _label.text == p.key,
                  onTap: () => setState(() => _label.text = _label.text == p.key ? '' : p.key)),
          ]),
          const SizedBox(height: 16),
          Field('Or your own name (optional)', _label,
              capitals: TextCapitalization.sentences, maxLength: 40, onChanged: (_) => setState(() {})),
          CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              value: _default,
              // The default moves by choosing another one, so there is always one.
              onChanged: _a?.isDefault ?? false ? null : (v) => setState(() => _default = v!),
              title: const Text('Use as my default address')),
          const SizedBox(height: 16),
          ActionButton('Save address', onPressed: _save),
        ]),
      );
}

class BusinessScreen extends StatelessWidget {
  const BusinessScreen(this.business, {super.key});
  final Business business;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final b = business;
    final quiet = t.bodyMedium!.copyWith(color: Sv.grey600);
    Widget number(String name, String value) => Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(name, style: quiet),
              Text(value, style: mono.copyWith(fontSize: 17)),
            ]),
          ),
          CopyButton(value, name),
        ]);
    return Scaffold(
      appBar: AppBar(title: const Text('Business details')),
      body: PageList(children: [
        Panel(
          padding: const EdgeInsets.fromLTRB(18, 18, 8, 12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(b.name, style: t.headlineLarge),
            const SizedBox(height: 4),
            Text(b.type, style: quiet),
            const SizedBox(height: 16),
            number('GSTIN', b.gstin),
            number('PAN', b.pan),
          ]),
        ),
        const SizedBox(height: 12),
        const Notice('Approved. You see trade prices.', tone: Tone.success, icon: Icons.check_circle_outline),
        const SectionLabel('Business address'),
        Panel(
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Icon(Icons.storefront_outlined, color: Sv.grey700),
          const SizedBox(width: 14),
          Expanded(
              child: Text('${b.address}\n${b.city}, ${states[b.stateCode]} ${b.pincode}', style: t.bodyLarge)),
        ])),
        const SectionLabel('Papers we checked'),
        DocumentRows(b),
        const SectionLabel('Something changed?'),
        Text('Send us the new paper. We check it before we change your account.', style: t.bodyLarge),
        const SizedBox(height: 14),
        WhatsAppButton(() => 'Hi, I need to change the business details of ${b.name}.', label: 'Send it on WhatsApp'),
      ]),
    );
  }
}

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});
  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> with FormSubmit {
  late final _name = TextEditingController(text: App.read(context).viewer!.name);
  late final _email = TextEditingController(text: App.read(context).viewer!.email);

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    super.dispose();
  }

  Future<void> _save() => submit(() async {
        final app = App.read(context);
        app.viewerChanged(await app.api.updateProfile(_name.text.trim(), _email.text.trim()));
        if (mounted) toast(context, 'Saved');
      });

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final viewer = App.of(context).viewer;
    if (viewer == null) return const Scaffold(); // logged out while this page closes
    return Scaffold(
      appBar: AppBar(title: const Text('Profile and password')),
      body: FormPage(formKey: formKey, banner: banner, children: [
        Row(children: [
          Initial(viewer.name),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(viewer.name, style: t.headlineSmall),
              Text(viewer.isTrade ? 'Trade account' : 'Customer account',
                  style: t.bodyMedium!.copyWith(color: Sv.grey600)),
            ]),
          ),
        ]),
        const SectionLabel('Your details'),
        Field('Name', _name, capitals: TextCapitalization.words, validator: needs('your name')),
        Field('Email', _email,
            keyboard: TextInputType.emailAddress,
            helper: 'Order updates come here.',
            serverError: errors['email'],
            validator: checkEmail),
        // Nothing to save until something is different.
        ListenableBuilder(
          listenable: Listenable.merge([_name, _email]),
          builder: (_, _) => ActionButton('Save changes',
              onPressed: _name.text.trim() == viewer.name && _email.text.trim() == viewer.email ? null : _save),
        ),
        const SectionLabel('Log in and safety'),
        PanelRows([
          ListTile(
              minTileHeight: 56,
              leading: const Icon(Icons.phone_android, color: Sv.grey700, size: 22),
              title: Text('+91 ${viewer.mobile}', style: t.bodyLarge),
              subtitle: const Text('You log in with this number.')),
          NavRow(Icons.lock_outline, 'Change password', onTap: () => push(context, const PasswordScreen())),
        ]),
        const SizedBox(height: 28),
        PanelRows([
          NavRow(Icons.delete_outline, 'Delete my account',
              subtitle: 'See first what is removed and what is kept.',
              onTap: () => push(context, const DeleteAccountScreen())),
        ]),
      ]),
    );
  }
}

class PasswordScreen extends StatefulWidget {
  const PasswordScreen({super.key});
  @override
  State<PasswordScreen> createState() => _PasswordScreenState();
}

class _PasswordScreenState extends State<PasswordScreen> with FormSubmit {
  final _current = TextEditingController(), _next = TextEditingController();

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Change password')),
        body: FormPage(formKey: formKey, banner: banner, children: [
          const SectionLabel('1. Show that it is you', top: 0),
          PasswordField('Current password', _current, serverError: errors['current']),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(
                style: const ButtonStyle(
            padding: WidgetStatePropertyAll(EdgeInsets.zero), alignment: Alignment.centerLeft),
                onPressed: () => push(context, const ForgotPasswordScreen()),
                child: const Text('Forgot it? Use an SMS code')),
          ),
          const SectionLabel('2. Choose the new one', top: 16),
          PasswordField('New password', _next, isNew: true),
          ActionButton('Save password',
              onPressed: () => submit(() async {
                    await App.read(context).api.changePassword(_current.text, _next.text);
                    if (!context.mounted) return;
                    toast(context, 'Password changed');
                    Navigator.pop(context);
                  })),
        ]),
      );
}

class DeleteAccountScreen extends StatefulWidget {
  const DeleteAccountScreen({super.key});
  @override
  State<DeleteAccountScreen> createState() => _DeleteAccountScreenState();
}

class _DeleteAccountScreenState extends State<DeleteAccountScreen> with FormSubmit {
  final _password = TextEditingController();

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Delete my account')),
        body: FormPage(formKey: formKey, banner: banner, children: [
          Loader(
            skeleton: const SizedBox(),
            load: App.read(context).api.orders,
            builder: (_, orders) {
              final open = orders
                  .where((o) => o.status != OrderStatus.delivered && o.status != OrderStatus.cancelled)
                  .length;
              return open == 0
                  ? const SizedBox()
                  : Padding(
                      padding: const EdgeInsets.only(bottom: 20),
                      child: Notice(
                          open == 1
                              ? 'One order is not delivered yet. You can no longer follow it here.'
                              : '$open orders are not delivered yet. You can no longer follow them here.',
                          tone: Tone.waiting));
            },
          ),
          const SectionLabel('We remove', top: 0),
          const Panel(
            child: Column(children: [
              Point('Your name, mobile number and email', icon: Icons.close),
              Point('Your saved addresses', icon: Icons.close),
              Point('Your cart', icon: Icons.close),
            ]),
          ),
          const SectionLabel('We keep, because the law requires it', top: 20),
          const Panel(child: Point('Past orders and GST invoices', icon: Icons.receipt_long_outlined)),
          const SizedBox(height: 24),
          PasswordField('Your password', _password, serverError: errors['password']),
          const Padding(
              padding: EdgeInsets.only(bottom: 12), child: Point('This cannot be undone.', icon: Icons.info_outline)),
          ActionButton('Delete my account',
              onPressed: () => submit(() async {
                    final app = App.read(context);
                    await app.deleteAccount(_password.text);
                    if (!context.mounted) return;
                    toast(context, 'Your account is deleted');
                    goToTab(context, 0);
                  })),
          const SizedBox(height: 10),
          OutlinedButton(onPressed: () => Navigator.pop(context), child: const Text('Keep my account')),
        ]),
      );
}
