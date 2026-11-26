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
                onPressed: () => context.push(const PhoneScreen()),
                child: Text(context.t('welcome.create')),
              ),
              const SizedBox(height: 12),
              OutlinedButton(
                key: const Key('welcome.login'),
                onPressed: () => context.push(const PhoneScreen()),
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

class PhoneScreen extends StatefulWidget {
  const PhoneScreen({super.key});

  @override
  State<PhoneScreen> createState() => _PhoneScreenState();
}

class _PhoneScreenState extends State<PhoneScreen> {
  final _phone = TextEditingController();

  @override
  void dispose() {
    _phone.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final phone = _phone.text.trim();
    final devCode = await context.app.requestOtp(phone);
    if (!mounted) return;
    final done = await context.push<bool>(OtpScreen(phone: phone, devCode: devCode));
    if (done == true && mounted) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(),
      body: ListView(
        padding: const EdgeInsets.all(24),
        children: [
          Text(context.t('auth.phone.title'), style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          Text(context.t('auth.phone.help'), style: const TextStyle(color: Colors.black54)),
          const SizedBox(height: 24),
          Directionality(
            textDirection: TextDirection.ltr,
            child: TextField(
              key: const Key('phone.field'),
              controller: _phone,
              keyboardType: TextInputType.phone,
              autofocus: true,
              inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9+ ]')), LengthLimitingTextInputFormatter(16)],
              decoration: InputDecoration(
                prefixIcon: const Icon(Icons.phone_android),
                hintText: context.t('auth.phone.hint'),
              ),
            ),
          ),
          const SizedBox(height: 24),
          BusyButton(key: const Key('phone.send'), label: context.t('auth.send'), onPressed: _send),
        ],
      ),
    );
  }
}

class OtpScreen extends StatefulWidget {
  const OtpScreen({super.key, required this.phone, this.devCode});
  final String phone;
  final String? devCode;

  @override
  State<OtpScreen> createState() => _OtpScreenState();
}

class _OtpScreenState extends State<OtpScreen> {
  late final _code = TextEditingController(text: widget.devCode ?? '');

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _verify() async {
    final regToken = await context.app.verifyOtp(widget.phone, _code.text.trim());
    if (!mounted) return;
    if (regToken == null) {
      Navigator.of(context).pop(true);
      return;
    }
    final done = await context.push<bool>(RegisterScreen(registrationToken: regToken));
    if (done == true && mounted) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(),
      body: ListView(
        padding: const EdgeInsets.all(24),
        children: [
          Text(context.t('auth.otp.title'), style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          Text('${context.t('auth.otp.help')} ${widget.phone}', style: const TextStyle(color: Colors.black54)),
          const SizedBox(height: 24),
          TextField(
            key: const Key('otp.field'),
            controller: _code,
            keyboardType: TextInputType.number,
            autofocus: true,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 28, letterSpacing: 12, fontWeight: FontWeight.w700),
            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
            autofillHints: const [AutofillHints.oneTimeCode],
          ),
          const SizedBox(height: 24),
          BusyButton(key: const Key('otp.verify'), label: context.t('auth.verify'), onPressed: _verify),
        ],
      ),
    );
  }
}

class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key, required this.registrationToken});
  final String registrationToken;

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _form = GlobalKey<FormState>();
  final _first = TextEditingController();
  final _last = TextEditingController();
  final _username = TextEditingController();

  @override
  void dispose() {
    _first.dispose();
    _last.dispose();
    _username.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    await context.app.register(widget.registrationToken, _first.text.trim(), _last.text.trim(), _username.text.trim());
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
              decoration: InputDecoration(labelText: context.t('auth.firstName')),
              validator: required,
            ),
            const SizedBox(height: 12),
            TextFormField(
              key: const Key('register.lastName'),
              controller: _last,
              decoration: InputDecoration(labelText: context.t('auth.lastName')),
              validator: required,
            ),
            const SizedBox(height: 12),
            Directionality(
              textDirection: TextDirection.ltr,
              child: TextFormField(
                key: const Key('register.username'),
                controller: _username,
                inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[a-z0-9_.]'))],
                decoration: InputDecoration(
                  labelText: context.t('auth.username'),
                  helperText: context.t('auth.username.help'),
                  prefixText: '@',
                ),
                validator: (v) => RegExp(r'^[a-z0-9_.]{3,30}$').hasMatch(v ?? '') ? null : context.tr('auth.username.help'),
              ),
            ),
            const SizedBox(height: 24),
            BusyButton(key: const Key('register.submit'), label: context.t('auth.finish'), onPressed: _submit),
          ],
        ),
      ),
    );
  }
}
