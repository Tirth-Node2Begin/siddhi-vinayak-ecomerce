import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'product_widgets.dart';
import 'state.dart';
import 'theme.dart';
import 'widgets.dart';

/// The four tabs in a dark pill that floats over the page. The open one is a copper button that stands out
/// of it.
///
/// It is also under lists and search, which lie over the tabs. The raised tab there is the one that Back
/// leads to. It is a Hero, so it stands still while the pages above it change.
class BottomTabs extends StatelessWidget {
  const BottomTabs({super.key, required this.onTap});
  final ValueChanged<int> onTap;

  /// A copper dot while an order is open.
  Widget _withOrder(BuildContext context, IconData icon) => ValueListenableBuilder(
    valueListenable: App.read(context).openOrder,
    builder: (_, open, child) => open
        ? Semantics(
            label: 'You have an open order',
            child: Badge(
              backgroundColor: Sv.copperLight,
              smallSize: 9,
              alignment: const Alignment(1.35, -1),
              child: child,
            ),
          )
        : child!,
    child: Icon(icon),
  );

  static const _icons = [Icons.home, Icons.grid_view_rounded, Icons.shopping_cart, Icons.person];

  @override
  Widget build(BuildContext context) {
    final app = App.of(context);
    return ValueListenableBuilder(
      valueListenable: app.tab,
      builder: (context, tab, _) => AnnotatedRegion<SystemUiOverlayStyle>(
        // The cart has a white bar of its own behind this one.
        value: phoneBars(tab == 2 && app.cart.count > 0 ? Sv.white : Sv.ivory),
        child: Hero(
          tag: 'bottom tabs',
          child: SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 18, 20, 12),
              child: Center(
                heightFactor: 1,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 440),
                  child: Stack(
                    clipBehavior: Clip.none,
                    children: [
                      const Positioned.fill(
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            color: Sv.night,
                            borderRadius: BorderRadius.all(Radius.circular(34)),
                            boxShadow: [BoxShadow(color: Color(0x59140C06), blurRadius: 22, offset: Offset(0, 10))],
                          ),
                        ),
                      ),
                      // The copper button under the open tab.
                      Positioned(
                        left: 0,
                        right: 0,
                        top: -16,
                        child: IgnorePointer(
                          child: ExcludeSemantics(
                            child: AnimatedAlign(
                              alignment: Alignment(-1 + 2 * tab / 3, 0),
                              duration: motion(context, 260),
                              curve: svCurve,
                              child: FractionallySizedBox(
                                widthFactor: .25,
                                child: Center(
                                  child: Container(
                                    width: 60,
                                    height: 60,
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      border: Border.all(color: Sv.night, width: 5),
                                      gradient: const LinearGradient(
                                        begin: Alignment.topLeft,
                                        end: Alignment.bottomRight,
                                        colors: [Color(0xFFEFBE8F), Sv.copper, Color(0xFF9A5A2A)],
                                        stops: [0, .62, 1],
                                      ),
                                    ),
                                    child: AnimatedSwitcher(
                                      duration: motion(context),
                                      child: Icon(_icons[tab], key: ValueKey(tab), size: 25, color: Sv.night),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                      MediaQuery.removePadding(
                        context: context,
                        removeBottom: true,
                        child: NavigationBar(
                          selectedIndex: tab,
                          onDestinationSelected: onTap,
                          destinations: [
                            const NavigationDestination(
                              icon: Icon(Icons.home_outlined),
                              selectedIcon: _Raised(),
                              label: 'Home',
                            ),
                            const NavigationDestination(
                              icon: Icon(Icons.grid_view_outlined),
                              selectedIcon: _Raised(),
                              label: 'Products',
                            ),
                            const NavigationDestination(
                              icon: CartIcon(),
                              selectedIcon: _Raised(),
                              label: 'Cart',
                            ),
                            NavigationDestination(
                              icon: _withOrder(context, Icons.person_outline),
                              selectedIcon: const _Raised(),
                              label: 'Account',
                            ),
                          ],
                        ),
                      ),
                    ],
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

/// The place of the open tab's icon. The icon itself is on the copper button.
class _Raised extends StatelessWidget {
  const _Raised();
  @override
  Widget build(BuildContext context) => const SizedBox.square(dimension: 24);
}

/// What stands under a list: the cart so far, and the tabs.
class ListBar extends StatelessWidget {
  const ListBar({super.key});

  // ponytail: Home, Products and Account close the list. A Navigator per tab would keep it, if buyers miss it.
  static void _go(BuildContext context, int tab) {
    HapticFeedback.selectionClick();
    tab == 2 ? openCart(context) : goToTab(context, tab); // the cart opens over the list, so Back returns to it
  }

  @override
  Widget build(BuildContext context) {
    // A phone on its side has no room for both.
    if (MediaQuery.sizeOf(context).height < 500) return const CartBar();
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        MediaQuery.removePadding(context: context, removeBottom: true, child: const CartBar()),
        BottomTabs(onTap: (i) => _go(context, i)),
      ],
    );
  }
}
