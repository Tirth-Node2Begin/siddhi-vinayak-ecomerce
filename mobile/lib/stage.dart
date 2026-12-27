import 'dart:math';
import 'dart:ui' show PictureRecorder;

import 'package:flutter/material.dart';

import 'product_art.dart';
import 'rules.dart';
import 'theme.dart';
import 'widgets.dart';

// The parts of the look that belong to this shop: the page head, wires and their ends, and small movement.

/// The start of a page that has no product on it: what it is for, next to something from the shop.
class PageHead extends StatelessWidget {
  const PageHead(this.title, {super.key, this.text, this.art, this.below});
  final String title;
  final String? text, art;
  final Widget? below;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    // Large text on a narrow phone needs the whole width.
    final picture = art != null && MediaQuery.textScalerOf(context).scale(16) < MediaQuery.sizeOf(context).width / 17;
    return Panel(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Semantics(
                  header: true, child: Text(title, style: t.headlineLarge)),
              if (text != null) ...[
                const SizedBox(height: 8),
                Text(text!, style: t.bodyLarge!.copyWith(color: Sv.grey600, height: 1.4)),
              ],
            ]),
          ),
          if (picture) ...[
            const SizedBox(width: 8),
            SizedBox.square(dimension: 124, child: ProductShot(art!)),
          ],
        ]),
        ?below,
      ]),
    );
  }
}

/// Steps along a wire. It grows once from the start to the step that is reached. The last step is a bulb,
/// and it lights up when the wire gets there.
class WireLine extends StatelessWidget {
  const WireLine(this.done, {super.key, this.of = 5, this.ends = true});

  /// How many of the [of] steps are behind us.
  final int done, of;

  /// The last step is the end, so the bulb stands there.
  final bool ends;
  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Step $done of $of',
        child: TweenAnimationBuilder(
          tween: Tween(begin: 0.0, end: done.toDouble()),
          duration: motion(context, 260 + 160 * done),
          curve: Curves.easeOutCubic,
          builder: (_, v, _) => CustomPaint(
              size: Size(double.infinity, ends ? 30 : 20), painter: _WireSteps(v, of, ends)),
        ),
      );
}

class _WireSteps extends CustomPainter {
  const _WireSteps(this.at, this.of, this.bulb);
  final double at;
  final int of;
  final bool bulb;

  @override
  void paint(Canvas c, Size s) {
    final y = bulb ? 19.0 : s.height / 2, right = s.width - (bulb ? 14 : 8);
    double x(double step) => 6 + (right - 6) * step / (of - 1);
    final now = x((at - 1).clamp(0, of - 1).toDouble()), done = at > of - .02;
    final dots = Paint()..color = Sv.grey400;
    for (var d = now + 22; d < right - (bulb ? 14 : 2); d += 8) {
      c.drawCircle(Offset(d, y), 1.4, dots);
    }
    if (at > 0) {
      final end = done && bulb ? right - 10 : now + 6;
      paintWire(c, Path()..moveTo(0, y)..lineTo(end, y), wireColours['Red']!, 7);
      if (!(done && bulb)) paintTip(c, Offset(end, y), 0, 7, 9);
    }
    for (var i = 0; i < of - (bulb ? 1 : 0); i++) {
      if (at < i + .98) {
        c.drawCircle(Offset(x(i.toDouble()), y), 3.4, dots);
      } else if (i > 0 || of == 2) {
        c.drawCircle(Offset(x(i.toDouble()), y), 2.6, Paint()..color = Sv.white);
      }
    }
    if (bulb) paintBulb(c, Offset(right, 12), 9, lit: done, line: Sv.grey500);
  }

  @override
  bool shouldRepaint(_WireSteps old) => old.at != at || old.of != of;
}

// ───────────── The wire ─────────────

/// How thick a wire is drawn. A larger size is a thicker wire.
double wireWidth(double? sqMm) => 4 + 5.5 * sqrt(sqMm ?? 1.5);

void paintWire(Canvas c, Path p, Color colour, double width) {
  void line(Path p, Color k, double w) => c.drawPath(
      p,
      Paint()
        ..color = k
        ..style = PaintingStyle.stroke
        ..strokeWidth = w);
  line(p, Color.lerp(colour, const Color(0xFF000000), .36)!, width + 2);
  line(p, colour, width);
  line(p.shift(Offset(-width * .22, -width * .22)), Color.lerp(colour, Sv.white, .3)!, max(1, width * .13));
}

/// The bare copper at the end of a wire. [turn] is where it points: 0 right, pi left.
void paintTip(Canvas c, Offset at, double turn, double width, double length) {
  final w = width * .62;
  c
    ..save()
    ..translate(at.dx, at.dy)
    ..rotate(turn)
    ..drawRect(Rect.fromLTWH(-1, -w / 2, length + 1, w), Paint()..color = const Color(0xFFA8602A))
    ..drawRect(Rect.fromLTWH(-1, -w / 2 + 1, length + 1, w * .4), Paint()..color = const Color(0xFFE3A768))
    ..restore();
}

/// A bulb of radius [r] around [o]. Lit, it shines.
void paintBulb(Canvas c, Offset o, double r, {required bool lit, required Color line}) {
  final stroke = Paint()
    ..color = lit ? const Color(0xFFB07A2A) : line
    ..style = PaintingStyle.stroke
    ..strokeWidth = max(1.3, r * .07)
    ..strokeJoin = StrokeJoin.round;
  final glass = Path()
    ..moveTo(o.dx - r * .48, o.dy + r * 1.18)
    ..cubicTo(o.dx - r * .5, o.dy + r * .84, o.dx - r, o.dy + r * .62, o.dx - r, o.dy)
    ..arcToPoint(Offset(o.dx + r, o.dy), radius: Radius.circular(r))
    ..cubicTo(o.dx + r, o.dy + r * .62, o.dx + r * .5, o.dy + r * .84, o.dx + r * .48, o.dy + r * 1.18)
    ..close();
  if (lit) {
    c.drawCircle(
        o,
        r * 2.3,
        Paint()
          ..shader = const RadialGradient(colors: [Color(0xB3FFD27A), Color(0x00FFD27A)])
              .createShader(Rect.fromCircle(center: o, radius: r * 2.3)));
    c.drawPath(glass, Paint()..color = const Color(0xFFFFE3A3));
  }
  c
    ..drawPath(glass, stroke)
    ..drawPath(
        Path()
          ..moveTo(o.dx - r * .26, o.dy + r * 1.14)
          ..lineTo(o.dx - r * .34, o.dy + r * .1)
          ..lineTo(o.dx - r * .1, o.dy + r * .36)
          ..lineTo(o.dx + r * .1, o.dy + r * .36)
          ..lineTo(o.dx + r * .34, o.dy + r * .1)
          ..lineTo(o.dx + r * .26, o.dy + r * 1.14),
        stroke);
  for (var i = 0; i < 2; i++) {
    final w = r * (.94 - .3 * i);
    c.drawRRect(
        RRect.fromRectAndRadius(
            Rect.fromLTWH(o.dx - w / 2, o.dy + r * (1.28 + .28 * i), w, r * .2), Radius.circular(r * .1)),
        Paint()..color = line);
  }
}

// ───────────── The stage ─────────────

/// The light on the wall of a stage. Drawn small and stretched: at full size, a cheap phone cannot draw
/// it in time while the stage moves (Galaxy A12: 36% of the frames were late, 2% without it).
class StageGlow extends CustomPainter {
  const StageGlow(this.tones, this.centre, this.radius);
  final Tones tones;
  final Alignment centre;
  final double radius;
  @override
  void paint(Canvas c, Size s) {
    if (s.isEmpty) return;
    final small = Size((s.width / 8).ceilToDouble(), (s.height / 8).ceilToDouble()), box = Offset.zero & small;
    final recorder = PictureRecorder();
    Canvas(recorder).drawRect(
        box,
        Paint()
          ..shader = RadialGradient(
              center: centre,
              radius: radius,
              colors: [tones.$1, tones.$2, tones.$3],
              stops: const [0, .42, 1]).createShader(box));
    final picture = recorder.endRecording(), image = picture.toImageSync(small.width.toInt(), small.height.toInt());
    c.drawImageRect(image, box, Offset.zero & s, Paint()..filterQuality = FilterQuality.low);
    image.dispose();
    picture.dispose();
  }

  @override
  bool shouldRepaint(StageGlow old) => old.tones != tones || old.centre != centre || old.radius != radius;
}

/// The colour behind a product. It is as tall as the stage when it is open, and painted once.
class StageBack extends StatelessWidget {
  const StageBack(this.tones, {super.key, this.centre = const Alignment(0, -.1)});
  final Tones tones;
  final Alignment centre;
  @override
  Widget build(BuildContext context) => RepaintBoundary(
        child: AnimatedContainer(
          duration: motion(context, 320),
          decoration: BoxDecoration(
            gradient: RadialGradient(
                center: centre, radius: 1.05, colors: [tones.$1, tones.$2, tones.$3], stops: const [0, .42, 1]),
          ),
        ),
      );
}

/// A product on its stage. A wire runs on from its coil to [wireTo], a lamp throws its light down.
class StageProduct extends StatelessWidget {
  const StageProduct(this.art,
      {super.key, this.colour, required this.at, this.light = Sv.lamplight, this.wire, this.wireSize, this.hero, this.label});
  final String art;
  final String? colour, label;

  /// Where the picture stands, inside the box this widget gets.
  final Rect at;

  /// The rest of the wire, from the place where it leaves the coil.
  final void Function(Path wire, Offset from, Size box)? wire;
  final double? wireSize;
  final Color light;
  final Object? hero;

  @override
  Widget build(BuildContext context) {
    final isWire = wires.containsKey(art) && wire != null;
    final shot = ProductShot(art, colour: colour, bare: isWire);
    final insulation = wireColours[colour ?? wires[art]] ?? Sv.grey700;
    return Stack(children: [
      Positioned.fill(
        child: isWire
            ? TweenAnimationBuilder(
                tween: ColorTween(end: insulation),
                duration: motion(context, 320),
                builder: (_, colour, _) => TweenAnimationBuilder(
                  tween: Tween(end: wireWidth(wireSize)),
                  duration: motion(context, 320),
                  curve: svCurve,
                  builder: (_, width, _) => CustomPaint(painter: _Loose(art, at, colour!, width, wire!)),
                ),
              )
            : CustomPaint(painter: isLamp(art) ? _Beam(art, at, light) : _Ground(at)),
      ),
      Positioned.fromRect(
        rect: at,
        child: Semantics(
            image: label != null,
            label: label,
            child: hero == null ? shot : Hero(tag: hero!, child: shot)),
      ),
    ]);
  }
}

class _Loose extends CustomPainter {
  const _Loose(this.art, this.at, this.colour, this.width, this.wire);
  final String art;
  final Rect at;
  final Color colour;
  final double width;
  final void Function(Path, Offset, Size) wire;
  @override
  void paint(Canvas c, Size s) {
    // Where the wire leaves the coil or the drum in the pictures (design/pictures.py).
    final from = at.topLeft + (art == 'solar' ? const Offset(.8, .78) : const Offset(.852, .5)) * at.width;
    final p = Path()..moveTo(from.dx, from.dy);
    wire(p, from, s);
    paintWire(c, p, colour, width);
  }

  @override
  bool shouldRepaint(_Loose old) => old.at != at || old.colour != colour || old.width != width || old.art != art;
}

/// The light of a lamp: a glow around it, and a beam down to the end of the stage.
class _Beam extends CustomPainter {
  const _Beam(this.art, this.at, this.light);
  final String art;
  final Rect at;
  final Color light;
  @override
  void paint(Canvas c, Size s) {
    Offset p(double x, double y) => at.topLeft + Offset(x, y) * at.width;
    final (a, b, mid) =
        art == 'flood' ? (p(.16, .66), p(.84, .66), p(.5, .44)) : (p(.17, .56), p(.66, .37), p(.4, .47));
    final foot = max(at.width * .62, 150.0);
    final beam = Path()
      ..moveTo(a.dx, a.dy)
      ..lineTo(b.dx, b.dy)
      ..lineTo(mid.dx + foot, s.height)
      ..lineTo(mid.dx - foot, s.height)
      ..close();
    final top = min(a.dy, b.dy);
    c
      ..clipRect(Offset.zero & s)
      ..drawPath(
          beam,
          Paint()
            ..shader = LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [light.withValues(alpha: .72), light.withValues(alpha: .14)])
                .createShader(Rect.fromLTRB(0, top, s.width, s.height)))
      ..drawCircle(
          mid,
          at.width * .52,
          Paint()
            ..shader = RadialGradient(colors: [light.withValues(alpha: .6), light.withValues(alpha: 0)])
                .createShader(Rect.fromCircle(center: mid, radius: at.width * .52)));
  }

  @override
  bool shouldRepaint(_Beam old) => old.at != at || old.light != light || old.art != art;
}

/// The shadow under something that stands.
class _Ground extends CustomPainter {
  const _Ground(this.at);
  final Rect at;
  @override
  void paint(Canvas c, Size s) => c.drawOval(
      Rect.fromCenter(center: at.topLeft + Offset(.5, .955) * at.width, width: at.width * .8, height: at.width * .09),
      Paint()..color = const Color(0x40000000));
  @override
  bool shouldRepaint(_Ground old) => old.at != at;
}

/// The dark card: whose account this is, and an order on its way. Copper rings lie in its corner, like the
/// end of a coil.
class NightCard extends StatelessWidget {
  const NightCard({super.key, required this.child, this.padding = const EdgeInsets.all(22), this.rings = Sv.copper});
  final Widget child;
  final EdgeInsets padding;
  final Color? rings;
  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(26),
        child: DecoratedBox(
          decoration: const BoxDecoration(
              gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [Color(0xFF231C17), Sv.night, Color(0xFF38291D), Sv.night, Color(0xFF0D0B0A)],
                  stops: [0, .42, .58, .74, 1])),
          child: CustomPaint(
            painter: rings == null ? null : _Rings(rings!),
            child: Padding(padding: padding, child: SizedBox(width: double.infinity, child: child)),
          ),
        ),
      );
}

class _Rings extends CustomPainter {
  const _Rings(this.colour);
  final Color colour;
  @override
  void paint(Canvas c, Size s) {
    for (var i = 0; i < 11; i++) {
      c.drawCircle(
          Offset(s.width - 18, s.height - 8),
          38 + i * 13,
          Paint()
            ..color = colour.withValues(alpha: .34 - i * .028)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 5);
    }
  }

  @override
  bool shouldRepaint(_Rings old) => old.colour != colour;
}

/// The contact chip of a trade card, in copper.
class CopperChip extends StatelessWidget {
  const CopperChip({super.key});
  @override
  Widget build(BuildContext context) => const CustomPaint(size: Size(46, 34), painter: _Chip());
}

class _Chip extends CustomPainter {
  const _Chip();
  @override
  void paint(Canvas c, Size s) {
    final box = RRect.fromRectAndRadius(Offset.zero & s, const Radius.circular(7));
    c.drawRRect(
        box,
        Paint()
          ..shader = const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xFFF3C79C), Sv.copper, Color(0xFF8A4F22)],
              stops: [0, .55, 1]).createShader(Offset.zero & s));
    final x = s.width / 3, y = s.height / 3;
    c.drawPath(
        Path()
          ..moveTo(0, y)..lineTo(x, y)..moveTo(0, 2 * y)..lineTo(x, 2 * y)
          ..moveTo(2 * x, y)..lineTo(3 * x, y)..moveTo(2 * x, 2 * y)..lineTo(3 * x, 2 * y)
          ..moveTo(x, 0)..lineTo(x, 3 * y)..moveTo(2 * x, 0)..lineTo(2 * x, 3 * y),
        Paint()
          ..color = const Color(0xFF5E3414)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.2);
  }

  @override
  bool shouldRepaint(_Chip old) => false;
}

/// "Done": a red wire that lays itself into a tick.
class WireTick extends StatelessWidget {
  const WireTick({super.key, this.size = 92});
  final double size;
  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
        tween: Tween(begin: 0.0, end: 1.0),
        duration: motion(context, 760),
        curve: Curves.easeInOutCubic,
        builder: (_, v, _) => CustomPaint(size: Size(size * 1.25, size), painter: _Tick(v)),
      );
}

class _Tick extends CustomPainter {
  const _Tick(this.v);
  final double v;
  @override
  void paint(Canvas c, Size s) {
    final whole = Path()
      ..moveTo(s.width * .08, s.height * .5)
      ..lineTo(s.width * .3, s.height * .76)
      ..quadraticBezierTo(s.width * .36, s.height * .83, s.width * .42, s.height * .75)
      ..lineTo(s.width * .9, s.height * .16);
    final metric = whole.computeMetrics().single, end = metric.getTangentForOffset(metric.length * v)!;
    final w = s.height * .14, start = metric.getTangentForOffset(0)!;
    paintTip(c, start.position, pi - start.angle, w, w);
    paintTip(c, end.position, -end.angle, w, w);
    paintWire(c, metric.extractPath(0, metric.length * v), wireColours['Red']!, w);
  }

  @override
  bool shouldRepaint(_Tick old) => old.v != v;
}

/// The cut end of a wire: copper in its insulation. The copper is to scale between the sizes, so
/// 4 sq mm is seen to be four times 1 sq mm.
class WireEnd extends StatelessWidget {
  const WireEnd(this.sqMm, this.insulation, {super.key, this.size = 26});
  final double sqMm, size;
  final Color insulation;
  @override
  Widget build(BuildContext context) => CustomPaint(size: Size.square(size), painter: _End(sqMm, insulation));
}

class _End extends CustomPainter {
  const _End(this.sqMm, this.insulation);
  final double sqMm;
  final Color insulation;
  @override
  void paint(Canvas c, Size s) {
    final o = s.center(Offset.zero), copper = min(9.0, sqrt(sqMm / pi) * 4.8);
    // Drawn for 26 px.
    c
      ..translate(o.dx, o.dy)
      ..scale(s.width / 26)
      ..translate(-o.dx, -o.dy);
    c
      ..drawCircle(o, copper + 4, Paint()..color = Sv.white)
      ..drawCircle(o, copper + 3.2, Paint()..color = insulation)
      ..drawCircle(o, copper, Paint()..color = const Color(0xFFDB9254));
  }

  @override
  bool shouldRepaint(_End old) => old.sqMm != sqMm || old.insulation != insulation;
}

/// An amount that counts to its new value, so a change in the cart is seen.
class Rolling extends StatelessWidget {
  const Rolling(this.paise, {super.key, required this.style, this.after = ''});
  final int paise;
  final TextStyle style;
  final String after;
  @override
  Widget build(BuildContext context) => Semantics(
        label: '${money(paise)}$after',
        excludeSemantics: true,
        child: TweenAnimationBuilder(
          tween: Tween(end: paise.toDouble()),
          duration: motion(context, 380),
          curve: svCurve,
          // Whole rupees on the way, the exact amount at the end.
          builder: (_, v, _) => Text(
              '${money(v == paise ? paise : (v / 100).round() * 100)}$after',
              style: style),
        ),
      );
}

/// Current that runs once along the top of the cart bar when something is added.
class CurrentPulse extends StatelessWidget {
  const CurrentPulse(this.trigger, {super.key});
  final Object trigger;
  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
        key: ValueKey(trigger),
        tween: Tween(begin: 0.0, end: 1.0),
        duration: motion(context, 620),
        curve: Curves.easeInOutCubic,
        builder: (_, v, _) => SizedBox(
          height: 3,
          width: double.infinity,
          child: v == 1
              ? const ColoredBox(color: Sv.copper)
              : DecoratedBox(
                  decoration: BoxDecoration(
                      gradient: LinearGradient(
                          stops: [0, max(0, v - .01), v, min(1, v + .22), 1],
                          colors: const [Sv.copper, Sv.copper, Color(0xFFFFE9C9), Sv.night, Sv.night]))),
        ),
      );
}

/// Something with a picture that opens a page. It gives way a little under the finger.
class Tappable extends StatefulWidget {
  const Tappable({super.key, required this.onTap, required this.child, this.radius = 14});
  final VoidCallback onTap;
  final Widget child;
  final double radius;
  @override
  State<Tappable> createState() => _TappableState();
}

class _TappableState extends State<Tappable> {
  bool _down = false;
  @override
  Widget build(BuildContext context) => AnimatedScale(
        scale: _down ? .97 : 1,
        duration: motion(context, 140),
        curve: svCurve,
        child: InkWell(
          borderRadius: BorderRadius.circular(widget.radius),
          onHighlightChanged: (v) => setState(() => _down = v),
          onTap: widget.onTap,
          child: widget.child,
        ),
      );
}
