import 'package:material_ui/material_ui.dart';

const brand = Color(0xFF1F7A4D); // vert olive, rappel des champs de Guelma
const accent = Color(0xFFE09A2B); // miel

ThemeData buildTheme() {
  final scheme = ColorScheme.fromSeed(seedColor: brand, secondary: accent);
  return ThemeData(
    colorScheme: scheme,
    useMaterial3: true,
    scaffoldBackgroundColor: const Color(0xFFF7F7F4),
    appBarTheme: const AppBarTheme(centerTitle: false, elevation: 0),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size.fromHeight(52),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size.fromHeight(52),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    cardTheme: CardThemeData(
      elevation: 0,
      color: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      margin: EdgeInsets.zero,
    ),
  );
}

/// Icônes des catégories (nom défini côté serveur, dans les données de départ).
const Map<String, IconData> categoryIcons = {
  'agriculture': Icons.agriculture,
  'restaurant': Icons.restaurant,
  'handyman': Icons.handyman,
  'checkroom': Icons.checkroom,
  'smartphone': Icons.smartphone,
  'chair': Icons.chair,
  'spa': Icons.spa,
  'toys': Icons.toys,
  'directions_car': Icons.directions_car,
  'rocket_launch': Icons.rocket_launch,
  'category': Icons.category,
  'plumbing': Icons.plumbing,
  'electrical_services': Icons.electrical_services,
  'construction': Icons.construction,
  'format_paint': Icons.format_paint,
  'foundation': Icons.foundation,
  'carpenter': Icons.carpenter,
  'ac_unit': Icons.ac_unit,
  'build': Icons.build,
  'move_up': Icons.move_up,
  'local_shipping': Icons.local_shipping,
  'cleaning_services': Icons.cleaning_services,
  'yard': Icons.yard,
};

IconData iconFor(String? name) => categoryIcons[name] ?? Icons.category;
