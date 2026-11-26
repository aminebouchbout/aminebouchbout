
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../api/api.dart';
import '../api/models.dart';
import '../state/app_state.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'listing_screens.dart';

class PickedImage {
  PickedImage(this.bytes, this.name);
  final Uint8List bytes;
  final String name;
}

Future<PickedImage?> pickImage(BuildContext context, {ImageSource source = ImageSource.gallery}) async {
  final file = await ImagePicker().pickImage(source: source, maxWidth: 1600, imageQuality: 85);
  if (file == null) return null;
  return PickedImage(await file.readAsBytes(), file.name);
}

/// Envoie une photo au serveur (vérifiée, compressée, métadonnées GPS supprimées).
Future<String> uploadPhoto(ApiClient api, PickedImage img) async {
  final res = await api.upload('/v1/uploads/images', [UploadFile('file', img.bytes, img.name)]);
  return (res as Map<String, dynamic>)['url'] as String;
}

/// Publier : un produit (dans sa boutique) ou un service (profil de prestataire).
class PublishChooser extends StatelessWidget {
  const PublishChooser({super.key});

  Future<void> _product(BuildContext context) async {
    final res = await context.app.api.get('/v1/shops/mine') as List;
    final shops = res.map((e) => Shop.fromJson(e as Map<String, dynamic>)).toList();
    if (!context.mounted) return;
    if (shops.isEmpty) {
      final created = await context.push<Shop>(const ShopFormScreen());
      if (created == null || !context.mounted) return;
      shops.add(created);
    }
    await context.push(PublishListingScreen(shops: shops));
  }

  Future<void> _service(BuildContext context) async {
    try {
      final res = await context.app.api.get('/v1/providers/me');
      if (!context.mounted) return;
      await context.push(ProviderFormScreen(existing: ProviderProfile.fromJson(res as Map<String, dynamic>)));
    } on ApiException catch (e) {
      if (e.code != 'NOT_FOUND') rethrow;
      if (context.mounted) await context.push(const ProviderFormScreen());
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(context.t('nav.publish'))),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        _ChoiceCard(
          key: const Key('publish.product'),
          icon: Icons.shopping_bag_outlined,
          title: context.t('publish.title'),
          subtitle: context.t('publish.needShop'),
          onTap: () => _product(context).catchError((Object e) {
            if (context.mounted) context.toastError(e);
          }),
        ),
        const SizedBox(height: 14),
        _ChoiceCard(
          key: const Key('publish.service'),
          icon: Icons.handyman_outlined,
          color: accent,
          title: context.t('account.becomeProvider'),
          subtitle: context.t('providerForm.description'),
          onTap: () => _service(context).catchError((Object e) {
            if (context.mounted) context.toastError(e);
          }),
        ),
      ]),
    );
  }
}

class _ChoiceCard extends StatelessWidget {
  const _ChoiceCard({super.key, required this.icon, required this.title, required this.subtitle, required this.onTap, this.color = brand});
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;
  final Color color;

  @override
  Widget build(BuildContext context) => Card(
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Row(children: [
              CircleAvatar(radius: 28, backgroundColor: color.withValues(alpha: 0.14), child: Icon(icon, color: color, size: 28)),
              const SizedBox(width: 14),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 4),
                  Text(subtitle, style: const TextStyle(color: Colors.black54)),
                ]),
              ),
              const Icon(Icons.chevron_right),
            ]),
          ),
        ),
      );
}

/// Créer ou modifier une boutique : nom, téléphone, catégorie ; adresse facultative.
class ShopFormScreen extends StatefulWidget {
  const ShopFormScreen({super.key, this.existing});
  final Shop? existing;

  @override
  State<ShopFormScreen> createState() => _ShopFormScreenState();
}

class _ShopFormScreenState extends State<ShopFormScreen> {
  final _form = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.existing?.name);
  late final _phone = TextEditingController(text: widget.existing?.phone ?? context.app.me?.phone);
  late final _whatsapp = TextEditingController(text: widget.existing?.whatsapp);
  late final _address = TextEditingController(text: widget.existing?.address);
  late final _description = TextEditingController(text: widget.existing?.description);
  late int? _categoryId = widget.existing?.category?.id;
  late int? _communeId = widget.existing?.commune?.id;

  @override
  void dispose() {
    for (final c in [_name, _phone, _whatsapp, _address, _description]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    final body = {
      'name': _name.text.trim(),
      'phone': _phone.text.trim(),
      'categoryId': _categoryId,
      if (_whatsapp.text.trim().isNotEmpty || widget.existing != null) 'whatsapp': _whatsapp.text.trim(),
      if (_address.text.trim().isNotEmpty || widget.existing != null) 'address': _address.text.trim(),
      if (_description.text.trim().isNotEmpty || widget.existing != null) 'description': _description.text.trim(),
      if (_communeId != null) 'communeId': _communeId,
    };
    final api = context.app.api;
    final res = widget.existing == null
        ? await api.post('/v1/shops', body)
        : await api.patch('/v1/shops/${widget.existing!.id}', body);
    if (!mounted) return;
    context.toast(context.tr('common.saved'));
    Navigator.of(context).pop(Shop.fromJson(res as Map<String, dynamic>));
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    String? required(String? v) => (v == null || v.trim().length < 2) ? app.t('common.required') : null;
    return Scaffold(
      appBar: AppBar(title: Text(app.t('shopForm.title'))),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          TextFormField(
            key: const Key('shop.name'),
            controller: _name,
            decoration: InputDecoration(labelText: app.t('shopForm.name')),
            validator: required,
          ),
          const SizedBox(height: 12),
          TextFormField(
            key: const Key('shop.phone'),
            controller: _phone,
            keyboardType: TextInputType.phone,
            decoration: InputDecoration(labelText: app.t('shopForm.phone')),
            validator: required,
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<int>(
            key: const Key('shop.category'),
            initialValue: _categoryId,
            isExpanded: true,
            decoration: InputDecoration(labelText: app.t('shopForm.category')),
            items: [for (final c in app.productCategories) DropdownMenuItem(value: c.id, child: Text(c.name(app.lang)))],
            onChanged: (v) => setState(() => _categoryId = v),
            validator: (v) => v == null ? app.t('common.required') : null,
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<int?>(
            initialValue: _communeId,
            isExpanded: true,
            decoration: InputDecoration(labelText: app.t('shopForm.commune')),
            items: [
              const DropdownMenuItem(value: null, child: Text('—')),
              for (final c in app.communes) DropdownMenuItem(value: c.id, child: Text(c.name(app.lang))),
            ],
            onChanged: (v) => setState(() => _communeId = v),
          ),
          const SizedBox(height: 12),
          TextFormField(controller: _address, decoration: InputDecoration(labelText: app.t('shopForm.address'))),
          const SizedBox(height: 12),
          TextFormField(
            controller: _whatsapp,
            keyboardType: TextInputType.phone,
            decoration: InputDecoration(labelText: app.t('shopForm.whatsapp')),
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _description,
            maxLines: 3,
            decoration: InputDecoration(labelText: app.t('shopForm.description')),
          ),
          const SizedBox(height: 24),
          BusyButton(key: const Key('shop.save'), label: app.t('common.save'), onPressed: _save),
        ]),
      ),
    );
  }
}

/// Publier un produit en 3 étapes : catégorie et titre, photos et description, prix et commune.
class PublishListingScreen extends StatefulWidget {
  const PublishListingScreen({super.key, required this.shops});
  final List<Shop> shops;

  @override
  State<PublishListingScreen> createState() => _PublishListingScreenState();
}

class _PublishListingScreenState extends State<PublishListingScreen> {
  int _step = 0;
  late String _shopId = widget.shops.first.id;
  late int? _categoryId = widget.shops.first.category?.id;
  final _title = TextEditingController();
  final _description = TextEditingController();
  final _price = TextEditingController();
  final List<String> _images = [];
  bool _uploading = false;
  String _condition = 'NEW';
  String _priceMode = 'FIXED';
  late int? _communeId = widget.shops.first.commune?.id ?? context.app.me?.communeId;
  bool _urgent = false;

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
    _price.dispose();
    super.dispose();
  }

  Future<void> _addPhoto() async {
    if (_images.length >= 5) return;
    final img = await pickImage(context);
    if (img == null || !mounted) return;
    setState(() => _uploading = true);
    try {
      final url = await uploadPhoto(context.app.api, img);
      setState(() => _images.add(url));
    } catch (e) {
      if (mounted) context.toastError(e);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  bool _stepValid(int step) {
    switch (step) {
      case 0:
        return _categoryId != null && _title.text.trim().length >= 3;
      case 1:
        return _images.isNotEmpty && _description.text.trim().length >= 10;
      default:
        return _communeId != null && (_priceMode == 'QUOTE' || int.tryParse(_price.text.trim()) != null);
    }
  }

  Future<void> _submit() async {
    await context.app.api.post('/v1/listings', {
      'shopId': _shopId,
      'categoryId': _categoryId,
      'title': _title.text.trim(),
      'description': _description.text.trim(),
      'priceMode': _priceMode,
      if (_priceMode != 'QUOTE') 'price': int.parse(_price.text.trim()),
      'condition': _condition,
      'communeId': _communeId,
      'urgent': _urgent,
      'images': _images,
    });
    if (!mounted) return;
    context.toast(context.tr('publish.done'));
    Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    return Scaffold(
      appBar: AppBar(title: Text(app.t('publish.title'))),
      body: Stepper(
        currentStep: _step,
        onStepTapped: (s) => setState(() => _step = s),
        onStepCancel: _step == 0 ? null : () => setState(() => _step -= 1),
        onStepContinue: () {
          if (!_stepValid(_step)) {
            context.toast(app.t('common.required'));
            return;
          }
          if (_step < 2) setState(() => _step += 1);
        },
        controlsBuilder: (context, details) => Padding(
          padding: const EdgeInsets.only(top: 16),
          child: _step == 2
              ? BusyButton(
                  key: const Key('publish.submit'),
                  label: app.t('publish.submit'),
                  onPressed: _stepValid(2) ? _submit : null,
                )
              : Row(children: [
                  Expanded(
                    child: FilledButton(
                      key: Key('publish.next.$_step'),
                      onPressed: details.onStepContinue,
                      child: Text(app.t('common.next')),
                    ),
                  ),
                  if (_step > 0) ...[
                    const SizedBox(width: 10),
                    TextButton(onPressed: details.onStepCancel, child: Text(app.t('common.back'))),
                  ],
                ]),
        ),
        steps: [
          Step(
            title: Text(app.t('publish.step1')),
            isActive: _step >= 0,
            content: Column(children: [
              if (widget.shops.length > 1) ...[
                DropdownButtonFormField<String>(
                  initialValue: _shopId,
                  decoration: InputDecoration(labelText: app.t('publish.shop')),
                  items: [for (final s in widget.shops) DropdownMenuItem(value: s.id, child: Text(s.name))],
                  onChanged: (v) => setState(() => _shopId = v ?? _shopId),
                ),
                const SizedBox(height: 12),
              ],
              DropdownButtonFormField<int>(
                key: const Key('publish.category'),
                initialValue: _categoryId,
                isExpanded: true,
                decoration: InputDecoration(labelText: app.t('shopForm.category')),
                items: [for (final c in app.productCategories) DropdownMenuItem(value: c.id, child: Text(c.name(app.lang)))],
                onChanged: (v) => setState(() => _categoryId = v),
              ),
              const SizedBox(height: 12),
              TextField(
                key: const Key('publish.titleField'),
                controller: _title,
                maxLength: 100,
                decoration: InputDecoration(labelText: app.t('publish.titleField')),
                onChanged: (_) => setState(() {}),
              ),
            ]),
          ),
          Step(
            title: Text(app.t('publish.step2')),
            isActive: _step >= 1,
            content: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(app.t('publish.photos'), style: const TextStyle(fontWeight: FontWeight.w600)),
              const SizedBox(height: 8),
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final url in _images)
                  Stack(children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(10),
                      child: SizedBox(width: 84, height: 84, child: NetImage(url)),
                    ),
                    PositionedDirectional(
                      top: 0,
                      end: 0,
                      child: IconButton(
                        visualDensity: VisualDensity.compact,
                        onPressed: () => setState(() => _images.remove(url)),
                        icon: const Icon(Icons.cancel, color: Colors.white),
                      ),
                    ),
                  ]),
                if (_images.length < 5)
                  InkWell(
                    key: const Key('publish.addPhoto'),
                    onTap: _uploading ? null : _addPhoto,
                    child: Container(
                      width: 84,
                      height: 84,
                      decoration: BoxDecoration(
                        border: Border.all(color: brand),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: _uploading
                          ? const Center(child: CircularProgressIndicator())
                          : const Icon(Icons.add_a_photo_outlined, color: brand),
                    ),
                  ),
              ]),
              const SizedBox(height: 14),
              TextField(
                key: const Key('publish.description'),
                controller: _description,
                maxLines: 5,
                maxLength: 3000,
                decoration: InputDecoration(labelText: app.t('listing.description')),
                onChanged: (_) => setState(() {}),
              ),
              const SizedBox(height: 8),
              Text(app.t('publish.condition'), style: const TextStyle(fontWeight: FontWeight.w600)),
              const SizedBox(height: 6),
              SegmentedButton<String>(
                segments: [
                  for (final c in ['NEW', 'USED', 'HOMEMADE'])
                    ButtonSegment(value: c, label: Text(app.t('condition.$c'))),
                ],
                selected: {_condition},
                onSelectionChanged: (s) => setState(() => _condition = s.first),
              ),
            ]),
          ),
          Step(
            title: Text(app.t('publish.step3')),
            isActive: _step >= 2,
            content: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              SegmentedButton<String>(
                segments: [
                  for (final m in ['FIXED', 'NEGOTIABLE', 'QUOTE'])
                    ButtonSegment(value: m, label: Text(app.t('price.$m'))),
                ],
                selected: {_priceMode},
                onSelectionChanged: (s) => setState(() => _priceMode = s.first),
              ),
              const SizedBox(height: 12),
              if (_priceMode != 'QUOTE')
                TextField(
                  key: const Key('publish.price'),
                  controller: _price,
                  keyboardType: TextInputType.number,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
                  decoration: InputDecoration(labelText: app.t('publish.price')),
                  onChanged: (_) => setState(() {}),
                ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                key: const Key('publish.commune'),
                initialValue: _communeId,
                isExpanded: true,
                decoration: InputDecoration(labelText: app.t('providerForm.commune')),
                items: [for (final c in app.communes) DropdownMenuItem(value: c.id, child: Text(c.name(app.lang)))],
                onChanged: (v) => setState(() => _communeId = v),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(app.t('publish.urgent')),
                value: _urgent,
                onChanged: (v) => setState(() => _urgent = v),
              ),
            ]),
          ),
        ],
      ),
    );
  }
}

/// Devenir prestataire (ou modifier son profil) : métier, communes desservies, tarif.
class ProviderFormScreen extends StatefulWidget {
  const ProviderFormScreen({super.key, this.existing});
  final ProviderProfile? existing;

  @override
  State<ProviderFormScreen> createState() => _ProviderFormScreenState();
}

class _ProviderFormScreenState extends State<ProviderFormScreen> {
  final _form = GlobalKey<FormState>();
  late final AppState _app = context.read<AppState>();
  late final _first = TextEditingController(text: widget.existing?.firstName ?? _app.me?.firstName);
  late final _last = TextEditingController(text: widget.existing?.lastName ?? _app.me?.lastName);
  late final _business = TextEditingController(text: widget.existing?.businessName);
  late final _phone = TextEditingController(text: widget.existing?.phone ?? _app.me?.phone);
  late final _whatsapp = TextEditingController(text: widget.existing?.whatsapp);
  late final _address = TextEditingController(text: widget.existing?.address);
  late final _description = TextEditingController(text: widget.existing?.description);
  late final _price = TextEditingController(text: widget.existing?.price?.toString());
  late final _experience = TextEditingController(text: widget.existing?.yearsExperience?.toString());
  late int? _categoryId = widget.existing?.category?.id;
  late int? _communeId = widget.existing?.commune?.id ?? _app.me?.communeId;
  late final Set<int> _served = {...?widget.existing?.servedCommunes.map((c) => c.id)};
  late String _priceMode = widget.existing?.priceMode ?? 'QUOTE';

  @override
  void dispose() {
    for (final c in [_first, _last, _business, _phone, _whatsapp, _address, _description, _price, _experience]) {
      c.dispose();
    }
    super.dispose();
  }

  Category? get _category {
    for (final c in _app.serviceCategories) {
      if (c.id == _categoryId) return c;
    }
    return null;
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    final body = {
      'categoryId': _categoryId,
      'firstName': _first.text.trim(),
      'lastName': _last.text.trim(),
      'businessName': _business.text.trim(),
      'phone': _phone.text.trim(),
      'whatsapp': _whatsapp.text.trim(),
      'address': _address.text.trim(),
      'communeId': _communeId,
      'servedCommuneIds': {..._served, ?_communeId}.toList(),
      'description': _description.text.trim(),
      'priceMode': _priceMode,
      if (_priceMode != 'QUOTE' && int.tryParse(_price.text.trim()) != null) 'price': int.parse(_price.text.trim()),
      if (int.tryParse(_experience.text.trim()) != null) 'yearsExperience': int.parse(_experience.text.trim()),
    };
    if (widget.existing == null) {
      // À la création, les champs vides facultatifs ne sont pas envoyés.
      body.removeWhere((k, v) => v is String && v.isEmpty);
    }
    final api = _app.api;
    final res = widget.existing == null ? await api.post('/v1/providers', body) : await api.patch('/v1/providers/me', body);
    final saved = ProviderProfile.fromJson(res as Map<String, dynamic>);
    if (!mounted) return;
    context.toast(_app.t('common.saved'));
    if (_category?.requiresIdentity == true && saved.verificationStatus != 'VERIFIED' && saved.verificationStatus != 'PENDING') {
      await context.push(const IdentityUploadScreen());
    }
    if (mounted) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    String? required(String? v) => (v == null || v.trim().length < 2) ? app.t('common.required') : null;
    return Scaffold(
      appBar: AppBar(title: Text(app.t('providerForm.title'))),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          DropdownButtonFormField<int>(
            key: const Key('provider.category'),
            initialValue: _categoryId,
            isExpanded: true,
            decoration: InputDecoration(labelText: app.t('providerForm.category')),
            items: [for (final c in app.serviceCategories) DropdownMenuItem(value: c.id, child: Text(c.name(app.lang)))],
            onChanged: (v) => setState(() => _categoryId = v),
            validator: (v) => v == null ? app.t('common.required') : null,
          ),
          if (_category?.requiresIdentity == true)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Row(children: [
                const Icon(Icons.badge_outlined, color: accent),
                const SizedBox(width: 8),
                Expanded(child: Text(app.t('providerForm.identityNeeded'), style: const TextStyle(color: Colors.black87))),
              ]),
            ),
          const SizedBox(height: 12),
          Row(children: [
            Expanded(
              child: TextFormField(controller: _first, decoration: InputDecoration(labelText: app.t('auth.firstName')), validator: required),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: TextFormField(controller: _last, decoration: InputDecoration(labelText: app.t('auth.lastName')), validator: required),
            ),
          ]),
          const SizedBox(height: 12),
          TextFormField(controller: _business, decoration: InputDecoration(labelText: app.t('providerForm.businessName'))),
          const SizedBox(height: 12),
          TextFormField(
            key: const Key('provider.phone'),
            controller: _phone,
            keyboardType: TextInputType.phone,
            decoration: InputDecoration(labelText: app.t('provider.phone')),
            validator: required,
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _whatsapp,
            keyboardType: TextInputType.phone,
            decoration: InputDecoration(labelText: app.t('shopForm.whatsapp')),
          ),
          const SizedBox(height: 12),
          TextFormField(controller: _address, decoration: InputDecoration(labelText: app.t('provider.address'))),
          const SizedBox(height: 12),
          DropdownButtonFormField<int>(
            key: const Key('provider.commune'),
            initialValue: _communeId,
            isExpanded: true,
            decoration: InputDecoration(labelText: app.t('providerForm.commune')),
            items: [for (final c in app.communes) DropdownMenuItem(value: c.id, child: Text(c.name(app.lang)))],
            onChanged: (v) => setState(() => _communeId = v),
            validator: (v) => v == null ? app.t('common.required') : null,
          ),
          const SizedBox(height: 14),
          Text(app.t('providerForm.served'), style: const TextStyle(fontWeight: FontWeight.w600)),
          const SizedBox(height: 6),
          Wrap(spacing: 6, runSpacing: 6, children: [
            for (final c in app.communes)
              FilterChip(
                label: Text(c.name(app.lang)),
                selected: _served.contains(c.id) || c.id == _communeId,
                onSelected: (v) => setState(() => v ? _served.add(c.id) : _served.remove(c.id)),
              ),
          ]),
          const SizedBox(height: 14),
          TextFormField(
            key: const Key('provider.description'),
            controller: _description,
            maxLines: 4,
            maxLength: 2000,
            decoration: InputDecoration(labelText: app.t('providerForm.description')),
            validator: (v) => (v == null || v.trim().length < 10) ? app.t('common.required') : null,
          ),
          const SizedBox(height: 8),
          SegmentedButton<String>(
            segments: [
              for (final m in ['QUOTE', 'HOURLY', 'DAILY', 'FLAT']) ButtonSegment(value: m, label: Text(app.t('price.$m'))),
            ],
            selected: {_priceMode},
            onSelectionChanged: (s) => setState(() => _priceMode = s.first),
          ),
          if (_priceMode != 'QUOTE') ...[
            const SizedBox(height: 12),
            TextFormField(
              controller: _price,
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              decoration: InputDecoration(labelText: app.t('providerForm.price')),
            ),
          ],
          const SizedBox(height: 12),
          TextFormField(
            controller: _experience,
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(2)],
            decoration: InputDecoration(labelText: app.t('providerForm.experience')),
          ),
          const SizedBox(height: 24),
          BusyButton(key: const Key('provider.save'), label: app.t('common.save'), onPressed: _save),
        ]),
      ),
    );
  }
}

/// Carte nationale d'identité (recto et verso) avec consentement explicite.
class IdentityUploadScreen extends StatefulWidget {
  const IdentityUploadScreen({super.key});

  @override
  State<IdentityUploadScreen> createState() => _IdentityUploadScreenState();
}

class _IdentityUploadScreenState extends State<IdentityUploadScreen> {
  PickedImage? _front;
  PickedImage? _back;
  bool _consent = false;

  Future<void> _pick(bool front) async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Wrap(children: [
          ListTile(leading: const Icon(Icons.photo_camera), title: const Text('📷'), onTap: () => Navigator.pop(ctx, ImageSource.camera)),
          ListTile(leading: const Icon(Icons.photo_library), title: const Text('🖼'), onTap: () => Navigator.pop(ctx, ImageSource.gallery)),
        ]),
      ),
    );
    if (source == null || !mounted) return;
    final img = await pickImage(context, source: source);
    if (img != null) setState(() => front ? _front = img : _back = img);
  }

  Future<void> _send() async {
    await context.app.api.upload('/v1/providers/me/identity', [
      UploadFile('front', _front!.bytes, _front!.name),
      UploadFile('back', _back!.bytes, _back!.name),
    ]);
    if (!mounted) return;
    context.toast(context.tr('identity.status.PENDING'));
    Navigator.of(context).pop(true);
  }

  Widget _slot(String label, PickedImage? img, bool front) => Expanded(
        child: InkWell(
          onTap: () => _pick(front),
          child: AspectRatio(
            aspectRatio: 1.58, // format d'une carte
            child: Container(
              decoration: BoxDecoration(border: Border.all(color: brand), borderRadius: BorderRadius.circular(12)),
              clipBehavior: Clip.antiAlias,
              child: img != null
                  ? Image.memory(img.bytes, fit: BoxFit.cover)
                  : Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                      const Icon(Icons.badge_outlined, color: brand, size: 32),
                      Text(label),
                    ]),
            ),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    return Scaffold(
      appBar: AppBar(title: Text(app.t('identity.title'))),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        Row(children: [
          _slot(app.t('identity.front'), _front, true),
          const SizedBox(width: 12),
          _slot(app.t('identity.back'), _back, false),
        ]),
        const SizedBox(height: 16),
        CheckboxListTile(
          contentPadding: EdgeInsets.zero,
          value: _consent,
          onChanged: (v) => setState(() => _consent = v ?? false),
          title: Text(app.t('identity.consent'), style: const TextStyle(fontSize: 14)),
          controlAffinity: ListTileControlAffinity.leading,
        ),
        const SizedBox(height: 16),
        BusyButton(
          label: app.t('identity.send'),
          icon: Icons.lock_outline,
          onPressed: _consent && _front != null && _back != null ? _send : null,
        ),
        const SizedBox(height: 16),
        const SafetyBanner(),
      ]),
    );
  }
}
