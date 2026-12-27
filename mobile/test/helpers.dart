import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:siddhi_vinayak/main.dart';
import 'package:siddhi_vinayak/state.dart';
import 'package:siddhi_vinayak/store_api.dart';

/// The app's real fonts and icons, so text takes the space it takes on a phone.
Future<void> loadFonts() async {
  final manifest = jsonDecode(await rootBundle.loadString('FontManifest.json')) as List;
  for (final f in manifest) {
    final loader = FontLoader(f['family'] as String);
    for (final a in f['fonts'] as List) {
      loader.addFont(rootBundle.load(a['asset'] as String));
    }
    await loader.load();
  }
}

Future<AppState> newState({String? login, Map<String, int> cart = const {}, StoreApi? api}) async {
  SharedPreferences.setMockInitialValues({});
  final app = AppState(api ?? StoreApi(latency: Duration.zero));
  if (login != null) await app.signedIn(await app.api.login(login, 'demo1234'));
  for (final e in cart.entries) {
    await app.setQuantity(e.key, e.value);
  }
  return app;
}

Future<void> show(WidgetTester t, AppState app, Widget? home,
    {Size size = const Size(390, 844), double text = 1}) async {
  t.view.devicePixelRatio = 1;
  t.view.physicalSize = size;
  t.platformDispatcher.textScaleFactorTestValue = text;
  addTearDown(t.view.reset);
  addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
  await t.pumpWidget(SvApp(app));
  await t.pumpAndSettle();
  await _loadPictures(t);
  if (home == null) return;
  // Opened over the tabs, as in the app, so it has its back arrow.
  t.state<NavigatorState>(find.byType(Navigator)).push(MaterialPageRoute<void>(builder: (_) => home));
  await t.pumpAndSettle();
}

/// Files load in real time, not in test time. Only the screenshots need to see them.
Future<void> _loadPictures(WidgetTester t) async {
  if (!const bool.fromEnvironment('SHOTS')) return;
  final context = t.element(find.byType(Navigator).first);
  await t.runAsync(() async {
    final all = await AssetManifest.loadFromAssetBundle(rootBundle);
    for (final a in all.listAssets().where((a) => a.startsWith('assets/products/'))) {
      await precacheImage(AssetImage(a), context);
    }
  });
  await t.pumpAndSettle();
}

Future<void> tapText(WidgetTester t, String text, {bool last = false}) async {
  final f = last ? find.text(text).last : find.text(text).first;
  // Long pages build lazily: scroll down until the text exists.
  for (var i = 0; i < 12 && find.text(text).evaluate().isEmpty; i++) {
    await t.drag(find.byWidgetPredicate((w) => w is ScrollView && w.scrollDirection == Axis.vertical).last, const Offset(0, -300), warnIfMissed: false);
    await t.pumpAndSettle();
  }
  await t.ensureVisible(f);
  await t.pumpAndSettle();
  await t.tap(f);
  await t.pumpAndSettle();
}
