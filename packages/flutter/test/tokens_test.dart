import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:joymify_flutter/joymify_flutter.dart';

void main() {
  test('Dart tokens compile and match resolved tokens.json values', () {
    const light = JoyThemeTokens.light;
    const dark = JoyThemeTokens.dark;

    expect(light.surface.canvas, isNotNull);
    expect(dark.surface.canvas, isNotNull);
    expect(light.surface.canvas, isNot(equals(dark.surface.canvas)));

    expect(JoySpacing.s4, equals(4.0));
    expect(JoySpacing.s8, equals(8.0));
    expect(JoySpacing.s16, equals(16.0));
    expect(JoyRadius.md, equals(8.0));
  });

  test('JoyThemeTokens provides all palette presets and outdoor mode', () {
    final classic = JoyThemeTokens.classic();
    final bauhaus = JoyThemeTokens.bauhausPrimary();
    final clay = JoyThemeTokens.clayCourt();
    final nordic = JoyThemeTokens.nordicSlate();
    final verdant = JoyThemeTokens.verdantLawn();
    final outdoor = JoyThemeTokens.outdoor();
    final modernLight = JoyThemeTokens.modern();
    final modernDark = JoyThemeTokens.modern(isDark: true);

    expect(classic.palette, equals('classic'));
    expect(bauhaus.palette, equals('bauhaus-primary'));
    expect(clay.palette, equals('clay-court'));
    expect(nordic.palette, equals('nordic-slate'));
    expect(verdant.palette, equals('verdant-lawn'));
    expect(outdoor.palette, equals('outdoor'));
    expect(modernLight.palette, equals('modern'));
    expect(modernDark.palette, equals('modern'));
    expect(modernLight.surface.canvas, equals(const Color(0xFFF3F5F9)));
    expect(modernDark.surface.canvas, equals(const Color(0xFF0A121F)));
    expect(modernLight.status.warningFg, equals(const Color(0xFFAD4A00)));
    expect(modernDark.status.warningFg, equals(const Color(0xFFF2884A)));
    expect(JoyModernTokens.radiusControl, equals(3.0));
    expect(JoyModernTokens.radiusCard, equals(4.0));
    expect(JoyModernTokens.firstLightColors.length, equals(6));

    final linearDark = JoyThemeTokens.linear(isDark: true);
    expect(JoyThemeTokens.linear().palette, equals('linear'));
    expect(linearDark.palette, equals('linear'));
    expect(linearDark.surface.canvas, equals(const Color(0xFF15161A)));
    expect(JoyPalettePreset.linear.id, equals('linear'));

    expect(JoyPalettePreset.values.length, equals(8));
  });

  test('JoyThemeTokens 3-level status colors and reserved words resolve', () {
    const light = JoyThemeTokens.light;

    // Status 3-level structure
    expect(light.status.success.fg, isNotNull);
    expect(light.status.success.bg, isNotNull);
    expect(light.status.success.border, isNotNull);
    expect(light.status.successFg, equals(light.status.success.fg));

    // Reserved word mapping (default -> base)
    expect(light.accent.base, isNotNull);
    expect(light.border.base, isNotNull);
    expect(light.accent.primary, equals(light.accent.base));
    expect(light.text.tertiary, equals(light.text.muted));
  });

  test('JoyTheme.themeData produces valid ThemeData with extension', () {
    final lightTheme = JoyTheme.themeData(JoyThemeTokens.light);
    expect(lightTheme.brightness, equals(Brightness.light));
    expect(lightTheme.extension<JoyThemeTokens>(), isNotNull);

    final darkTheme = JoyTheme.themeData(JoyThemeTokens.dark);
    expect(darkTheme.brightness, equals(Brightness.dark));
    expect(darkTheme.extension<JoyThemeTokens>(), isNotNull);
  });
}
