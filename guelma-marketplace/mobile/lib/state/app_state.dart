import 'package:flutter/foundation.dart' show ChangeNotifier;
import 'package:shared_preferences/shared_preferences.dart';

import '../api/api.dart';
import '../api/models.dart';
import '../i18n.dart';

/// État global : langue, session, référentiels (catégories, communes).
class AppState extends ChangeNotifier {
  AppState(this.api);

  final ApiClient api;

  String lang = 'ar';
  bool ready = false;
  bool welcomeDone = false;
  Me? me;
  List<Category> categories = [];
  List<Commune> communes = [];

  bool get loggedIn => me != null;
  bool get rtl => lang == 'ar';

  String t(String key) => tr(lang, key);

  String errorText(Object e) {
    if (e is ApiException) return trError(lang, e.code, e.message);
    return trError(lang, 'NETWORK', e.toString());
  }

  List<Category> get productCategories => categories.where((c) => c.kind == 'PRODUCT').toList();
  List<Category> get serviceCategories => categories.where((c) => c.kind == 'SERVICE').toList();

  Commune? communeById(int? id) {
    for (final c in communes) {
      if (c.id == id) return c;
    }
    return null;
  }

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    lang = prefs.getString('lang') ?? 'ar';
    welcomeDone = prefs.getBool('welcomeDone') ?? false;
    api.onSessionExpired = () {
      me = null;
      notifyListeners();
    };
    await api.tokens.load();
    if (api.tokens.access != null) {
      try {
        me = Me.fromJson(await api.get('/v1/me') as Map<String, dynamic>);
      } catch (_) {
        me = null;
      }
    }
    await loadCatalog();
    ready = true;
    notifyListeners();
  }

  Future<void> loadCatalog() async {
    try {
      final cats = await api.get('/v1/categories') as List;
      categories = cats.map(Category.fromJson).whereType<Category>().toList();
      final comms = await api.get('/v1/communes') as List;
      communes = comms.map(Commune.fromJson).whereType<Commune>().toList();
    } catch (_) {
      // Hors ligne : l'écran d'accueil propose de réessayer.
    }
    notifyListeners();
  }

  Future<void> setLang(String value) async {
    lang = value;
    (await SharedPreferences.getInstance()).setString('lang', value);
    notifyListeners();
  }

  Future<void> finishWelcome() async {
    welcomeDone = true;
    (await SharedPreferences.getInstance()).setBool('welcomeDone', true);
    notifyListeners();
  }

  // ---------------- Connexion ----------------
  Future<String?> requestOtp(String phone) async {
    final res = await api.post('/v1/auth/otp/request', {'phone': phone}) as Map<String, dynamic>;
    return res['devCode'] as String?; // présent seulement en développement
  }

  /// Renvoie un jeton d'inscription si le numéro n'a pas encore de compte.
  Future<String?> verifyOtp(String phone, String code) async {
    final res = await api.post('/v1/auth/otp/verify', {'phone': phone, 'code': code}) as Map<String, dynamic>;
    if (res['status'] == 'REGISTRATION_REQUIRED') return res['registrationToken'] as String;
    await _onLoggedIn(res);
    return null;
  }

  Future<void> register(String token, String firstName, String lastName, String username) async {
    final res = await api.post('/v1/auth/register', {
      'registrationToken': token,
      'firstName': firstName,
      'lastName': lastName,
      'username': username,
    }) as Map<String, dynamic>;
    await _onLoggedIn(res);
  }

  Future<void> _onLoggedIn(Map<String, dynamic> res) async {
    await api.tokens.save(res['accessToken'] as String, res['refreshToken'] as String);
    me = Me.fromJson(res['user'] as Map<String, dynamic>);
    await finishWelcome();
    notifyListeners();
  }

  Future<void> logout() async {
    final refresh = api.tokens.refresh;
    if (refresh != null) {
      try {
        await api.post('/v1/auth/logout', {'refreshToken': refresh});
      } catch (_) {}
    }
    await api.tokens.clear();
    me = null;
    notifyListeners();
  }

  Future<void> deleteAccount() async {
    await api.delete('/v1/me');
    await api.tokens.clear();
    me = null;
    notifyListeners();
  }
}
