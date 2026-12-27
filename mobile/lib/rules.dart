import 'package:intl/intl.dart';

/// Pure rules from docs/backend.md §7.1, §7.2, §7.11 and docs/frontend.md §10, §13.
/// Money is always whole paise.

final _whole = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 0);
final _exact = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 2);

/// ₹1,23,456, with paise only when there are any.
String money(int paise) => (paise % 100 == 0 ? _whole : _exact).format(paise / 100);

/// The values of one option on one short line: "1 to 4 sq mm", "450 / 600 / 750 mm".
String optionRange(List<String> values) {
  final space = values.first.indexOf(' ');
  final unit = space < 0 ? '' : values.first.substring(space);
  final sameUnit = values.every((v) => v.endsWith(unit));
  final short = [for (final v in values) sameUnit ? v.substring(0, v.length - unit.length) : v];
  return short.length > 3 ? '${short.first} to ${short.last}${sameUnit ? unit : ''}' : short.join(' / ') + (sameUnit ? unit : '');
}

/// Choices with a number go from small to large: 60 W, 70 W, 100 W. Names keep their order.
List<MapEntry<String, int>> inOrder(Map<String, int> counts) {
  double? size(String s) => double.tryParse(s.split(' ').first);
  final list = counts.entries.toList();
  if (list.every((e) => size(e.key) != null)) list.sort((a, b) => size(a.key)!.compareTo(size(b.key)!));
  return list;
}

DateTime _ist(DateTime t) => t.toUtc().add(const Duration(hours: 5, minutes: 30));
String dateTimeIst(DateTime t) => DateFormat('d MMM y, h:mm a').format(_ist(t));
String dateIst(DateTime t) => DateFormat('d MMM y').format(_ist(t));

int gstOn(int taxable, int rateBp) => (taxable * rateBp + 5000) ~/ 10000;
int withGst(int ex, int rateBp) => ex + gstOn(ex, rateBp);

/// CGST and SGST are each half the rate, rounded on their own.
int halfGstOn(int taxable, int rateBp) => (taxable * rateBp + 10000) ~/ 20000;

const gujarat = '24';

const states = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh',
  '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh',
  '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur',
  '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal',
  '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli and Daman & Diu', '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa',
  '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh',
};

const _chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
final _gstinShape = RegExp(r'^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$');

String gstinCheckDigit(String first14) {
  var sum = 0;
  for (var i = 0; i < 14; i++) {
    final product = _chars.indexOf(first14[i]) * (i.isEven ? 1 : 2);
    sum += product ~/ 36 + product % 36;
  }
  return _chars[(36 - sum % 36) % 36];
}

String panFromGstin(String gstin) => gstin.length >= 12 ? gstin.substring(2, 12) : '';

// Validators return the message to show, or null when the value is fine.

String? checkGstin(String? v) {
  final s = (v ?? '').trim();
  if (s.length != 15) return 'GSTIN must be 15 characters.';
  if (!_gstinShape.hasMatch(s)) return 'Check the GSTIN. It should look like 24ABCDE1234F1Z5.';
  if (!states.containsKey(s.substring(0, 2))) return 'The first 2 digits are not a state code.';
  if (gstinCheckDigit(s) != s[14]) return 'Check the GSTIN. One of the characters is wrong.';
  return null;
}

String? checkPan(String? v, String gstin) {
  final s = (v ?? '').trim();
  if (!RegExp(r'^[A-Z]{5}[0-9]{4}[A-Z]$').hasMatch(s)) return 'PAN should look like ABCDE1234F.';
  if (gstin.length == 15 && s != panFromGstin(gstin)) return 'This PAN does not match your GSTIN.';
  return null;
}

String? checkMobile(String? v) => RegExp(r'^[6-9][0-9]{9}$').hasMatch((v ?? '').trim())
    ? null
    : 'Enter a 10-digit mobile number.';

String? checkEmail(String? v) => RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]{2,}$').hasMatch((v ?? '').trim())
    ? null
    : 'Enter an email address like name@example.com.';

String? checkPassword(String? v) => (v ?? '').length >= 8 ? null : 'Use at least 8 characters.';

String? checkPincode(String? v) =>
    RegExp(r'^[1-9][0-9]{5}$').hasMatch((v ?? '').trim()) ? null : 'Enter a 6-digit pincode.';

String? Function(String?) needs(String what) =>
    (v) => (v ?? '').trim().isEmpty ? 'Enter $what.' : null;
