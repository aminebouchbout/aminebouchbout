import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter/widgets.dart' show EditableText, Key;
import 'package:flutter_test/flutter_test.dart';
import 'package:guelma_market/api/api.dart';
import 'package:guelma_market/api/models.dart';
import 'package:guelma_market/i18n.dart';
import 'package:guelma_market/main.dart';
import 'package:guelma_market/state/app_state.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Fausse API : renvoie des catégories, des communes et une annonce.
MockClient fakeApi({List<String>? calls}) => MockClient((req) async {
      calls?.add('${req.method} ${req.url.path}');
      final path = req.url.path;
      Object body;
      if (path == '/v1/categories') {
        body = [
          {'id': 1, 'kind': 'PRODUCT', 'slug': 'agriculture-miel', 'nameFr': 'Agriculture et miel', 'nameAr': 'الفلاحة والعسل', 'icon': 'agriculture'},
          {'id': 2, 'kind': 'SERVICE', 'slug': 'plomberie', 'nameFr': 'Plombier', 'nameAr': 'سباك', 'icon': 'plumbing'},
        ];
      } else if (path == '/v1/communes') {
        body = [
          {'id': 1, 'nameFr': 'Guelma', 'nameAr': 'قالمة'},
        ];
      } else if (path == '/v1/listings') {
        body = {
          'items': [
            {
              'id': 'a1',
              'title': 'Miel de montagne',
              'description': 'Miel naturel',
              'price': 4500,
              'priceMode': 'FIXED',
              'condition': 'HOMEMADE',
              'status': 'AVAILABLE',
              'images': <String>[],
              'commune': {'id': 1, 'nameFr': 'Guelma', 'nameAr': 'قالمة'},
            },
          ],
          'nextCursor': null,
        };
      } else if (path == '/v1/auth/register') {
        final sent = jsonDecode(req.body) as Map<String, dynamic>;
        body = {
          'accessToken': 'a',
          'refreshToken': 'r',
          'user': {
            'id': 'u1',
            'phone': '+213551234567',
            'firstName': sent['firstName'],
            'lastName': sent['lastName'],
            'address': sent['address'],
          },
        };
      } else {
        return http.Response(jsonEncode({'code': 'NOT_FOUND', 'message': 'x'}), 404);
      }
      return http.Response(jsonEncode(body), 200, headers: {'content-type': 'application/json; charset=utf-8'});
    });

Future<AppState> makeState(MockClient client) async {
  FlutterSecureStorage.setMockInitialValues({});
  final state = AppState(ApiClient('http://api.test', TokenStore(), client: client));
  await state.init();
  return state;
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('toutes les clés de traduction existent en arabe et en français', () {
    expect(missingTranslations(), isEmpty);
  });

  test("traduit les codes d'erreur de l'API", () {
    expect(trError('fr', 'INVALID_CREDENTIALS', 'x'), 'Numéro ou mot de passe incorrect');
    expect(trError('ar', 'CODE_INCONNU', 'message serveur'), 'message serveur');
  });

  test('lit une page de résultats', () {
    final page = PageResult.fromJson({
      'items': [
        {'id': 'x', 'title': 't', 'description': 'd', 'priceMode': 'QUOTE', 'condition': 'NEW', 'status': 'SOLD', 'images': []},
      ],
      'nextCursor': 'abc',
    }, Listing.fromJson);
    expect(page.items.single.status, 'SOLD');
    expect(page.nextCursor, 'abc');
  });

  test('convertit une erreur API en ApiException avec son code', () async {
    final client = MockClient(
        (_) async => http.Response(jsonEncode({'code': 'CONTACT_LIMIT', 'message': 'Limite'}), 429));
    final api = ApiClient('http://api.test', TokenStore(), client: client);
    FlutterSecureStorage.setMockInitialValues({});
    expect(
      () => api.post('/v1/contact/shops/x', {'channel': 'CALL'}),
      throwsA(isA<ApiException>().having((e) => e.code, 'code', 'CONTACT_LIMIT')),
    );
  });

  test('rafraîchit la session expirée puis rejoue la requête', () async {
    FlutterSecureStorage.setMockInitialValues({'access': 'old', 'refresh': 'r1'});
    var meCalls = 0;
    final client = MockClient((req) async {
      if (req.url.path == '/v1/auth/refresh') {
        return http.Response(jsonEncode({'accessToken': 'new', 'refreshToken': 'r2'}), 200);
      }
      meCalls++;
      if (req.headers['Authorization'] == 'Bearer new') return http.Response(jsonEncode({'ok': true}), 200);
      return http.Response(jsonEncode({'code': 'UNAUTHORIZED', 'message': ''}), 401);
    });
    final tokens = TokenStore();
    await tokens.load();
    final res = await ApiClient('http://api.test', tokens, client: client).get('/v1/me');
    expect(res, {'ok': true});
    expect(meCalls, 2);
    expect(tokens.refresh, 'r2');
  });

  testWidgets("l'écran de bienvenue propose les trois choix, puis l'accueil s'affiche en visiteur", (tester) async {
    final state = await makeState(fakeApi());
    await tester.pumpWidget(ChangeNotifierProvider.value(value: state, child: const SoukApp()));
    await tester.pumpAndSettle();

    expect(find.text('إنشاء حساب'), findsOneWidget);
    expect(find.text('تسجيل الدخول'), findsOneWidget);
    expect(find.text('تصفح بدون حساب'), findsOneWidget);

    await tester.tap(find.text('Français'));
    await tester.pumpAndSettle();
    expect(find.text('Créer un compte'), findsOneWidget);

    await tester.tap(find.byKey(const Key('welcome.browse')));
    await tester.pumpAndSettle();
    expect(find.text('Produits récents'), findsOneWidget);
    expect(find.text('Miel de montagne'), findsOneWidget);
    expect(find.text('4\u00A0500 DA'), findsOneWidget);
    expect(find.text('Plombier'), findsOneWidget);
  });

  testWidgets('un visiteur qui veut publier doit se connecter', (tester) async {
    SharedPreferences.setMockInitialValues({'welcomeDone': true, 'lang': 'fr'});
    final state = await makeState(fakeApi());
    await tester.pumpWidget(ChangeNotifierProvider.value(value: state, child: const SoukApp()));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Publier'));
    await tester.pumpAndSettle();
    expect(find.text('Connexion requise'), findsOneWidget);
  });

  testWidgets("l'inscription demande prénom, nom, téléphone, adresse et mot de passe", (tester) async {
    SharedPreferences.setMockInitialValues({'lang': 'fr'});
    final calls = <String>[];
    final state = await makeState(fakeApi(calls: calls));
    await tester.pumpWidget(ChangeNotifierProvider.value(value: state, child: const SoukApp()));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('welcome.create')));
    await tester.pumpAndSettle();

    // Sans rien remplir : les champs obligatoires sont signalés, rien n'est envoyé.
    await tester.tap(find.byKey(const Key('register.submit')));
    await tester.pumpAndSettle();
    expect(calls.where((c) => c.contains('register')), isEmpty);

    await tester.enterText(find.byKey(const Key('register.firstName')), 'Yacine');
    await tester.enterText(find.byKey(const Key('register.lastName')), 'Amrani');
    await tester.enterText(find.byKey(const Key('register.phone')), '0551234567');
    await tester.enterText(find.byKey(const Key('register.address')), 'Cité Ben Badis, Guelma');
    await tester.enterText(find.descendant(of: find.byKey(const Key('register.password')), matching: find.byType(EditableText)), 'olive-miel-2026');
    await tester.tap(find.byKey(const Key('register.submit')));
    await tester.pumpAndSettle();

    expect(calls, contains('POST /v1/auth/register'));
    expect(state.loggedIn, isTrue);
    expect(state.me!.address, 'Cité Ben Badis, Guelma');
    expect(find.text('Produits récents'), findsOneWidget);
  });
}
