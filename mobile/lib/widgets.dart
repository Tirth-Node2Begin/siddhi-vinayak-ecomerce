import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import 'models.dart';
import 'product_art.dart';
import 'rules.dart';
import 'state.dart';
import 'theme.dart';

// ───────────── Navigation, messages, contact ─────────────

Future<T?> push<T>(BuildContext context, Widget page) =>
    Navigator.of(context).push<T>(MaterialPageRoute(builder: (_) => page));

/// Back to the tabs, on tab [index].
void goToTab(BuildContext context, int index) {
  App.read(context).tab.value = index;
  Navigator.of(context).popUntil((r) => r.isFirst);
}

/// How long something moves: nothing at all when the phone asks for less motion.
Duration motion(BuildContext context, [int ms = 200]) =>
    MediaQuery.disableAnimationsOf(context) ? Duration.zero : Duration(milliseconds: ms);
const svCurve = Cubic(.2, 0, 0, 1);

/// The words for something that went wrong.
String errorText(Object e) => e is ApiError ? e.message : 'Check your internet and try again.';

void toast(BuildContext context, String text, {String? action, VoidCallback? onAction}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      content: Text(text),
      persist: false,
      duration: const Duration(seconds: 3),
      action: action == null ? null : SnackBarAction(label: action, onPressed: onAction!),
    ));
}

// ponytail: fixed here; read them from GET /store/settings/public when the API is live.
const companyPhone = '+919998320254';
const companyPhoneShown = '+91 99983 20254';
const companyEmail = 'info@siddhivinayak.cloud';
const companyAddress =
    'Shop No. 7, First Floor, Shreeji Aastha Complex, Palsana–Bardoli Road, Palsana, Surat, Gujarat 394315';

Future<void> _open(BuildContext context, Uri uri, String ifNot) async {
  var ok = false;
  try {
    ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
  } on PlatformException {
    // Nothing on this phone can open it: the message below gives the details instead.
  }
  if (!ok && context.mounted) toast(context, ifNot);
}

void openLink(BuildContext context, String url) =>
    _open(context, Uri.parse(url), 'This link could not be opened.');
void callUs(BuildContext context) =>
    _open(context, Uri(scheme: 'tel', path: companyPhone), 'Call us on $companyPhoneShown');
void emailUs(BuildContext context) =>
    _open(context, Uri(scheme: 'mailto', path: companyEmail), 'Write to $companyEmail');
void whatsApp(BuildContext context, String message) => _open(
    context,
    Uri.https('wa.me', '/${companyPhone.substring(1)}', {'text': message}),
    'WhatsApp is not available. Call us on $companyPhoneShown');

/// Opens WhatsApp with [text]. The buyer picks who gets it.
void shareOnWhatsApp(BuildContext context, String text) =>
    _open(context, Uri.https('wa.me', '/', {'text': text}), 'WhatsApp is not available on this phone.');

// ───────────── Loading data ─────────────

/// Loads data, then shows it. Loads again when [dep] changes and keeps the old content meanwhile.
class Loader<T> extends StatefulWidget {
  const Loader({
    super.key,
    required this.load,
    required this.builder,
    this.dep,
    this.initial,
    this.wholePage = false,
    this.skeleton = const Skeleton(),
  });
  final Future<T> Function() load;
  final Object? dep;

  /// Shown at once while the fresh data loads.
  final T? initial;

  /// A scrolling page: it can be pulled down to refresh, and fades while a new [dep] loads.
  final bool wholePage;
  final Widget skeleton;
  final Widget Function(BuildContext, T) builder;
  @override
  State<Loader<T>> createState() => _LoaderState<T>();
}

class _LoaderState<T> extends State<Loader<T>> {
  late T? _data = widget.initial;
  Object? _error;
  bool _stale = false;
  int _run = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(Loader<T> old) {
    super.didUpdateWidget(old);
    if (old.dep != widget.dep) {
      _stale = true;
      _load();
    }
  }

  Future<void> _load() async {
    final run = ++_run; // a slower, older answer must not replace a newer one
    try {
      final data = await widget.load();
      if (mounted && run == _run) setState(() { _data = data; _error = null; _stale = false; });
    } catch (e) {
      if (!mounted || run != _run) return;
      // What is on screen still answers the question, so keep it. Otherwise say it did not load.
      if (_data != null && !_stale) return toast(context, errorText(e));
      setState(() => _error = e);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) {
      return ColoredBox(
        color: Sv.ivory,
        child: EmptyState(
          title: 'This did not load',
          text: errorText(_error!),
          action: 'Try again',
          onAction: () {
            setState(() => _error = null);
            _load();
          },
        ),
      );
    }
    final data = _data;
    if (data == null) return widget.skeleton;
    var page = widget.builder(context, data);
    if (widget.wholePage) {
      page = RefreshIndicator(
        color: Sv.grey900,
        backgroundColor: Sv.white,
        onRefresh: _load,
        child: AnimatedOpacity(opacity: _stale ? .45 : 1, duration: motion(context), child: page),
      );
    }
    return widget.initial != null ? page : FadeIn(child: page);
  }
}

/// Content that takes the place of a loading shape.
class FadeIn extends StatelessWidget {
  const FadeIn({super.key, required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
        tween: Tween(begin: 0.0, end: 1.0),
        duration: motion(context),
        builder: (_, v, child) => Opacity(opacity: v, child: child),
        child: child,
      );
}

enum Shape { rows, cards, product, block }

/// Quiet shapes in the layout of the page that is coming. Light passes over them once: enough to say
/// "working on it", and nothing keeps moving while the buyer waits.
class Skeleton extends StatelessWidget {
  const Skeleton({super.key, this.shape = Shape.rows, this.height = 160});
  final Shape shape;
  final double height;

  static Widget _bone(double? width, double height) => Container(
      width: width,
      height: height,
      decoration: BoxDecoration(color: const Color(0xFFEBE2D2), borderRadius: BorderRadius.circular(14)));

  static Widget _lines(List<double> widths) =>
      Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        for (final w in widths)
          Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: FractionallySizedBox(widthFactor: w, child: _bone(null, 13))),
      ]);

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Loading',
        child: _OneSweep(shape == Shape.block
            ? _bone(double.infinity, height)
            : SingleChildScrollView(
                primary: false,
                physics: const NeverScrollableScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(16, 20, 16, 0),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: switch (shape) {
                  Shape.product => [
                      _bone(null, 260),
                      const SizedBox(height: 20),
                      _lines(const [.35, .85, .6]),
                      const SizedBox(height: 10),
                      _bone(null, 44),
                      const SizedBox(height: 20),
                      _lines(const [.9, .8, .95, .5]),
                    ],
                  Shape.cards => [
                      for (var i = 0; i < 3; i++)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: Row(children: [
                            for (var j = 0; j < 2; j++) ...[
                              if (j > 0) const SizedBox(width: 12),
                              Expanded(
                                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                                  _bone(null, 140),
                                  const SizedBox(height: 12),
                                  _lines(const [.5, .9, .6]),
                                ]),
                              ),
                            ],
                          ]),
                        ),
                    ],
                  _ => [
                      for (var i = 0; i < 6; i++)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 18),
                          child: Row(children: [
                            _bone(64, 64),
                            const SizedBox(width: 14),
                            Expanded(child: _lines(const [.75, .45])),
                          ]),
                        ),
                    ],
                }),
              )),
      );
}

class _OneSweep extends StatelessWidget {
  const _OneSweep(this.child);
  final Widget child;
  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
        tween: Tween(begin: 0.0, end: 1.0),
        duration: motion(context, 1100),
        builder: (_, v, child) => v == 0 || v == 1
            ? child!
            : ShaderMask(
                blendMode: BlendMode.srcATop,
                shaderCallback: (r) => LinearGradient(
                        begin: Alignment(-3 + 4 * v, -.3),
                        end: Alignment(-1 + 4 * v, .3),
                        colors: const [Color(0x00FFFFFF), Color(0xB3FFFFFF), Color(0x00FFFFFF)])
                    .createShader(r),
                child: child),
        child: child,
      );
}

class EmptyState extends StatelessWidget {
  const EmptyState(
      {super.key, required this.title, this.text, this.action, this.onAction, this.art, this.icon, this.whatsApp});
  final String title;
  final IconData? icon;
  final String? text, action, art;

  /// The message to start WhatsApp with, when asking us is the way forward.
  final String? whatsApp;
  final VoidCallback? onAction;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(32),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 360),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            if (art != null)
              SizedBox(width: 190, child: ProductPhoto(art!, background: Colors.transparent)),
            if (icon != null) Icon(icon, size: 56, color: Sv.grey400),
            const SizedBox(height: 12),
            Text(title, style: t.headlineLarge, textAlign: TextAlign.center),
            if (text != null) ...[
              const SizedBox(height: 8),
              Text(text!,
                  style: t.bodyLarge!.copyWith(color: Sv.grey600), textAlign: TextAlign.center),
            ],
            if (action != null) ...[
              const SizedBox(height: 20),
              FilledButton(onPressed: onAction, child: Text(action!)),
            ],
            if (whatsApp != null) ...[const SizedBox(height: 20), WhatsAppButton(() => whatsApp!)],
          ]),
        ),
      ),
    );
  }
}

// ───────────── Layout ─────────────

/// A scrolling page: 16 px margins on phones, centred and capped on wide screens.
class PageList extends StatelessWidget {
  const PageList({super.key, required this.children, this.maxWidth = 640, this.top});
  final List<Widget> children;
  final double maxWidth;

  /// The start of the page on a dark ground as wide as the screen.
  final Widget? top;
  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (_, box) {
          final side = EdgeInsets.symmetric(horizontal: sideMargin(box.maxWidth, maxWidth));
          return ListView(
            physics: const AlwaysScrollableScrollPhysics(), // so a short page can be pulled too
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            padding: EdgeInsets.only(top: top == null ? 20 : 0, bottom: 32 + MediaQuery.paddingOf(context).bottom),
            children: [
              if (top != null)
                Container(
                  margin: const EdgeInsets.only(bottom: 20),
                  padding: side.copyWith(top: 10, bottom: 26),
                  decoration: const BoxDecoration(
                      color: Sv.night, borderRadius: BorderRadius.vertical(bottom: Radius.circular(30))),
                  child: top,
                ),
              for (final child in children) Padding(padding: side, child: child),
            ],
          );
        },
      );
}

/// A page of inputs. Everything is built at once: a lazy list would drop off-screen fields from the
/// [Form], and they would never be checked.
class FormPage extends StatelessWidget {
  const FormPage({super.key, required this.formKey, required this.children, this.banner});
  final GlobalKey<FormState> formKey;
  final List<Widget> children;

  /// An error that is not about one field.
  final String? banner;
  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (_, box) => SingleChildScrollView(
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          padding: EdgeInsets.fromLTRB(sideMargin(box.maxWidth, 520), 20, sideMargin(box.maxWidth, 520),
              32 + MediaQuery.paddingOf(context).bottom),
          child: AutofillGroup(
            child: Form(
              key: formKey,
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                if (banner != null) ...[
                  Notice(banner!, tone: Tone.problem, icon: Icons.error_outline),
                  const SizedBox(height: 20),
                ],
                ...children,
              ]),
            ),
          ),
        ),
      );
}

/// Checks a form, goes to the first mistake, and puts the server's errors next to their fields.
mixin FormSubmit<T extends StatefulWidget> on State<T> {
  final formKey = GlobalKey<FormState>();
  Map<String, String> errors = const {};
  String? banner;

  Future<void> submit(Future<void> Function() send) async {
    setState(() { errors = const {}; banner = null; });
    await WidgetsBinding.instance.endOfFrame; // old server errors must be gone before the check
    if (!mounted) return;
    final bad = formKey.currentState!.validateGranularly();
    if (bad.isNotEmpty) {
      await Scrollable.ensureVisible(bad.first.context,
          alignment: .15, duration: const Duration(milliseconds: 200));
      return;
    }
    try {
      await send();
    } on Exception catch (e) {
      if (mounted) setState(() { errors = e is ApiError ? e.fields : const {}; banner = errorText(e); });
    }
  }
}

double sideMargin(double width, double maxWidth) =>
    width > maxWidth + 32 ? (width - maxWidth) / 2 : 16;

/// The large name of a tab.
class TabTitle extends StatelessWidget {
  const TabTitle(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Text(text,
      textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.35),
      style: const TextStyle(fontSize: 34, height: 1.1, letterSpacing: -1.1, fontWeight: FontWeight.w700));
}

/// The heading of a part of a page.
class SectionLabel extends StatelessWidget {
  const SectionLabel(this.text, {super.key, this.top = 28});
  final String text;
  final double top;
  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.only(top: top, bottom: 10),
        child: Semantics(
            header: true,
            child: Text(text, style: Theme.of(context).textTheme.headlineSmall!.copyWith(fontSize: 17.5))),
      );
}

/// White on the ivory page. The colour alone makes the edge: no line and no shadow.
class Panel extends StatelessWidget {
  const Panel({super.key, required this.child, this.padding = const EdgeInsets.all(16), this.color});
  final Widget child;
  final EdgeInsets padding;
  final Color? color;
  @override
  Widget build(BuildContext context) => Material(
        color: color ?? Sv.white,
        clipBehavior: Clip.antiAlias,
        borderRadius: BorderRadius.circular(24),
        child: Padding(padding: padding, child: child),
      );
}

/// Rows inside one [Panel], split by hairlines.
class PanelRows extends StatelessWidget {
  const PanelRows(this.rows, {super.key});
  final List<Widget> rows;
  @override
  Widget build(BuildContext context) => Panel(
        padding: EdgeInsets.zero,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          for (final (i, r) in rows.indexed) ...[if (i > 0) const Divider(), r],
        ]),
      );
}

/// Equal tiles next to each other, as many as fit when each needs [least] at normal text size.
class TileGrid extends StatelessWidget {
  const TileGrid(this.tiles, {super.key, required this.least, this.gap = 8});
  final List<Widget> tiles;
  final double least, gap;
  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
        final n = tiles.length;
        var across = ((box.maxWidth + gap) / (MediaQuery.textScalerOf(context).scale(least) + gap)).floor().clamp(1, n);
        if (across > 2 && n % across == 1) across--; // no tile alone on the last row
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          for (var i = 0; i < n; i += across) ...[
            if (i > 0) SizedBox(height: gap),
            IntrinsicHeight(
              child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                for (final (j, tile) in tiles.skip(i).take(across).indexed) ...[
                  if (j > 0) SizedBox(width: gap),
                  Expanded(child: tile),
                ],
              ]),
            ),
          ],
        ]);
      });
}

class NavRow extends StatelessWidget {
  const NavRow(this.icon, this.title, {super.key, this.subtitle, required this.onTap});
  final IconData icon;
  final String title;
  final String? subtitle;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => ListTile(
        minTileHeight: 56,
        leading: Icon(icon, color: Sv.grey700, size: 22),
        title: Text(title, style: Theme.of(context).textTheme.bodyLarge),
        subtitle: subtitle == null ? null : Text(subtitle!),
        trailing: const Icon(Icons.chevron_right, color: Sv.grey500),
        onTap: onTap,
      );
}

class KeyValue extends StatelessWidget {
  const KeyValue(this.name, this.value, {super.key, this.bold = false, this.valueStyle});
  final String name, value;
  final bool bold;
  final TextStyle? valueStyle;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final style = bold ? t.titleMedium! : t.bodyLarge!;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      // The value takes the width it needs, up to 60%, and always ends at the right edge.
      child: LayoutBuilder(
        builder: (_, box) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(child: Text(name, style: bold ? style : style.copyWith(color: Sv.grey600))),
          const SizedBox(width: 16),
          ConstrainedBox(
              constraints: BoxConstraints(maxWidth: box.maxWidth * .6),
              child: Text(value,
                  textAlign: TextAlign.end,
                  style: style.merge(valueStyle))),
        ]),
      ),
    );
  }
}

// ───────────── Buttons and fields ─────────────

/// Button that shows progress and locks itself while [onPressed] runs. What went wrong is written
/// under it: a message at the bottom of the screen would be hidden behind an open sheet.
class ActionButton extends StatefulWidget {
  const ActionButton(this.label, {super.key, required this.onPressed, this.icon, this.secondary = false, this.style});
  final String label;
  final Future<void> Function()? onPressed;
  final IconData? icon;
  final bool secondary;
  final ButtonStyle? style;
  @override
  State<ActionButton> createState() => _ActionButtonState();
}

class _ActionButtonState extends State<ActionButton> {
  bool _busy = false;
  String? _error;

  Future<void> _run() async {
    setState(() { _busy = true; _error = null; });
    try {
      await widget.onPressed!();
    } on Exception catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final onPressed = widget.onPressed == null || _busy ? null : _run;
    final child = Row(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [
      if (_busy) ...[
        const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2.4)),
        const SizedBox(width: 10),
      ] else if (widget.icon != null) ...[
        Icon(widget.icon, size: 20),
        const SizedBox(width: 8),
      ],
      Flexible(child: Text(widget.label, textAlign: TextAlign.center)),
    ]);
    final button = widget.secondary
        ? OutlinedButton(onPressed: onPressed, style: widget.style, child: child)
        : FilledButton(onPressed: onPressed, style: widget.style, child: child);
    return _error == null
        ? button
        : Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            button,
            const SizedBox(height: 8),
            Semantics(liveRegion: true, child: ErrorLine(_error!)),
          ]);
  }
}

class WhatsAppButton extends StatelessWidget {
  const WhatsAppButton(this.message, {super.key, this.label = 'Ask on WhatsApp'});
  /// Asked for when tapped, so it can hold what was just typed.
  final String Function() message;
  final String label;
  @override
  Widget build(BuildContext context) => FilledButton.icon(
        style: const ButtonStyle(backgroundColor: WidgetStatePropertyAll(Sv.whatsapp)),
        onPressed: () => whatsApp(context, message()),
        icon: const Icon(Icons.chat_outlined, size: 20),
        label: Text(label),
      );
}

/// Label above, input, then help or an error with an icon.
class Field extends StatelessWidget {
  const Field(this.label, this.controller,
      {super.key,
      this.validator,
      this.helper,
      this.serverError,
      this.keyboard,
      this.formatters,
      this.prefix,
      this.suffix,
      this.obscure = false,
      this.readOnly = false,
      this.autofill,
      this.maxLength,
      this.capitals = TextCapitalization.none,
      this.onChanged,
      this.style});
  final String label;
  final TextEditingController controller;
  final String? Function(String?)? validator;
  final String? helper, serverError, prefix;
  final TextInputType? keyboard;
  final List<TextInputFormatter>? formatters;
  final Widget? suffix;
  final bool obscure, readOnly;
  final Iterable<String>? autofill;
  final int? maxLength;
  final TextCapitalization capitals;
  final ValueChanged<String>? onChanged;
  final TextStyle? style;

  /// Material moves these words in as far as the words in the field. Here they start under the label.
  static Widget _underLabel(Widget words) => Transform.translate(offset: const Offset(-18, 0), child: words);

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 20),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        ExcludeSemantics(child: Text(label, style: t.titleSmall)),
        const SizedBox(height: 6),
        Semantics(
          label: label,
          child: TextFormField(
            controller: controller,
            validator: validator,
            forceErrorText: serverError,
            autovalidateMode: AutovalidateMode.onUnfocus,
            keyboardType: keyboard,
            textCapitalization: capitals,
            obscureText: obscure,
            readOnly: readOnly,
            autofillHints: autofill,
            onChanged: onChanged,
            textInputAction: TextInputAction.next,
            scrollPadding: const EdgeInsets.all(96),
            style: t.bodyLarge!.merge(style),
            inputFormatters: [
              ...?formatters,
              if (maxLength != null) LengthLimitingTextInputFormatter(maxLength),
            ],
            errorBuilder: (_, text) => _underLabel(ErrorLine(text)),
            decoration: InputDecoration(
              helper: helper == null ? null : _underLabel(Text(helper!, style: t.bodySmall)),
              fillColor: readOnly ? Sv.grey50 : Sv.white,
              prefixText: prefix,
              prefixStyle: t.bodyLarge!.copyWith(color: Sv.grey600),
              suffixIcon: suffix,
            ),
          ),
        ),
      ]),
    );
  }
}

class PasswordField extends StatefulWidget {
  const PasswordField(this.label, this.controller,
      {super.key, this.isNew = false, this.serverError});
  final String label;
  final TextEditingController controller;
  final bool isNew;
  final String? serverError;
  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  bool _hidden = true;

  /// Counts down to the 8 characters while a new password is typed.
  String? get _help {
    if (!widget.isNew) return null;
    final left = 8 - widget.controller.text.length;
    return left == 8
        ? 'At least 8 characters.'
        : left > 0
            ? '$left more ${left == 1 ? 'character' : 'characters'} needed.'
            : 'Long enough.';
  }

  @override
  Widget build(BuildContext context) => Field(
        widget.label,
        widget.controller,
        obscure: _hidden,
        serverError: widget.serverError,
        helper: _help,
        onChanged: widget.isNew ? (_) => setState(() {}) : null,
        autofill: [widget.isNew ? AutofillHints.newPassword : AutofillHints.password],
        validator: widget.isNew ? checkPassword : needs('your password'),
        suffix: IconButton(
          tooltip: _hidden ? 'Show password' : 'Hide password',
          onPressed: () => setState(() => _hidden = !_hidden),
          icon: Icon(_hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined),
        ),
      );
}

final digitsOnly = [FilteringTextInputFormatter.digitsOnly];
final upperCase = [
  TextInputFormatter.withFunction((_, v) => v.copyWith(text: v.text.toUpperCase())),
  FilteringTextInputFormatter.allow(RegExp('[A-Z0-9]')),
];

class ErrorLine extends StatelessWidget {
  const ErrorLine(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Padding(
            padding: EdgeInsets.only(top: 1), child: Icon(Icons.error_outline, size: 16, color: Sv.red700)),
        const SizedBox(width: 6),
        Expanded(child: Text(text, style: const TextStyle(fontSize: 13, color: Sv.red700))),
      ]);
}

enum Tone {
  success(Sv.green, Sv.greenBg),
  waiting(Sv.amber, Sv.amberBg),
  moving(Sv.blue, Sv.blueBg),
  closed(Sv.grey700, Sv.grey100),
  trade(Sv.copperInk, Sv.copperBg),
  problem(Sv.red700, Sv.red50);

  const Tone(this.text, this.background);
  final Color text, background;
}

class Notice extends StatelessWidget {
  const Notice(this.text, {super.key, this.tone = Tone.moving, this.icon = Icons.info_outline});
  final String text;
  final Tone tone;
  final IconData icon;
  @override
  Widget build(BuildContext context) => Semantics(
        liveRegion: true,
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: tone.background, borderRadius: BorderRadius.circular(18)),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(icon, size: 20, color: tone.text),
            const SizedBox(width: 10),
            Expanded(
                child: Text(text,
                    style: Theme.of(context).textTheme.bodyMedium!.copyWith(color: tone.text))),
          ]),
        ),
      );
}

class Tag extends StatelessWidget {
  const Tag(this.text, this.tone, {super.key});
  final String text;
  final Tone tone;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(color: tone.background, borderRadius: BorderRadius.circular(12)),
        child: Text(text,
            style: TextStyle(fontSize: 12, height: 1.35, fontWeight: FontWeight.w600, color: tone.text)),
      );
}

String productCount(int n) => n == 1 ? '1 product' : '$n products';

/// A selectable box, 44 px high. Used for filters and for product options.
/// [removable] adds a cross: tapping it takes the filter away.
class Choice extends StatelessWidget {
  const Choice(
      {super.key,
      required this.label,
      this.note,
      this.swatch,
      this.icon,
      this.mark,
      required this.selected,
      this.crossedOut = false,
      this.removable = false,
      required this.onTap});
  final String label;
  final String? note;
  final Color? swatch;
  final IconData? icon;

  /// A small drawing in front of the words.
  final Widget? mark;
  final bool selected, crossedOut, removable;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    final ink = selected ? Sv.white : Sv.grey900;
    return Semantics(
        container: true,
        button: true,
        selected: selected,
        onTap: onTap,
        label: '${removable ? 'Remove filter ' : ''}$label${note == null ? '' : ', ${productCount(int.parse(note!))}'}${crossedOut ? ', out of stock' : ''}',
        excludeSemantics: true,
        child: Material(
          color: selected ? Sv.grey900 : Sv.white,
          shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(22),
              side: BorderSide(color: selected ? Sv.grey900 : Sv.sandLine)),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 44, minWidth: 44),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 10),
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  if (icon != null) ...[Icon(icon, size: 19, color: ink), const SizedBox(width: 7)],
                  if (mark != null) ...[mark!, const SizedBox(width: 8)],
                  if (swatch != null) ...[
                    Container(
                        width: 16,
                        height: 16,
                        decoration: BoxDecoration(
                            color: swatch,
                            shape: BoxShape.circle,
                            border: selected ? Border.all(color: Sv.white, width: 1.5) : null)),
                    const SizedBox(width: 8),
                  ],
                  Flexible(
                    child: Text(label,
                        style: TextStyle(
                            fontSize: 15,
                            fontWeight: selected ? FontWeight.w600 : FontWeight.w400,
                            color: crossedOut ? (selected ? Sv.grey300 : Sv.grey500) : ink,
                            decoration: crossedOut ? TextDecoration.lineThrough : null)),
                  ),
                  if (note != null)
                    Text('  $note', style: TextStyle(fontSize: 13, color: selected ? Sv.grey300 : Sv.grey600)),
                  if (removable) ...[const SizedBox(width: 6), Icon(Icons.close, size: 16, color: ink)],
                ]),
              ),
            ),
          ),
        ),
      );
  }
}

class QuantityStepper extends StatelessWidget {
  const QuantityStepper(this.value, {super.key, required this.onChanged, this.min = 1, this.max = 9999});
  final int value, min, max;
  final ValueChanged<int> onChanged;

  void _change(int n) {
    HapticFeedback.selectionClick();
    onChanged(n);
  }

  Future<void> _type(BuildContext context) async {
    final text = TextEditingController(text: '$value');
    final n = await showDialog<int>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Quantity'),
        content: TextField(
          controller: text,
          autofocus: true,
          keyboardType: TextInputType.number,
          inputFormatters: [...digitsOnly, LengthLimitingTextInputFormatter(4)],
          onSubmitted: (v) => Navigator.pop(dialog, int.tryParse(v)),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialog), child: const Text('Cancel')),
          FilledButton(
              onPressed: () => Navigator.pop(dialog, int.tryParse(text.text)), child: const Text('Set')),
        ],
      ),
    );
    if (n != null) _change(n.clamp(min, max));
  }

  @override
  Widget build(BuildContext context) => DecoratedBox(
        decoration: BoxDecoration(
            color: Sv.white,
            border: Border.all(color: value > 0 ? Sv.grey400 : Sv.grey300),
            borderRadius: BorderRadius.circular(25)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          IconButton(
              tooltip: 'One less',
              onPressed: value > min ? () => _change(value - 1) : null,
              icon: const Icon(Icons.remove, size: 20)),
          InkWell(
            onTap: () => _type(context),
            child: Semantics(
              container: true,
              button: true,
              onTap: () => _type(context),
              label: 'Quantity $value. Tap to type a number.',
              excludeSemantics: true,
              child: Container(
                constraints: const BoxConstraints(minWidth: 40, minHeight: 44),
                alignment: Alignment.center,
                child: Text('$value',
                    style: Theme.of(context).textTheme.titleMedium!),
              ),
            ),
          ),
          IconButton(
              tooltip: 'One more',
              onPressed: value < max ? () => _change(value + 1) : null,
              icon: const Icon(Icons.add, size: 20)),
        ]),
      );
}

/// One short fact with an icon in front.
class Point extends StatelessWidget {
  const Point(this.text, {super.key, this.icon = Icons.check, this.color = Sv.grey700});
  final String text;
  final IconData icon;
  final Color color;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 5),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.only(top: 1), child: Icon(icon, size: 20, color: color)),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: Theme.of(context).textTheme.bodyLarge!.copyWith(height: 1.35))),
        ]),
      );
}

/// Puts [text] on the clipboard. [what] names it: "GSTIN", "Tracking number".
class CopyButton extends StatelessWidget {
  const CopyButton(this.text, this.what, {super.key});
  final String text, what;
  @override
  Widget build(BuildContext context) => IconButton(
      tooltip: 'Copy $what',
      onPressed: () async {
        await Clipboard.setData(ClipboardData(text: text));
        if (context.mounted) toast(context, '$what copied');
      },
      icon: const Icon(Icons.copy, size: 18));
}

/// One dot on a vertical line of steps. The line is copper as far as the current has come.
class TimelineStep extends StatelessWidget {
  const TimelineStep(
      {super.key, required this.isDone, this.isNow = false, this.isLast = false, this.color, required this.child});
  final bool isDone, isNow, isLast;
  final Color? color;
  final Widget child;
  @override
  Widget build(BuildContext context) => IntrinsicHeight(
        child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SizedBox(
            width: 24,
            child: Column(children: [
              const SizedBox(height: 4),
              Container(
                width: 14,
                height: 14,
                decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: isDone ? color ?? Sv.copper : Sv.white,
                    border: Border.all(color: isDone ? Colors.transparent : Sv.grey400, width: 1.5),
                    boxShadow: isNow ? [BoxShadow(color: (color ?? Sv.copper).withAlpha(60), spreadRadius: 4)] : null),
              ),
              if (!isLast)
                Expanded(
                    child: VerticalDivider(width: 3, thickness: 3, color: isDone && !isNow ? Sv.copper : Sv.grey200)),
            ]),
          ),
          const SizedBox(width: 10),
          Expanded(child: Padding(padding: EdgeInsets.only(bottom: isLast ? 0 : 20), child: child)),
        ]),
      );
}

/// "Are you sure?" for anything that cannot be undone.
Future<bool> confirm(BuildContext context, String title, String text, String yes) async =>
    await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text(title),
        content: Text(text),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialog, false), child: const Text('No, go back')),
          FilledButton(onPressed: () => Navigator.pop(dialog, true), child: Text(yes)),
        ],
      ),
    ) ??
    false;
