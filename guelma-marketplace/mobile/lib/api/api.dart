import 'dart:async';
import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

class ApiException implements Exception {
  ApiException(this.code, this.message, [this.status = 0]);
  final String code;
  final String message;
  final int status;

  @override
  String toString() => 'ApiException($code, $message)';
}

/// Fichier à envoyer (photo ou carte d'identité).
class UploadFile {
  UploadFile(this.field, this.bytes, this.filename);
  final String field;
  final List<int> bytes;
  final String filename;
}

/// Jetons de session, conservés dans le stockage sécurisé du téléphone
/// (Keychain sur iOS, Keystore sur Android).
class TokenStore {
  TokenStore([FlutterSecureStorage? storage]) : _storage = storage ?? const FlutterSecureStorage();
  final FlutterSecureStorage _storage;

  String? access;
  String? refresh;

  Future<void> load() async {
    access = await _storage.read(key: 'access');
    refresh = await _storage.read(key: 'refresh');
  }

  Future<void> save(String accessToken, String refreshToken) async {
    access = accessToken;
    refresh = refreshToken;
    await _storage.write(key: 'access', value: accessToken);
    await _storage.write(key: 'refresh', value: refreshToken);
  }

  Future<void> clear() async {
    access = null;
    refresh = null;
    await _storage.delete(key: 'access');
    await _storage.delete(key: 'refresh');
  }
}

/// Client HTTP de l'API : jeton ajouté automatiquement, rafraîchissement transparent
/// de la session expirée, erreurs converties en [ApiException] avec leur code.
class ApiClient {
  ApiClient(this.baseUrl, this.tokens, {http.Client? client}) : _http = client ?? http.Client();

  final String baseUrl;
  final TokenStore tokens;
  final http.Client _http;
  void Function()? onSessionExpired;
  Future<bool>? _refreshing;

  static const _timeout = Duration(seconds: 20);

  Uri _uri(String path, [Map<String, Object?>? query]) {
    final q = <String, String>{};
    query?.forEach((k, v) {
      if (v != null && v.toString().isNotEmpty) q[k] = v.toString();
    });
    return Uri.parse('$baseUrl$path').replace(queryParameters: q.isEmpty ? null : q);
  }

  Map<String, String> _headers({bool json = true}) => {
        if (json) 'Content-Type': 'application/json',
        'Accept': 'application/json',
        if (tokens.access != null) 'Authorization': 'Bearer ${tokens.access}',
      };

  Future<dynamic> get(String path, {Map<String, Object?>? query}) =>
      _send(() => _http.get(_uri(path, query), headers: _headers()));

  Future<dynamic> post(String path, [Object? body]) =>
      _send(() => _http.post(_uri(path), headers: _headers(), body: jsonEncode(body ?? {})));

  Future<dynamic> patch(String path, [Object? body]) =>
      _send(() => _http.patch(_uri(path), headers: _headers(), body: jsonEncode(body ?? {})));

  Future<dynamic> put(String path) => _send(() => _http.put(_uri(path), headers: _headers()));

  Future<dynamic> delete(String path) => _send(() => _http.delete(_uri(path), headers: _headers()));

  Future<dynamic> upload(String path, List<UploadFile> files) => _send(() async {
        final req = http.MultipartRequest('POST', _uri(path))..headers.addAll(_headers(json: false));
        for (final f in files) {
          req.files.add(http.MultipartFile.fromBytes(f.field, f.bytes, filename: f.filename));
        }
        return http.Response.fromStream(await _http.send(req));
      });

  Future<dynamic> _send(Future<http.Response> Function() call, {bool retried = false}) async {
    http.Response res;
    try {
      res = await call().timeout(_timeout);
    } on TimeoutException {
      throw ApiException('NETWORK', 'Délai dépassé');
    } catch (_) {
      throw ApiException('NETWORK', 'Réseau indisponible');
    }
    if (res.statusCode == 401 && !retried && tokens.refresh != null) {
      if (await _refresh()) return _send(call, retried: true);
      onSessionExpired?.call();
    }
    final body = res.body.isEmpty ? null : _decode(res.body);
    if (res.statusCode >= 200 && res.statusCode < 300) return body;
    if (body is Map && body['code'] is String) {
      throw ApiException(body['code'] as String, (body['message'] ?? '').toString(), res.statusCode);
    }
    throw ApiException('HTTP_${res.statusCode}', 'Erreur ${res.statusCode}', res.statusCode);
  }

  dynamic _decode(String body) {
    try {
      return jsonDecode(body);
    } catch (_) {
      return null;
    }
  }

  /// Un seul rafraîchissement à la fois, même si plusieurs requêtes expirent ensemble.
  Future<bool> _refresh() {
    return _refreshing ??= () async {
      try {
        final res = await _http
            .post(_uri('/v1/auth/refresh'),
                headers: {'Content-Type': 'application/json'}, body: jsonEncode({'refreshToken': tokens.refresh}))
            .timeout(_timeout);
        if (res.statusCode != 200) {
          await tokens.clear();
          return false;
        }
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        await tokens.save(data['accessToken'] as String, data['refreshToken'] as String);
        return true;
      } catch (_) {
        return false;
      } finally {
        _refreshing = null;
      }
    }();
  }
}
