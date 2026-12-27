import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../models.dart';
import '../product_art.dart';
import '../product_widgets.dart';
import '../rules.dart';
import '../stage.dart';
import '../theme.dart';
import '../widgets.dart';
import 'home.dart';
import 'shop.dart';

/// The start of Home: the name of the shop, search, and one product at a time on a stage in its own
/// colour. Swipe for the next one. When the page scrolls, only search stays.
class HomeStage extends SliverPersistentHeaderDelegate {
  HomeStage(this.items, this.pages, {required this.media, required this.side});

  /// Null while they load. Empty when there is nothing to show: then only the name and search are left.
  final List<Product>? items;
  final PageController pages;
  final MediaQueryData media;
  final double side;

  static const _name = 56.0, _lip = 66.0;
  double get _grow => (media.textScaler.scale(16) - 16).clamp(0, 14);
  double get _search => 64 + _grow;
  double get _slide {
    if (items?.isEmpty ?? false) return 30;
    final h = media.size.height;
    // On its side, a phone shows the words next to the product.
    if (h < 500) return 230 + 3 * _grow;
    return (h * .49).clamp(330, 470) + 4 * _grow;
  }

  @override
  double get maxExtent => media.padding.top + _name + _search + _slide;
  @override
  double get minExtent => media.padding.top + _search;

  Tones _tones(int i) {
    final list = items ?? const [];
    if (list.isEmpty) return stageOf('coil');
    final p = list[i.clamp(0, list.length - 1)];
    return stageOf(p.art, p.variants.first.options['Colour']);
  }

  @override
  Widget build(BuildContext context, double shrink, bool overlaps) {
    final top = media.padding.top, gone = min(shrink, _name);
    final under = top + _name - gone + _search; // where the slides begin to show
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: phoneBars(Sv.ivory, light: true),
      child: Material(
        type: MaterialType.transparency,
        child: ClipRect(
          child: Stack(children: [
            Positioned(
              left: 0,
              right: 0,
              top: 0,
              height: maxExtent,
              child: RepaintBoundary(
                child: AnimatedBuilder(
                  animation: pages,
                  builder: (_, _) {
                    final at = pages.hasClients && pages.position.haveDimensions ? pages.page ?? 0.0 : 0.0;
                    final a = _tones(at.floor()), b = _tones(at.ceil()), v = at - at.floor();
                    return CustomPaint(
                      painter: StageGlow((
                        Color.lerp(a.$1, b.$1, v)!,
                        Color.lerp(a.$2, b.$2, v)!,
                        Color.lerp(a.$3, b.$3, v)!,
                      ), const Alignment(0, .1), 1),
                    );
                  },
                ),
              ),
            ),
            // It goes up and away under the clock, not behind it.
            Positioned(
              left: side,
              right: side - 12,
              top: top,
              height: _name,
              child: ClipRect(
                child: Stack(children: [
                  Positioned(left: 0, right: 0, top: 6 - gone, height: 48, child: const _Name()),
                ]),
              ),
            ),
            // The slides go under the search field, not behind it.
            Positioned(
              left: 0,
              right: 0,
              top: under,
              height: _slide,
              child: ClipRect(
                child: Stack(children: [
                  Positioned(
                    left: 0,
                    right: 0,
                    top: gone - shrink,
                    height: _slide,
                    child: Stack(children: [
                      const Positioned(
                        left: 0,
                        right: 0,
                        bottom: -1,
                        height: _lip + 1,
                        child: DecoratedBox(
                            decoration: BoxDecoration(
                                color: Sv.ivory, borderRadius: BorderRadius.vertical(top: Radius.circular(30)))),
                      ),
                      if (items?.isNotEmpty ?? false) ...[
                        PageView(controller: pages, children: [for (final p in items!) _Slide(p, side, _lip)]),
                        if (items!.length > 1)
                          Positioned(right: side, top: 18, child: _Dots(pages, items!.length)),
                      ],
                    ]),
                  ),
                ]),
              ),
            ),
            Positioned(
              left: side,
              right: side,
              top: top + _name - gone,
              height: _search,
              child: const Center(child: SearchBarButton(onStage: true)),
            ),
          ]),
        ),
      ),
    );
  }

  @override
  bool shouldRebuild(HomeStage old) => old.items != items || old.media != media || old.side != side;
}

class _Name extends StatelessWidget {
  const _Name();
  @override
  Widget build(BuildContext context) => IconTheme.merge(
        data: const IconThemeData(color: Sv.white),
        child: IconButtonTheme(
          data: IconButtonThemeData(style: IconButton.styleFrom(foregroundColor: Sv.white)),
          child: Row(children: [
            const Expanded(child: Wordmark(onStage: true)),
            IconButton(
                tooltip: 'Saved products',
                onPressed: () => push(context, const SavedScreen()),
                icon: const Icon(Icons.favorite_border)),
            IconButton(
                tooltip: 'Call us', onPressed: () => callUs(context), icon: const Icon(Icons.call_outlined)),
            IconButton(
                tooltip: 'WhatsApp us',
                onPressed: () => whatsApp(context, 'Hi, I have a question about your products.'),
                icon: const Icon(Icons.chat_outlined)),
          ]),
        ),
      );
}

class _Dots extends StatelessWidget {
  const _Dots(this.pages, this.count);
  final PageController pages;
  final int count;
  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: pages,
        builder: (_, _) {
          final at = pages.hasClients && pages.position.haveDimensions ? (pages.page ?? 0).round() : 0;
          return Semantics(
            label: 'Product ${at + 1} of $count',
            child: Row(children: [
              for (var i = 0; i < count; i++)
                AnimatedContainer(
                    duration: motion(context),
                    margin: const EdgeInsets.only(left: 5),
                    width: i == at ? 18 : 6,
                    height: 6,
                    decoration: BoxDecoration(
                        color: i == at ? Sv.white : const Color(0x73FFFFFF), borderRadius: BorderRadius.circular(3))),
            ]),
          );
        },
      );
}

/// One product: its short name, itself, and its price with the way to it.
class _Slide extends StatelessWidget {
  const _Slide(this.p, this.side, this.lip);
  final Product p;
  final double side, lip;

  @override
  Widget build(BuildContext context) {
    // The words also stand on the product page, so very large text may stop growing here.
    final scaler = MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.35);
    final t = Theme.of(context).textTheme;
    final cheapest = p.cheapest, price = cheapest.price;
    final from = p.variants.any((v) => v.price.amountPaise != price.amountPaise);
    void open() => openProduct(context, p, from: 'stage');

    Widget title(double size) => FittedBox(
        fit: BoxFit.scaleDown,
        alignment: Alignment.centerLeft,
        child: Text(shortName(p.art) ?? p.name,
            maxLines: 1,
            style: TextStyle(
                fontSize: size, height: 1.05, letterSpacing: -.035 * size, fontWeight: FontWeight.w700, color: Sv.white)));
    final about = Text('${p.brand} ${p.model} · ${p.keySpecs.replaceFirst('${p.model} · ', '')}',
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: t.bodyMedium!.copyWith(fontSize: 15, height: 1.3, color: const Color(0xE6FFFFFF)));
    final amount = Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text.rich(
          TextSpan(children: [
            if (from) const TextSpan(text: 'From ', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w400)),
            TextSpan(text: money(price.amountPaise)),
          ]),
          style: const TextStyle(
              fontSize: 27, height: 1.15, letterSpacing: -.6, fontWeight: FontWeight.w700, color: Sv.white)),
      Text(price.plusGst ? '+ GST, trade price' : 'incl. GST',
          style: t.bodySmall!.copyWith(height: 1.25, color: const Color(0xE6FFFFFF))),
    ]);
    final button = FilledButton(
      style: FilledButton.styleFrom(
          backgroundColor: Sv.white,
          foregroundColor: Sv.grey900,
          padding: const EdgeInsets.symmetric(horizontal: 18),
          minimumSize: const Size(48, 48)),
      onPressed: open,
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Text(choicesOf(p).contains('Size') ? 'Choose a size' : 'See it', style: const TextStyle(fontSize: 15.5)),
        const SizedBox(width: 4),
        const Icon(Icons.chevron_right, size: 20),
      ]),
    );

    return MediaQuery(
      data: MediaQuery.of(context).copyWith(textScaler: scaler),
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        excludeFromSemantics: true, // the button says and does the same
        onTap: open,
        child: LayoutBuilder(builder: (_, box) {
          final w = box.maxWidth, h = box.maxHeight, floor = h - lip;
          final isWire = wires.containsKey(p.art);
          final besides = w >= 600; // the words next to the product
          final words = 12 + scaler.scale(46) * 1.05 + 4 + scaler.scale(15) * 1.3; // over the picture
          final row = max(48.0, scaler.scale(27) * 1.15 + scaler.scale(13) * 1.25) + 14;
          final above = besides ? 6.0 : words + 10, below = floor - (besides ? 16 : row + 8);
          // The coil fills 84% of its picture; the rest is room for the loose end.
          final fill = isWire ? .84 : 1.0;
          final s = min((below - above) / fill, w * (besides ? .46 : .86));
          final middle = besides ? w * .7 : w * (isWire ? .49 : .5);
          final wireX = besides ? min(middle + s * .5, w - side - 10) : w - side - 14;
          final y = floor + lip * .56;
          final at = Rect.fromLTWH(middle - s / 2, above + (below - above - s * fill) / 2, s, s);
          // Off the stage, round the corner, and along the top of the page.
          void along(Path path) => path
            ..lineTo(wireX, y - 22)
            ..quadraticBezierTo(wireX, y, wireX - 22, y)
            ..lineTo(side + 14, y);
          // Anything that is not a wire has its own cord. It comes from behind the product.
          final cord = Path();
          if (!isWire) {
            final from = at.topLeft +
                (switch (p.art) {
                      'flood' => const Offset(.8, .5),
                      'cooler' => const Offset(.6, .84),
                      _ when isLamp(p.art) => const Offset(.9, .31),
                      _ => const Offset(.6, .92),
                    } *
                    s);
            cord
              ..moveTo(from.dx, from.dy)
              ..cubicTo(from.dx + (wireX - from.dx) * .7, from.dy, wireX, from.dy, wireX,
                  min(from.dy + 90, floor - 6));
            along(cord);
          }
          return Stack(children: [
            if (!isWire) Positioned.fill(child: CustomPaint(painter: _Cord(cord))),
            StageProduct(p.art,
                colour: p.variants.first.options['Colour'],
                at: at,
                light: lampLight(p.variants.first.options['Colour temperature']),
                hero: ('stage', p.slug),
                wire: (path, start, _) {
                  path.cubicTo(start.dx + 14, start.dy + 60, wireX, start.dy + 40, wireX, floor - 20);
                  along(path);
                }),
            Positioned.fill(
                child: CustomPaint(painter: _End(Offset(side + 14, y), isWire ? wireWidth(null) : _Cord.width))),
            if (besides)
              Positioned(
                left: side,
                top: 0,
                width: middle - s / 2 - side - 8,
                height: floor,
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerLeft,
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    title(h > 300 ? 60 : 40),
                    const SizedBox(height: 8),
                    ConstrainedBox(constraints: const BoxConstraints(maxWidth: 330), child: about),
                    SizedBox(height: h > 300 ? 28 : 8),
                    amount,
                    SizedBox(height: h > 300 ? 20 : 8),
                    button,
                  ]),
                ),
              )
            else ...[
              Positioned(
                left: side,
                right: side + 80, // the dots
                top: 12,
                child: title(46),
              ),
              Positioned(left: side, right: side, top: 12 + scaler.scale(46) * 1.05 + 4, child: about),
              Positioned(
                left: side,
                right: side + 32,
                top: floor - row,
                height: row - 14,
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerLeft,
                  child: Row(children: [amount, const SizedBox(width: 18), button]),
                ),
              ),
            ],
          ]);
        }),
      ),
    );
  }
}

class _Cord extends CustomPainter {
  const _Cord(this.path);
  final Path path;
  static const width = 7.0;
  @override
  void paint(Canvas c, Size s) => paintWire(c, path, wireColours['Black']!, width);
  @override
  bool shouldRepaint(_Cord old) => true; // only built again when the page changes size
}

class _End extends CustomPainter {
  const _End(this.at, this.width);
  final Offset at;
  final double width;
  @override
  void paint(Canvas c, Size s) => paintTip(c, at, pi, width, 14);
  @override
  bool shouldRepaint(_End old) => old.at != at || old.width != width;
}
