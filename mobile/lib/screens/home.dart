
import 'package:flutter/material.dart';

import '../models.dart';
import '../product_art.dart';
import '../product_widgets.dart';
import '../stage.dart';
import '../state.dart';
import '../store_api.dart';
import '../theme.dart';
import '../widgets.dart';
import 'account.dart';
import 'auth.dart';
import 'home_stage.dart';
import 'info.dart';
import 'shop.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int _version = 0; // pulling down loads every part again
  final _pages = PageController();

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  // Two parts of the page need the orders. They share one request.
  Future<List<Order>>? _orders;
  Object? _ordersFor;
  Future<List<Order>> _loadOrders() async {
    final app = App.read(context), now = (app.viewerKey, app.ordersVersion, _version);
    if (_ordersFor != now) {
      _ordersFor = now;
      _orders = app.api.orders();
    }
    try {
      final orders = await _orders!;
      // Not for someone who logged out while it was loading.
      if (app.viewerKey == now.$1) app.openOrder.value = orders.any((o) => o.status.isOpen);
      return orders;
    } catch (_) {
      _ordersFor = null; // so "Try again" asks again
      rethrow;
    }
  }

  // The stage and "Popular products" share one request too.
  Future<List<Product>>? _featured;
  Future<List<Product>>? _onStage;
  Object? _featuredFor;
  Future<List<Product>> _loadFeatured() {
    final app = App.read(context), now = (app.viewerKey, _version);
    if (_featuredFor != now) {
      _featuredFor = now;
      final all = _featured = app.api.featured();
      // The list below says it when they do not load. The stage then only has the name and search.
      _onStage = all.then((list) => list.where((p) => p.inStock).take(5).toList()).catchError((_) {
        _featuredFor = null; // so "Try again" asks again
        return <Product>[];
      });
    }
    return _featured!;
  }

  /// The categories, and the sizes that wire is sold in.
  static Future<(List<Category>, List<String>)> _loadCategories(StoreApi api) async {
    final list = await api.categories();
    final wire = list.where((c) => c.art == 'coil').firstOrNull;
    if (wire == null) return (list, const <String>[]);
    try {
      final page = await api.products(ListQuery(category: wire.slug));
      return (list, [...?page.optionCounts['Size']?.keys]..sort((a, b) => _sqMm(a).compareTo(_sqMm(b))));
    } on Exception {
      return (list, const <String>[]); // the categories work without them
    }
  }

  Future<void> _refresh() async {
    setState(() => _version++);
    try {
      await App.read(context).refreshCart();
    } on Exception catch (e) {
      if (mounted) toast(context, errorText(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = App.of(context);
    _loadFeatured();
    final media = MediaQuery.of(context);
    return Material(
      color: Sv.ivory,
      child: LayoutBuilder(
        builder: (context, box) {
          final side = sideMargin(box.maxWidth, 1080);
          Widget part(Widget child, {double margin = 0}) => SliverPadding(
            padding: EdgeInsets.symmetric(horizontal: margin),
            sliver: SliverToBoxAdapter(child: child),
          );
          return RefreshIndicator(
            color: Sv.grey900,
            backgroundColor: Sv.white,
            edgeOffset: media.padding.top + 120,
            onRefresh: _refresh,
            child: CustomScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              slivers: [
                // One per viewer: the stage shows prices, and those are only for the one who may see them.
                FutureBuilder(
                  key: ValueKey('s${app.viewerKey}'),
                  future: _onStage,
                  builder: (_, stage) => SliverPersistentHeader(
                    pinned: true,
                    delegate: HomeStage(stage.data, _pages, media: media, side: side),
                  ),
                ),
                if (app.viewer != null)
                  part(
                    Loader(
                      key: ValueKey('o${app.viewerKey}'),
                      dep: (app.ordersVersion, _version),
                      load: _loadOrders,
                      skeleton: const SizedBox(),
                      builder: (_, orders) => _LiveOrder(orders, side),
                    ),
                  ),
                if (app.viewer != null)
                  part(
                    Loader(
                      key: ValueKey('b${app.viewerKey}'),
                      dep: (app.ordersVersion, _version),
                      // The part above already says it when the orders do not load.
                      load: () => _loadOrders().catchError((_) => <Order>[]),
                      skeleton: const SizedBox(),
                      builder: (_, orders) => _BuyAgain(orders, side),
                    ),
                  ),
                part(
                  margin: side,
                  Loader(
                    key: ValueKey('c${app.viewerKey}'),
                    dep: _version,
                    load: () => _loadCategories(app.api),
                    skeleton: const Padding(
                      padding: EdgeInsets.only(top: 8),
                      child: Skeleton(shape: Shape.block, height: 420),
                    ),
                    builder: (_, data) => _Categories(data.$1, data.$2),
                  ),
                ),
                part(
                  margin: side,
                  Loader(
                    key: ValueKey('f${app.viewerKey}'),
                    dep: _version,
                    load: _loadFeatured,
                    skeleton: const SizedBox(),
                    builder: (context, list) => Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const _Heading('Popular products'),
                        ...productGrid(context, box.maxWidth - 2 * side, list),
                      ],
                    ),
                  ),
                ),
                part(margin: side, const _TradeBox()),
                part(RecentlyViewed(side: side, heading: const _Heading('You looked at'))),
                part(
                  margin: side,
                  Loader(
                    dep: _version,
                    load: app.api.brands,
                    skeleton: const SizedBox(),
                    builder: (_, list) => _Brands(list),
                  ),
                ),
                const SliverPadding(padding: EdgeInsets.only(bottom: 40)),
                part(_Contact(side)),
                SliverPadding(padding: EdgeInsets.only(bottom: media.padding.bottom)),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// ponytail: the name in type until the client sends the logo file (docs/info.md Q11).
class Wordmark extends StatelessWidget {
  const Wordmark({super.key, this.onStage = false});

  /// White, on a stage.
  final bool onStage;
  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Siddhi Vinayak Power Solutions',
    excludeSemantics: true,
    child: FittedBox(
      fit: BoxFit.scaleDown,
      alignment: Alignment.centerLeft,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Siddhi Vinayak',
            style: TextStyle(
              fontSize: 21,
              height: 1,
              letterSpacing: -.3,
              fontWeight: FontWeight.w700,
              color: onStage ? Sv.white : Sv.red600,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            'Power Solutions',
            style: TextStyle(
              fontSize: 12.5,
              height: 1.1,
              fontWeight: FontWeight.w500,
              color: onStage ? const Color(0xE6FFFFFF) : Sv.grey600,
            ),
          ),
        ],
      ),
    ),
  );
}

/// The name in the logo red, for log in and sign up.
AppBar brandBar({Widget title = const Wordmark()}) => AppBar(title: title);

class _Heading extends StatelessWidget {
  const _Heading(this.text, {this.top = 36});
  final String text;
  final double top;
  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.only(top: top, bottom: 12),
    child: Semantics(header: true, child: Text(text, style: Theme.of(context).textTheme.headlineSmall)),
  );
}

/// What a returning buyer comes for first: where is my order.
class _LiveOrder extends StatelessWidget {
  const _LiveOrder(this.orders, this.side);
  final List<Order> orders;
  final double side;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final o = orders.where((o) => o.status.isOpen).firstOrNull;
    if (o == null) return const SizedBox();
    return Padding(
      padding: EdgeInsets.fromLTRB(side, 4, side, 14),
      child: Panel(
        padding: EdgeInsets.zero,
        child: InkWell(
          onTap: () => push(context, OrderScreen(o.number)),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(orderHeadline(o.status), style: t.titleMedium),
                          Text(orderWhen(o), style: t.bodySmall),
                        ],
                      ),
                    ),
                    const Icon(Icons.chevron_right),
                  ],
                ),
                if (o.status != OrderStatus.awaitingPayment) ...[
                  const SizedBox(height: 8),
                  OrderProgress(o.status),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// And second: the same things again.
class _BuyAgain extends StatelessWidget {
  const _BuyAgain(this.orders, this.side);
  final List<Order> orders;
  final double side;
  @override
  Widget build(BuildContext context) {
    final again = {
      for (final o in orders.reversed)
        if (o.status != OrderStatus.cancelled)
          for (final i in o.items) i.sku: i,
    }.values.toList().reversed.take(8);
    if (again.isEmpty) return const SizedBox();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: EdgeInsets.symmetric(horizontal: side),
          child: const _Heading('Buy again', top: 8),
        ),
        Rail(side: side, children: [for (final i in again) _Again(i)]),
        const SizedBox(height: 22),
      ],
    );
  }
}

/// No price here: an old order knows what it cost then, not what it costs now.
class _Again extends StatelessWidget {
  const _Again(this.item);
  final OrderItem item;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final inCart = App.of(context).quantityOf(item.sku);
    return SizedBox(
      width: 232,
      child: Panel(
        padding: const EdgeInsets.fromLTRB(10, 10, 10, 10),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(8),
                  child: SizedBox(width: 68, child: OrderPicture(item)),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        item.name,
                        style: t.titleSmall!.copyWith(fontSize: 13),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                      if (item.variantLabel.isNotEmpty) Text(item.variantLabel, style: t.bodySmall),
                    ],
                  ),
                ),
              ],
            ),
            const Spacer(),
            const SizedBox(height: 10),
            ActionButton(
              inCart > 0 ? 'Add more ($inCart in cart)' : 'Add ${item.quantity} again',
              secondary: true,
              style: const ButtonStyle(
                minimumSize: WidgetStatePropertyAll(Size(0, 44)),
                padding: WidgetStatePropertyAll(EdgeInsets.symmetric(horizontal: 8, vertical: 8)),
                textStyle: WidgetStatePropertyAll(
                  TextStyle(fontFamily: 'DMSans', fontSize: 14, fontWeight: FontWeight.w600),
                ),
              ),
              onPressed: () => App.read(context).setQuantity(item.sku, inCart + item.quantity),
            ),
          ],
        ),
      ),
    );
  }
}

double _sqMm(String size) => double.tryParse(size.split(' ').first) ?? 0;

/// Every category at once. The first is large, and has the wire sizes one tap away.
class _Categories extends StatelessWidget {
  const _Categories(this.list, this.sizes);
  final List<Category> list;
  final List<String> sizes;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      const gap = SizedBox.square(dimension: 10);
      final least = MediaQuery.textScalerOf(context).scale(132); // the longest word fits on one line
      final side = box.maxWidth >= 4 * least + 60; // the large one next to the others
      final two = (side ? box.maxWidth / 2 : box.maxWidth) >= 2 * least + 10;
      final first = list.firstOrNull;
      if (first == null) return const SizedBox();
      final big = _CategoryTile(
        first,
        large: true,
        picture: side ? 190 : 148,
        sizes: first.art == 'coil' ? sizes : const [],
      );
      final rest = [for (final c in list.skip(1)) _CategoryTile(c, large: !two)];
      final others = Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < rest.length; i += two ? 2 : 1) ...[
            if (i > 0) gap,
            if (!two || i + 1 == rest.length)
              rest[i]
            else
              IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Expanded(child: rest[i]),
                    gap,
                    Expanded(child: rest[i + 1]),
                  ],
                ),
              ),
          ],
        ],
      );
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 2, bottom: 4),
            child: Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Semantics(
                  header: true,
                  child: Text('Shop by category', style: Theme.of(context).textTheme.headlineSmall),
                ),
                TextButton(
                  style: TextButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(44, 48)),
                  onPressed: () => push(context, const ListingScreen('All products', ListQuery())),
                  child: const Text('See all products'),
                ),
              ],
            ),
          ),
          if (side)
            IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(child: big),
                  gap,
                  Expanded(child: others),
                ],
              ),
            )
          else ...[
            big,
            gap,
            others,
          ],
        ],
      );
    },
  );
}

class _CategoryTile extends StatelessWidget {
  const _CategoryTile(this.c, {required this.large, this.picture = 112, this.sizes = const []});
  final Category c;
  final bool large;
  final double picture;
  final List<String> sizes;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final words = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(c.name, style: t.headlineSmall!.copyWith(fontSize: large ? 21 : 16.5, height: 1.12)),
        const SizedBox(height: 4),
        Text(
          c.count == 0
              ? 'Made to order'
              : c.children.isNotEmpty
              ? c.children.map((k) => k.name).join(', ')
              : productCount(c.count),
          style: t.bodySmall,
        ),
      ],
    );
    // Black wire: the red coil is the first of the popular products.
    final shot = SizedBox.square(
      dimension: picture,
      child: ExcludeSemantics(child: ProductShot(c.art, colour: 'Black')),
    );
    final door = Tappable(
      onTap: () => openCategory(context, c),
      child: large
          ? Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
              child: Row(
                children: [
                  Expanded(child: words),
                  shot,
                ],
              ),
            )
          : Padding(
              padding: const EdgeInsets.fromLTRB(14, 14, 8, 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  words,
                  const Spacer(),
                  Align(alignment: Alignment.centerRight, child: shot),
                ],
              ),
            ),
    );
    return Panel(
      padding: EdgeInsets.zero,
      color: sizes.isEmpty ? tileOf(c.art == 'flood' ? 'circulator' : c.art, 'Black') : Sv.white,
      child: sizes.isEmpty
          ? door
          : Column(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                door,
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 0, 16, 2),
                      child: Text('Pick a size in sq mm', style: t.titleSmall),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(6, 0, 6, 8),
                      child: Row(
                        children: [
                          for (final s in sizes)
                            Expanded(
                              child: Semantics(
                                container: true,
                                button: true,
                                label: '${c.name}, $s',
                                excludeSemantics: true,
                                onTap: () => _open(context, s),
                                child: Tappable(
                                  radius: 10,
                                  onTap: () => _open(context, s),
                                  child: Padding(
                                    padding: const EdgeInsets.symmetric(vertical: 6),
                                    child: Column(
                                      children: [
                                        // The copper is to scale between the sizes.
                                        WireEnd(_sqMm(s), wireColours['Black']!, size: 44),
                                        Text(s.split(' ').first, style: t.titleSmall!),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ],
                ),
              ],
            ),
    );
  }

  void _open(BuildContext context, String size) => push(
    context,
    ListingScreen(
      c.name,
      ListQuery(
        category: c.slug,
        options: {
          'Size': {size},
        },
      ),
    ),
  );
}

class _TradeBox extends StatelessWidget {
  const _TradeBox();
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final viewer = App.of(context).viewer;
    if (viewer != null) {
      return viewer.isTrade
          ? const Padding(
              padding: EdgeInsets.only(top: 28),
              child: Notice(
                'Trade account: you are seeing trade prices.',
                tone: Tone.trade,
                icon: Icons.storefront_outlined,
              ),
            )
          : const SizedBox();
    }
    return Padding(
      padding: const EdgeInsets.only(top: 28),
      // A sheet of copper: copper always means trade.
      child: Material(
        clipBehavior: Clip.antiAlias,
        borderRadius: BorderRadius.circular(24),
        child: Ink(
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xFFEFC596), Color(0xFFD0905A), Color(0xFFE2AE7A)],
              stops: [0, .62, 1],
            ),
          ),
          child: InkWell(
            onTap: () => push(context, const RetailerSignUpScreen()),
            child: Padding(
              padding: const EdgeInsets.all(18),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Shop owner or contractor?', style: t.headlineSmall!.copyWith(fontSize: 21)),
                        const SizedBox(height: 4),
                        Text('Get trade prices. You need your GSTIN and PAN.', style: t.bodyMedium),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  const Icon(Icons.arrow_forward),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Brands extends StatelessWidget {
  const _Brands(this.list);
  final List<String> list;
  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      const _Heading('Brands'),
      Wrap(
        spacing: 10,
        runSpacing: 10,
        children: [
          for (final b in list)
            Choice(
              label: b,
              selected: false,
              onTap: () => push(context, ListingScreen(b, ListQuery(brands: {b}))),
            ),
        ],
      ),
    ],
  );
}

/// Who we are and how to reach us, at the end of the page.
class _Contact extends StatelessWidget {
  const _Contact(this.side);
  final double side;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Padding(
      padding: EdgeInsets.fromLTRB(side, 0, side, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Powering industries efficiently', style: t.headlineSmall),
          const SizedBox(height: 6),
          Text(companyAddress, style: t.bodyMedium!.copyWith(color: Sv.grey600)),
          const SizedBox(height: 14),
          PanelRows([
            NavRow(Icons.call_outlined, companyPhoneShown, onTap: () => callUs(context)),
            NavRow(Icons.mail_outline, companyEmail, onTap: () => emailUs(context)),
            NavRow(Icons.info_outline, 'About us', onTap: () => push(context, const AboutScreen())),
            NavRow(Icons.description_outlined, 'Policies', onTap: () => push(context, const PoliciesScreen())),
          ]),
          const SizedBox(height: 14),
          Text(
            'Preview app: products are samples and prices are not real.',
            style: t.bodySmall,
          ),
        ],
      ),
    );
  }
}
