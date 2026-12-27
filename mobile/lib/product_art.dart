import 'package:flutter/material.dart';

import 'theme.dart';

/// The insulation colours a wire is sold in.
const wireColours = {
  'Red': Color(0xFFC62026),
  'Black': Color(0xFF2A2A2A),
  'Blue': Color(0xFF1F5FAE),
  'Yellow': Color(0xFFE7B90F),
  'Green': Color(0xFF23824A),
};

/// The pictures of wire, each with the colour it shows when none is chosen.
const wires = {'coil': 'Red', 'lsh': 'Red', 'hffr': 'Black', 'solar': 'Red'};

/// The light of a lamp by its colour temperature: 4000 K is neutral, 5700 K is daylight.
Color lampLight(String? kelvin) =>
    (int.tryParse((kelvin ?? '').split(' ').first) ?? 4000) >= 5000 ? Sv.daylight : Sv.lamplight;

bool isLamp(String art) => art.startsWith('street') || art == 'flood';

/// The stage a product stands on: the colour in the middle, around it, and at the edge. A wire colours its
/// own page, a lamp stands in the night. White words can be read on all of them (test/look_test.dart).
typedef Tones = (Color, Color, Color);
Tones stageOf(String art, [String? colour]) => switch (wires.containsKey(art) ? colour ?? wires[art] : art) {
      'Red' => const (Color(0xFFB01A22), Color(0xFF8B1118), Color(0xFF4E080D)),
      'Blue' => const (Color(0xFF2867B6), Color(0xFF184F96), Color(0xFF0A2547)),
      'Yellow' => const (Color(0xFF8F6A04), Color(0xFF6B4E02), Color(0xFF352600)),
      'Green' => const (Color(0xFF1F7A46), Color(0xFF145C34), Color(0xFF062B17)),
      'circulator' || 'exhaust' => const (Color(0xFF4C6676), Color(0xFF2E414E), Color(0xFF111B22)),
      'cooler' => const (Color(0xFF2F6F69), Color(0xFF1B4C48), Color(0xFF09211F)),
      'panel' => const (Color(0xFF7A5233), Color(0xFF55361F), Color(0xFF26170C)),
      'Black' || 'sensor' => const (Color(0xFF5A5A63), Color(0xFF34343A), Color(0xFF141416)),
      _ => const (Color(0xFF2B2C3A), Color(0xFF191A22), Color(0xFF0B0B10)),
    };

/// The tile a product stands on in a list.
Color tileOf(String art, [String? colour]) => switch (wires.containsKey(art) ? colour ?? wires[art] : art) {
      _ when isLamp(art) => const Color(0xFF1F1D22),
      _ when art == 'solar' => const Color(0xFFEBDCC2),
      'Red' => const Color(0xFFF0CFCC),
      'Blue' => const Color(0xFFCBDAEC),
      'Yellow' => const Color(0xFFF3E4B4),
      'Green' => const Color(0xFFCBE3D4),
      'Black' => const Color(0xFFDBDBDD),
      'cooler' => const Color(0xFFCFE0DD),
      'panel' => const Color(0xFFE8D8C6),
      _ => const Color(0xFFD2DBE3),
    };

/// What a product is, in the two words a buyer uses.
/// ponytail: kept here until the API has a short name. Without one the full name is shown.
String? shortName(String art) => const {
      'coil': 'House wire',
      'lsh': 'Low smoke wire',
      'hffr': 'Panel wire',
      'solar': 'Solar cable',
      'street': 'Street light',
      'street2': 'Street light',
      'flood': 'Flood light',
      'sensor': 'Motion sensor',
      'circulator': 'Air circulator',
      'exhaust': 'Exhaust fan',
      'cooler': 'Air cooler',
    }[art];

/// The product itself, cut out.
///
/// ponytail: flat drawings (design/pictures.py) stand in until the client sends real photos
/// (docs/info.md Q11). Then this becomes Image.network, and nothing else changes.
class ProductShot extends StatelessWidget {
  const ProductShot(this.art, {super.key, this.colour, this.bare = false});
  final String art;
  final String? colour;

  /// A wire without its loose end, for a stage that draws that end itself.
  final bool bare;

  @override
  Widget build(BuildContext context) => Image.asset(
        'assets/products/$file.webp',
        fit: BoxFit.contain,
        gaplessPlayback: true,
        filterQuality: FilterQuality.medium,
        excludeFromSemantics: true,
        // A kind of product this version does not know yet.
        errorBuilder: (_, _, _) => const Icon(Icons.bolt, color: Sv.grey400, size: 40),
      );

  /// The name of the picture in assets/products.
  String get file => wires.containsKey(art)
      ? '${art}_${(wireColours.containsKey(colour) ? colour! : wires[art]!).toLowerCase()}${bare ? '_bare' : ''}'
      : art;
}

/// A product on a plain tile, 1:1 unless [aspect] says otherwise.
class ProductPhoto extends StatelessWidget {
  const ProductPhoto(this.art,
      {super.key, this.colour, this.label, this.background = Sv.sand, this.aspect = 1});
  final String art;
  final String? colour, label;
  final Color background;
  final double aspect;

  @override
  Widget build(BuildContext context) => Semantics(
        image: label != null,
        label: label,
        child: ColoredBox(
          color: background,
          child: AspectRatio(aspectRatio: aspect, child: ProductShot(art, colour: colour)),
        ),
      );
}
