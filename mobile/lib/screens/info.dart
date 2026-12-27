import 'package:flutter/material.dart';

import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'account.dart';
import 'home.dart';

const _work = {
  '11 kV switchyards and HT/EHT substations': Icons.electrical_services,
  'Transformer installation, testing and oil filtration': Icons.bolt,
  'LT/HT panel installation': Icons.dns_outlined,
  'Cable laying, termination and jointing': Icons.cable,
  'Earthing systems': Icons.vertical_align_bottom,
  'Industrial machinery wiring': Icons.precision_manufacturing_outlined,
  'Electrical liaisoning and consulting': Icons.handshake_outlined,
  'Street-light pole installation and maintenance': Icons.light_outlined,
};

class AboutScreen extends StatelessWidget {
  const AboutScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    void directions() => openLink(
        context,
        Uri.https('www.google.com', '/maps/search/',
            {'api': '1', 'query': 'Siddhi Vinayak Power Solutions, $companyAddress'}).toString());
    Widget quick(IconData icon, String text, VoidCallback onTap) => OutlinedButton.icon(
        style: const ButtonStyle(minimumSize: WidgetStatePropertyAll(Size(48, 44))),
        onPressed: onTap,
        icon: Icon(icon, size: 20),
        label: Text(text));
    return Scaffold(
      appBar: AppBar(title: const Text('About and contact')),
      body: PageList(children: [
        Panel(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Wordmark(),
            const SizedBox(height: 16),
            Text('Industrial electrical supplier and contractor',
                style: t.headlineLarge),
            const SizedBox(height: 10),
            Text('For factories, contractors, panel builders and shops around Palsana and Surat.',
                style: t.bodyLarge!.copyWith(color: Sv.grey600)),
            const SizedBox(height: 18),
            Wrap(spacing: 8, runSpacing: 8, children: [
              quick(Icons.call_outlined, 'Call', () => callUs(context)),
              quick(Icons.chat_outlined, 'WhatsApp', () => whatsApp(context, 'Hi, I have a question.')),
              quick(Icons.directions_outlined, 'Directions', directions),
            ]),
          ]),
        ),
        const SectionLabel('Electrical work we do'),
        Text('Tap one to ask us about it on WhatsApp.', style: t.bodyMedium!.copyWith(color: Sv.grey600)),
        const SizedBox(height: 10),
        PanelRows([
          for (final w in _work.entries)
            NavRow(w.value, w.key, onTap: () => whatsApp(context, 'Hi, I want to ask about: ${w.key}.')),
        ]),
        const SectionLabel('Contact'),
        PanelRows([
          NavRow(Icons.call_outlined, companyPhoneShown, onTap: () => callUs(context)),
          NavRow(Icons.mail_outline, companyEmail, onTap: () => emailUs(context)),
          NavRow(Icons.location_on_outlined, 'Visit our shop', subtitle: companyAddress, onTap: directions),
        ]),
      ]),
    );
  }
}

/// Name, icon, what it answers, and what the app can already do about it.
/// The last one only says what the app does today. It is not the policy.
const _policies = [
  ('Terms', Icons.description_outlined, 'The rules for buying from us', null),
  ('Privacy', Icons.lock_outline, 'What we know about you',
      'You can change your name and email, or delete your account, in Account, under Profile.'),
  ('Shipping', Icons.local_shipping_outlined, 'Where and how we deliver',
      'When an order leaves our shop, its page shows the transporter and tracking number.'),
  ('Returns and refunds', Icons.assignment_return_outlined, 'If something is wrong with an item',
      'Tell us on WhatsApp what is wrong, with your order number.'),
  ('Cancellation', Icons.cancel_outlined, 'How to stop an order',
      'You can cancel an order until we pack it. Open the order and tap “Cancel order”.'),
];

class PoliciesScreen extends StatelessWidget {
  const PoliciesScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Policies')),
        body: PageList(children: [
          PanelRows([
            for (final (name, icon, answers, _) in _policies)
              NavRow(icon, name, subtitle: answers, onTap: () => push(context, PolicyScreen(name))),
          ]),
          const SectionLabel('Cannot find your answer?'),
          WhatsAppButton(() => 'Hi, I have a question about your policies.'),
        ]),
      );
}

/// The wording is legal text, so it has to come from the company. Nothing is made up here.
class PolicyScreen extends StatelessWidget {
  const PolicyScreen(this.name, {super.key});
  final String name;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final (_, _, answers, inApp) = _policies.firstWhere((p) => p.$1 == name);
    final orders = name == 'Shipping' || name == 'Cancellation' || name == 'Returns and refunds';
    return Scaffold(
      appBar: AppBar(title: Text(name)),
      body: PageList(children: [
        Text(answers, style: t.headlineLarge),
        const SizedBox(height: 16),
        const Notice('The text of this policy is not ready yet. It will be added before the app is published.',
            tone: Tone.waiting),
        if (inApp != null) ...[
          const SectionLabel('In the app now'),
          Text(inApp, style: t.bodyLarge),
          if (orders && App.of(context).viewer != null) ...[
            const SizedBox(height: 14),
            OutlinedButton(
                onPressed: () => push(context, const OrdersScreen()), child: const Text('Go to my orders')),
          ],
        ],
        const SectionLabel('Ask us'),
        WhatsAppButton(() => 'Hi, I have a question about: $name.'),
        const SizedBox(height: 10),
        OutlinedButton.icon(
            onPressed: () => callUs(context),
            icon: const Icon(Icons.call_outlined, size: 20),
            label: const Text(companyPhoneShown)),
      ]),
    );
  }
}
