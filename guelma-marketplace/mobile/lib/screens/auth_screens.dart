import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../config.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

/// Premier écran : créer un compte, se connecter, ou parcourir sans compte.
class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final app = context.app;
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Align(
                alignment: AlignmentDirectional.centerEnd,
                child: SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: 'ar', label: Text('العربية')),
                    ButtonSegment(value: 'fr', label: Text('Français')),
                  ],
                  selected: {context.lang},
                  onSelectionChanged: (s) => app.setLang(s.first),
                ),
              ),
              const Spacer(),
              Center(child: Image.asset('assets/logo.png', width: 128, height: 128, semanticLabel: appName)),
              const SizedBox(height: 16),
              const Text(appName,
                  textAlign: TextAlign.center, style: TextStyle(fontSize: 32, fontWeight: FontWeight.w800, color: brand)),
              const SizedBox(height: 8),
              Text(context.t('app.tagline'),
                  textAlign: TextAlign.center, style: const TextStyle(fontSize: 16, color: Colors.black54)),
              const Spacer(),
              FilledButton(
                key: const Key('welcome.create'),
                onPressed: () => context.push(const RegisterScreen()),
                child: Text(context.t('welcome.create')),
              ),
              const SizedBox(height: 12),
              OutlinedButton(
                key: const Key('welcome.login'),
                onPressed: () => context.push(const LoginScreen()),
                child: Text(context.t('welcome.login')),
              ),
              const SizedBox(height: 8),
              TextButton(
                key: const Key('welcome.browse'),
                onPressed: app.finishWelcome,
                child: Text(context.t('welcome.browse')),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Champ mot de passe avec bouton pour l'afficher ou le masquer.
class PasswordField extends StatefulWidget {
  const PasswordField({super.key, required this.controller, required this.label, this.validator, this.helper});
  final TextEditingController controller;
  final String label;
  final String? helper;
  final FormFieldValidator<String>? validator;

  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  bool _hidden = true;

  @override
  Widget build(BuildContext context) => TextFormField(
        controller: widget.controller,
        obscureText: _hidden,
        autocorrect: false,
        enableSuggestions: false,
        validator: widget.validator,
        decoration: InputDecoration(
          labelText: widget.label,
          helperText: widget.helper,
          prefixIcon: const Icon(Icons.lock_outline),
          suffixIcon: IconButton(
            onPressed: () => setState(() => _hidden = !_hidden),
            icon: Icon(_hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined),
          ),
        ),
      );
}

Widget _phoneField(BuildContext context, TextEditingController controller, Key key) => Directionality(
      textDirection: TextDirection.ltr,
      child: TextFormField(
        key: key,
        controller: controller,
        keyboardType: TextInputType.phone,
        inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9+ ]')), LengthLimitingTextInputFormatter(16)],
        decoration: InputDecoration(
          labelText: context.t('auth.phone.title'),
          prefixIcon: const Icon(Icons.phone_android),
          hintText: context.t('auth.phone.hint'),
        ),
        validator: (v) => RegExp(r'^(\+213|00213|0)?[567][0-9 ]{8,11}$').hasMatch((v ?? '').replaceAll(' ', ''))
            ? null
            : context.tr('auth.phone.invalid'),
      ),
    );

/// Connexion : numéro de téléphone et mot de passe.
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _phone = TextEditingController();
  final _password = TextEditingController();

  @override
  void dispose() {
    _phone.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    await context.app.login(_phone.text.trim(), _password.text);
    if (mounted) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.all(24),
          children: [
            Text(context.t('auth.login.title'), style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700)),
            const SizedBox(height: 24),
            _phoneField(context, _phone, const Key('login.phone')),
            const SizedBox(height: 12),
            PasswordField(
              key: const Key('login.password'),
              controller: _password,
              label: context.t('auth.password'),
              validator: (v) => (v == null || v.isEmpty) ? context.tr('common.required') : null,
            ),
            const SizedBox(height: 24),
            BusyButton(key: const Key('login.submit'), label: context.t('welcome.login'), onPressed: _submit),
            const SizedBox(height: 12),
            Text(context.t('auth.forgot'), textAlign: TextAlign.center, style: const TextStyle(color: Colors.black54)),
            const SizedBox(height: 8),
            TextButton(
              onPressed: () async {
                final done = await context.push<bool>(const RegisterScreen());
                if (done == true && context.mounted) Navigator.of(context).pop(true);
              },
              child: Text(context.t('auth.noAccount')),
            ),
          ],
        ),
      ),
    );
  }
}

/// Inscription : prénom, nom, numéro de téléphone, adresse, mot de passe.
class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _form = GlobalKey<FormState>();
  final _first = TextEditingController();
  final _last = TextEditingController();
  final _phone = TextEditingController();
  final _address = TextEditingController();
  final _password = TextEditingController();

  @override
  void dispose() {
    for (final c in [_first, _last, _phone, _address, _password]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    await context.app.register(
      firstName: _first.text.trim(),
      lastName: _last.text.trim(),
      phone: _phone.text.trim(),
      address: _address.text.trim(),
      password: _password.text,
    );
    if (mounted) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    String? required(String? v) => (v == null || v.trim().length < 2) ? context.tr('common.required') : null;
    return Scaffold(
      appBar: AppBar(),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.all(24),
          children: [
            Text(context.t('auth.register.title'), style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700)),
            const SizedBox(height: 24),
            TextFormField(
              key: const Key('register.firstName'),
              controller: _first,
              textCapitalization: TextCapitalization.words,
              decoration: InputDecoration(labelText: context.t('auth.firstName'), prefixIcon: const Icon(Icons.person_outline)),
              validator: required,
            ),
            const SizedBox(height: 12),
            TextFormField(
              key: const Key('register.lastName'),
              controller: _last,
              textCapitalization: TextCapitalization.words,
              decoration: InputDecoration(labelText: context.t('auth.lastName'), prefixIcon: const Icon(Icons.badge_outlined)),
              validator: required,
            ),
            const SizedBox(height: 12),
            _phoneField(context, _phone, const Key('register.phone')),
            const SizedBox(height: 12),
            TextFormField(
              key: const Key('register.address'),
              controller: _address,
              decoration: InputDecoration(labelText: context.t('auth.address'), prefixIcon: const Icon(Icons.home_outlined)),
              validator: (v) => (v == null || v.trim().length < 3) ? context.tr('common.required') : null,
            ),
            const SizedBox(height: 12),
            PasswordField(
              key: const Key('register.password'),
              controller: _password,
              label: context.t('auth.password'),
              helper: context.t('auth.password.help'),
              validator: (v) => (v == null || v.length < 8) ? context.tr('auth.password.help') : null,
            ),
            const SizedBox(height: 24),
            BusyButton(key: const Key('register.submit'), label: context.t('auth.finish'), onPressed: _submit),
            const SizedBox(height: 8),
            TextButton(
              onPressed: () async {
                final done = await context.push<bool>(const LoginScreen());
                if (done == true && context.mounted) Navigator.of(context).pop(true);
              },
              child: Text(context.t('auth.haveAccount')),
            ),
          ],
        ),
      ),
    );
  }
}

/// Changer son mot de passe (les autres appareils sont déconnectés).
class ChangePasswordScreen extends StatefulWidget {
  const ChangePasswordScreen({super.key});

  @override
  State<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends State<ChangePasswordScreen> {
  final _form = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _next = TextEditingController();

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    await context.app.changePassword(_current.text, _next.text);
    if (!mounted) return;
    context.toast(context.tr('common.saved'));
    Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(context.t('account.changePassword'))),
        body: Form(
          key: _form,
          child: ListView(padding: const EdgeInsets.all(24), children: [
            PasswordField(
              controller: _current,
              label: context.t('auth.currentPassword'),
              validator: (v) => (v == null || v.isEmpty) ? context.tr('common.required') : null,
            ),
            const SizedBox(height: 12),
            PasswordField(
              controller: _next,
              label: context.t('auth.newPassword'),
              helper: context.t('auth.password.help'),
              validator: (v) => (v == null || v.length < 8) ? context.tr('auth.password.help') : null,
            ),
            const SizedBox(height: 24),
            BusyButton(label: context.t('common.save'), onPressed: _submit),
          ]),
        ),
      );
}
