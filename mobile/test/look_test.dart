import 'dart:io';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:siddhi_vinayak/models.dart';
import 'package:siddhi_vinayak/product_art.dart';
import 'package:siddhi_vinayak/screens/product.dart';
import 'package:siddhi_vinayak/store_api.dart';
import 'package:siddhi_vinayak/theme.dart';

import 'helpers.dart';

double contrast(Color a, Color b) {
  final x = a.computeLuminance() + .05, y = b.computeLuminance() + .05;
  return max(x, y) / min(x, y);
}

void main() {
  setUpAll(loadFonts);

  test('every new pair of text and background can be read (4.5:1)', () {
    const pairs = {
      'grey text on ivory': (Sv.grey600, Sv.ivory),
      'muted text on ivory': (Sv.grey500, Sv.ivory),
      'green on ivory': (Sv.green, Sv.ivory),
      'amber on ivory': (Sv.amber, Sv.ivory),
      'logo red on ivory': (Sv.red600, Sv.ivory),
      'grey text on sand': (Sv.grey600, Sv.sand),
      'trade tag': (Sv.copperInk, Sv.copperBg),
      'ink on the copper sheet, darkest place': (Sv.grey900, Color(0xFFD0905A)),
      'closed tab on the dark bar': (Sv.grey300, Sv.night),
      'open tab on the dark bar': (Sv.white, Sv.night),
      'a step still to come': (Sv.grey400, Sv.night),
      'white on the main button': (Sv.white, Sv.red600),
    };
    for (final e in pairs.entries) {
      expect(contrast(e.value.$1, e.value.$2), greaterThanOrEqualTo(4.5), reason: e.key);
    }
    // Progress is a mark, not text.
    expect(contrast(Sv.copper, Sv.white), greaterThanOrEqualTo(3));
    expect(contrast(Sv.copperLight, Sv.night), greaterThanOrEqualTo(3));
  });

  test('white can be read on every stage', () {
    for (final art in ['coil', 'lsh', 'hffr', 'solar', 'flood', 'circulator', 'cooler', 'sensor', 'panel']) {
      for (final colour in [null, ...wires.containsKey(art) ? wireColours.keys : const <String>[]]) {
        final (a, b, c) = stageOf(art, colour);
        for (final tone in [a, b, c]) {
          expect(contrast(Sv.white, tone), greaterThanOrEqualTo(4.5), reason: '$art $colour');
        }
      }
    }
  });

  // The app shows a small icon when a picture is missing, so no other test would fail.
  test('every product and category has its picture', () async {
    final api = StoreApi(latency: Duration.zero);
    final files = {
      for (final c in await api.categories()) ProductShot(c.art).file,
      for (final p in (await api.products(const ListQuery())).items) ...[
        ProductShot(p.art).file,
        for (final v in p.variants) ...[
          ProductShot(p.art, colour: v.options['Colour']).file,
          if (wires.containsKey(p.art)) ProductShot(p.art, colour: v.options['Colour'], bare: true).file,
        ],
      ],
    };
    expect(files.length, greaterThan(15));
    for (final file in files) {
      expect(File('assets/products/$file.webp').existsSync(), isTrue, reason: file);
    }
  });

  testWidgets('a swipe on Home brings the next product, and its button opens it', (t) async {
    await show(t, await newState(), null);
    final pages = find.byType(PageView);
    await t.drag(pages, const Offset(-400, 0));
    await t.pumpAndSettle();
    expect(t.widget<PageView>(pages).controller!.page, 1);
    await t.tap(find.descendant(of: pages, matching: find.byType(FilledButton)).hitTestable());
    await t.pumpAndSettle();
    expect(find.byType(ProductScreen), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  // Only a real phone has something up there, so the other tests do not see it.
  testWidgets('on Home, nothing of the shop name is behind the clock after scrolling', (t) async {
    t.view.padding = const FakeViewPadding(top: 30);
    await show(t, await newState(), null);
    final call = find.byTooltip('Call us').hitTestable(at: Alignment.topCenter);
    expect(call, findsOneWidget);
    await t.drag(find.byType(CustomScrollView).first, const Offset(0, -52));
    await t.pumpAndSettle();
    expect(call, findsNothing);
    final bar = t.widget<AnnotatedRegion<SystemUiOverlayStyle>>(find
        .descendant(of: find.byType(SliverPersistentHeader), matching: find.byType(AnnotatedRegion<SystemUiOverlayStyle>))
        .first);
    expect(bar.value.statusBarColor, Colors.transparent);
  });

  testWidgets('scrolling the product page leaves its name in the bar', (t) async {
    await show(t, await newState(), const ProductScreen('agni-crf60a-led-flood-light'));
    expect(find.text('AGNI LED Flood Light'), findsOneWidget);
    await t.drag(find.byType(CustomScrollView), const Offset(0, -500));
    await t.pumpAndSettle();
    expect(find.text('AGNI LED Flood Light').hitTestable(), findsOneWidget);
    expect(t.takeException(), isNull);
  });
}
