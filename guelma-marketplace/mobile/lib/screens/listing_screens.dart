import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../state/app_state.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'account_screens.dart';
import 'home_screens.dart';

/// Coordonnées révélées : boutons Appeler et WhatsApp, et adresse si elle existe.
class ContactCard extends StatelessWidget {
  const ContactCard(this.info, {super.key});
  final ContactInfo info;

  @override
  Widget build(BuildContext context) => Card(
        color: brand.withValues(alpha: 0.06),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [
              const Icon(Icons.phone, color: brand),
              const SizedBox(width: 8),
              Directionality(
                textDirection: TextDirection.ltr,
                child: SelectableText(info.phone, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
              ),
            ]),
            if (info.address != null && info.address!.isNotEmpty) ...[
              const SizedBox(height: 8),
              Row(children: [
                const Icon(Icons.place_outlined, color: brand),
                const SizedBox(width: 8),
                Expanded(child: SelectableText(info.address!)),
              ]),
            ],
            const SizedBox(height: 12),
            Row(children: [
              Expanded(
                child: FilledButton.icon(
                  key: const Key('contact.call'),
                  onPressed: () => openUrl(context, info.callUrl),
                  icon: const Icon(Icons.call),
                  label: Text(context.t('listing.call')),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: FilledButton.icon(
                  key: const Key('contact.whatsapp'),
                  style: FilledButton.styleFrom(backgroundColor: const Color(0xFF25D366)),
                  onPressed: () => openUrl(context, info.whatsappUrl),
                  icon: const Icon(Icons.chat),
                  label: Text(context.t('listing.whatsapp')),
                ),
              ),
            ]),
          ]),
        ),
      );
}

/// Bouton « Contacter » : connexion obligatoire, puis révélation du numéro.
class RevealContact extends StatefulWidget {
  const RevealContact({super.key, required this.path, required this.label});
  final String path; // ex. /v1/contact/listings/<id>
  final String label;

  @override
  State<RevealContact> createState() => _RevealContactState();
}

class _RevealContactState extends State<RevealContact> {
  ContactInfo? _info;

  Future<void> _reveal() async {
    if (!await ensureLoggedIn(context) || !mounted) return;
    final res = await context.app.api.post(widget.path, {'channel': 'CALL'});
    if (mounted) setState(() => _info = ContactInfo.fromJson(res as Map<String, dynamic>));
  }

  @override
  Widget build(BuildContext context) => _info != null
      ? ContactCard(_info!)
      : BusyButton(key: const Key('contact.reveal'), label: widget.label, icon: Icons.phone_in_talk, onPressed: _reveal);
}

Future<void> showReportDialog(BuildContext context, String targetType, String targetId) async {
  if (!await ensureLoggedIn(context) || !context.mounted) return;
  final app = context.app;
  final reasons = ['report.fraud', 'report.forbidden', 'report.wrong', 'report.other'];
  final reason = await showDialog<String>(
    context: context,
    builder: (ctx) => SimpleDialog(
      title: Text(app.t('report.title')),
      children: [
        for (final r in reasons) SimpleDialogOption(onPressed: () => Navigator.pop(ctx, r), child: Text(app.t(r))),
      ],
    ),
  );
  if (reason == null || !context.mounted) return;
  try {
    await app.api.post('/v1/reports', {'targetType': targetType, 'targetId': targetId, 'reason': app.t(reason)});
    if (context.mounted) context.toast(app.t('report.sent'));
  } catch (e) {
    if (context.mounted) context.toastError(e);
  }
}

class ListingDetailScreen extends StatefulWidget {
  const ListingDetailScreen({super.key, required this.id});
  final String id;

  @override
  State<ListingDetailScreen> createState() => _ListingDetailScreenState();
}

class _ListingDetailScreenState extends State<ListingDetailScreen> {
  Listing? _listing;
  Object? _error;
  bool _favorite = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await context.app.api.get('/v1/listings/${widget.id}');
      if (mounted) setState(() => _listing = Listing.fromJson(res as Map<String, dynamic>));
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _toggleFavorite() async {
    if (!await ensureLoggedIn(context) || !mounted) return;
    try {
      if (_favorite) {
        await context.app.api.delete('/v1/favorites/${widget.id}');
      } else {
        await context.app.api.put('/v1/favorites/${widget.id}');
      }
      setState(() => _favorite = !_favorite);
    } catch (e) {
      if (mounted) context.toastError(e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final l = _listing;
    if (l == null) {
      return Scaffold(
        appBar: AppBar(),
        body: _error != null
            ? ErrorRetry(app.errorText(_error!), () {
                setState(() => _error = null);
                _load();
              })
            : const Center(child: CircularProgressIndicator()),
      );
    }
    return Scaffold(
      appBar: AppBar(actions: [
        IconButton(
          key: const Key('listing.favorite'),
          onPressed: _toggleFavorite,
          icon: Icon(_favorite ? Icons.favorite : Icons.favorite_border, color: _favorite ? Colors.red : null),
        ),
        IconButton(
          tooltip: app.t('listing.report'),
          onPressed: () => showReportDialog(context, 'LISTING', l.id),
          icon: const Icon(Icons.flag_outlined),
        ),
      ]),
      body: ListView(
        children: [
          AspectRatio(
            aspectRatio: 1.2,
            child: l.images.isEmpty
                ? const NetImage(null)
                : PageView(children: [for (final url in l.images) NetImage(url)]),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Wrap(spacing: 6, runSpacing: 6, children: [
                if (l.urgent) Badge2(app.t('listing.urgent'), color: Colors.red.shade600),
                if (l.isNew) Badge2(app.t('listing.new')),
                Badge2(app.t('condition.${l.condition}'), color: Colors.blueGrey),
                if (l.status == 'RESERVED') Badge2(app.t('listing.reserved'), color: accent),
                if (l.status == 'SOLD') Badge2(app.t('listing.sold'), color: Colors.grey),
              ]),
              const SizedBox(height: 10),
              Text(l.title, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700)),
              const SizedBox(height: 6),
              Text(formatPrice(context, l.price, l.priceMode),
                  style: const TextStyle(fontSize: 22, color: brand, fontWeight: FontWeight.w800)),
              if (l.priceMode == 'NEGOTIABLE') Text(app.t('listing.negotiable')),
              const SizedBox(height: 6),
              Row(children: [
                const Icon(Icons.place_outlined, size: 18, color: Colors.black54),
                const SizedBox(width: 4),
                Text(l.commune?.name(app.lang) ?? '', style: const TextStyle(color: Colors.black54)),
                const Spacer(),
                Text('${l.views} ${app.t('listing.views')}', style: const TextStyle(color: Colors.black45, fontSize: 12)),
              ]),
              const SizedBox(height: 16),
              if (l.status != 'SOLD') RevealContact(path: '/v1/contact/listings/${l.id}', label: app.t('listing.contact')),
              const SizedBox(height: 20),
              Text(app.t('listing.description'), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
              const SizedBox(height: 6),
              Text(l.description, style: const TextStyle(height: 1.5)),
              const SizedBox(height: 20),
              if (l.shop != null)
                Card(
                  child: ListTile(
                    leading: CircleAvatar(
                      backgroundColor: brand.withValues(alpha: 0.12),
                      child: const Icon(Icons.storefront, color: brand),
                    ),
                    title: Text(l.shop!.name),
                    subtitle: Text(app.t('listing.shop')),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push(ShopScreen(id: l.shop!.id)),
                  ),
                ),
              const SizedBox(height: 16),
              const SafetyBanner(),
            ]),
          ),
        ],
      ),
    );
  }
}

class SafetyBanner extends StatelessWidget {
  const SafetyBanner({super.key});

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: accent.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(12)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Icon(Icons.shield_outlined, color: accent),
          const SizedBox(width: 8),
          Expanded(child: Text(context.t('safety.body'), style: const TextStyle(fontSize: 13, height: 1.5))),
        ]),
      );
}

/// Avis d'une boutique ou d'un prestataire, avec le bouton « Laisser un avis ».
class ReviewsSection extends StatefulWidget {
  const ReviewsSection({super.key, this.shopId, this.providerId});
  final String? shopId;
  final String? providerId;

  @override
  State<ReviewsSection> createState() => _ReviewsSectionState();
}

class _ReviewsSectionState extends State<ReviewsSection> {
  List<Review> _reviews = [];

  String get _path => widget.shopId != null ? '/v1/shops/${widget.shopId}/reviews' : '/v1/providers/${widget.providerId}/reviews';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await context.app.api.get(_path, query: {'limit': 10});
      if (mounted) setState(() => _reviews = PageResult.fromJson(res, Review.fromJson).items);
    } catch (_) {}
  }

  Future<void> _add() async {
    if (!await ensureLoggedIn(context) || !mounted) return;
    final app = context.app;
    var rating = 5;
    final comment = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: Text(app.t('reviews.add')),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              for (var i = 1; i <= 5; i++)
                IconButton(
                  onPressed: () => setLocal(() => rating = i),
                  icon: Icon(i <= rating ? Icons.star : Icons.star_border, color: accent, size: 32),
                ),
            ]),
            TextField(controller: comment, maxLines: 3, decoration: InputDecoration(hintText: app.t('reviews.comment'))),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(app.t('common.cancel'))),
            TextButton(onPressed: () => Navigator.pop(ctx, true), child: Text(app.t('reviews.send'))),
          ],
        ),
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await app.api.post('/v1/reviews', {
        if (widget.shopId != null) 'shopId': widget.shopId,
        if (widget.providerId != null) 'providerId': widget.providerId,
        'rating': rating,
        if (comment.text.trim().isNotEmpty) 'comment': comment.text.trim(),
      });
      await _load();
    } catch (e) {
      if (mounted) context.toastError(e);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        Expanded(child: Text(context.t('reviews.title'), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700))),
        TextButton.icon(onPressed: _add, icon: const Icon(Icons.rate_review_outlined), label: Text(context.t('reviews.add'))),
      ]),
      if (_reviews.isEmpty)
        Text(context.t('reviews.none'), style: const TextStyle(color: Colors.black54))
      else
        for (final r in _reviews)
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: Text('★' * r.rating, style: const TextStyle(color: accent)),
            title: Text(r.author),
            subtitle: r.comment == null ? null : Text(r.comment!),
          ),
    ]);
  }
}

class ShopScreen extends StatefulWidget {
  const ShopScreen({super.key, required this.id});
  final String id;

  @override
  State<ShopScreen> createState() => _ShopScreenState();
}

class _ShopScreenState extends State<ShopScreen> {
  Shop? _shop;
  List<Listing> _listings = [];
  Object? _error;
  bool _following = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final api = context.app.api;
      final shop = Shop.fromJson(await api.get('/v1/shops/${widget.id}') as Map<String, dynamic>);
      final listings = PageResult.fromJson(await api.get('/v1/shops/${widget.id}/listings'), Listing.fromJson);
      if (mounted) {
        setState(() {
          _shop = shop;
          _listings = listings.items;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _toggleFollow() async {
    if (!await ensureLoggedIn(context) || !mounted) return;
    try {
      if (_following) {
        await context.app.api.delete('/v1/follows/${widget.id}');
      } else {
        await context.app.api.put('/v1/follows/${widget.id}');
      }
      setState(() => _following = !_following);
    } catch (e) {
      if (mounted) context.toastError(e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final s = _shop;
    if (s == null) {
      return Scaffold(
        appBar: AppBar(),
        body: _error != null ? ErrorRetry(app.errorText(_error!), _load) : const Center(child: CircularProgressIndicator()),
      );
    }
    return Scaffold(
      appBar: AppBar(title: Text(s.name), actions: [
        IconButton(onPressed: () => showReportDialog(context, 'SHOP', s.id), icon: const Icon(Icons.flag_outlined)),
      ]),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Row(children: [
          CircleAvatar(
            radius: 34,
            backgroundColor: brand.withValues(alpha: 0.12),
            child: s.logoUrl == null
                ? const Icon(Icons.storefront, color: brand, size: 32)
                : ClipOval(child: SizedBox.expand(child: NetImage(s.logoUrl))),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(s.name, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
              if (s.category != null) Text(s.category!.name(app.lang), style: const TextStyle(color: Colors.black54)),
              if (s.commune != null) Text(s.commune!.name(app.lang), style: const TextStyle(color: Colors.black54)),
              const SizedBox(height: 4),
              Row(children: [
                Stars(s.rating),
                const SizedBox(width: 10),
                Text('${s.followers} ${app.t('shop.followers')}', style: const TextStyle(color: Colors.black54)),
              ]),
            ]),
          ),
        ]),
        if (s.description != null) ...[const SizedBox(height: 12), Text(s.description!)],
        const SizedBox(height: 12),
        OutlinedButton(onPressed: _toggleFollow, child: Text(app.t(_following ? 'shop.unfollow' : 'shop.follow'))),
        const SizedBox(height: 10),
        RevealContact(path: '/v1/contact/shops/${s.id}', label: app.t('listing.contact')),
        SectionTitle(app.t('shop.listings')),
        if (_listings.isEmpty)
          EmptyState(app.t('common.empty'))
        else
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
              maxCrossAxisExtent: 220,
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              childAspectRatio: 0.66,
            ),
            itemCount: _listings.length,
            itemBuilder: (_, i) =>
                ListingCard(_listings[i], onTap: () => context.push(ListingDetailScreen(id: _listings[i].id))),
          ),
        const SizedBox(height: 16),
        ReviewsSection(shopId: s.id),
      ]),
    );
  }
}

class FavoritesScreen extends StatefulWidget {
  const FavoritesScreen({super.key});

  @override
  State<FavoritesScreen> createState() => _FavoritesScreenState();
}

class _FavoritesScreenState extends State<FavoritesScreen> {
  late final Paged<Listing> _favs = Paged((cursor) async {
    final res = await context.app.api.get('/v1/favorites', query: {'cursor': cursor});
    return PageResult.fromJson(res, Listing.fromJson);
  });
  bool? _wasLoggedIn;

  Future<void> _reload() async {
    await _favs.reset();
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    if (_wasLoggedIn != app.loggedIn) {
      _wasLoggedIn = app.loggedIn;
      if (app.loggedIn) WidgetsBinding.instance.addPostFrameCallback((_) => _reload());
    }
    return Scaffold(
      appBar: AppBar(title: Text(app.t('nav.favorites'))),
      body: !app.loggedIn
          ? GuestPrompt(message: app.t('auth.required.body'))
          : RefreshIndicator(
              onRefresh: _reload,
              child: _favs.items.isEmpty
                  ? ListView(children: [EmptyState(app.t('common.empty'), icon: Icons.favorite_border)])
                  : GridView.builder(
                      padding: const EdgeInsets.all(12),
                      gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                        maxCrossAxisExtent: 220,
                        mainAxisSpacing: 10,
                        crossAxisSpacing: 10,
                        childAspectRatio: 0.66,
                      ),
                      itemCount: _favs.items.length,
                      itemBuilder: (_, i) =>
                          ListingCard(_favs.items[i], onTap: () => context.push(ListingDetailScreen(id: _favs.items[i].id))),
                    ),
            ),
    );
  }
}
