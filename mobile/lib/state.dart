import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'models.dart';
import 'store_api.dart';

/// Who is logged in, and their cart. Screens rebuild when either changes.
class AppState extends ChangeNotifier {
  AppState(this.api) {
    _restoreGuestCart();
    _restoreRecent();
  }

  final StoreApi api;
  Viewer? viewer;
  CartView cart = const CartView();

  /// Bottom bar tab: 0 home, 1 categories, 2 cart, 3 account.
  final tab = ValueNotifier(0);

  /// An order that is not delivered or cancelled yet. Home sets it when it loads the orders.
  final openOrder = ValueNotifier(false);

  /// Changes whenever prices may change. Loaders use it as a key, so nothing keeps the previous
  /// viewer's prices on screen (docs/frontend.md §4.1).
  String get viewerKey => viewer?.id ?? 'visitor';

  static const _key = 'sv_guest_cart';

  /// Variant → quantity only. Never a price.
  Map<String, int> _guest = {};

  Future<void> _restoreGuestCart() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = jsonDecode(prefs.getString(_key) ?? '{}') as Map;
      if (saved.isEmpty || viewer != null || _guest.isNotEmpty) return;
      _guest = saved.cast<String, int>();
      cart = await api.cartPreview(_guest);
    } catch (_) {
      // Unreadable, or a product that no longer exists: start with an empty cart.
      _guest = {};
    }
    notifyListeners();
  }

  Future<void> _saveGuestCart() async =>
      (await SharedPreferences.getInstance()).setString(_key, jsonEncode(_guest));

  /// The last products opened and searches made, newest first. Names only, never a price, and only
  /// on this phone.
  List<String> recentProducts = const [], recentSearches = const [];
  static const _products = 'sv_recent_products', _searches = 'sv_recent_searches';

  Future<void> _restoreRecent() async {
    final prefs = await SharedPreferences.getInstance();
    if (recentProducts.isEmpty) recentProducts = prefs.getStringList(_products) ?? const [];
    if (recentSearches.isEmpty) recentSearches = prefs.getStringList(_searches) ?? const [];
    if (saved.isEmpty) saved = prefs.getStringList(_savedKey) ?? const [];
    notifyListeners();
  }

  static List<String> _first(String x, List<String> list) => [x, ...list.where((o) => o != x)].take(8).toList();

  Future<void> sawProduct(String slug) => _keepRecent(products: _first(slug, recentProducts));
  Future<void> searched(String q) => _keepRecent(searches: _first(q, recentSearches));
  Future<void> clearSearches() => _keepRecent(searches: const []);

  Future<void> _keepRecent({List<String>? products, List<String>? searches}) async {
    recentProducts = products ?? recentProducts;
    recentSearches = searches ?? recentSearches;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setStringList(_products, recentProducts);
    await prefs.setStringList(_searches, recentSearches);
  }

  /// Products kept for later, newest first. On this phone only, and never a price.
  List<String> saved = const [];
  static const _savedKey = 'sv_saved';

  Future<void> toggleSaved(String slug) =>
      _keepSaved(saved.contains(slug) ? ([...saved]..remove(slug)) : [slug, ...saved]);

  Future<void> _keepSaved(List<String> list) async {
    saved = list;
    notifyListeners();
    await (await SharedPreferences.getInstance()).setStringList(_savedKey, list);
  }

  int quantityOf(String variantId) =>
      cart.lines.where((l) => l.variant.id == variantId).firstOrNull?.quantity ?? 0;

  Future<void> setQuantity(String variantId, int quantity) async {
    if (viewer != null) {
      cart = await api.setCartItem(variantId, quantity);
    } else {
      quantity <= 0 ? _guest.remove(variantId) : _guest[variantId] = quantity;
      cart = await api.cartPreview(_guest);
      // Keep what the store allowed, not what was typed.
      _guest = {for (final l in cart.lines) l.variant.id: l.quantity};
      await _saveGuestCart();
    }
    notifyListeners();
  }

  Future<void> refreshCart() async {
    cart = viewer == null ? await api.cartPreview(_guest) : await api.cart();
    notifyListeners();
  }

  /// After login or sign-up: the visitor's cart moves into the account.
  Future<void> signedIn(Viewer v) async {
    viewer = v;
    cart = await api.mergeCart(_guest);
    _guest = {};
    await _saveGuestCart();
    notifyListeners();
  }

  /// Goes up when an order is placed, paid or cancelled, so order lists load again.
  int ordersVersion = 0;
  void ordersChanged() {
    ordersVersion++;
    notifyListeners();
  }

  void viewerChanged(Viewer v) {
    viewer = v;
    notifyListeners();
  }

  Future<void> logout() async {
    await api.logout();
    _signedOut();
  }

  Future<void> deleteAccount(String password) async {
    await api.deleteAccount(password);
    _signedOut();
  }

  void _signedOut() {
    viewer = null;
    openOrder.value = false;
    cart = const CartView();
    // The next person on this phone must not see what this one looked at.
    _keepRecent(products: const [], searches: const []);
    _keepSaved(const []);
  }
}

class App extends InheritedNotifier<AppState> {
  const App({super.key, required AppState state, required super.child}) : super(notifier: state);

  static AppState of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<App>()!.notifier!;

  /// For event handlers: no rebuild subscription.
  static AppState read(BuildContext context) => context.getInheritedWidgetOfExactType<App>()!.notifier!;
}
