import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../state/app_state.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'home_screens.dart';
import 'listing_screens.dart';

/// Services : grille des métiers (plombier, soudeur, déménagement, transport…).
class ServicesScreen extends StatelessWidget {
  const ServicesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final cats = app.serviceCategories;
    return Scaffold(
      appBar: AppBar(title: Text(app.t('services.title'))),
      body: cats.isEmpty
          ? ErrorRetry(app.t('common.empty'), app.loadCatalog)
          : GridView.builder(
              padding: const EdgeInsets.all(16),
              gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                maxCrossAxisExtent: 180,
                mainAxisSpacing: 12,
                crossAxisSpacing: 12,
                childAspectRatio: 1,
              ),
              itemCount: cats.length,
              itemBuilder: (_, i) {
                final c = cats[i];
                return Card(
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    key: Key('service.${c.slug}'),
                    onTap: () => context.push(ProvidersListScreen(category: c)),
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                        CircleAvatar(
                          radius: 30,
                          backgroundColor: accent.withValues(alpha: 0.15),
                          child: Icon(iconFor(c.icon), color: accent, size: 30),
                        ),
                        const SizedBox(height: 10),
                        Text(c.name(app.lang),
                            textAlign: TextAlign.center, maxLines: 2, style: const TextStyle(fontWeight: FontWeight.w600)),
                      ]),
                    ),
                  ),
                );
              },
            ),
    );
  }
}

/// Liste des prestataires d'un métier, disponibles d'abord, filtrable par commune.
class ProvidersListScreen extends StatefulWidget {
  const ProvidersListScreen({super.key, required this.category});
  final Category category;

  @override
  State<ProvidersListScreen> createState() => _ProvidersListScreenState();
}

class _ProvidersListScreenState extends State<ProvidersListScreen> {
  int? _communeId;
  bool _availableOnly = false;

  late final Paged<ProviderProfile> _providers = Paged((cursor) async {
    final res = await context.app.api.get('/v1/providers', query: {
      'categoryId': widget.category.id,
      'communeId': _communeId,
      'availability': _availableOnly ? 'AVAILABLE' : null,
      'cursor': cursor,
    });
    return PageResult.fromJson(res, ProviderProfile.fromJson);
  });

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<void> _reload() async {
    setState(() {});
    await _providers.reset();
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    return Scaffold(
      appBar: AppBar(title: Text(widget.category.name(app.lang))),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            SizedBox(
              width: double.infinity,
              child: DropdownButtonFormField<int?>(
                initialValue: _communeId,
                isExpanded: true,
                decoration: const InputDecoration(prefixIcon: Icon(Icons.place_outlined)),
                items: [
                  DropdownMenuItem(value: null, child: Text(app.t('services.allCommunes'))),
                  for (final c in app.communes) DropdownMenuItem(value: c.id, child: Text(c.name(app.lang))),
                ],
                onChanged: (v) {
                  _communeId = v;
                  _reload();
                },
              ),
            ),
            const SizedBox(height: 8),
            FilterChip(
              label: Text(app.t('services.availableOnly')),
              selected: _availableOnly,
              onSelected: (v) {
                _availableOnly = v;
                _reload();
              },
            ),
          ]),
        ),
        Expanded(
          child: _providers.error != null && _providers.items.isEmpty
              ? ErrorRetry(app.errorText(_providers.error!), _reload)
              : _providers.items.isEmpty && !_providers.loading
                  ? EmptyState(app.t('services.none'), icon: Icons.person_search)
                  : RefreshIndicator(
                      onRefresh: _reload,
                      child: ListView.separated(
                        padding: const EdgeInsets.all(12),
                        itemCount: _providers.items.length + (_providers.done ? 0 : 1),
                        separatorBuilder: (_, _) => const SizedBox(height: 8),
                        itemBuilder: (_, i) {
                          if (i >= _providers.items.length) {
                            return TextButton(
                              onPressed: () => _providers.more().then((_) => mounted ? setState(() {}) : null),
                              child: Text(app.t('common.loadMore')),
                            );
                          }
                          final p = _providers.items[i];
                          return ProviderTile(p, onTap: () => context.push(ProviderDetailScreen(id: p.id)));
                        },
                      ),
                    ),
        ),
      ]),
    );
  }
}

/// Fiche d'un prestataire : nom, métier, communes, tarif, puis téléphone et adresse.
class ProviderDetailScreen extends StatefulWidget {
  const ProviderDetailScreen({super.key, required this.id});
  final String id;

  @override
  State<ProviderDetailScreen> createState() => _ProviderDetailScreenState();
}

class _ProviderDetailScreenState extends State<ProviderDetailScreen> {
  ProviderProfile? _p;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await context.app.api.get('/v1/providers/${widget.id}');
      if (mounted) setState(() => _p = ProviderProfile.fromJson(res as Map<String, dynamic>));
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final p = _p;
    if (p == null) {
      return Scaffold(
        appBar: AppBar(),
        body: _error != null ? ErrorRetry(app.errorText(_error!), _load) : const Center(child: CircularProgressIndicator()),
      );
    }
    final available = p.availability == 'AVAILABLE';
    return Scaffold(
      appBar: AppBar(actions: [
        IconButton(onPressed: () => showReportDialog(context, 'PROVIDER', p.id), icon: const Icon(Icons.flag_outlined)),
      ]),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Row(children: [
          CircleAvatar(
            radius: 36,
            backgroundColor: accent.withValues(alpha: 0.15),
            child: Icon(iconFor(p.category?.icon), color: accent, size: 34),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(p.fullName, style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w700)),
              if (p.businessName != null) Text(p.businessName!, style: const TextStyle(color: Colors.black54)),
              Text(p.category?.name(app.lang) ?? '', style: const TextStyle(color: brand, fontWeight: FontWeight.w600)),
              const SizedBox(height: 4),
              Wrap(spacing: 6, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
                Badge2(app.t(available ? 'provider.available' : 'provider.busy'), color: available ? brand : Colors.grey),
                if (p.verified) Badge2(app.t('provider.verified'), color: Colors.blue.shade700),
                Stars(p.rating),
              ]),
            ]),
          ),
        ]),
        const SizedBox(height: 16),
        _InfoRow(Icons.payments_outlined, servicePrice(context, p)),
        if (p.yearsExperience != null) _InfoRow(Icons.workspace_premium_outlined, '${p.yearsExperience} ${app.t('provider.experience')}'),
        _InfoRow(Icons.home_outlined, p.commune?.name(app.lang) ?? ''),
        if (p.servedCommunes.isNotEmpty)
          _InfoRow(Icons.map_outlined, '${app.t('provider.served')} : ${p.servedCommunes.map((c) => c.name(app.lang)).join(app.lang == 'ar' ? '، ' : ', ')}'),
        const SizedBox(height: 16),
        RevealContact(path: '/v1/contact/providers/${p.id}', label: app.t('provider.reveal')),
        const SizedBox(height: 20),
        Text(app.t('listing.description'), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
        const SizedBox(height: 6),
        Text(p.description, style: const TextStyle(height: 1.5)),
        if (p.images.isNotEmpty) ...[
          const SizedBox(height: 16),
          SizedBox(
            height: 120,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: p.images.length,
              separatorBuilder: (_, _) => const SizedBox(width: 8),
              itemBuilder: (_, i) => ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: SizedBox(width: 140, child: NetImage(p.images[i])),
              ),
            ),
          ),
        ],
        const SizedBox(height: 20),
        ReviewsSection(providerId: p.id),
        const SizedBox(height: 16),
        const SafetyBanner(),
      ]),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow(this.icon, this.text);
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(icon, size: 20, color: Colors.black54),
          const SizedBox(width: 8),
          Expanded(child: Text(text)),
        ]),
      );
}
