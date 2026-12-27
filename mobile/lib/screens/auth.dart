import 'dart:async';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../models.dart';
import '../product_art.dart';
import '../rules.dart';
import '../stage.dart';
import '../state.dart';
import '../store_api.dart';
import '../theme.dart';
import '../widgets.dart';
import 'home.dart';

/// Pops with true once somebody is logged in.
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, this.reason});
  final String? reason;
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> with FormSubmit {
  final _id = TextEditingController(), _password = TextEditingController();

  @override
  void dispose() {
    _id.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _logIn() => submit(() async {
        final app = App.read(context);
        try {
          await app.signedIn(await app.api.login(_id.text, _password.text));
          if (mounted) Navigator.pop(context, true);
        } on ApiError catch (e) {
          if (e.code != 'RETAILER_PENDING' && e.code != 'RETAILER_REJECTED') rethrow;
          if (mounted) showApplication(context);
        }
      });

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: brandBar(),
      body: FormPage(formKey: formKey, banner: banner, children: [
        PageHead('Log in', text: widget.reason ?? 'See your orders, addresses and prices.', art: 'flood'),
        const SizedBox(height: 22),
        Field('Mobile number or email', _id,
            keyboard: TextInputType.emailAddress,
            autofill: const [AutofillHints.username],
            validator: needs('your mobile number or email')),
        PasswordField('Password', _password),
        ActionButton('Log in', onPressed: _logIn),
        const SizedBox(height: 4),
        TextButton(
            onPressed: () => push(context, const ForgotPasswordScreen()),
            child: const Text('Forgot password?')),
        const SizedBox(height: 16),
        Panel(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text('New here?', style: t.titleMedium),
            const SizedBox(height: 4),
            const Point('Buy, track orders and get GST invoices'),
            const Point('Trade prices for shops and contractors'),
            const SizedBox(height: 10),
            OutlinedButton(
                onPressed: () async {
                  final made = await push<bool>(context, const SignUpScreen());
                  if (made == true && context.mounted) {
                    Navigator.pop(context, true); // on to where they were going
                  }
                },
                child: const Text('Create an account')),
          ]),
        ),
        const SectionLabel('Preview only: sample accounts'),
        PanelRows([
          for (final (name, mobile) in const [
            ('Customer', '9876500001'),
            ('Approved retailer (trade prices)', '9876500002'),
            ('Retailer waiting for approval', '9876500003'),
            ('Rejected retailer', '9876500004'),
          ])
            ListTile(
                minTileHeight: 52,
                title: Text(name, style: t.bodyLarge),
                trailing: const Icon(Icons.login, size: 20, color: Sv.grey600),
                onTap: () {
                  _id.text = mobile;
                  _password.text = 'demo1234';
                  _logIn();
                }),
        ]),
      ]),
    );
  }
}

/// Pops with true once an account is made, like [LoginScreen].
class SignUpScreen extends StatelessWidget {
  const SignUpScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    Widget choice(String art, String title, List<Point> points, Widget page) => Panel(
          padding: EdgeInsets.zero,
          child: InkWell(
            onTap: () async {
              if (await push<bool>(context, page) == true && context.mounted) Navigator.pop(context, true);
            },
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Row(children: [
                  ClipRRect(
                      borderRadius: BorderRadius.circular(8), child: SizedBox(width: 96, child: ProductPhoto(art))),
                  const SizedBox(width: 14),
                  Expanded(child: Text(title, style: t.headlineSmall)),
                  const Icon(Icons.chevron_right, color: Sv.grey500),
                ]),
                const SizedBox(height: 10),
                ...points,
              ]),
            ),
          ),
        );
    return Scaffold(
      appBar: brandBar(),
      body: PageList(maxWidth: 520, children: [
        Text('Who are you buying for?', style: t.headlineLarge),
        const SizedBox(height: 20),
        choice('coil', 'For myself', const [
          Point('Prices with GST included'),
          Point('Start buying straight away'),
        ], const CustomerSignUpScreen()),
        const SizedBox(height: 12),
        choice('panel', 'For my business', const [
          Point('Trade prices for shops and contractors'),
          Point('We check your papers first', icon: Icons.schedule),
          Point('Keep ready: GST certificate, PAN card and a photo of your shop', icon: Icons.description_outlined),
        ], const RetailerSignUpScreen()),
      ]),
    );
  }
}

/// Name, mobile with a code, email and password. The same for customers and retailers.
class _Contact {
  final name = TextEditingController(),
      mobile = TextEditingController(),
      email = TextEditingController(),
      password = TextEditingController();
  bool verified = false;

  void dispose() {
    for (final c in [name, mobile, email, password]) {
      c.dispose();
    }
  }
}

class _ContactFields extends StatelessWidget {
  const _ContactFields(this.c, this.errors, {required this.nameLabel, required this.onVerified});
  final _Contact c;
  final Map<String, String> errors;
  final String nameLabel;
  final ValueChanged<bool> onVerified;
  @override
  Widget build(BuildContext context) => Column(children: [
        Field(nameLabel, c.name,
            capitals: TextCapitalization.words,
            autofill: const [AutofillHints.name],
            validator: needs('your name')),
        MobileCode(c.mobile, verified: c.verified, signUp: true, onVerified: onVerified),
        Field('Email', c.email,
            keyboard: TextInputType.emailAddress,
            autofill: const [AutofillHints.email],
            serverError: errors['email'],
            validator: checkEmail),
        PasswordField('Password', c.password, isNew: true),
      ]);
}

/// Mobile number, "Send code", and the 6-digit code from the SMS.
class MobileCode extends StatefulWidget {
  const MobileCode(this.mobile,
      {super.key, required this.verified, required this.signUp, required this.onVerified});
  final TextEditingController mobile;
  final bool verified, signUp;
  final ValueChanged<bool> onVerified;
  @override
  State<MobileCode> createState() => _MobileCodeState();
}

class _MobileCodeState extends State<MobileCode> {
  final _code = TextEditingController();
  bool _sent = false;
  String? _mobileError, _codeError;
  int _wait = 0;
  Timer? _timer;

  @override
  void dispose() {
    _code.dispose();
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _send() async {
    final wrong = checkMobile(widget.mobile.text);
    if (wrong != null) return setState(() => _mobileError = wrong);
    try {
      await App.read(context).api.sendOtp(widget.mobile.text, signup: widget.signUp);
    } on Exception catch (e) {
      if (mounted) setState(() => _mobileError = errorText(e));
      return;
    }
    if (!mounted) return;
    _code.clear();
    setState(() { _sent = true; _wait = 60; _mobileError = null; _codeError = null; });
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      setState(() => _wait--);
      if (_wait <= 0) timer.cancel();
    });
  }

  Future<void> _check(String code) async {
    if (_codeError != null) setState(() => _codeError = null);
    if (code.length < 6) return;
    try {
      await App.read(context).api.verifyOtp(widget.mobile.text, code);
      _timer?.cancel();
      if (mounted) widget.onVerified(true);
    } on Exception catch (e) {
      if (mounted) setState(() => _codeError = errorText(e));
    }
  }

  void _change() {
    _timer?.cancel();
    setState(() { _sent = false; _wait = 0; });
    widget.onVerified(false);
  }

  @override
  Widget build(BuildContext context) {
    final locked = _sent || widget.verified;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Field('Mobile number', widget.mobile,
          prefix: '+91 ',
          keyboard: TextInputType.phone,
          formatters: digitsOnly,
          maxLength: 10,
          readOnly: locked,
          autofill: const [AutofillHints.telephoneNumberNational],
          serverError: _mobileError,
          onChanged: (_) {
            if (_mobileError != null) setState(() => _mobileError = null);
          },
          helper: widget.verified ? null : 'We send a 6-digit code to this number.',
          suffix: locked
              ? TextButton(onPressed: _change, child: const Text('Change'))
              : null,
          validator: checkMobile),
      if (!locked)
        Padding(
            padding: const EdgeInsets.only(bottom: 20),
            child: ActionButton('Send code', secondary: true, onPressed: _send)),
      if (_sent && !widget.verified) ...[
        CodeField(_code, error: _codeError, onChanged: _check),
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: _wait > 0
              ? Text('Send again in $_wait seconds', style: Theme.of(context).textTheme.bodySmall)
              : TextButton(onPressed: _send, child: const Text('Send the code again')),
        ),
      ],
      // Not a visible input: it stops the form until the number is verified.
      FormField<bool>(
        validator: (_) => widget.verified ? null : 'Verify your mobile number to continue.',
        builder: (field) => widget.verified
            ? const Padding(
                padding: EdgeInsets.only(bottom: 20),
                child: Notice('Mobile number verified',
                    tone: Tone.success, icon: Icons.check_circle_outline))
            : field.hasError
                ? Padding(padding: const EdgeInsets.only(bottom: 20), child: ErrorLine(field.errorText!))
                : const SizedBox(width: double.infinity),
      ),
    ]);
  }
}

/// The 6-digit code in 6 boxes. Underneath it is one normal field, so typing, paste, the keyboard's
/// SMS suggestion and screen readers all work.
class CodeField extends StatefulWidget {
  const CodeField(this.controller, {super.key, this.error, required this.onChanged});
  final TextEditingController controller;
  final String? error;
  final ValueChanged<String> onChanged;
  @override
  State<CodeField> createState() => _CodeFieldState();
}

class _CodeFieldState extends State<CodeField> {
  final _focus = FocusNode();

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 20),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        ExcludeSemantics(child: Text('Code from the SMS', style: t.titleSmall)),
        const SizedBox(height: 6),
        ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 360),
          child: Stack(children: [
            ExcludeSemantics(
              child: ListenableBuilder(
                listenable: Listenable.merge([widget.controller, _focus]),
                builder: (context, _) {
                  final code = widget.controller.text;
                  return Row(children: [
                    for (var i = 0; i < 6; i++) ...[
                      if (i > 0) const SizedBox(width: 8),
                      Expanded(
                        child: Container(
                          constraints: const BoxConstraints(minHeight: 54),
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: Sv.white,
                            borderRadius: BorderRadius.circular(8),
                            border: _focus.hasFocus && i == code.length.clamp(0, 5)
                                ? Border.all(color: Sv.grey900, width: 2)
                                : Border.all(color: widget.error == null ? Sv.grey400 : Sv.red700),
                          ),
                          child: Text(i < code.length ? code[i] : '', style: mono.copyWith(fontSize: 22)),
                        ),
                      ),
                    ],
                  ]);
                },
              ),
            ),
            Positioned.fill(
              child: Opacity(
                opacity: 0,
                alwaysIncludeSemantics: true,
                child: Semantics(
                  label: 'Code from the SMS, 6 digits',
                  child: TextField(
                    controller: widget.controller,
                    focusNode: _focus,
                    autofocus: true,
                    keyboardType: TextInputType.number,
                    inputFormatters: [...digitsOnly, LengthLimitingTextInputFormatter(6)],
                    autofillHints: const [AutofillHints.oneTimeCode],
                    enableInteractiveSelection: true,
                    onChanged: widget.onChanged,
                    maxLines: null,
                    expands: true,
                    decoration: const InputDecoration(filled: false),
                  ),
                ),
              ),
            ),
          ]),
        ),
        const SizedBox(height: 8),
        if (widget.error != null)
          Semantics(liveRegion: true, child: ErrorLine(widget.error!))
        else
          Text('Preview: no SMS is sent. The code is ${StoreApi.sampleOtp}.', style: t.bodySmall),
      ]),
    );
  }
}

class CustomerSignUpScreen extends StatefulWidget {
  const CustomerSignUpScreen({super.key});
  @override
  State<CustomerSignUpScreen> createState() => _CustomerSignUpScreenState();
}

class _CustomerSignUpScreenState extends State<CustomerSignUpScreen> with FormSubmit {
  final _c = _Contact();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  Future<void> _create() => submit(() async {
        final app = App.read(context);
        await app.signedIn(await app.api.signUpCustomer(
            name: _c.name.text.trim(),
            mobile: _c.mobile.text,
            email: _c.email.text.trim(),
            password: _c.password.text));
        if (!mounted) return;
        toast(context, 'Welcome, ${_c.name.text.trim()}');
        Navigator.pop(context, true);
      });

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: brandBar(),
        body: FormPage(formKey: formKey, banner: banner, children: [
          Text('Create your account', style: Theme.of(context).textTheme.headlineLarge),
          const SizedBox(height: 24),
          _ContactFields(_c, errors,
              nameLabel: 'Your name', onVerified: (v) => setState(() => _c.verified = v)),
          ActionButton('Create account', onPressed: _create),
        ]),
      );
}

class GstinField extends StatelessWidget {
  const GstinField(this.controller, {super.key, this.serverError, this.onChanged});
  final TextEditingController controller;
  final String? serverError;
  final ValueChanged<String>? onChanged;
  @override
  Widget build(BuildContext context) => Field('GSTIN', controller,
      capitals: TextCapitalization.characters,
      formatters: upperCase,
      maxLength: 15,
      style: mono,
      helper: '15 characters, from your GST certificate.',
      serverError: serverError,
      onChanged: onChanged,
      validator: checkGstin);
}

/// The business half of the retailer form. Used to sign up and to re-submit.
class _BusinessDraft {
  _BusinessDraft([Business? b])
      : name = TextEditingController(text: b?.name),
        gstin = TextEditingController(text: b?.gstin),
        pan = TextEditingController(text: b?.pan),
        address = TextEditingController(text: b?.address),
        city = TextEditingController(text: b?.city),
        pincode = TextEditingController(text: b?.pincode),
        type = b?.type,
        stateCode = b?.stateCode ?? gujarat,
        documents = {...?b?.documents};
  final TextEditingController name, gstin, pan, address, city, pincode;
  String? type;
  String stateCode;
  final Map<String, String> documents;

  Business build() => Business(
      name: name.text.trim(),
      type: type!,
      gstin: gstin.text,
      pan: pan.text,
      address: address.text.trim(),
      city: city.text.trim(),
      stateCode: stateCode,
      pincode: pincode.text,
      documents: {...documents});

  void dispose() {
    for (final c in [name, gstin, pan, address, city, pincode]) {
      c.dispose();
    }
  }
}

class _BusinessFields extends StatefulWidget {
  const _BusinessFields(this.d, this.errors);
  final _BusinessDraft d;
  final Map<String, String> errors;
  @override
  State<_BusinessFields> createState() => _BusinessFieldsState();
}

class _BusinessFieldsState extends State<_BusinessFields> {
  _BusinessDraft get d => widget.d;

  @override
  Widget build(BuildContext context) {
    final needed = documentKinds.keys.where((k) => k != 'udyamOrLicence');
    final added = needed.where(d.documents.containsKey).length;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const SectionLabel('Business', top: 0),
        Field('Business or shop name', d.name,
            capitals: TextCapitalization.words, validator: needs('your business name')),
        PickField<String>('Business type', d.type, {for (final t in businessTypes) t: t},
            onChanged: (v) => d.type = v, missing: 'Choose your business type.'),
        GstinField(d.gstin, serverError: widget.errors['gstin'], onChanged: (v) {
          // The PAN sits inside the GSTIN, so fill it in. It can still be changed.
          if (v.length == 15) d.pan.text = panFromGstin(v);
        }),
        Field('PAN', d.pan,
            capitals: TextCapitalization.characters,
            formatters: upperCase,
            maxLength: 10,
            style: mono,
            helper: 'Filled in from your GSTIN.',
            validator: (v) => checkPan(v, d.gstin.text)),
        const SectionLabel('Address', top: 8),
        Field('Business address', d.address,
            capitals: TextCapitalization.sentences,
            autofill: const [AutofillHints.streetAddressLine1],
            validator: needs('your business address')),
        PlaceFields(d.pincode, d.city, d.stateCode, (v) => d.stateCode = v),
        const SectionLabel('Documents', top: 8),
        Text('$added of ${needed.length} needed papers added',
            style: Theme.of(context)
                .textTheme
                .titleSmall!
                .copyWith(color: added == needed.length ? Sv.green : Sv.grey900)),
        Text('PDF, JPG or PNG · up to 5 MB each', style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: 12),
        for (final k in documentKinds.entries)
          _DocumentField(k.value, d.documents[k.key],
              optional: k.key == 'udyamOrLicence',
              onChanged: (name) => setState(
                  () => name == null ? d.documents.remove(k.key) : d.documents[k.key] = name)),
      ]);
  }
}

class _DocumentField extends StatefulWidget {
  const _DocumentField(this.label, this.fileName, {required this.optional, required this.onChanged});
  final String label;
  final String? fileName;
  final bool optional;
  final ValueChanged<String?> onChanged;
  @override
  State<_DocumentField> createState() => _DocumentFieldState();
}

class _DocumentFieldState extends State<_DocumentField> {
  bool _busy = false;
  String? _error;

  Future<void> _pick() async {
    final api = App.read(context).api;
    final file = await FilePicker.pickFile(
        type: FileType.custom, allowedExtensions: const ['pdf', 'jpg', 'jpeg', 'png']);
    if (file == null || !mounted) return;
    setState(() { _busy = true; _error = null; });
    try {
      final size = await file.length();
      if (size == null) throw const ApiError('INTERNAL', 'This file could not be read. Try another one.');
      final name = await api.uploadDocument(file.name, size);
      if (mounted) widget.onChanged(name);
    } on Exception catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final name = widget.fileName;
    return FormField<String>(
      validator: (_) => widget.optional || widget.fileName != null ? null : 'Add this document.',
      builder: (field) {
        final error = _error ?? (name == null ? field.errorText : null);
        return Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Panel(
            padding: const EdgeInsets.fromLTRB(14, 10, 10, 10),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Icon(
                    name == null
                        ? Icons.upload_file_outlined
                        : _fileIcon(name),
                    color: Sv.grey700),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(widget.label, style: t.titleSmall),
                    if (name != null) Text(name, style: t.bodySmall, overflow: TextOverflow.ellipsis),
                  ]),
                ),
                if (_busy)
                  const Padding(
                      padding: EdgeInsets.all(12),
                      child: SizedBox.square(
                          dimension: 20,
                          child: CircularProgressIndicator(strokeWidth: 2.4, semanticsLabel: 'Uploading')))
                else
                  TextButton(
                      onPressed: _pick,
                      child: Text(name == null ? 'Add' : 'Replace',
                          semanticsLabel: '${name == null ? 'Add' : 'Replace'} ${widget.label}')),
                if (name != null && !_busy)
                  IconButton(
                      tooltip: 'Remove ${widget.label}',
                      onPressed: () => widget.onChanged(null),
                      icon: const Icon(Icons.close, size: 20)),
              ]),
              if (error != null) Padding(padding: const EdgeInsets.only(top: 4), child: ErrorLine(error)),
            ]),
          ),
        );
      },
    );
  }
}

class RetailerSignUpScreen extends StatefulWidget {
  const RetailerSignUpScreen({super.key});
  @override
  State<RetailerSignUpScreen> createState() => _RetailerSignUpScreenState();
}

class _RetailerSignUpScreenState extends State<RetailerSignUpScreen> with FormSubmit {
  final _c = _Contact();
  final _b = _BusinessDraft();
  int _step = 1;

  @override
  void dispose() {
    _c.dispose();
    _b.dispose();
    super.dispose();
  }

  Future<void> _next() => submit(() async => setState(() => _step = 2));

  Future<void> _send() => submit(() async {
        try {
          await App.read(context).api.signUpRetailer(
              name: _c.name.text.trim(),
              mobile: _c.mobile.text,
              email: _c.email.text.trim(),
              password: _c.password.text,
              business: _b.build());
        } on ApiError catch (e) {
          // The field with the mistake is on the first step.
          if (mounted && e.fields.containsKey('email')) setState(() => _step = 1);
          rethrow;
        }
        if (mounted) showApplication(context);
      });

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return PopScope(
      canPop: _step == 1,
      onPopInvokedWithResult: (popped, _) {
        if (!popped) setState(() => _step = 1);
      },
      child: Scaffold(
        appBar: brandBar(title: Text('Step $_step of 2')),
        // The key per step starts each step at the top.
        body: FormPage(key: ValueKey(_step), formKey: formKey, banner: banner, children: [
          Semantics(
            label: 'Step $_step of 2',
            excludeSemantics: true,
            child: Row(children: [
              Expanded(child: WireLine(_step, of: 2, ends: false)),
            ]),
          ),
          const SizedBox(height: 20),
          Text(_step == 1 ? 'Open a trade account' : 'Your business', style: t.headlineLarge),
          const SizedBox(height: 6),
          Text(
              _step == 1
                  ? 'First, who should we contact? Next you will need your GSTIN, PAN and a shop photo.'
                  : 'We check these before switching on trade prices.',
              style: t.bodyLarge!.copyWith(color: Sv.grey600)),
          const SizedBox(height: 24),
          if (_step == 1) ...[
            _ContactFields(_c, errors,
                nameLabel: 'Contact person', onVerified: (v) => setState(() => _c.verified = v)),
            ActionButton('Next: your business', onPressed: _next),
          ] else ...[
            _BusinessFields(_b, errors),
            const SizedBox(height: 12),
            ActionButton('Submit for review', onPressed: _send),
          ],
        ]),
      ),
    );
  }
}

void showApplication(BuildContext context) => Navigator.of(context).pushAndRemoveUntil(
    MaterialPageRoute<void>(builder: (_) => const ApplicationScreen()), (r) => r.isFirst);

/// What a retailer sees until staff approve them.
class ApplicationScreen extends StatefulWidget {
  const ApplicationScreen({super.key});
  @override
  State<ApplicationScreen> createState() => _ApplicationScreenState();
}

class _ApplicationScreenState extends State<ApplicationScreen> {
  int _version = 0;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Trade account')),
      body: Loader(
        key: ValueKey(_version), // after sending again: from the top, with the new status
        wholePage: true, // pull down to see if the answer is there
        load: App.read(context).api.application,
        builder: (context, b) {
          final rejected = b.status == RetailerStatus.rejected;
          Widget step(String title, String text, {required bool done, bool now = false, bool last = false}) =>
              TimelineStep(
                isDone: done,
                isNow: now,
                isLast: last,
                color: now && rejected ? Sv.red700 : null,
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(title, style: t.titleSmall!.copyWith(fontSize: 15, color: done ? null : Sv.grey600)),
                  Text(text, style: t.bodyMedium!.copyWith(color: Sv.grey600)),
                ]),
              );
          return PageList(maxWidth: 520, children: [
            Text(rejected ? 'Please fix this and send it again' : 'We are checking your documents', style: t.headlineLarge),
            const SizedBox(height: 16),
            if (rejected) ...[
              Notice(b.rejectionReason ?? 'Call us to hear what is missing.',
                  tone: Tone.problem, icon: Icons.error_outline),
              const SizedBox(height: 12),
              FilledButton(
                  onPressed: () async {
                    final sent = await push<bool>(context, _ResubmitScreen(b));
                    if (sent == true && mounted) setState(() => _version++);
                  },
                  child: const Text('Edit and re-submit')),
              const SizedBox(height: 20),
            ],
            Panel(
              child: Column(children: [
                step('Papers sent', 'We have them.', done: true),
                rejected
                    ? step('Needs a change', 'What you filled in before is still there.',
                        done: true, now: true)
                    : step('We check them', 'You get an email and an SMS with the answer.', done: true, now: true),
                step('Trade prices', 'You can log in and buy at trade prices.', done: false, last: true),
              ]),
            ),
            const SizedBox(height: 16),
            if (!rejected) ...[
              OutlinedButton(onPressed: () => goToTab(context, 1), child: const Text('Look at the products')),
              const SizedBox(height: 10),
            ],
            OutlinedButton.icon(
                onPressed: () => callUs(context),
                icon: const Icon(Icons.call_outlined, size: 20),
                label: const Text('Call us about this')),
            const SectionLabel('What you sent'),
            BusinessDetails(b),
            const SizedBox(height: 12),
            DocumentRows(b),
          ]);
        },
      ),
    );
  }
}

class BusinessDetails extends StatelessWidget {
  const BusinessDetails(this.b, {super.key});
  final Business b;
  @override
  Widget build(BuildContext context) => Panel(
        child: Column(children: [
          KeyValue('Business', b.name),
          KeyValue('Type', b.type),
          KeyValue('GSTIN', b.gstin, valueStyle: mono.copyWith(fontSize: 14)),
          KeyValue('PAN', b.pan, valueStyle: mono.copyWith(fontSize: 14)),
          KeyValue('Address', '${b.address}, ${b.city}, ${states[b.stateCode]} ${b.pincode}'),
        ]),
      );
}

/// The papers a business sent, with their file names.
class DocumentRows extends StatelessWidget {
  const DocumentRows(this.b, {super.key});
  final Business b;
  @override
  Widget build(BuildContext context) => PanelRows([
        for (final d in b.documents.entries)
          ListTile(
              minTileHeight: 56,
              leading: Icon(_fileIcon(d.value), color: Sv.grey700),
              title: Text(documentKinds[d.key]!.replaceAll(' (optional)', ''),
                  style: Theme.of(context).textTheme.bodyLarge),
              subtitle: Text(d.value)),
      ]);
}

IconData _fileIcon(String name) =>
    name.toLowerCase().endsWith('.pdf') ? Icons.picture_as_pdf_outlined : Icons.image_outlined;

class _ResubmitScreen extends StatefulWidget {
  const _ResubmitScreen(this.business);
  final Business business;
  @override
  State<_ResubmitScreen> createState() => _ResubmitScreenState();
}

class _ResubmitScreenState extends State<_ResubmitScreen> with FormSubmit {
  late final _b = _BusinessDraft(widget.business);

  @override
  void dispose() {
    _b.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Edit and re-submit')),
        // The reason stays in view while the form scrolls.
        body: Column(children: [
          ColoredBox(
            color: Sv.red50,
            child: LayoutBuilder(
              builder: (_, box) => Padding(
                padding: EdgeInsets.symmetric(horizontal: sideMargin(box.maxWidth, 520), vertical: 12),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Icon(Icons.error_outline, size: 20, color: Sv.red700),
                  const SizedBox(width: 10),
                  Expanded(
                      child: Text('Fix this: ${widget.business.rejectionReason}',
                          style: Theme.of(context).textTheme.titleSmall!.copyWith(color: Sv.red700))),
                ]),
              ),
            ),
          ),
          Expanded(child: FormPage(formKey: formKey, banner: banner, children: [
          _BusinessFields(_b, errors),
          const SizedBox(height: 12),
          ActionButton('Submit again',
              onPressed: () => submit(() async {
                    await App.read(context).api.resubmit(_b.build());
                    if (context.mounted) Navigator.pop(context, true);
                  })),
        ])),
        ]),
      );
}

class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key});
  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> with FormSubmit {
  final _mobile = TextEditingController(), _password = TextEditingController();
  bool _verified = false;

  @override
  void dispose() {
    _mobile.dispose();
    _password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: brandBar(),
        body: FormPage(formKey: formKey, banner: banner, children: [
          Text('Set a new password', style: Theme.of(context).textTheme.headlineLarge),
          const SizedBox(height: 24),
          MobileCode(_mobile,
              verified: _verified, signUp: false, onVerified: (v) => setState(() => _verified = v)),
          PasswordField('New password', _password, isNew: true),
          ActionButton('Save password',
              onPressed: () => submit(() async {
                    await App.read(context).api.resetPassword(_mobile.text, _password.text);
                    if (!context.mounted) return;
                    toast(context,
                        App.read(context).viewer == null ? 'Password saved. Log in with it now.' : 'Password saved.');
                    Navigator.pop(context);
                  })),
        ]),
      );
}

/// Pincode first, then city and state.
class PlaceFields extends StatelessWidget {
  const PlaceFields(this.pincode, this.city, this.stateCode, this.onState, {super.key});
  final TextEditingController pincode, city;
  final String stateCode;
  final ValueChanged<String> onState;
  @override
  Widget build(BuildContext context) {
    final pin = Field('Pincode', pincode,
        keyboard: TextInputType.number,
        formatters: digitsOnly,
        maxLength: 6,
        autofill: const [AutofillHints.postalCode],
        validator: checkPincode);
    final town = Field('City', city,
        capitals: TextCapitalization.words,
        autofill: const [AutofillHints.addressCity],
        validator: needs('your city'));
    // Side by side, unless the text is too large for that.
    final wide = MediaQuery.widthOf(context) >= MediaQuery.textScalerOf(context).scale(320);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (wide)
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(flex: 2, child: pin),
            const SizedBox(width: 12),
            Expanded(flex: 3, child: town),
          ])
        else ...[pin, town],
        PickField<String>('State', stateCode,
            Map.fromEntries(states.entries.toList()..sort((a, b) => a.value.compareTo(b.value))),
            onChanged: onState, missing: 'Choose your state.'),
      ]);
  }
}

/// A labelled drop-down.
class PickField<T> extends StatelessWidget {
  const PickField(this.label, this.value, this.options,
      {super.key, required this.onChanged, required this.missing});
  final String label, missing;
  final T? value;
  final Map<T, String> options;
  final ValueChanged<T> onChanged;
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
          child: DropdownButtonFormField<T>(
            initialValue: value,
            isExpanded: true,
            hint: const Text('Choose'),
            style: t.bodyLarge,
            validator: (v) => v == null ? missing : null,
            errorBuilder: (_, text) => ErrorLine(text),
            items: [
              for (final o in options.entries)
                DropdownMenuItem(value: o.key, child: Text(o.value, overflow: TextOverflow.ellipsis)),
            ],
            onChanged: (v) => onChanged(v as T),
          ),
        ),
      ]),
    );
  }
}
