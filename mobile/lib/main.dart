import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'bottom_tabs.dart';
import 'screens/account.dart';
import 'screens/cart.dart';
import 'screens/home.dart';
import 'screens/shop.dart';
import 'state.dart';
import 'store_api.dart';
import 'theme.dart';
import 'widgets.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(SvApp(AppState(StoreApi())));
}

class SvApp extends StatelessWidget {
  const SvApp(this.state, {super.key});
  final AppState state;

  @override
  Widget build(BuildContext context) => App(
        state: state,
        child: MaterialApp(
          title: 'Siddhi Vinayak',
          debugShowCheckedModeBanner: false,
          theme: svTheme(),
          builder: (_, page) =>
              AnnotatedRegion<SystemUiOverlayStyle>(value: phoneBars(Sv.ivory), child: page!),
          home: const Shell(),
        ),
      );
}

/// The four tabs. Each keeps its place when you leave it; tapping the open tab goes to its top.
class Shell extends StatefulWidget {
  const Shell({super.key});
  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> {
  final _scrolls = [for (var i = 0; i < 4; i++) ScrollController()];

  @override
  void dispose() {
    for (final c in _scrolls) {
      c.dispose();
    }
    super.dispose();
  }

  void _tap(int i) {
    final tab = App.read(context).tab;
    if (tab.value != i) {
      HapticFeedback.selectionClick();
      tab.value = i;
      return;
    }
    for (final p in _scrolls[i].positions) {
      motion(context) == Duration.zero
          ? p.jumpTo(0)
          : p.animateTo(0, duration: const Duration(milliseconds: 320), curve: svCurve);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = App.of(context);
    return ValueListenableBuilder(
      valueListenable: app.tab,
      builder: (context, tab, _) => PopScope(
        canPop: tab == 0, // Back goes to Home first, then leaves the app.
        onPopInvokedWithResult: (popped, _) {
          if (!popped) app.tab.value = 0;
        },
        child: AnnotatedRegion<SystemUiOverlayStyle>(
          value: phoneBars(Sv.ivory),
          child: Scaffold(
            extendBody: true, // the page shows around the floating bar
            body: IndexedStack(index: tab, children: [
              for (final (i, page)
                  in const [HomeScreen(), ListingScreen.tab(), CartScreen(), AccountScreen()].indexed)
                TickerMode(
                    enabled: i == tab,
                    child: HeroMode(
                        enabled: i == tab, // the same product may be on a hidden tab
                        child: PrimaryScrollController(controller: _scrolls[i], child: page))),
            ]),
            bottomNavigationBar: BottomTabs(onTap: _tap),
          ),
        ),
      ),
    );
  }
}
