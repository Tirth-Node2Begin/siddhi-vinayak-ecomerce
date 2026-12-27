import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// The reds, greys and status colours come from docs/color-theme.md §5. Ivory, copper and night are the
/// app's own (mobile/docs/redesign-plan.md §8): the team still has to agree to them.
abstract final class Sv {
  static const red50 = Color(0xFFFFF2F1);
  static const red200 = Color(0xFFFFCBC5);
  static const red600 = Color(0xFFBE1622); // logo red: brand and the one main action
  static const red700 = Color(0xFFA0171E);
  static const red800 = Color(0xFF7E1417);

  static const white = Color(0xFFFFFFFF);
  static const grey25 = Color(0xFFFAFAF9);
  static const grey50 = Color(0xFFF5F5F4);
  static const grey100 = Color(0xFFEDEDEB);
  static const grey200 = Color(0xFFE1E1DE);
  static const grey300 = Color(0xFFC9C9C6);
  static const grey400 = Color(0xFF8A8A87);
  static const grey500 = Color(0xFF707070);
  static const grey600 = Color(0xFF595958);
  static const grey700 = Color(0xFF434342);
  static const grey900 = Color(0xFF1C1C1C);
  static const grey950 = Color(0xFF161616);

  // The page: warm paper, so white panels and white products stand out without lines around them.
  static const ivory = Color(0xFFFAF6EE);
  static const sand = Color(0xFFF3ECDF); // behind a product inside a white panel
  static const sandLine = Color(0xFFD9CDB9);

  // Copper is the current: progress, and trade prices.
  static const copper = Color(0xFFB8723A);
  static const copperLight = Color(0xFFE3A768); // on night
  static const copperInk = Color(0xFF6E3D14);
  static const copperBg = Color(0xFFF7EADB);

  // Night is the bar with the tabs. Lamplight is the open tab, and the two light colours a lamp is sold in.
  static const night = Color(0xFF14110F);
  static const lamplight = Color(0xFFFFEBCF); // 4000 K
  static const daylight = Color(0xFFDFEAFF); // 5700 K

  static const green = Color(0xFF17683A);
  static const greenBg = Color(0xFFEAF5EE);
  static const amber = Color(0xFF8A4B00);
  static const amberBg = Color(0xFFFFF3DC);
  static const blue = Color(0xFF1D4F91);
  static const blueBg = Color(0xFFEAF1FA);
  static const whatsapp = Color(0xFF0E7A3E);
}

/// Numbers that are read out or copied (SKU, GSTIN, order number): a little more room.
const mono = TextStyle(fontFamily: 'DMSans', fontWeight: FontWeight.w500, letterSpacing: .4);

ThemeData svTheme() {
  const display = 'DMSans';
  // Material spaces small letters widely. This typeface does not need it.
  const text = TextTheme(
    headlineLarge: TextStyle(letterSpacing: -.6, fontFamily: display, fontSize: 29, height: 1.12, fontWeight: FontWeight.w700),
    headlineSmall: TextStyle(letterSpacing: -.3, fontFamily: display, fontSize: 20, height: 1.15, fontWeight: FontWeight.w600),
    titleLarge: TextStyle(letterSpacing: 0, fontSize: 20, height: 1.3, fontWeight: FontWeight.w600),
    titleMedium: TextStyle(letterSpacing: 0, fontSize: 17, height: 1.35, fontWeight: FontWeight.w600),
    titleSmall: TextStyle(letterSpacing: 0, fontSize: 14, height: 1.35, fontWeight: FontWeight.w600),
    bodyLarge: TextStyle(letterSpacing: 0, fontSize: 16, height: 1.5),
    bodyMedium: TextStyle(letterSpacing: 0, fontSize: 14, height: 1.45),
    bodySmall: TextStyle(letterSpacing: 0, fontSize: 13, height: 1.4, color: Sv.grey600),
    labelLarge: TextStyle(letterSpacing: 0, fontSize: 16, height: 1.25, fontWeight: FontWeight.w600),
    labelSmall: TextStyle(fontSize: 12, height: 1.3, fontWeight: FontWeight.w600, letterSpacing: 0.72),
  );
  const radius = RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(26))); // a pill on one line
  const minSize = Size(48, 50);
  const pad = EdgeInsets.symmetric(horizontal: 18, vertical: 12);
  OutlineInputBorder border(Color c, [double w = 1]) =>
      OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: c, width: w));
  // Focus ring: grey 900, so it also shows on red buttons.
  WidgetStateProperty<BorderSide?> focusSide(BorderSide? rest) => WidgetStateProperty.resolveWith(
      (s) => s.contains(WidgetState.focused) ? const BorderSide(color: Sv.grey900, width: 2) : rest);

  return ThemeData(
    useMaterial3: true,
    fontFamily: 'DMSans',
    textTheme: text.apply(bodyColor: Sv.grey900, displayColor: Sv.grey900),
    scaffoldBackgroundColor: Sv.ivory,
    colorScheme: const ColorScheme.light(
      primary: Sv.red600,
      onPrimary: Sv.white,
      secondary: Sv.grey900,
      onSecondary: Sv.white,
      surface: Sv.white,
      onSurface: Sv.grey900,
      onSurfaceVariant: Sv.grey600,
      surfaceContainerHighest: Sv.grey100,
      error: Sv.red700,
      outline: Sv.grey400,
      outlineVariant: Sv.grey200,
      surfaceTint: Colors.transparent,
    ),
    dividerTheme: const DividerThemeData(color: Sv.grey200, thickness: 1, space: 1),
    appBarTheme: const AppBarTheme(
      backgroundColor: Sv.ivory,
      foregroundColor: Sv.grey900,
      elevation: 0,
      scrolledUnderElevation: 1.5, // a line only once something is under it
      shadowColor: Color(0x66161616),
      centerTitle: false,
      titleSpacing: 0,
      titleTextStyle: TextStyle(
          letterSpacing: -.3, fontFamily: display, fontSize: 19.5, height: 1.15, fontWeight: FontWeight.w600, color: Sv.grey900),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: ButtonStyle(
        minimumSize: const WidgetStatePropertyAll(minSize),
        padding: const WidgetStatePropertyAll(pad),
        shape: const WidgetStatePropertyAll(radius),
        side: focusSide(null),
        foregroundColor: WidgetStateProperty.resolveWith(
            (s) => s.contains(WidgetState.disabled) ? Sv.grey600 : Sv.white),
        backgroundColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.disabled)
            ? Sv.grey100
            : s.contains(WidgetState.pressed)
                ? Sv.red800
                : s.contains(WidgetState.hovered)
                    ? Sv.red700
                    : Sv.red600),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: ButtonStyle(
        minimumSize: const WidgetStatePropertyAll(minSize),
        padding: const WidgetStatePropertyAll(pad),
        shape: const WidgetStatePropertyAll(radius),
        foregroundColor: const WidgetStatePropertyAll(Sv.grey900),
        backgroundColor: const WidgetStatePropertyAll(Sv.white),
        side: focusSide(const BorderSide(color: Sv.grey400)),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: ButtonStyle(
        minimumSize: const WidgetStatePropertyAll(Size(44, 44)),
        shape: const WidgetStatePropertyAll(radius),
        foregroundColor: const WidgetStatePropertyAll(Sv.grey900),
        side: focusSide(null),
        textStyle: const WidgetStatePropertyAll(TextStyle(
            fontFamily: 'DMSans',
            fontSize: 14,
            fontWeight: FontWeight.w600,
            decoration: TextDecoration.underline)),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Sv.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
      hintStyle: const TextStyle(color: Sv.grey500),
      errorMaxLines: 3,
      enabledBorder: border(Sv.grey400),
      disabledBorder: border(Sv.grey300),
      focusedBorder: border(Sv.grey900, 2),
      errorBorder: border(Sv.red700),
      focusedErrorBorder: border(Sv.red700, 2),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Colors.transparent, // the pill under it (bottom_tabs.dart)
      indicatorColor: Colors.transparent, // the copper button shows the open tab (bottom_tabs.dart)
      elevation: 0,
      height: 68,
      labelTextStyle: WidgetStateProperty.resolveWith((s) => TextStyle(
            fontFamily: 'DMSans',
            fontSize: 12,
            fontWeight: s.contains(WidgetState.selected) ? FontWeight.w600 : FontWeight.w400,
            color: s.contains(WidgetState.selected) ? Sv.white : Sv.grey300,
          )),
      iconTheme: WidgetStateProperty.resolveWith((s) =>
          IconThemeData(size: 24, color: s.contains(WidgetState.selected) ? Sv.white : Sv.grey300)),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: Sv.white,
      showDragHandle: true,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(30))),
    ),
    dialogTheme: const DialogThemeData(
      backgroundColor: Sv.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(26))),
    ),
    snackBarTheme: const SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: Sv.grey950,
      actionTextColor: Sv.white,
      contentTextStyle: TextStyle(fontFamily: 'DMSans', fontSize: 14, color: Sv.white),
      shape: radius,
    ),
    checkboxTheme: CheckboxThemeData(
      side: const BorderSide(color: Sv.grey400, width: 1.5),
      fillColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? Sv.grey900 : Sv.white),
    ),
    radioTheme: RadioThemeData(
      fillColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? Sv.grey900 : Sv.grey400),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: Sv.grey700),
  );
}

/// The phone's own strip at the very bottom (the swipe line or the three buttons) in the colour of what
/// is above it. Without this it is black. [light] is for white marks in the status bar at the top.
/// Nothing lies behind those marks: Android puts a grey strip there if nobody says so.
SystemUiOverlayStyle phoneBars(Color strip, {bool light = false}) =>
    (light ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark).copyWith(
        statusBarColor: Colors.transparent,
        systemNavigationBarColor: strip,
        systemNavigationBarIconBrightness: strip.computeLuminance() < .5 ? Brightness.light : Brightness.dark);
