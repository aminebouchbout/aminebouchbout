/// Adresse de l'API. À fixer à la compilation :
///   flutter run --dart-define=API_URL=https://api.exemple.dz
/// Sur l'émulateur Android, 10.0.2.2 désigne la machine de développement.
const String apiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://10.0.2.2:3000');

const String appName = 'Souk Guelma';
