import 'dart:async';
import 'dart:math';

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
import 'cart.dart';
import 'shop.dart';

/// The words of the page are not wider than this.
const _pageWidth = 860.0;

class ProductScreen extends StatelessWidget {
  const ProductScreen(this.slug, {super.key, this.preview, this.previewFor, this.hero});
  final String slug;

  /// What the list already loaded, so the page opens full. It holds the price of [previewFor], so it
  /// is only shown to that same viewer.
  final Product? preview;
  final String? previewFor;
  final Object? hero;

  @override
  Widget build(BuildContext context) {
    final app = App.of(context);
    return Material(
      color: Sv.ivory,
      child: Loader(
        key: ValueKey(app.viewerKey),
        initial: previewFor == app.viewerKey ? preview : null,
        load: () => app.api.product(slug),
        skeleton: const Scaffold(body: SafeArea(child: Skeleton(shape: Shape.product))),
        builder: (_, p) => _ProductView(p, hero),
      ),
    );
  }
}

class _ProductView extends StatefulWidget {
  const _ProductView(this.p, this.hero);
  final Product p;
  final Object? hero;
  @override
  State<_ProductView> createState() => _ProductViewState();
}

class _ProductViewState extends State<_ProductView> {
  late Variant _v = widget.p.variants.where((v) => v.inStock).firstOrNull ?? widget.p.variants.first;
  int _quantity = 1;
  bool _allSpecs = false, _added = false;
  Timer? _addedTimer;

  Product get p => widget.p;

  @override
  void initState() {
    super.initState();
    final app = App.read(context), slug = p.slug;
    scheduleMicrotask(() => app.sawProduct(slug)); // not while the page is being built
  }

  @override
  void didUpdateWidget(_ProductView old) {
    super.didUpdateWidget(old);
    // Fresh prices and stock came in: keep the chosen option.
    if (old.p != p) _v = p.variants.where((v) => v.id == _v.id).firstOrNull ?? p.variants.first;
  }

  @override
  void dispose() {
    _addedTimer?.cancel();
    super.dispose();
  }

  /// The variant you get by changing one option and keeping the rest where possible.
  Variant _with(String name, String value) {
    final want = {..._v.options, name: value};
    return p.variants.where((v) => want.entries.every((e) => v.options[e.key] == e.value)).firstOrNull ??
        p.variants.firstWhere((v) => v.options[name] == value);
  }

  void _choose(Variant v) => setState(() {
        _v = v;
        _quantity = 1;
        _added = false;
      });

  Future<void> _add() async {
    final app = App.read(context);
    final want = app.quantityOf(_v.id) + _quantity;
    await app.setQuantity(_v.id, want);
    if (!mounted) return;
    final got = app.quantityOf(_v.id);
    HapticFeedback.lightImpact();
    setState(() => _added = true);
    _addedTimer?.cancel();
    _addedTimer = Timer(const Duration(milliseconds: 1500), () => setState(() => _added = false));
    showAdded(context, _v.id, note: got < want ? 'Only $got in stock. Your cart has all of them.' : null);
  }

  /// No price in it: a trade price is only for the shop that got it.
  String get _share => [
        '${p.name}${_v.label.isEmpty ? '' : ', ${_v.label}'}',
        '${p.brand} ${p.model} (${_v.sku})',
        p.keySpecs,
        'Siddhi Vinayak Power Solutions, $companyPhoneShown',
      ].join('\n');

  /// The top edge of the page: ivory, or lit by the lamp above it.
  Color _lip(Color light) => isLamp(p.art) ? Color.lerp(Sv.ivory, light, .8)! : Sv.ivory;

  String get _ask => 'Hi, I want to ask about ${p.name} (${_v.sku})';

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final specs = p.specs.entries.toList();
    final shownSpecs = _allSpecs ? specs : specs.take(8).toList();

    final fade = motion(context);
    final colours = wires.containsKey(p.art) ? valuesOf(p, 'Colour') : const <String>[];
    final screen = MediaQuery.sizeOf(context);
    // A phone on its side has no room for a stage over the page, so the picture stands next to the words.
    final beside = screen.width > screen.height && screen.height < 600;
    final colour = _v.options['Colour'];
    final tones = stageOf(p.art, colour);
    final light = lampLight(_v.options['Colour temperature']);
    final wired = wires.containsKey(p.art) && !beside;
    final sqMm = double.tryParse((_v.options['Size'] ?? '').split(' ').first);
    final side = sideMargin(screen.width, _pageWidth), wireX = screen.width - side - 1;

    Widget stage(double height, double top, double lip) => LayoutBuilder(builder: (_, box) {
          final w = box.maxWidth, bottom = height - lip - (isLamp(p.art) ? 46 : 0);
          // The coil fills 83% of its picture; the rest is room for the loose end.
          final s = min((bottom - top) / (wired ? .84 : 1), w - (wired ? 96 : 60));
          final left = (w - s) / 2 + (colours.length > 1 ? 12 : 0);
          return Stack(fit: StackFit.expand, children: [
            StageProduct(p.art,
                colour: colour,
                at: Rect.fromLTWH(left, top + (bottom - top - s * (wired ? .84 : 1)) / 2 - (wired ? s * .015 : 0), s, s),
                light: light,
                wireSize: sqMm,
                hero: widget.hero,
                label: 'Picture of ${p.name}',
                wire: !wired
                    ? null
                    : (path, from, box) => path
                      ..cubicTo(from.dx + 14, from.dy + (box.height - from.dy) * .5, wireX, from.dy + (box.height - from.dy) * .45,
                          wireX, box.height)),
            // The colours of a wire stand next to it: tap one and the whole page takes that colour.
            if (colours.length > 1)
              Positioned(
                left: 8,
                top: top + (beside ? 2 : 24), // under the Back button
                bottom: lip + 6,
                width: 52,
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Column(children: [
                    for (final c in colours)
                      _ColourDot(c,
                          selected: colour == c,
                          inStock: _with('Colour', c).inStock,
                          onTap: () => _choose(_with('Colour', c))),
                  ]),
                ),
              ),
          ]);
        });

    // Short facts as tiles. What the buyer still has to choose is not a fact.
    final facts = [
      for (final s in p.specs.entries)
        if (s.value.length <= 10 && !s.value.contains('/')) s,
    ].take(4).toList();

    final price = _v.price;
    final buyBox = Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Wrap(alignment: WrapAlignment.spaceBetween, spacing: 12, children: [
        Text('${p.brand} · ${p.model}', style: t.bodyMedium!.copyWith(color: Sv.grey600)),
        Semantics(liveRegion: true, child: StockLine(inStock: _v.inStock, onlyLeft: _v.onlyLeft)),
      ]),
      const SizedBox(height: 4),
      Semantics(header: true, child: Text(p.name, style: t.headlineLarge!.copyWith(fontSize: 28))),
      if (facts.length < 2) ...[
        const SizedBox(height: 4),
        Text(p.keySpecs, style: t.bodyLarge!.copyWith(color: Sv.grey600)),
      ],
      const SizedBox(height: 10),
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(
          child: AnimatedSwitcher(
            duration: fade,
            layoutBuilder: (now, before) => Stack(children: [...before, ?now]),
            child: SizedBox(
                key: ValueKey(_v.id),
                width: double.infinity,
                child: PriceBlock(price, large: true, muted: !_v.inStock)),
          ),
        ),
        SaveButton(p),
        IconButton(
            tooltip: 'Share on WhatsApp',
            onPressed: () => shareOnWhatsApp(context, _share),
            icon: const Icon(Icons.share_outlined, size: 22, color: Sv.grey600)),
      ]),
      for (final name in choicesOf(p))
        if (name != 'Colour' || colours.isEmpty) ...[
          Padding(
            padding: const EdgeInsets.only(top: 18, bottom: 8),
            child: Wrap(alignment: WrapAlignment.spaceBetween, spacing: 12, children: [
              Text(name, style: t.titleSmall),
              if (name == 'Size' && colours.isNotEmpty) Text('Copper drawn to scale', style: t.bodySmall),
            ]),
          ),
          TileGrid(least: 74, [
            for (final value in valuesOf(p, name))
              _OptionTile(value,
                  mark: name == 'Size' && colours.isNotEmpty
                      ? WireEnd(double.tryParse(value.split(' ').first) ?? 1,
                          wireColours[_v.options['Colour']] ?? Sv.grey700,
                          size: 38)
                      : name == 'Colour temperature'
                          ? _LightDot(lampLight(value))
                          : null,
                  price: valuesOf(p, name).map((v) => _with(name, v).price.amountPaise).toSet().length < 2
                      ? null
                      : money(_with(name, value).price.amountPaise),
                  selected: _v.options[name] == value,
                  inStock: _with(name, value).inStock,
                  onTap: () => _choose(_with(name, value))),
          ]),
        ],
      if (p.variants.where((v) => v.inStock).length > 2) ...[
        const SizedBox(height: 12),
        Panel(
          padding: EdgeInsets.zero,
          child: NavRow(Icons.format_list_numbered, 'Order several at once',
              subtitle: 'Every ${choicesOf(p).map((n) => n.toLowerCase()).join(' and ')} with its own quantity',
              onTap: () => showSizes(context, p, announce: true)),
        ),
      ],
      if (facts.length > 1) ...[
        const SizedBox(height: 22),
        TileGrid(least: 74, [for (final s in facts) _Fact(s.key, s.value)]),
      ],
      const SizedBox(height: 8),
      TileGrid(least: 146, const [
        _Promise(Icons.receipt_long_outlined, 'GST invoice with every order'),
        _Promise(Icons.undo, 'You can cancel until we pack it'),
      ]),
      const SizedBox(height: 12),
      Row(children: [
        Expanded(
          child: OutlinedButton.icon(
              onPressed: () => whatsApp(context, _ask),
              icon: const Icon(Icons.chat_outlined, size: 20, color: Sv.whatsapp),
              label: const Text('Ask on WhatsApp')),
        ),
        const SizedBox(width: 8),
        OutlinedButton.icon(
            onPressed: () => callUs(context),
            icon: const Icon(Icons.call_outlined, size: 20),
            label: const Text('Call')),
      ]),
    ]);

    final details = Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const SectionLabel('All details'),
      PanelRows([
        for (final s in shownSpecs)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Expanded(flex: 4, child: Text(s.key, style: t.bodyMedium!.copyWith(color: Sv.grey600))),
              const SizedBox(width: 12),
              Expanded(
                  flex: 6,
                  child: Text(s.value,
                      style: t.bodyMedium!
                          .copyWith(fontWeight: FontWeight.w500))),
            ]),
          ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
          child: Row(children: [
            Expanded(flex: 4, child: Text('SKU', style: t.bodyMedium!.copyWith(color: Sv.grey600))),
            const SizedBox(width: 12),
            Expanded(flex: 6, child: SelectableText(_v.sku, style: mono.copyWith(fontSize: 13))),
          ]),
        ),
      ]),
      if (specs.length > shownSpecs.length)
        TextButton(
            onPressed: () => setState(() => _allSpecs = true), child: const Text('Show all specifications')),
      if (p.datasheetUrl != null) ...[
        const SizedBox(height: 14),
        OutlinedButton.icon(
            onPressed: () => openLink(context, p.datasheetUrl!),
            icon: const Icon(Icons.picture_as_pdf_outlined, size: 20),
            label: const Text('Datasheet (PDF)')),
      ],
      const SectionLabel('About this product'),
      Text(p.description, style: t.bodyLarge),
      _More(p),
    ]);

    final actions = [
      IconButton(
          tooltip: 'Search',
          onPressed: () => push(context, const SearchScreen()),
          icon: const Icon(Icons.search)),
      const CartButton(),
    ];
    return Scaffold(
      appBar: beside ? AppBar(actions: actions) : null,
      body: beside
          ? PageList(maxWidth: 1080, children: [
              Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Expanded(
                    child: ClipRRect(
                        borderRadius: BorderRadius.circular(26),
                        child: AspectRatio(
                            aspectRatio: 1,
                            child: Stack(fit: StackFit.expand, children: [
                              StageBack(tones),
                              LayoutBuilder(builder: (_, box) => stage(box.maxHeight, 16, 16)),
                            ])))),
                const SizedBox(width: 32),
                Expanded(child: buyBox),
              ]),
              details,
            ])
          : CustomScrollView(slivers: [
              _StageBar(name: p.name, tones: tones, lip: _lip(light), actions: actions, stage: stage),
              SliverToBoxAdapter(
                child: Stack(children: [
                  if (isLamp(p.art))
                    // The light falls on the page.
                    Positioned(
                      left: 0,
                      right: 0,
                      top: 0,
                      height: 240,
                      child: DecoratedBox(
                          decoration: BoxDecoration(
                              gradient: LinearGradient(
                                  begin: Alignment.topCenter,
                                  end: Alignment.bottomCenter,
                                  colors: [_lip(light), Sv.ivory]))),
                    ),
                  // The wire runs on beside the words, down to the button in the bar.
                  if (wired)
                    Positioned.fill(
                      child: TweenAnimationBuilder(
                        tween: ColorTween(end: wireColours[colour] ?? Sv.grey700),
                        duration: motion(context, 320),
                        builder: (_, colour, _) => TweenAnimationBuilder(
                          tween: Tween(end: wireWidth(sqMm)),
                          duration: motion(context, 320),
                          curve: svCurve,
                          builder: (_, width, _) => CustomPaint(painter: _WireDown(wireX, colour!, width)),
                        ),
                      ),
                    ),
                  Padding(
                    padding: EdgeInsets.fromLTRB(side, 8, side + (wired ? 22 : 0), 32),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [buyBox, details]),
                  ),
                ]),
              ),
            ]),
      bottomNavigationBar: _v.inStock
          ? BottomBar(
              above: Text.rich(
                TextSpan(children: [
                  TextSpan(
                      text: money(price.amountPaise * _quantity),
                      style: t.titleMedium!),
                  TextSpan(
                      text: '${price.plusGst ? ' + GST' : ' incl. GST'}'
                          '${_quantity > 1 ? ' for $_quantity' : ' ${price.unitLabel}'}'
                          '${_v.label.isEmpty ? '' : ' · ${_v.label}'}'),
                ]),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: t.bodySmall,
              ),
              wire: wired ? (wireColours[colour] ?? Sv.grey700, wireWidth(sqMm)) : null,
              left: QuantityStepper(_quantity,
                  max: _v.onlyLeft ?? 9999, onChanged: (n) => setState(() => _quantity = n)),
              button: ActionButton(_added ? 'Added' : 'Add to cart', onPressed: _add),
            )
          : BottomBar(
              left: Expanded(flex: 5, child: PriceBlock(price, muted: true)),
              button: WhatsAppButton(() => _ask, label: 'Ask when it is back')),
    );
  }
}

/// The stage at the top of the page. Scrolling makes the product smaller, until only its name is left.
class _StageBar extends StatelessWidget {
  const _StageBar(
      {required this.name, required this.tones, required this.lip, required this.actions, required this.stage});
  final String name;
  final Tones tones;

  /// The colour of the page's rounded top edge, which lies over the stage.
  final Color lip;
  final List<Widget> actions;
  final Widget Function(double height, double top, double lip) stage;

  @override
  Widget build(BuildContext context) {
    final screen = MediaQuery.sizeOf(context), top = MediaQuery.paddingOf(context).top;
    final open = max(310, min(screen.width * 1.02, screen.height * .47)).roundToDouble(); // whole, so no line shows under it
    return SliverAppBar(
      pinned: true,
      backgroundColor: tones.$2,
      foregroundColor: Sv.white,
      systemOverlayStyle: phoneBars(Sv.white, light: true),
      expandedHeight: open,
      actions: actions,
      flexibleSpace: LayoutBuilder(
        builder: (context, box) {
          final closed = kToolbarHeight + top;
          final left = ((box.maxHeight - closed) / open).clamp(0.0, 1.0);
          final edge = 28 * (left / .25).clamp(0.0, 1.0);
          return ClipRect(
            child: Stack(children: [
              Positioned(left: 0, right: 0, top: 0, height: open + top, child: StageBack(tones)),
              Positioned(
                left: 0,
                right: 0,
                bottom: -1,
                height: edge + 1,
                child: DecoratedBox(
                    decoration: BoxDecoration(
                        color: lip, borderRadius: BorderRadius.vertical(top: Radius.circular(edge)))),
              ),
              if (left > .1)
                Positioned.fill(
                  child: Opacity(
                      opacity: ((left - .1) / .2).clamp(0.0, 1.0),
                      child: stage(box.maxHeight, top + 34, 28)),
                ),
              if (left < .22)
                Positioned(
                  left: 60,
                  right: 104,
                  top: top,
                  height: kToolbarHeight,
                  child: ExcludeSemantics(
                    child: Opacity(
                      opacity: (1 - left / .22).clamp(0.0, 1.0),
                      child: Align(
                        alignment: Alignment.centerLeft,
                        child: Text(name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.4),
                            style: Theme.of(context)
                                .textTheme
                                .headlineSmall!
                                .copyWith(fontSize: 17.5, color: Sv.white)),
                      ),
                    ),
                  ),
                ),
            ]),
          );
        },
      ),
    );
  }
}

/// The wire beside the words of the page.
class _WireDown extends CustomPainter {
  const _WireDown(this.x, this.colour, this.width);
  final double x, width;
  final Color colour;
  @override
  void paint(Canvas c, Size s) => paintWire(
      c,
      Path()
        ..moveTo(x, -1)
        ..lineTo(x, s.height),
      colour,
      width);
  @override
  bool shouldRepaint(_WireDown old) => old.colour != colour || old.width != width || old.x != x;
}

/// The end of the wire: from the top edge of the bar into the button.
class _PlugIn extends CustomPainter {
  const _PlugIn(this.colour, this.width, this.middle);
  final Color colour;
  final double width;

  /// How far over the lower edge the middle of the button is.
  final double middle;
  @override
  void paint(Canvas c, Size s) {
    final x = s.width - 1, y = s.height - middle;
    paintTip(c, Offset(10, y), pi, width, 11);
    paintWire(
        c,
        Path()
          ..moveTo(x, 0)
          ..lineTo(x, y - 12)
          ..quadraticBezierTo(x, y, x - 12, y)
          ..lineTo(9, y),
        colour,
        width);
  }

  @override
  bool shouldRepaint(_PlugIn old) => old.colour != colour || old.width != width || old.middle != middle;
}

/// The bar that stays at the bottom: what it costs on the left, the one main action on the right.
class BottomBar extends StatelessWidget {
  const BottomBar({super.key, required this.left, required this.button, this.above, this.wire});
  final Widget left, button;

  /// One line over both.
  final Widget? above;

  /// The wire of the page above, with its thickness. Its end goes into the button.
  final (Color, double)? wire;
  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
        value: phoneBars(Sv.white),
        child: DecoratedBox(
        decoration: const BoxDecoration(
            color: Sv.white, border: Border(top: BorderSide(color: Sv.sandLine))),
        child: SafeArea(
          top: false,
          child: Center(
            heightFactor: 1,
            child: ConstrainedBox(
              constraints: BoxConstraints(maxWidth: wire == null ? 1080 : _pageWidth + 32),
              child: Stack(children: [
                if (wire case (final colour, final width))
                  Positioned(
                      right: 16,
                      top: 0,
                      bottom: 0,
                      width: 27,
                      child: CustomPaint(
                          painter: _PlugIn(
                              colour, width, 10 + max(50, 24 + MediaQuery.textScalerOf(context).scale(20)) / 2))),
                Padding(
                padding: EdgeInsets.fromLTRB(16, 10, wire == null ? 16 : 43, 10),
                child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
                  if (above != null) ...[above!, const SizedBox(height: 8)],
                  Row(children: [
                    left,
                    const SizedBox(width: 12),
                    Expanded(flex: 6, child: button),
                  ]),
                ]),
              ),
              ]),
            ),
          ),
        ),
      ));
}

/// One value of an option, with what it costs.
class _OptionTile extends StatelessWidget {
  const _OptionTile(this.value,
      {this.mark, this.price, required this.selected, required this.inStock, required this.onTap});
  final String value;
  final Widget? mark;
  final String? price;
  final bool selected, inStock;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    final ink = selected
        ? (inStock ? Sv.white : Sv.grey300)
        : inStock
            ? Sv.grey900
            : Sv.grey500;
    final i = value.indexOf(' ');
    return Semantics(
      container: true,
      button: true,
      selected: selected,
      onTap: onTap,
      label: '$value${price == null ? '' : ', $price'}${inStock ? '' : ', out of stock'}',
      excludeSemantics: true,
      child: Material(
        color: selected ? Sv.grey900 : Sv.white,
        shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18), side: BorderSide(color: selected ? Sv.grey900 : Sv.white)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(4, 8, 4, 8),
            child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
              ?mark,
              Text.rich(
                TextSpan(children: [
                  TextSpan(
                      text: i < 0 ? value : value.substring(0, i),
                      style: const TextStyle(fontFamily: 'DMSans', fontSize: 17.5, fontWeight: FontWeight.w600)),
                  if (i >= 0) TextSpan(text: value.substring(i), style: const TextStyle(fontSize: 12)),
                ]),
                maxLines: 1,
                style: TextStyle(
                    height: 1.2,
                    color: ink,
                    decoration: inStock ? null : TextDecoration.lineThrough,
                    decorationColor: ink),
              ),
              if (price != null)
                Text(price!,
                    maxLines: 1,
                    style: TextStyle(
                        fontSize: 12.5,
                        height: 1.35,
                        color: selected ? Sv.grey300 : Sv.grey600)),
            ]),
          ),
        ),
      ),
    );
  }
}

/// The light of a lamp, as a small lamp.
class _LightDot extends StatelessWidget {
  const _LightDot(this.colour);
  final Color colour;
  @override
  Widget build(BuildContext context) => Container(
      width: 22,
      height: 22,
      margin: const EdgeInsets.only(bottom: 4),
      decoration: BoxDecoration(color: colour, shape: BoxShape.circle, border: Border.all(color: Sv.sandLine)));
}

/// A colour of a wire, next to its coil.
class _ColourDot extends StatelessWidget {
  const _ColourDot(this.colour, {required this.selected, required this.inStock, required this.onTap});
  final String colour;
  final bool selected, inStock;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Semantics(
        container: true,
        button: true,
        selected: selected,
        onTap: onTap,
        label: 'Colour $colour${inStock ? '' : ', out of stock'}',
        excludeSemantics: true,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: onTap,
          child: SizedBox.square(
            dimension: 48,
            child: Center(
              child: AnimatedContainer(
                duration: motion(context),
                curve: svCurve,
                width: selected ? 38 : 28,
                height: selected ? 38 : 28,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                    color: (wireColours[colour] ?? Sv.grey400).withValues(alpha: inStock ? 1 : .5),
                    shape: BoxShape.circle,
                    border: Border.all(
                        color: selected ? Sv.white : const Color(0x99FFFFFF), width: selected ? 3 : 1.5)),
                child: inStock ? null : const _Strike(),
              ),
            ),
          ),
        ),
      );
}

class _Strike extends StatelessWidget {
  const _Strike();
  @override
  Widget build(BuildContext context) =>
      Transform.rotate(angle: -pi / 4, child: Container(height: 1.8, width: 26, color: Sv.white));
}

class _Fact extends StatelessWidget {
  const _Fact(this.name, this.value);
  final String name, value;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.fromLTRB(6, 10, 6, 10),
        decoration: BoxDecoration(color: Sv.sand, borderRadius: BorderRadius.circular(18)),
        child: MergeSemantics(
          child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(value,
                  style: const TextStyle(
                      fontFamily: 'DMSans', fontSize: 17.5, height: 1.15, fontWeight: FontWeight.w600)),
            ),
            const SizedBox(height: 2),
            Text(name,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodySmall!.copyWith(fontSize: 12, height: 1.25)),
          ]),
        ),
      );
}

class _Promise extends StatelessWidget {
  const _Promise(this.icon, this.text);
  final IconData icon;
  final String text;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: Sv.sand, borderRadius: BorderRadius.circular(18)),
        child: Row(children: [
          Icon(icon, size: 20, color: Sv.copperInk),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: Theme.of(context).textTheme.bodySmall!.copyWith(color: Sv.grey900, height: 1.3))),
        ]),
      );
}

class _More extends StatelessWidget {
  const _More(this.p);
  final Product p;
  @override
  Widget build(BuildContext context) => Loader(
        skeleton: const SizedBox(),
        load: () => App.read(context).api.products(ListQuery(category: p.category)),
        builder: (context, page) {
          final others = page.items.where((x) => x.slug != p.slug).take(4).toList();
          return others.isEmpty
              ? const SizedBox()
              : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const SectionLabel('More from this category', top: 32),
                  LayoutBuilder(builder: (_, box) => Column(children: productGrid(context, box.maxWidth, others))),
                ]);
        },
      );
}
