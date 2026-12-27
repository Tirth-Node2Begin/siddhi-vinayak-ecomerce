import 'package:flutter/material.dart';

import '../bottom_tabs.dart';
import '../models.dart';
import '../product_art.dart';
import '../product_widgets.dart';
import '../rules.dart';
import '../stage.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

/// Categories with nothing to sell online (panels) are made to order, so they open the enquiry page.
void openCategory(BuildContext context, Category c) => push(
    context, c.count == 0 ? MadeToOrderScreen(c) : ListingScreen(c.name, ListQuery(category: c.slug)));

class SearchBarButton extends StatelessWidget {
  const SearchBarButton({super.key, this.onStage = false});

  /// Glass on a coloured stage. White on a page.
  final bool onStage;
  @override
  Widget build(BuildContext context) => Semantics(
        container: true,
        button: true,
        onTap: () => push(context, const SearchScreen()),
        label: 'Search products',
        excludeSemantics: true,
        child: InkWell(
          onTap: () => push(context, const SearchScreen()),
          borderRadius: BorderRadius.circular(24),
          child: Container(
            constraints: const BoxConstraints(minHeight: 48),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            decoration: BoxDecoration(
                color: onStage ? const Color(0x29FFFFFF) : Sv.white,
                border: Border.all(color: onStage ? const Color(0x33FFFFFF) : Sv.sandLine),
                borderRadius: BorderRadius.circular(24)),
            child: Row(children: [
              Icon(Icons.search, color: onStage ? Sv.white : Sv.grey700),
              const SizedBox(width: 10),
              Expanded(
                  child: Text('Search by name, brand or model',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.bodyLarge!.copyWith(color: onStage ? Sv.white : Sv.grey500))),
            ]),
          ),
        ),
      );
}

/// The categories with their pictures, in a row over the products.
class _CategoryStrip extends StatelessWidget {
  const _CategoryStrip(this.chosen, this.onTap);

  /// The slug of the open category, or null for all products.
  final String? chosen;
  final ValueChanged<String?> onTap;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final width = MediaQuery.textScalerOf(context).scale(82);
    Widget tile(String name, Widget picture, Color tint, bool selected, VoidCallback onTap) => Semantics(
          container: true,
          button: true,
          selected: selected,
          label: name,
          onTap: onTap,
          excludeSemantics: true,
          child: Tappable(
            onTap: onTap,
            child: AnimatedContainer(
              duration: motion(context),
              width: width,
              padding: const EdgeInsets.fromLTRB(4, 8, 4, 8),
              decoration: BoxDecoration(
                  color: selected ? Sv.white : tint,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: selected ? Sv.grey900 : tint, width: 2)),
              child: Column(children: [
                SizedBox.square(dimension: 46, child: picture),
                const SizedBox(height: 4),
                Text(name,
                    textAlign: TextAlign.center,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: t.titleSmall!.copyWith(fontSize: 12, height: 1.2)),
              ]),
            ),
          ),
        );
    return Loader(
      load: App.read(context).api.categories,
      skeleton: const SizedBox(height: 106),
      builder: (context, list) => Rail(gap: 8, children: [
        tile('All', const Icon(Icons.grid_view_rounded, size: 28, color: Sv.grey700), Sv.sand, chosen == null,
            () => onTap(null)),
        for (final c in list)
          tile(c.name, ProductShot(c.art, colour: 'Black'),
              tileOf(c.art == 'flood' ? 'circulator' : c.art, 'Black'), chosen == c.slug,
              () => c.count == 0 ? openCategory(context, c) : onTap(c.slug)),
      ]),
    );
  }
}

/// What the buyer kept for later with the heart.
class SavedScreen extends StatelessWidget {
  const SavedScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final app = App.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Saved'), actions: const [CartButton()]),
      body: Loader(
        key: ValueKey(app.viewerKey),
        dep: app.saved,
        wholePage: true,
        skeleton: const Skeleton(shape: Shape.cards),
        load: () => productsOf(app, app.saved),
        builder: (context, items) => items.isEmpty
            ? EmptyState(
                icon: Icons.favorite_border,
                title: 'Nothing saved yet',
                text: 'Tap the heart on a product to keep it here.',
                action: 'See all products',
                onAction: () => goToTab(context, 1))
            : LayoutBuilder(
                builder: (context, box) => PageList(
                    maxWidth: 1080,
                    children: productGrid(context, box.maxWidth - 2 * sideMargin(box.maxWidth, 1080), items,
                        from: 'saved'))),
      ),
      extendBody: true, // the page shows around the floating bar
      bottomNavigationBar: const ListBar(),
    );
  }
}

/// Panels have no price. A few taps write the message, so the buyer does not have to.
class MadeToOrderScreen extends StatefulWidget {
  const MadeToOrderScreen(this.category, {super.key});
  final Category category;
  @override
  State<MadeToOrderScreen> createState() => _MadeToOrderScreenState();
}

class _MadeToOrderScreenState extends State<MadeToOrderScreen> {
  static const _kinds = ['Distribution cabinet', 'Starter panel', 'LT panel', 'HT panel'];
  final _wanted = <String>{};
  final _details = TextEditingController();

  @override
  void dispose() {
    _details.dispose();
    super.dispose();
  }

  String get _message => [
        'Hi, I need a quote for ${_wanted.isEmpty ? 'an electrical panel' : _wanted.join(', ')}.',
        if (_details.text.trim().isNotEmpty) _details.text.trim(),
      ].join('\n');

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.category.name), actions: const [CartButton()]),
      body: PageList(children: [
        PageHead('Built to your drawing and load',
            text: 'Made to order, so there is no fixed price. Tell us what you need and we will quote.',
            art: widget.category.art),
        const SectionLabel('What do you need?'),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final k in _kinds)
            Choice(
                label: k,
                selected: _wanted.contains(k),
                onTap: () => setState(() => _wanted.contains(k) ? _wanted.remove(k) : _wanted.add(k))),
        ]),
        const SizedBox(height: 20),
        Field('Load, size or place (optional)', _details,
            capitals: TextCapitalization.sentences,
            maxLength: 300,
            helper: 'You can send your drawing or load list in the chat.'),
        WhatsAppButton(() => _message, label: 'Ask for a quote on WhatsApp'),
        const SizedBox(height: 12),
        OutlinedButton.icon(
            onPressed: () => callUs(context),
            icon: const Icon(Icons.call_outlined, size: 20),
            label: const Text('Call $companyPhoneShown')),
      ]),
      extendBody: true, // the page shows around the floating bar
      bottomNavigationBar: const ListBar(),
    );
  }
}

class ListingScreen extends StatefulWidget {
  const ListingScreen(this.title, this.query, {super.key}) : tab = false;

  /// The Products tab: everything, with the categories in a row at the top.
  const ListingScreen.tab({super.key})
      : title = 'All products',
        query = const ListQuery(),
        tab = true;
  final String title;
  final ListQuery query;
  final bool tab;
  @override
  State<ListingScreen> createState() => _ListingScreenState();
}

class _ListingScreenState extends State<ListingScreen> {
  late ListQuery _query = widget.query;
  // Wires are compared by spec, so they start as a list (docs/frontend.md §6.2).
  late bool _asList = widget.query.category == 'wires-cables';

  /// The last answer: its counts fill the chips above the list.
  ProductPage? _page;
  final _names = <String, String>{}; // category slug → name, kept after the category is chosen

  Future<ProductPage> _load() async {
    final asked = _query;
    final page = await App.read(context).api.products(asked);
    if (mounted && asked == _query) {
      setState(() {
        _page = page;
        for (final c in page.categories) {
          _names[c.slug] = c.name;
        }
      });
    }
    return page;
  }

  void _show(ListQuery q) => setState(() => _query = q);

  Future<void> _filter() async {
    final q = await showModalBottomSheet<ListQuery>(
        context: context, isScrollControlled: true, useSafeArea: true, builder: (_) => FilterSheet(_query));
    if (q != null) _show(q);
  }

  Future<void> _sort() async {
    final s = await showModalBottomSheet<Sort>(
      context: context,
      isScrollControlled: true,
      builder: (sheet) => SafeArea(
        child: SingleChildScrollView(
          child: RadioGroup<Sort>(
            groupValue: _query.sort,
            onChanged: (s) => Navigator.pop(sheet, s),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              for (final s in Sort.values) RadioListTile(value: s, title: Text(s.label)),
              const SizedBox(height: 8),
            ]),
          ),
        ),
      ),
    );
    if (s != null) _show(_query.withSort(s));
  }

  /// The next filter that still narrows this list: category first, then brand, then one spec.
  List<Widget> _nextFilter(ProductPage page, bool strip) {
    if (page.items.length < 2) return const [];
    if (page.categories.length > 1 && _query.within == null && !(strip && _query.category == null)) {
      return [
        for (final c in page.categories)
          Choice(
              label: c.name,
              note: '${c.count}',
              selected: false,
              onTap: () => _show(_query.withCategory(c.slug))),
      ];
    }
    if (page.brandCounts.length > 1 && _query.brands.isEmpty) {
      return [
        for (final b in page.brandCounts.entries)
          Choice(
              label: b.key,
              note: '${b.value}',
              selected: false,
              onTap: () => _show(_query.withFilters(brands: {b.key}))),
      ];
    }
    final spec = page.optionCounts.entries
        .where((o) => o.value.length > 1 && !_query.options.containsKey(o.key))
        .firstOrNull;
    return [
      for (final v in inOrder(spec?.value ?? const {}))
        Choice(
            label: v.key,
            note: '${v.value}',
            swatch: spec!.key == 'Colour' ? wireColours[v.key] : null,
            selected: false,
            onTap: () => _show(_query.withFilters(options: {
                  ..._query.options,
                  spec.key: {v.key},
                }))),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final app = App.of(context);
    final t = Theme.of(context).textTheme;
    final filters = _query.activeFilters;
    final page = _page;
    // A phone on its side has no room for the pictures; the chips below then offer the categories.
    final strip = widget.tab && MediaQuery.sizeOf(context).height >= 600;
    return Scaffold(
      appBar: widget.tab
          ? AppBar(titleSpacing: 16, toolbarHeight: 68, title: const TabTitle('Products'), actions: [
              IconButton(
                  tooltip: 'Search',
                  onPressed: () => push(context, const SearchScreen()),
                  icon: const Icon(Icons.search, size: 27)),
              const SizedBox(width: 6),
            ])
          : AppBar(title: Text(widget.title), actions: [
              IconButton(
                  tooltip: 'Search',
                  onPressed: () => push(context, const SearchScreen()),
                  icon: const Icon(Icons.search)),
              const CartButton(),
            ]),
      body: Column(children: [
        if (strip)
          Container(
            alignment: Alignment.centerLeft,
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: _CategoryStrip(
                _query.category, (slug) => _show(ListQuery(category: slug, sort: _query.sort))),
          ),
        DecoratedBox(
          decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: Sv.sandLine))),
          child: Row(children: [
            Expanded(
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
                child: Row(children: [
                  for (final (i, w) in [
                    Choice(
                        label: filters == 0 ? 'Filters' : 'Filters ($filters)',
                        icon: Icons.tune,
                        selected: filters > 0,
                        onTap: _filter),
                    Choice(
                        label: _query.sort == Sort.relevance ? 'Sort' : _query.sort.label,
                        icon: Icons.swap_vert,
                        selected: _query.sort != Sort.relevance,
                        onTap: _sort),
                    if (_query.within != null)
                      Choice(
                          label: _names[_query.within] ?? 'Category',
                          selected: true,
                          removable: true,
                          onTap: () => _show(_query.withCategory(null))),
                    for (final (label, without) in _query.applied)
                      Choice(label: label, selected: true, removable: true, onTap: () => _show(without)),
                    if (_query.minPaise != null || _query.maxPaise != null)
                      Choice(
                          label: [
                            if (_query.minPaise != null) 'from ${money(_query.minPaise!)}',
                            if (_query.maxPaise != null) 'to ${money(_query.maxPaise!)}',
                          ].join(' '),
                          selected: true,
                          removable: true,
                          onTap: () => _show(_query.withFilters(price: (null, null)))),
                    if (page != null) ..._nextFilter(page, strip),
                  ].indexed)
                    ...[if (i > 0) const SizedBox(width: 8), w],
                ]),
              ),
            ),
            const SizedBox(height: 28, child: VerticalDivider(width: 1)),
            IconButton(
                tooltip: _asList ? 'Show as cards' : 'Show as a list',
                constraints: const BoxConstraints(minWidth: 52, minHeight: 48),
                onPressed: () => setState(() => _asList = !_asList),
                icon: Icon(_asList ? Icons.grid_view_outlined : Icons.view_list_outlined)),
          ]),
        ),
        Expanded(
          child: Loader(
            key: ValueKey(app.viewerKey),
            dep: _query,
            wholePage: true,
            skeleton: Skeleton(shape: _asList ? Shape.rows : Shape.cards),
            load: _load,
            builder: (context, page) => page.items.isEmpty
                ? EmptyState(
                    art: 'sensor',
                    title: 'No products match',
                    text: filters > 0
                        ? 'Remove a filter, or ask us. We may have it in the shop.'
                        : 'Ask us. We may have it in the shop.',
                    action: filters > 0 ? 'Clear filters' : null,
                    onAction: () => _show(_query.cleared()),
                    whatsApp: filters > 0 ? null : 'Hi, do you have "${_query.q}"?')
                // ponytail: every result in one answer. Fine for this catalogue; add page=2 when it passes ~100.
                : LayoutBuilder(
                    builder: (context, box) => PageList(maxWidth: 1080, children: [
                      Text(productCount(page.items.length), style: t.bodySmall),
                      const SizedBox(height: 12),
                      if (_asList)
                        for (final p in page.items) ...[const Divider(), ProductRow(p, from: 'list')]
                      else
                        ...productGrid(context, box.maxWidth - 2 * sideMargin(box.maxWidth, 1080), page.items,
                            from: 'list'),
                    ]),
                  ),
          ),
        ),
      ]),
      extendBody: true,
      bottomNavigationBar: widget.tab ? null : const ListBar(),
    );
  }
}

class FilterSheet extends StatefulWidget {
  const FilterSheet(this.query, {super.key});
  final ListQuery query;
  @override
  State<FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<FilterSheet> {
  late ListQuery _draft = widget.query;

  Set<String> _toggle(Set<String> s, String v) => s.contains(v) ? ({...s}..remove(v)) : {...s, v};

  @override
  Widget build(BuildContext context) {
    final app = App.of(context);
    final t = Theme.of(context).textTheme;
    return FractionallySizedBox(
      heightFactor: .88,
      child: Loader(
        dep: _draft,
        load: () => app.api.products(_draft),
        builder: (context, page) {
          final low = _draft.minPaise ?? page.minPaise, high = _draft.maxPaise ?? page.maxPaise;
          return Column(children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 12, 8),
              child: Row(children: [
                Expanded(child: Text('Filters', style: t.headlineSmall!.copyWith(fontSize: 23))),
                if (_draft.activeFilters > 0)
                  TextButton(
                      onPressed: () => setState(() => _draft = _draft.cleared()), child: const Text('Clear all')),
              ]),
            ),
            const Divider(),
            Expanded(
              child: ListView(padding: const EdgeInsets.symmetric(horizontal: 20), children: [
                if (page.categories.length > 1 || _draft.within != null) ...[
                  const SectionLabel('Category', top: 20),
                  Wrap(spacing: 8, runSpacing: 8, children: [
                    for (final c in page.categories)
                      Choice(
                          label: c.name,
                          note: '${c.count}',
                          selected: _draft.within == c.slug,
                          onTap: () => setState(() =>
                              _draft = _draft.withCategory(_draft.within == c.slug ? null : c.slug))),
                  ]),
                ],
                if (page.maxPaise > page.minPaise) ...[
                  const SectionLabel('Price', top: 20),
                  Text('${money(low)} to ${money(high)}',
                      style: t.titleMedium!),
                  RangeSlider(
                    min: page.minPaise.toDouble(),
                    max: page.maxPaise.toDouble(),
                    divisions: 20,
                    activeColor: Sv.grey900,
                    inactiveColor: Sv.grey200,
                    values: RangeValues(low.toDouble().clamp(page.minPaise, page.maxPaise).toDouble(),
                        high.toDouble().clamp(page.minPaise, page.maxPaise).toDouble()),
                    semanticFormatterCallback: (v) => money(v.round()),
                    onChanged: (r) => setState(() => _draft = _draft.withFilters(price: (
                          r.start <= page.minPaise ? null : r.start.round(),
                          r.end >= page.maxPaise ? null : r.end.round(),
                        ))),
                  ),
                ],
                if (page.brandCounts.length > 1 || _draft.brands.isNotEmpty) ...[
                  const SectionLabel('Brand'),
                  _chips(page.brandCounts, _draft.brands,
                      (v) => _draft.withFilters(brands: _toggle(_draft.brands, v))),
                ],
                for (final o in page.optionCounts.entries) ...[
                  SectionLabel(o.key),
                  _chips(
                      name: o.key,
                      o.value,
                      _draft.options[o.key] ?? const {},
                      (v) => _draft.withFilters(options: {
                            ..._draft.options,
                            o.key: _toggle(_draft.options[o.key] ?? const {}, v),
                          })),
                ],
                const SizedBox(height: 28),
              ]),
            ),
            const Divider(),
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
                child: SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                      onPressed: page.items.isEmpty ? null : () => Navigator.pop(context, _draft),
                      child: Text(page.items.isEmpty
                          ? 'No products match'
                          : 'Show ${productCount(page.items.length)}')),
                ),
              ),
            ),
          ]);
        },
      ),
    );
  }

  Widget _chips(Map<String, int> counts, Set<String> chosen, ListQuery Function(String) change, {String? name}) =>
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final e in inOrder(counts))
          Choice(
              label: e.key,
              note: '${e.value}',
              // A colour or a wire is known faster by its look than by its name.
              swatch: name == 'Colour'
                  ? wireColours[e.key]
                  : name == 'Colour temperature'
                      ? lampLight(e.key)
                      : null,
              mark: name == 'Size' && e.key.endsWith('sq mm')
                  ? WireEnd(double.tryParse(e.key.split(' ').first) ?? 1, wireColours['Black']!)
                  : null,
              selected: chosen.contains(e.key),
              onTap: () => setState(() => _draft = change(e.key))),
      ]);
}

class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key});
  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final _text = TextEditingController();

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  void _go(String text) {
    final q = text.trim();
    if (q.isEmpty) return;
    App.read(context).searched(q);
    push(context, ListingScreen('“$q”', ListQuery(q: q)));
  }

  @override
  Widget build(BuildContext context) {
    final app = App.of(context);
    final t = Theme.of(context).textTheme;
    final q = _text.text.trim();
    return Scaffold(
      appBar: AppBar(
        toolbarHeight: 64,
        title: Padding(
          padding: const EdgeInsets.only(right: 16),
          child: TextField(
            controller: _text,
            autofocus: true,
            textInputAction: TextInputAction.search,
            onChanged: (_) => setState(() {}),
            onSubmitted: _go,
            style: t.bodyLarge,
            decoration: InputDecoration(
              hintText: 'Name, brand, model or SKU',
              suffixIcon: q.isEmpty
                  ? const Icon(Icons.search)
                  : IconButton(
                      tooltip: 'Clear', onPressed: () => setState(_text.clear), icon: const Icon(Icons.close)),
            ),
          ),
        ),
      ),
      body: q.length < 2
          ? ListView(
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              padding: EdgeInsets.only(top: 12, bottom: 12 + MediaQuery.paddingOf(context).bottom),
              children: [
                if (app.recentSearches.isNotEmpty) ...[
                  Padding(
                    padding: const EdgeInsets.only(left: 16, right: 8),
                    child: Row(children: [
                      const Expanded(child: SectionLabel('Your last searches', top: 10)),
                      TextButton(onPressed: app.clearSearches, child: const Text('Clear')),
                    ]),
                  ),
                  for (final s in app.recentSearches.take(5))
                    ListTile(
                        minTileHeight: 48,
                        leading: const Icon(Icons.history, size: 20, color: Sv.grey600),
                        title: Text(s, style: t.bodyLarge),
                        onTap: () => _go(s)),
                ],
                const Padding(padding: EdgeInsets.symmetric(horizontal: 16), child: SectionLabel('Try', top: 12)),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Wrap(spacing: 8, runSpacing: 8, children: [
                    for (final s in ['Finolex', 'Street light', 'IP66', '600 mm', 'Exhaust fan', '2.5 sq mm'])
                      Choice(label: s, selected: false, onTap: () => _go(s)),
                  ]),
                ),
                const RecentlyViewed(),
                const Padding(
                    padding: EdgeInsets.symmetric(horizontal: 16), child: SectionLabel('Or look in a category')),
                Loader(
                  load: app.api.categories,
                  skeleton: const SizedBox(),
                  builder: (context, list) => Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                    child: PanelRows([
                      for (final c in list)
                        ListTile(
                          minTileHeight: 68,
                          leading: SizedBox.square(
                              dimension: 52, child: ExcludeSemantics(child: ProductShot(c.art, colour: 'Black'))),
                          title: Text(c.name, style: t.titleSmall!.copyWith(fontSize: 15)),
                          subtitle: Text(c.count == 0 ? 'Made to order' : productCount(c.count)),
                          trailing: const Icon(Icons.chevron_right, color: Sv.grey500),
                          onTap: () => openCategory(context, c),
                        ),
                    ]),
                  ),
                ),
              ])
          : Loader(
              key: ValueKey(app.viewerKey),
              dep: q,
              load: () => app.api.suggest(q),
              builder: (context, items) => PageList(children: [
                if (items.isEmpty) ...[
                  Text('Nothing found for “$q”', style: t.titleMedium),
                  const SizedBox(height: 6),
                  Text('Check the spelling, or ask us. We may have it in the shop.', style: t.bodyLarge),
                  const SizedBox(height: 16),
                  WhatsAppButton(() => 'Hi, do you have "$q"?'),
                ] else ...[
                  for (final p in items)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      minTileHeight: 64,
                      leading: SizedBox(
                          width: 60,
                          child: Hero(
                              tag: ('search', p.slug),
                              child: ClipRRect(
                                  borderRadius: BorderRadius.circular(14), child: ProductPicture(p)))),
                      title: Text(p.name, style: t.bodyLarge),
                      subtitle: Text(
                          '${p.brand} · ${p.model} · ${money(p.cheapest.price.amountPaise)}${p.cheapest.price.plusGst ? ' + GST' : ''}',
                          style: t.bodySmall!),
                      onTap: () => openProduct(context, p, from: 'search'),
                    ),
                  const SizedBox(height: 12),
                  OutlinedButton(onPressed: () => _go(q), child: Text('See all results for “$q”')),
                ],
              ]),
            ),
      extendBody: true, // the page shows around the floating bar
      bottomNavigationBar: const ListBar(),
    );
  }
}
