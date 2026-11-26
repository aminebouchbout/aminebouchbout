import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import 'api/api.dart';
import 'config.dart';
import 'screens/auth_screens.dart';
import 'screens/home_screens.dart';
import 'state/app_state.dart';
import 'ui/theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  final state = AppState(ApiClient(apiUrl, TokenStore()));
  state.init();
  runApp(ChangeNotifierProvider.value(value: state, child: const SoukApp()));
}

class SoukApp extends StatelessWidget {
  const SoukApp({super.key});

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    return MaterialApp(
      title: appName,
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      locale: Locale(app.lang),
      supportedLocales: const [Locale('ar'), Locale('fr')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      home: !app.ready
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : (app.loggedIn || app.welcomeDone)
              ? const HomeShell()
              : const WelcomeScreen(),
    );
  }
}
