import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../config.dart';
import '../state/app_state.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'account_screens.dart';
import 'listing_screens.dart';
import 'publish_screens.dart';
import 'service_screens.dart';

/// Barre de navigation : Accueil, Services, Publier, Favoris, Compte.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;

  Future<void> _select(int i) async {
    if (i == 2) {
      // Publier : connexion obligatoire, puis choix produit ou service.
      if (await ensureLoggedIn(context) && mounted) await context.push(const PublishChooser());
      return;
    }
    setState(() => _index = i);
  }

  @override
  Widget build(BuildContext context) {
    final pages = [
      FeedScreen(onOpenServices: () => setState(() => _index = 1)),
      const ServicesScreen(),
      const SizedBox.shrink(),
      const FavoritesScreen(),
      const AccountScreen(),
    ];
    return Scaffold(
      body: IndexedStack(index: _index, children: pages),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: _select,
        destinations: [
          NavigationDestination(icon: const Icon(Icons.home_outlined), selectedIcon: const Icon(Icons.home), label: context.t('nav.home')),
          NavigationDestination(icon: const Icon(Icons.handyman_outlined), selectedIcon: const Icon(Icons.handyman), label: context.t('nav.services')),
          NavigationDestination(icon: const Icon(Icons.add_circle, color: brand, size: 32), label: context.t('nav.publish')),
          NavigationDestination(icon: const Icon(Icons.favorite_border), selectedIcon: const Icon(Icons.favorite), label: context.t('nav.favorites')),
          NavigationDestination(icon: const Icon(Icons.person_outline), selectedIcon: const Icon(Icons.person), label: context.t('nav.account')),
        ],
      ),
    );
  }
}

/// Liste paginée réutilisable : charge 20 éléments, puis la suite en fin de défilement.
class Paged<T> {
  Paged(this.fetch);
  final Future<PageResult<T>> Function(String? cursor) fetch;
  final List<T> items = [];
  String? cursor;
  bool loading = false;
  bool done = false;
  Object? error;

  Future<void> reset() async {
    items.clear();
    cursor = null;
    done = false;
    error = null;
    await more();
  }

  Future<void> more() async {
    if (loading || done) return;
    loading = true;
    try {
      final page = await fetch(cursor);
      items.addAll(page.items);
      cursor = page.nextCursor;
      done = page.nextCursor == null;
      error = null;
    } catch (e) {
      error = e;
    } finally {
      loading = false;
    }
  }
}

class FeedScreen extends StatefulWidget {
  const FeedScreen({super.key, required this.onOpenServices});
  final VoidCallback onOpenServices;

  @override
  State<FeedScreen> createState() => _FeedScreenState();
}

class _FeedScreenState extends State<FeedScreen> {
  late final Paged<Listing> _recent = Paged((cursor) async {
    final res = await context.app.api.get('/v1/listings', query: {'cursor': cursor, 'limit': 20});
    return PageResult.fromJson(res, Listing.fromJson);
  });

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<void> _reload() async {
    if (context.app.categories.isEmpty) await context.app.loadCatalog();
    await _recent.reset();
    if (mounted) setState(() {});
  }

  Future<void> _more() async {
    await _recent.more();
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    return SafeArea(
      child: RefreshIndicator(
        onRefresh: _reload,
        child: NotificationListener<ScrollNotification>(
          onNotification: (n) {
            if (n.metrics.extentAfter < 400) _more();
            return false;
          },
          child: CustomScrollView(
            slivers: [
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Image.asset('assets/logo.png', width: 36, height: 36),
                      const SizedBox(width: 10),
                      const Text(appName, style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: brand)),
                    ]),
                    const SizedBox(height: 12),
                    InkWell(
                      key: const Key('home.search'),
                      onTap: () => context.push(const SearchScreen()),
                      borderRadius: BorderRadius.circular(12),
                      child: InputDecorator(
                        decoration: const InputDecoration(prefixIcon: Icon(Icons.search)),
                        child: Text(context.t('home.search'), style: const TextStyle(color: Colors.black45)),
                      ),
                    ),
                  ]),
                ),
              ),
              SliverToBoxAdapter(child: SectionTitle(context.t('home.categories'))),
              SliverToBoxAdapter(
                child: SizedBox(
                  height: 96,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    children: [
                      for (final c in app.productCategories)
                        _CategoryBubble(
                          category: c,
                          onTap: () => context.push(SearchScreen(initialCategory: c)),
                        ),
                    ],
                  ),
                ),
              ),
              SliverToBoxAdapter(
                child: SectionTitle(context.t('home.services'),
                    action: context.t('home.seeAll'), onAction: widget.onOpenServices),
              ),
              SliverToBoxAdapter(
                child: SizedBox(
                  height: 96,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    children: [
                      for (final c in app.serviceCategories)
                        _CategoryBubble(
                          category: c,
                          tint: accent,
                          onTap: () => context.push(ProvidersListScreen(category: c)),
                        ),
                    ],
                  ),
                ),
              ),
              SliverToBoxAdapter(child: SectionTitle(context.t('home.recent'))),
              if (_recent.error != null && _recent.items.isEmpty)
                SliverToBoxAdapter(child: ErrorRetry(app.errorText(_recent.error!), _reload))
              else if (_recent.items.isEmpty && !_recent.loading)
                SliverToBoxAdapter(child: EmptyState(context.t('common.empty')))
              else
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(12, 0, 12, 24),
                  sliver: SliverGrid(
                    gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                      maxCrossAxisExtent: 220,
                      mainAxisSpacing: 10,
                      crossAxisSpacing: 10,
                      childAspectRatio: 0.66,
                    ),
                    delegate: SliverChildBuilderDelegate(
                      (_, i) => ListingCard(
                        _recent.items[i],
                        onTap: () => context.push(ListingDetailScreen(id: _recent.items[i].id)),
                      ),
                      childCount: _recent.items.length,
                    ),
                  ),
                ),
              if (_recent.loading)
                const SliverToBoxAdapter(
                    child: Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator()))),
            ],
          ),
        ),
      ),
    );
  }
}

class _CategoryBubble extends StatelessWidget {
  const _CategoryBubble({required this.category, required this.onTap, this.tint = brand});
  final Category category;
  final VoidCallback onTap;
  final Color tint;

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: SizedBox(
          width: 84,
          child: Column(children: [
            CircleAvatar(
              radius: 28,
              backgroundColor: tint.withValues(alpha: 0.14),
              child: Icon(iconFor(category.icon), color: tint),
            ),
            const SizedBox(height: 6),
            Text(category.name(context.lang),
                maxLines: 2, textAlign: TextAlign.center, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12)),
          ]),
        ),
      );
}

/// Recherche de produits : texte, catégorie, commune, tri.
class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key, this.initialCategory});
  final Category? initialCategory;

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final _q = TextEditingController();
  Timer? _debounce;
  late int? _categoryId = widget.initialCategory?.id;
  int? _communeId;
  String _sort = 'recent';

  late final Paged<Listing> _results = Paged((cursor) async {
    final res = await context.app.api.get('/v1/listings', query: {
      'q': _q.text.trim(),
      'categoryId': _categoryId,
      'communeId': _communeId,
      'sort': _sort,
      'cursor': cursor,
    });
    return PageResult.fromJson(res, Listing.fromJson);
  });

  @override
  void initState() {
    super.initState();
    _search();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _q.dispose();
    super.dispose();
  }

  Future<void> _search() async {
    setState(() {});
    await _results.reset();
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    return Scaffold(
      appBar: AppBar(
        title: TextField(
          key: const Key('search.field'),
          controller: _q,
          autofocus: widget.initialCategory == null,
          decoration: InputDecoration(hintText: context.t('home.search'), border: InputBorder.none, filled: false),
          onChanged: (_) {
            _debounce?.cancel();
            _debounce = Timer(const Duration(milliseconds: 400), _search);
          },
        ),
      ),
      body: Column(children: [
        SizedBox(
          height: 56,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            children: [
              DropdownButton<int?>(
                value: _categoryId,
                hint: Text(context.t('home.categories')),
                items: [
                  DropdownMenuItem(value: null, child: Text(context.t('home.categories'))),
                  for (final c in app.productCategories) DropdownMenuItem(value: c.id, child: Text(c.name(app.lang))),
                ],
                onChanged: (v) {
                  _categoryId = v;
                  _search();
                },
              ),
              const SizedBox(width: 12),
              DropdownButton<int?>(
                value: _communeId,
                hint: Text(context.t('services.allCommunes')),
                items: [
                  DropdownMenuItem(value: null, child: Text(context.t('services.allCommunes'))),
                  for (final c in app.communes) DropdownMenuItem(value: c.id, child: Text(c.name(app.lang))),
                ],
                onChanged: (v) {
                  _communeId = v;
                  _search();
                },
              ),
              const SizedBox(width: 12),
              DropdownButton<String>(
                value: _sort,
                items: const [
                  DropdownMenuItem(value: 'recent', child: Text('⏱')),
                  DropdownMenuItem(value: 'price_asc', child: Text('DA ↑')),
                  DropdownMenuItem(value: 'price_desc', child: Text('DA ↓')),
                ],
                onChanged: (v) {
                  _sort = v ?? 'recent';
                  _search();
                },
              ),
            ],
          ),
        ),
        Expanded(
          child: _results.error != null && _results.items.isEmpty
              ? ErrorRetry(app.errorText(_results.error!), _search)
              : _results.items.isEmpty && !_results.loading
                  ? EmptyState(context.t('common.empty'), icon: Icons.search_off)
                  : NotificationListener<ScrollNotification>(
                      onNotification: (n) {
                        if (n.metrics.extentAfter < 400 && !_results.loading && !_results.done) {
                          _results.more().then((_) => mounted ? setState(() {}) : null);
                        }
                        return false;
                      },
                      child: GridView.builder(
                        padding: const EdgeInsets.all(12),
                        gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                          maxCrossAxisExtent: 220,
                          mainAxisSpacing: 10,
                          crossAxisSpacing: 10,
                          childAspectRatio: 0.66,
                        ),
                        itemCount: _results.items.length,
                        itemBuilder: (_, i) => ListingCard(
                          _results.items[i],
                          onTap: () => context.push(ListingDetailScreen(id: _results.items[i].id)),
                        ),
                      ),
                    ),
        ),
      ]),
    );
  }
}
