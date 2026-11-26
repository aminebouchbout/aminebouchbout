import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../api/api.dart';
import '../api/models.dart';
import '../state/app_state.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'auth_screens.dart';
import 'listing_screens.dart';
import 'publish_screens.dart';

class GuestPrompt extends StatelessWidget {
  const GuestPrompt({super.key, required this.message});
  final String message;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Icon(Icons.lock_person_outlined, size: 56, color: brand),
            const SizedBox(height: 12),
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: 20),
            FilledButton(
              key: const Key('guest.login'),
              onPressed: () => context.push(const PhoneScreen()),
              child: Text(context.t('welcome.login')),
            ),
          ]),
        ),
      );
}

class AccountScreen extends StatefulWidget {
  const AccountScreen({super.key});

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  List<Shop> _shops = [];
  ProviderProfile? _provider;
  String? _loadedFor;

  Future<void> _load() async {
    final api = context.app.api;
    try {
      final shops = await api.get('/v1/shops/mine') as List;
      ProviderProfile? provider;
      try {
        provider = ProviderProfile.fromJson(await api.get('/v1/providers/me') as Map<String, dynamic>);
      } on ApiException catch (e) {
        if (e.code != 'NOT_FOUND') rethrow;
      }
      if (mounted) {
        setState(() {
          _shops = shops.map((e) => Shop.fromJson(e as Map<String, dynamic>)).toList();
          _provider = provider;
        });
      }
    } catch (e) {
      if (mounted) context.toastError(e);
    }
  }

  Future<void> _open(Widget page) async {
    await context.push(page);
    await _load();
  }

  Future<void> _confirmDelete() async {
    final app = context.app;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(app.t('account.delete')),
        content: Text(app.t('account.delete.confirm')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(app.t('common.cancel'))),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(app.t('common.delete'), style: const TextStyle(color: Colors.red)),
          ),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await app.deleteAccount();
    } catch (e) {
      if (mounted) context.toastError(e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final me = app.me;
    if (me != null && _loadedFor != me.id) {
      _loadedFor = me.id;
      WidgetsBinding.instance.addPostFrameCallback((_) => _load());
    }
    if (me == null) _loadedFor = null;

    final settings = [
      ListTile(
        leading: const Icon(Icons.language),
        title: Text(app.t('account.language')),
        trailing: SegmentedButton<String>(
          segments: const [ButtonSegment(value: 'ar', label: Text('ع')), ButtonSegment(value: 'fr', label: Text('FR'))],
          selected: {app.lang},
          onSelectionChanged: (s) => app.setLang(s.first),
        ),
      ),
      ListTile(
        leading: const Icon(Icons.shield_outlined),
        title: Text(app.t('account.safety')),
        onTap: () => context.push(TextPage(title: app.t('account.safety'), body: app.t('safety.body'))),
      ),
      ListTile(
        leading: const Icon(Icons.description_outlined),
        title: Text(app.t('account.terms')),
        onTap: () => context.push(TextPage(title: app.t('account.terms'), body: app.t('terms.body'))),
      ),
    ];

    if (me == null) {
      return Scaffold(
        appBar: AppBar(title: Text(app.t('nav.account'))),
        body: ListView(children: [
          SizedBox(height: 320, child: GuestPrompt(message: app.t('account.guest'))),
          ...settings,
        ]),
      );
    }

    final p = _provider;
    return Scaffold(
      appBar: AppBar(title: Text(app.t('nav.account'))),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(children: [
          ListTile(
            leading: CircleAvatar(
              radius: 26,
              backgroundColor: brand,
              child: Text(me.firstName.isEmpty ? '?' : me.firstName[0],
                  style: const TextStyle(color: Colors.white, fontSize: 22)),
            ),
            title: Text('${me.firstName} ${me.lastName}', style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Text('@${me.username} · ${me.phone}'),
          ),
          const Divider(),
          SectionTitle(app.t('account.myShops')),
          for (final s in _shops)
            ListTile(
              leading: const Icon(Icons.storefront, color: brand),
              title: Text(s.name),
              subtitle: Text(s.category?.name(app.lang) ?? ''),
              trailing: IconButton(icon: const Icon(Icons.edit_outlined), onPressed: () => _open(ShopFormScreen(existing: s))),
              onTap: () => context.push(ShopScreen(id: s.id)),
            ),
          if (_shops.length < 3)
            ListTile(
              key: const Key('account.createShop'),
              leading: const Icon(Icons.add_business_outlined, color: brand),
              title: Text(app.t('account.createShop')),
              onTap: () => _open(const ShopFormScreen()),
            ),
          if (_shops.isNotEmpty)
            ListTile(
              leading: const Icon(Icons.inventory_2_outlined),
              title: Text(app.t('account.myListings')),
              onTap: () => _open(const MyListingsScreen()),
            ),
          SectionTitle(app.t('account.provider')),
          if (p == null)
            ListTile(
              key: const Key('account.becomeProvider'),
              leading: const Icon(Icons.handyman_outlined, color: accent),
              title: Text(app.t('account.becomeProvider')),
              onTap: () => _open(const ProviderFormScreen()),
            )
          else ...[
            ListTile(
              leading: Icon(iconFor(p.category?.icon), color: accent),
              title: Text(p.category?.name(app.lang) ?? ''),
              subtitle: p.category?.requiresIdentity == true
                  ? Text('${app.t('identity.title')} : ${app.t('identity.status.${p.verificationStatus ?? 'NONE'}')}'
                      '${p.rejectReason != null ? ' (${p.rejectReason})' : ''}')
                  : null,
              trailing: IconButton(icon: const Icon(Icons.edit_outlined), onPressed: () => _open(ProviderFormScreen(existing: p))),
            ),
            SwitchListTile(
              secondary: const Icon(Icons.event_available),
              title: Text(app.t(p.availability == 'AVAILABLE' ? 'provider.available' : 'provider.busy')),
              value: p.availability == 'AVAILABLE',
              onChanged: (v) async {
                try {
                  await app.api.patch('/v1/providers/me/availability', {'availability': v ? 'AVAILABLE' : 'BUSY'});
                  await _load();
                } catch (e) {
                  if (context.mounted) context.toastError(e);
                }
              },
            ),
            if (p.category?.requiresIdentity == true &&
                (p.verificationStatus == 'NONE' || p.verificationStatus == 'REJECTED'))
              ListTile(
                leading: const Icon(Icons.badge_outlined, color: Colors.red),
                title: Text(app.t('identity.send')),
                onTap: () => _open(const IdentityUploadScreen()),
              ),
          ],
          const Divider(),
          ...settings,
          ListTile(leading: const Icon(Icons.logout), title: Text(app.t('account.logout')), onTap: app.logout),
          ListTile(
            leading: const Icon(Icons.delete_forever_outlined, color: Colors.red),
            title: Text(app.t('account.delete'), style: const TextStyle(color: Colors.red)),
            onTap: _confirmDelete,
          ),
          const SizedBox(height: 24),
        ]),
      ),
    );
  }
}

class MyListingsScreen extends StatefulWidget {
  const MyListingsScreen({super.key});

  @override
  State<MyListingsScreen> createState() => _MyListingsScreenState();
}

class _MyListingsScreenState extends State<MyListingsScreen> {
  List<Listing> _items = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await context.app.api.get('/v1/listings/mine', query: {'limit': 50});
      if (mounted) setState(() => _items = PageResult.fromJson(res, Listing.fromJson).items);
    } catch (e) {
      if (mounted) context.toastError(e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _action(Listing l, String action) async {
    final api = context.app.api;
    try {
      switch (action) {
        case 'renew':
          await api.post('/v1/listings/${l.id}/renew');
        case 'delete':
          await api.delete('/v1/listings/${l.id}');
        default:
          await api.patch('/v1/listings/${l.id}/status', {'status': action});
      }
      await _load();
    } catch (e) {
      if (mounted) context.toastError(e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    return Scaffold(
      appBar: AppBar(title: Text(app.t('account.myListings'))),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _items.isEmpty
              ? EmptyState(app.t('common.empty'))
              : ListView.separated(
                  padding: const EdgeInsets.all(12),
                  itemCount: _items.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 8),
                  itemBuilder: (_, i) {
                    final l = _items[i];
                    return Card(
                      child: ListTile(
                        leading: ClipRRect(
                          borderRadius: BorderRadius.circular(8),
                          child: SizedBox(width: 56, height: 56, child: NetImage(l.images.isEmpty ? null : l.images.first)),
                        ),
                        title: Text(l.title, maxLines: 1, overflow: TextOverflow.ellipsis),
                        subtitle: Text([
                          formatPrice(context, l.price, l.priceMode),
                          if (l.expired) app.t('listing.expired') else app.t(_statusKey(l.status)),
                        ].join(' · ')),
                        trailing: PopupMenuButton<String>(
                          onSelected: (a) => _action(l, a),
                          itemBuilder: (_) => [
                            PopupMenuItem(value: 'AVAILABLE', child: Text(app.t('listing.available'))),
                            PopupMenuItem(value: 'RESERVED', child: Text(app.t('listing.reserved'))),
                            PopupMenuItem(value: 'SOLD', child: Text(app.t('listing.sold'))),
                            PopupMenuItem(value: 'renew', child: Text(app.t('common.renew'))),
                            PopupMenuItem(
                              value: 'delete',
                              child: Text(app.t('common.delete'), style: const TextStyle(color: Colors.red)),
                            ),
                          ],
                        ),
                        onTap: () => context.push(ListingDetailScreen(id: l.id)),
                      ),
                    );
                  },
                ),
    );
  }

  String _statusKey(String status) => switch (status) {
        'RESERVED' => 'listing.reserved',
        'SOLD' => 'listing.sold',
        _ => 'listing.available',
      };
}

class TextPage extends StatelessWidget {
  const TextPage({super.key, required this.title, required this.body});
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(title)),
        body: ListView(padding: const EdgeInsets.all(20), children: [Text(body, style: const TextStyle(height: 1.7, fontSize: 15))]),
      );
}
