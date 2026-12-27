import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'models.dart';
import 'product_art.dart';
import 'rules.dart';
import 'screens/cart.dart';
import 'screens/product.dart';
import 'stage.dart';
import 'state.dart';
import 'theme.dart';
import 'widgets.dart';

// Everything that shows a product or puts one in the cart.

/// Every price in the app goes through here, so the wording never differs.
class PriceBlock extends StatelessWidget {
  const PriceBlock(this.price, {super.key, this.large = false, this.from = false, this.muted = false, this.button});
  final ViewerPrice price;

  /// Next to the amount. The small line under it keeps the whole width.
  final Widget? button;

  /// [from]: other variants cost more. [muted]: out of stock.
  final bool large, from, muted;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final small = t.bodySmall!;
    final p = price;
    final unit = p.unitLabel.replaceAll(' m)', '\u00a0m)'); // keeps "90 m" on one line
    final off = p.mrpPaise == null ? 0 : ((p.mrpPaise! - p.amountPaise) * 100 / p.mrpPaise!).round();
    // min: in the bottom bar a full-height column would cover the whole page.
    final amount = [
      if (p.isTradePrice && large)
        const Padding(padding: EdgeInsets.only(bottom: 6), child: Tag('Trade price', Tone.trade)),
      Text.rich(
        TextSpan(children: [
          if (from) TextSpan(text: 'From ', style: small),
          TextSpan(text: money(p.amountPaise)),
          if (p.plusGst) TextSpan(text: ' + GST', style: large ? t.titleMedium : t.titleSmall),
        ]),
        style: TextStyle(
            fontSize: large ? 32 : 18,
            height: 1.15,
            fontWeight: FontWeight.w600,
            color: muted ? Sv.grey500 : Sv.grey900),
      ),
      if (off > 0)
        Padding(
          padding: const EdgeInsets.only(top: 2),
          child: Text.rich(
            TextSpan(children: [
              TextSpan(
                  text: money(p.mrpPaise!),
                  semanticsLabel: 'MRP ${money(p.mrpPaise!)}',
                  style: TextStyle(
                      decoration: TextDecoration.lineThrough, color: Sv.grey500)),
              TextSpan(
                  text: '  $off% off',
                  style: TextStyle(color: Sv.green, fontWeight: FontWeight.w600)),
            ]),
            style: small,
          ),
        ),
      if (p.retailComparePaise != null)
        Padding(
            padding: const EdgeInsets.only(top: 2),
            child: Text('Retail ${money(p.retailComparePaise!)}', style: small)),
    ];
    return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (button == null)
        ...amount
      else
        Row(children: [
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: amount)),
          const SizedBox(width: 6),
          button!,
        ]),
      Text(
          !p.plusGst
              ? 'incl. GST · $unit'
              : large
                  ? '$unit · ${money(withGst(p.amountPaise, p.gstRateBp))} with GST'
                  : unit,
          style: small),
    ]);
  }
}

class StockLine extends StatelessWidget {
  const StockLine({super.key, required this.inStock, this.onlyLeft});
  final bool inStock;
  final int? onlyLeft;
  @override
  Widget build(BuildContext context) {
    final (text, colour) = !inStock
        ? ('Out of stock', Sv.grey600)
        : onlyLeft != null
            ? ('Only $onlyLeft left', Sv.amber)
            : ('In stock', Sv.green);
    return Row(mainAxisSize: MainAxisSize.min, children: [
      Container(
          width: 8, height: 8, decoration: BoxDecoration(color: colour, shape: BoxShape.circle)),
      const SizedBox(width: 7),
      Flexible(
          child: Text(text, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: colour))),
    ]);
  }
}


bool _priceVaries(Product p) => p.variants.any((v) => v.price.amountPaise != p.cheapest.price.amountPaise);

/// The names of the options a buyer really has to choose between.
List<String> choicesOf(Product p) => [
      for (final name in p.variants.first.options.keys)
        if (valuesOf(p, name).length > 1) name,
    ];
List<String> valuesOf(Product p, String name) =>
    {for (final v in p.variants) ?v.options[name]}.toList();

/// The picture of a product in the first colour it is really sold in.
class ProductPicture extends StatelessWidget {
  const ProductPicture(this.p, {super.key, this.aspect = 1, this.background});
  final Product p;
  final double aspect;

  /// The tile of the product itself unless this says otherwise.
  final Color? background;
  @override
  Widget build(BuildContext context) => ProductPhoto(p.art,
      colour: p.variants.first.options['Colour'],
      aspect: aspect,
      background: background ?? tileOf(p.art, p.variants.first.options['Colour']));
}

/// Opens a product. What the list already knows is shown at once; [from] is the place on the page the
/// picture flies from (one name per place, because a product can be on a page twice).
Future<void> openProduct(BuildContext context, Product p, {String? from}) => push(
    context,
    ProductScreen(p.slug,
        preview: p, previewFor: App.read(context).viewerKey, hero: from == null ? null : (from, p.slug)));

Future<void> openCart(BuildContext context) => push(context, const CartScreen());

/// Colour dots and size ranges: what makes one wire different from the next.
class OptionSummary extends StatelessWidget {
  const OptionSummary(this.p, {super.key});
  final Product p;
  @override
  Widget build(BuildContext context) {
    final names = choicesOf(p);
    if (names.isEmpty) return const SizedBox();
    final text = [for (final n in names) if (n != 'Colour') optionRange(valuesOf(p, n))].join(' · ');
    return Wrap(spacing: 8, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
      if (text.isNotEmpty)
        Text(text,
            style: Theme.of(context).textTheme.bodySmall!
                .copyWith(color: Sv.grey900, fontWeight: FontWeight.w500)),
      if (names.contains('Colour'))
        Semantics(
          label: 'Colours: ${valuesOf(p, 'Colour').join(', ')}',
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            for (final c in valuesOf(p, 'Colour'))
              Container(
                  width: 11,
                  height: 11,
                  margin: const EdgeInsets.only(right: 4),
                  decoration: BoxDecoration(color: wireColours[c] ?? Sv.grey400, shape: BoxShape.circle)),
          ]),
        ),
    ]);
  }
}

/// The small add button. One option: adds one. Several: asks which and how many. Once the product is
/// in the cart it turns dark and shows how many; tapping it then changes that.
class AddTile extends StatefulWidget {
  const AddTile(this.p, {super.key});
  final Product p;
  @override
  State<AddTile> createState() => _AddTileState();
}

class _AddTileState extends State<AddTile> {
  bool _busy = false;

  Future<void> _tap(int inCart) async {
    final p = widget.p;
    if (p.variants.length > 1 || inCart > 0) return showSizes(context, p);
    setState(() => _busy = true);
    try {
      await App.read(context).setQuantity(p.variants.single.id, 1);
      HapticFeedback.lightImpact();
    } on Exception catch (e) {
      if (mounted) toast(context, errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = App.of(context), p = widget.p;
    if (!p.inStock) return const SizedBox();
    final n = p.variants.fold(0, (sum, v) => sum + app.quantityOf(v.id));
    return Semantics(
      container: true, // its own thing to tap, not a part of the card
      button: true,
      onTap: _busy ? null : () => _tap(n),
      label: n > 0
          ? '$n ${p.name} in your cart. Change'
          : p.variants.length > 1
              ? 'Choose options for ${p.name}'
              : 'Add ${p.name} to cart',
      excludeSemantics: true,
      child: AnimatedContainer(
        duration: motion(context),
        curve: svCurve,
        constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
        decoration: BoxDecoration(
            color: n > 0 ? Sv.grey900 : Sv.white,
            border: Border.all(color: n > 0 ? Sv.grey900 : Sv.sandLine),
            borderRadius: BorderRadius.circular(22)),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            borderRadius: BorderRadius.circular(22),
            onTap: _busy ? null : () => _tap(n),
            child: Center(
              widthFactor: 1,
              heightFactor: 1,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 6),
                child: _busy
                    ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2.4))
                    : n > 0
                        ? Pop(n)
                        : const Icon(Icons.add, size: 22, color: Sv.grey900),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// A number that jumps a little when it changes.
class Pop extends StatelessWidget {
  const Pop(this.n, {super.key});
  final int n;
  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
        key: ValueKey(n),
        tween: Tween(begin: 1.4, end: 1.0),
        duration: motion(context),
        curve: svCurve,
        builder: (_, v, child) => Transform.scale(scale: v, child: child),
        child: Text('$n',
            style: const TextStyle(
                fontFamily: 'DMSans',
                color: Sv.white,
                fontWeight: FontWeight.w600)),
      );
}

/// A heart: keeps a product for later.
class SaveButton extends StatelessWidget {
  const SaveButton(this.p, {super.key, this.onDark = false});
  final Product p;
  final bool onDark;
  @override
  Widget build(BuildContext context) {
    final app = App.of(context), saved = app.saved.contains(p.slug);
    return IconButton(
        tooltip: saved ? 'Remove ${p.name} from saved' : 'Save ${p.name} for later',
        onPressed: () {
          HapticFeedback.selectionClick();
          app.toggleSaved(p.slug);
        },
        icon: Icon(saved ? Icons.favorite : Icons.favorite_border,
            size: 22, color: onDark ? Sv.white : saved ? Sv.red600 : Sv.grey700));
  }
}

class ProductCard extends StatelessWidget {
  const ProductCard(this.p, {super.key, this.from, this.aspect = .92});
  final Product p;
  final String? from;

  /// Width to height of the coloured tile.
  final double aspect;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final tile = tileOf(p.art, p.variants.first.options['Colour']);
    final picture = ProductPicture(p, background: Colors.transparent);
    return Tappable(
      radius: 26,
      onTap: () => openProduct(context, p, from: from),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(26),
          child: AspectRatio(
            aspectRatio: aspect,
            child: ColoredBox(
              color: tile,
              child: Stack(children: [
                Positioned.fill(
                  // Room for the round button. A short tile has it at the side.
                  left: aspect < 1 ? 14 : 6,
                  top: 8,
                  right: aspect < 1 ? 14 : 26,
                  bottom: aspect < 1 ? 26 : 10,
                  child: Center(
                      child: Opacity(
                          opacity: p.inStock ? 1 : .45,
                          child: from == null ? picture : Hero(tag: (from!, p.slug), child: picture))),
                ),
                Positioned(right: 0, top: 0, child: SaveButton(p, onDark: isLamp(p.art))),
                Positioned(right: 8, bottom: 8, child: AddTile(p)),
              ]),
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(4, 10, 4, 4),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(p.name,
                style: t.titleSmall!.copyWith(fontSize: 15.5, height: 1.25, letterSpacing: -.1),
                maxLines: 2,
                overflow: TextOverflow.ellipsis),
            const SizedBox(height: 2),
            Text('${p.brand} · ${p.model}', // the model is what tells two lights apart
                maxLines: 2, overflow: TextOverflow.ellipsis, style: t.bodySmall),
            Text(p.keySpecs, style: t.bodySmall, maxLines: 2, overflow: TextOverflow.ellipsis),
            const SizedBox(height: 5),
            OptionSummary(p),
            if (_stock(p) case final stock?) ...[const SizedBox(height: 5), stock],
            const SizedBox(height: 8),
            PriceBlock(p.cheapest.price, from: _priceVaries(p), muted: !p.inStock),
          ]),
        ),
      ]),
    );
  }
}

/// Only when there is something to know. "In stock" on every product says nothing.
Widget? _stock(Product p) {
  final onlyLeft = p.variants.length == 1 ? p.variants.single.onlyLeft : null;
  return p.inStock && onlyLeft == null ? null : StockLine(inStock: p.inStock, onlyLeft: onlyLeft);
}

/// One product per row with its specs, for comparing.
class ProductRow extends StatelessWidget {
  const ProductRow(this.p, {super.key, this.from});
  final Product p;
  final String? from;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final picture = ProductPicture(p, background: Colors.transparent);
    return InkWell(
      onTap: () => openProduct(context, p, from: from),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 14),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Container(
              width: 104,
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(color: tileOf(p.art, p.variants.first.options['Colour']), borderRadius: BorderRadius.circular(22)),
              child: from == null ? picture : Hero(tag: (from!, p.slug), child: picture)),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${p.brand} · ${p.model}', style: t.bodySmall),
                    Text(p.name, style: t.titleMedium),
                  ]),
                ),
                SaveButton(p),
              ]),
              const SizedBox(height: 2),
              Text(p.keySpecs, style: t.bodyMedium!.copyWith(color: Sv.grey600)),
              const SizedBox(height: 4),
              OptionSummary(p),
              const SizedBox(height: 10),
              Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    PriceBlock(p.cheapest.price, from: _priceVaries(p), muted: !p.inStock),
                    if (_stock(p) case final stock?) ...[const SizedBox(height: 4), stock],
                  ]),
                ),
                AddTile(p),
              ]),
            ]),
          ),
        ]),
      ),
    );
  }
}

/// Cards, 2 to 4 across. Two across, a tall tile stands next to a short one, in blocks of four. A long list
/// only builds the blocks near the screen, and they grow with their text. When the text is so large that a
/// price would break over two lines, the cards become full-width rows.
List<Widget> productGrid(BuildContext context, double width, List<Product> items, {String? from}) {
  final across = (width / MediaQuery.textScalerOf(context).scale(230)).ceil().clamp(1, 4);
  if (across == 1) {
    return [for (final p in items) ...[const Divider(), ProductRow(p, from: from)]];
  }
  const gap = SizedBox.square(dimension: 14);
  if (across == 2) {
    Widget column(List<(Product, double)> cards) => Expanded(
        child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisAlignment: cards.length > 1 ? MainAxisAlignment.spaceBetween : MainAxisAlignment.start,
            children: [
              for (final (i, (p, aspect)) in cards.indexed) ...[
                if (i > 0) gap,
                ProductCard(p, from: from, aspect: aspect),
              ],
            ]));
    return [
      for (var i = 0; i < items.length; i += 4)
        Padding(
          padding: EdgeInsets.only(top: i == 0 ? 0 : 20),
          child: IntrinsicHeight(
            child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              column([(items[i], .8), if (i + 2 < items.length) (items[i + 2], 1.02)]),
              gap,
              column([if (i + 1 < items.length) (items[i + 1], 1.02), if (i + 3 < items.length) (items[i + 3], .8)]),
            ]),
          ),
        ),
    ];
  }
  return [
    for (var i = 0; i < items.length; i += across)
      Padding(
        padding: EdgeInsets.only(top: i == 0 ? 0 : 20),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          for (var j = i; j < i + across; j++) ...[
            if (j > i) gap,
            Expanded(child: j < items.length ? ProductCard(items[j], from: from) : const SizedBox()),
          ],
        ]),
      ),
  ];
}

/// A row of small things that scrolls sideways to the edges of the screen.
class Rail extends StatelessWidget {
  const Rail({super.key, required this.children, this.side = 16, this.gap = 12});
  final List<Widget> children;
  final double side, gap;
  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: EdgeInsets.symmetric(horizontal: side),
        child: IntrinsicHeight(
          child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (final (i, c) in children.indexed) ...[if (i > 0) SizedBox(width: gap), c],
          ]),
        ),
      );
}

/// The products with these names, without those that are no longer sold.
/// ponytail: one request per product. Ask for them together when the API can.
Future<List<Product>> productsOf(AppState app, List<String> slugs) async => [
      for (final p in await Future.wait([
        for (final s in slugs)
          app.api.product(s).then<Product?>((p) => p,
              onError: (Object e) => e is ApiError && e.code == 'NOT_FOUND' ? null : throw e),
      ]))
        ?p,
    ];

/// The products opened last on this phone. Nothing at all until there is one.
class RecentlyViewed extends StatelessWidget {
  const RecentlyViewed({super.key, this.side = 16, this.heading = const SectionLabel('Recently viewed')});
  final double side;
  final Widget heading;

  @override
  Widget build(BuildContext context) {
    final app = App.of(context);
    final slugs = app.recentProducts;
    if (slugs.isEmpty) return const SizedBox();
    return Loader<List<Product>>(
      key: ValueKey('r${app.viewerKey}'),
      dep: slugs,
      skeleton: const SizedBox(),
      load: () => productsOf(app, slugs),
      builder: (context, items) => items.isEmpty
          ? const SizedBox()
          : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Padding(padding: EdgeInsets.symmetric(horizontal: side), child: heading),
              Rail(side: side, children: [for (final p in items) _Small(p)]),
            ]),
    );
  }
}

class _Small extends StatelessWidget {
  const _Small(this.p);
  final Product p;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return SizedBox(
      width: 136,
      child: Tappable(
          radius: 22,
          onTap: () => openProduct(context, p, from: 'recent'),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            ClipRRect(
                borderRadius: BorderRadius.circular(22),
                child: Hero(tag: ('recent', p.slug), child: ProductPicture(p, aspect: 1.1))),
            Padding(
              padding: const EdgeInsets.fromLTRB(4, 8, 4, 4),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(p.name, style: t.titleSmall!.copyWith(fontSize: 13), maxLines: 2, overflow: TextOverflow.ellipsis),
                const SizedBox(height: 4),
                Text('${money(p.cheapest.price.amountPaise)}${p.cheapest.price.plusGst ? ' + GST' : ''}',
                    style: t.bodySmall!.copyWith(color: Sv.grey900)),
              ]),
            ),
          ]),
        ),
    );
  }
}

// ───────────── Several sizes at once ─────────────

/// Every size of a product with its own quantity, so a whole wire order is one step.
/// Says what the store changed ("Only 3 in stock"), and with [announce] also that it was added.
Future<void> showSizes(BuildContext context, Product p, {bool announce = false}) async {
  final note = await showModalBottomSheet<String>(
      context: context, isScrollControlled: true, useSafeArea: true, builder: (_) => SizesSheet(p));
  if (note == null || !context.mounted) return;
  if (note.isNotEmpty || announce) {
    toast(context, note.isEmpty ? 'Your cart is updated' : note,
        action: announce ? 'View cart' : null, onAction: () => openCart(context));
  }
}

class SizesSheet extends StatefulWidget {
  const SizesSheet(this.p, {super.key});
  final Product p;
  @override
  State<SizesSheet> createState() => _SizesSheetState();
}

class _SizesSheetState extends State<SizesSheet> {
  late final Map<String, int> _before = {
    for (final v in widget.p.variants) v.id: App.read(context).quantityOf(v.id),
  };
  late final Map<String, int> _now = {..._before};
  late final List<String> _choices = choicesOf(widget.p);
  late final bool _byColour = _choices.contains('Colour') && _choices.length > 1;
  late String? _colour = _byColour ? valuesOf(widget.p, 'Colour').first : null;

  int _count(Iterable<Variant> v) => v.fold(0, (n, v) => n + _now[v.id]!);

  Future<void> _save() async {
    final app = App.read(context);
    String note = '';
    for (final v in widget.p.variants) {
      final want = _now[v.id]!;
      if (want == _before[v.id]) continue;
      await app.setQuantity(v.id, want);
      _before[v.id] = app.quantityOf(v.id); // a second try after an error skips what is done
      if (_before[v.id]! < want) note = 'Only ${_before[v.id]} of ${v.label} in stock.';
    }
    HapticFeedback.lightImpact();
    if (mounted) Navigator.pop(context, note);
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final p = widget.p;
    final rows = _byColour ? p.variants.where((v) => v.options['Colour'] == _colour).toList() : p.variants;
    final count = _count(p.variants), had = _before.values.any((n) => n > 0);
    final changed = p.variants.any((v) => _now[v.id] != _before[v.id]);
    final total = p.variants.fold(0, (sum, v) => sum + v.price.amountPaise * _now[v.id]!);
    String label(Variant v) => _choices.isEmpty
        ? 'Quantity'
        : [for (final n in _choices) if (!(_byColour && n == 'Colour')) v.options[n]].join(' · ');

    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .88),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        Flexible(
          child: ListView(
            shrinkWrap: true,
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
            children: [
              Row(children: [
                ClipRRect(
                    borderRadius: BorderRadius.circular(10),
                    child: SizedBox(
                        width: 72, child: ProductPhoto(p.art, colour: _colour ?? p.variants.first.options['Colour']))),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Semantics(header: true, child: Text(p.name, style: t.titleMedium)),
                    Text(
                        '${p.brand} · ${p.variants.first.price.unitLabel}, ${p.variants.first.price.plusGst ? '+ GST' : 'incl. GST'}',
                        style: t.bodySmall),
                  ]),
                ),
              ]),
              const SizedBox(height: 16),
              if (_byColour) ...[
                Wrap(spacing: 8, runSpacing: 8, children: [
                  for (final c in valuesOf(p, 'Colour'))
                    () {
                      final these = p.variants.where((v) => v.options['Colour'] == c);
                      final n = _count(these);
                      return Choice(
                          label: n == 0 ? c : '$c ($n)',
                          swatch: wireColours[c],
                          selected: c == _colour,
                          crossedOut: !these.any((v) => v.inStock),
                          onTap: () => setState(() => _colour = c));
                    }(),
                ]),
                const SizedBox(height: 14),
              ],
              for (final v in rows) ...[
                const Divider(),
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 10),
                  child: Row(children: [
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(label(v), style: t.titleSmall!.copyWith(fontSize: 15)),
                        Text(money(v.price.amountPaise),
                            style: t.bodyMedium!),
                        if (v.onlyLeft != null) Text('Only ${v.onlyLeft} left', style: t.bodySmall!.copyWith(color: Sv.amber)),
                      ]),
                    ),
                    if (v.inStock || _now[v.id]! > 0)
                      Semantics(
                        container: true,
                        label: label(v),
                        child: QuantityStepper(_now[v.id]!,
                            min: 0,
                            max: v.inStock ? v.onlyLeft ?? 9999 : _now[v.id]!,
                            onChanged: (n) => setState(() => _now[v.id] = n)),
                      )
                    else
                      const StockLine(inStock: false),
                  ]),
                ),
              ],
            ],
          ),
        ),
        const Divider(),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Expanded(
                flex: 5,
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(count == 1 ? '1 item' : '$count items', style: t.bodySmall),
                  // Whole rupees: the exact total, with GST to the paisa, is in the cart.
                  Rolling((total / 100).round() * 100,
                      after: p.variants.first.price.plusGst ? ' + GST' : '', style: t.titleMedium!),
                ]),
              ),
              const SizedBox(width: 12),
              Expanded(
                flex: 6,
                child: ActionButton(
                    had ? (count == 0 ? 'Remove from cart' : 'Update cart') : 'Add to cart',
                    onPressed: changed ? _save : null),
              ),
            ]),
          ),
        ),
      ]),
    );
  }
}

// ───────────── Cart ─────────────

/// The cart with how many things are in it. [solid] on the open tab.
class CartIcon extends StatelessWidget {
  const CartIcon({super.key, this.solid = false});
  final bool solid;
  @override
  Widget build(BuildContext context) {
    final n = App.of(context).cart.count;
    return Badge(
        isLabelVisible: n > 0,
        backgroundColor: Sv.red600,
        textColor: Sv.white,
        offset: const Offset(9, -8), // beside the cart, not on it
        label: DefaultTextStyle.merge(style: const TextStyle(fontSize: 11), child: Pop(n)),
        child: Icon(solid ? Icons.shopping_cart : Icons.shopping_cart_outlined));
  }
}

/// The cart in the top bar. It opens over the page, so Back returns to the same place in the list.
class CartButton extends StatelessWidget {
  const CartButton({super.key});
  @override
  Widget build(BuildContext context) {
    final n = App.of(context).cart.count;
    return IconButton(
        tooltip: n == 0 ? 'Cart, empty' : 'Cart, $n items', onPressed: () => openCart(context), icon: const CartIcon());
  }
}

/// What is in the cart so far, at the bottom of every list. Not there while the cart is empty.
class CartBar extends StatelessWidget {
  const CartBar({super.key});
  @override
  Widget build(BuildContext context) {
    final cart = App.of(context).cart;
    final t = Theme.of(context).textTheme;
    return AnimatedSize(
      duration: motion(context),
      curve: svCurve,
      alignment: Alignment.topCenter,
      child: cart.count == 0
          ? const SizedBox(width: double.infinity)
          : AnnotatedRegion<SystemUiOverlayStyle>(
              value: phoneBars(Sv.ivory),
              child: SafeArea(
                top: false,
                child: Center(
                  heightFactor: 1,
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 440 + 40),
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(20, 6, 20, 2),
                      child: Material(
                        color: Sv.night,
                        borderRadius: BorderRadius.circular(26),
                        clipBehavior: Clip.antiAlias,
                        child: InkWell(
                          onTap: () => openCart(context),
                          child: Column(mainAxisSize: MainAxisSize.min, children: [
                            CurrentPulse(cart.count),
                            Padding(
                              padding: const EdgeInsets.fromLTRB(20, 7, 12, 9),
                              child: Row(children: [
                                Expanded(
                                  // min: a full-height column here would push the list off the screen.
                                  child: Column(
                                      mainAxisSize: MainAxisSize.min,
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(cart.count == 1 ? '1 item' : '${cart.count} items',
                                            style: t.bodySmall!.copyWith(color: Sv.grey300, height: 1.25)),
                                        Rolling(cart.totals.totalPaise,
                                            after: ' with GST',
                                            style: t.titleSmall!.copyWith(fontSize: 16.5, color: Sv.white)),
                                      ]),
                                ),
                                Text('View cart', style: t.titleSmall!.copyWith(fontSize: 15, color: Sv.white)),
                                const Icon(Icons.chevron_right, color: Sv.white),
                              ]),
                            ),
                          ]),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
    );
  }
}
