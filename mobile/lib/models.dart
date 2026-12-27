// Shapes the screens use. They follow the API in docs/backend.md §8 and §9.

enum BuyerType { customer, retailer }

enum RetailerStatus { pending, approved, rejected, suspended }

const businessTypes = ['Retail shop', 'Electrical contractor', 'Panel builder', 'Other'];

const documentKinds = {
  'gstCertificate': 'GST certificate',
  'panCard': 'PAN card',
  'shopPhoto': 'Shop or business photo',
  'udyamOrLicence': 'Udyam or trade licence (optional)',
};

class Business {
  const Business({
    required this.name,
    required this.type,
    required this.gstin,
    required this.pan,
    required this.address,
    required this.city,
    required this.stateCode,
    required this.pincode,
    required this.documents,
    this.status = RetailerStatus.pending,
    this.rejectionReason,
  });
  final String name, type, gstin, pan, address, city, stateCode, pincode;

  /// Kind → file name. Buyers never get a link to the file itself.
  final Map<String, String> documents;
  final RetailerStatus status;
  final String? rejectionReason;
}

/// The logged-in buyer. Null means a visitor.
class Viewer {
  const Viewer({
    required this.id,
    required this.name,
    required this.mobile,
    required this.email,
    required this.buyerType,
    this.business,
  });
  final String id, name, mobile, email;
  final BuyerType buyerType;
  final Business? business;
  bool get isTrade => buyerType == BuyerType.retailer;
}

/// One price, worked out by the server for this viewer only (docs/frontend.md §6.4).
class ViewerPrice {
  const ViewerPrice({
    required this.amountPaise,
    required this.plusGst,
    required this.gstRateBp,
    required this.unitLabel,
    this.mrpPaise,
    this.retailComparePaise,
    this.isTradePrice = false,
  });
  final int amountPaise, gstRateBp;
  final bool plusGst, isTradePrice;
  final int? mrpPaise, retailComparePaise;
  final String unitLabel;
}

class Variant {
  const Variant({
    required this.id,
    required this.sku,
    required this.label,
    required this.options,
    required this.price,
    required this.inStock,
    this.onlyLeft,
  });
  final String id, sku, label;
  final Map<String, String> options;
  final ViewerPrice price;
  final bool inStock;

  /// Set only when stock is low ("Only 3 left").
  final int? onlyLeft;
}

class Product {
  const Product({
    required this.slug,
    required this.name,
    required this.brand,
    required this.model,
    required this.category,
    required this.art,
    required this.keySpecs,
    required this.description,
    required this.specs,
    required this.variants,
    this.datasheetUrl,
  });
  final String slug, name, brand, model, category, art, keySpecs, description;
  final String? datasheetUrl;
  final Map<String, String> specs;
  final List<Variant> variants;

  Variant get cheapest =>
      variants.reduce((a, b) => b.price.amountPaise < a.price.amountPaise ? b : a);
  bool get inStock => variants.any((v) => v.inStock);
}

class Category {
  const Category(this.slug, this.name, this.art, this.count, [this.children = const []]);
  final String slug, name, art;
  final int count;
  final List<Category> children;
}

enum Sort {
  relevance('Relevance'),
  priceLow('Price: low to high'),
  priceHigh('Price: high to low'),
  newest('Newest');

  const Sort(this.label);
  final String label;
}

class ListQuery {
  const ListQuery({
    this.category,
    this.within,
    this.q = '',
    this.brands = const {},
    this.options = const {},
    this.minPaise,
    this.maxPaise,
    this.sort = Sort.relevance,
  });
  /// [category] is the page you are on. [within] is the category picked in the filters.
  final String? category, within;
  final String q;
  final Set<String> brands;
  final Map<String, Set<String>> options;
  final int? minPaise, maxPaise;
  final Sort sort;

  int get activeFilters =>
      (within == null ? 0 : 1) +
      brands.length +
      options.values.fold<int>(0, (n, s) => n + s.length) +
      (minPaise != null || maxPaise != null ? 1 : 0);

  ListQuery withSort(Sort s) => ListQuery(
      category: category,
      within: within,
      q: q,
      brands: brands,
      options: options,
      minPaise: minPaise,
      maxPaise: maxPaise,
      sort: s);

  /// A new category starts with clean filters: the old specs may not exist in it.
  ListQuery withCategory(String? slug) => ListQuery(category: category, within: slug, q: q, sort: sort);
  ListQuery withFilters(
          {Set<String>? brands, Map<String, Set<String>>? options, (int?, int?)? price}) =>
      ListQuery(
          category: category,
          within: within,
          q: q,
          sort: sort,
          brands: brands ?? this.brands,
          options: options ?? this.options,
          minPaise: price == null ? minPaise : price.$1,
          maxPaise: price == null ? maxPaise : price.$2);

  /// Every active brand and spec filter with the query you get by taking it away.
  List<(String, ListQuery)> get applied => [
        for (final b in brands) (b, withFilters(brands: {...brands}..remove(b))),
        for (final o in options.entries)
          for (final v in o.value)
            (v, withFilters(options: {...options, o.key: {...o.value}..remove(v)})),
      ];
  ListQuery cleared() => ListQuery(category: category, q: q, sort: sort);
}

class ProductPage {
  const ProductPage(this.items, this.categories, this.brandCounts, this.optionCounts, this.minPaise, this.maxPaise);
  final List<Product> items;

  /// Categories you can narrow down to from this page.
  final List<Category> categories;
  final Map<String, int> brandCounts;
  final Map<String, Map<String, int>> optionCounts;
  final int minPaise, maxPaise;
}

enum CartNotice { priceChanged, outOfStock, onlyFewLeft, unavailable }

class CartLine {
  const CartLine(this.product, this.variant, this.quantity, this.lineTotalPaise, this.notice);
  final Product product;
  final Variant variant;
  final int quantity, lineTotalPaise;
  final CartNotice? notice;
  bool get blocksCheckout => notice == CartNotice.outOfStock || notice == CartNotice.unavailable;
}

class Totals {
  const Totals({
    this.subtotalPaise = 0,
    this.deliveryPaise = 0,
    this.cgstPaise = 0,
    this.sgstPaise = 0,
    this.igstPaise = 0,
    this.roundOffPaise = 0,
  });
  final int subtotalPaise, deliveryPaise, cgstPaise, sgstPaise, igstPaise, roundOffPaise;
  int get gstPaise => cgstPaise + sgstPaise + igstPaise;
  int get totalPaise => subtotalPaise + deliveryPaise + gstPaise + roundOffPaise;
}

class CartView {
  const CartView([this.lines = const [], this.totals = const Totals()]);
  final List<CartLine> lines;
  final Totals totals;
  int get count => lines.fold(0, (n, l) => n + l.quantity);
  bool get canCheckout => lines.isNotEmpty && !lines.any((l) => l.blocksCheckout);
}

class Address {
  const Address({
    required this.id,
    required this.label,
    required this.name,
    required this.mobile,
    required this.line1,
    required this.line2,
    required this.city,
    required this.stateCode,
    required this.pincode,
    this.isDefault = false,
  });
  final String id, label, name, mobile, line1, line2, city, stateCode, pincode;
  final bool isDefault;
}

enum PayMethod { online, cod }

class Quote {
  const Quote(this.totals, this.codAllowed);
  final Totals totals;
  final bool codAllowed;
}

enum OrderStatus {
  awaitingPayment('Awaiting payment'),
  placed('Placed'),
  confirmed('Confirmed'),
  packed('Packed'),
  dispatched('Dispatched'),
  outForDelivery('Out for delivery'),
  delivered('Delivered'),
  cancelled('Cancelled');

  const OrderStatus(this.label);
  final String label;

  /// The buyer still waits for something.
  bool get isOpen => this != delivered && this != cancelled;
}

class OrderEvent {
  const OrderEvent(this.status, this.at, [this.note]);
  final OrderStatus status;
  final DateTime at;
  final String? note;
}

class Delivery {
  const Delivery(this.method, this.carrier, this.trackingNumber, this.expected);
  final String method, carrier, trackingNumber;
  final DateTime expected;
}

class OrderItem {
  const OrderItem(this.name, this.variantLabel, this.sku, this.art, this.quantity, this.totalPaise);
  final String name, variantLabel, sku, art;
  final int quantity, totalPaise;
}

class Order {
  const Order({
    required this.number,
    required this.items,
    required this.totals,
    required this.address,
    required this.payMethod,
    required this.events,
    required this.paid,
    this.invoiceGstin,
    this.delivery,
    this.payBy,
  });
  final String number;
  final List<OrderItem> items;
  final Totals totals;
  final Address address;
  final PayMethod payMethod;
  final List<OrderEvent> events;
  final bool paid;
  final String? invoiceGstin;
  final Delivery? delivery;
  final DateTime? payBy;

  OrderStatus get status => events.last.status;
  bool get buyerCanCancel => status == OrderStatus.placed || status == OrderStatus.confirmed;
  bool get hasInvoice => const {
        OrderStatus.dispatched,
        OrderStatus.outForDelivery,
        OrderStatus.delivered,
      }.contains(status);
}

/// Errors in the shape of docs/backend.md §4.4.
class ApiError implements Exception {
  const ApiError(this.code, this.message, [this.fields = const {}]);
  final String code, message;
  final Map<String, String> fields;
  @override
  String toString() => message;
}
