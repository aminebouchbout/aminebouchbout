import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api/models.dart';
import '../screens/auth_screens.dart';
import '../state/app_state.dart';
import 'theme.dart';

extension AppContext on BuildContext {
  AppState get app => read<AppState>();
  String t(String key) => watch<AppState>().t(key);
  String tr(String key) => read<AppState>().t(key);
  String get lang => watch<AppState>().lang;

  void toast(String message) {
    ScaffoldMessenger.of(this)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  void toastError(Object e) => toast(read<AppState>().errorText(e));

  Future<T?> push<T>(Widget page) => Navigator.of(this).push<T>(MaterialPageRoute(builder: (_) => page));
}

/// « 4 500 DA », « Prix sur demande »…
String formatPrice(BuildContext context, int? price, String mode) {
  final app = context.read<AppState>();
  if (mode == 'QUOTE' || price == null) return app.t('listing.quote');
  final digits = price.toString();
  final buf = StringBuffer();
  for (var i = 0; i < digits.length; i++) {
    // Espace insécable (U+00A0) : en arabe, « 4 500 » reste un seul nombre et ne devient pas « 500 4 ».
    if (i > 0 && (digits.length - i) % 3 == 0) buf.write('\u00A0');
    buf.write(digits[i]);
  }
  final suffix = app.lang == 'ar' ? 'دج' : 'DA';
  return '$buf $suffix';
}

String servicePrice(BuildContext context, ProviderProfile p) {
  final app = context.read<AppState>();
  if (p.priceMode == 'QUOTE' || p.price == null) return app.t('price.QUOTE');
  return '${formatPrice(context, p.price, 'FIXED')} ${app.t('price.${p.priceMode}')}';
}

/// Le visiteur doit se connecter : propose la connexion. Renvoie vrai si connecté ensuite.
Future<bool> ensureLoggedIn(BuildContext context) async {
  final app = context.read<AppState>();
  if (app.loggedIn) return true;
  final go = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text(app.t('auth.required.title')),
      content: Text(app.t('auth.required.body')),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(app.t('common.cancel'))),
        FilledButton(
          style: FilledButton.styleFrom(minimumSize: const Size(120, 44)),
          onPressed: () => Navigator.pop(ctx, true),
          child: Text(app.t('welcome.login')),
        ),
      ],
    ),
  );
  if (go != true || !context.mounted) return false;
  await context.push(const PhoneScreen());
  return app.loggedIn;
}

Future<void> openUrl(BuildContext context, String url) async {
  final ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  if (!ok && context.mounted) context.toast(url);
}

class NetImage extends StatelessWidget {
  const NetImage(this.url, {super.key, this.fit = BoxFit.cover});
  final String? url;
  final BoxFit fit;

  @override
  Widget build(BuildContext context) {
    final placeholder = Container(
      color: const Color(0xFFE9ECE6),
      alignment: Alignment.center,
      child: const Icon(Icons.image_outlined, color: Colors.black26, size: 36),
    );
    if (url == null || url!.isEmpty) return placeholder;
    return Image.network(
      url!,
      fit: fit,
      errorBuilder: (_, _, _) => placeholder,
      loadingBuilder: (_, child, progress) => progress == null ? child : placeholder,
    );
  }
}

class Badge2 extends StatelessWidget {
  const Badge2(this.text, {super.key, this.color = brand});
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(20)),
        child: Text(text, style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w600)),
      );
}

class ListingCard extends StatelessWidget {
  const ListingCard(this.listing, {super.key, this.onTap});
  final Listing listing;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final l = listing;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            AspectRatio(
              aspectRatio: 1.1,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  NetImage(l.images.isEmpty ? null : l.images.first),
                  PositionedDirectional(
                    top: 8,
                    start: 8,
                    child: Wrap(spacing: 4, children: [
                      if (l.urgent) Badge2(context.t('listing.urgent'), color: Colors.red.shade600),
                      if (l.isNew) Badge2(context.t('listing.new')),
                      if (l.status == 'RESERVED') Badge2(context.t('listing.reserved'), color: accent),
                    ]),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(l.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
                  const SizedBox(height: 4),
                  Text(formatPrice(context, l.price, l.priceMode),
                      style: const TextStyle(color: brand, fontWeight: FontWeight.w700)),
                  if (l.commune != null)
                    Text(l.commune!.name(context.lang),
                        style: const TextStyle(color: Colors.black54, fontSize: 12), maxLines: 1),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class ProviderTile extends StatelessWidget {
  const ProviderTile(this.provider, {super.key, this.onTap});
  final ProviderProfile provider;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final p = provider;
    final available = p.availability == 'AVAILABLE';
    return Card(
      child: ListTile(
        onTap: onTap,
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        leading: CircleAvatar(
          radius: 26,
          backgroundColor: brand.withValues(alpha: 0.12),
          child: Icon(iconFor(p.category?.icon), color: brand),
        ),
        title: Row(children: [
          Flexible(child: Text(p.businessName ?? p.fullName, overflow: TextOverflow.ellipsis)),
          if (p.verified) const Padding(padding: EdgeInsetsDirectional.only(start: 4), child: Icon(Icons.verified, size: 18, color: brand)),
        ]),
        subtitle: Text(
          [
            p.commune?.name(context.lang) ?? '',
            servicePrice(context, p),
            if (p.rating?.average != null) '★ ${p.rating!.average} (${p.rating!.count})',
          ].where((s) => s.isNotEmpty).join(' · '),
        ),
        trailing: Badge2(
          context.t(available ? 'provider.available' : 'provider.busy'),
          color: available ? brand : Colors.grey,
        ),
      ),
    );
  }
}

class ErrorRetry extends StatelessWidget {
  const ErrorRetry(this.message, this.onRetry, {super.key});
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Icon(Icons.wifi_off, size: 40, color: Colors.black38),
            const SizedBox(height: 8),
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: 12),
            OutlinedButton(
              style: OutlinedButton.styleFrom(minimumSize: const Size(160, 44)),
              onPressed: onRetry,
              child: Text(context.t('common.retry')),
            ),
          ]),
        ),
      );
}

class EmptyState extends StatelessWidget {
  const EmptyState(this.message, {super.key, this.icon = Icons.inbox_outlined});
  final String message;
  final IconData icon;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Icon(icon, size: 48, color: Colors.black26),
            const SizedBox(height: 8),
            Text(message, textAlign: TextAlign.center, style: const TextStyle(color: Colors.black54)),
          ]),
        ),
      );
}

class Stars extends StatelessWidget {
  const Stars(this.rating, {super.key});
  final Rating? rating;

  @override
  Widget build(BuildContext context) {
    final r = rating;
    if (r == null || r.average == null) {
      return Text(context.t('reviews.none'), style: const TextStyle(color: Colors.black54));
    }
    return Row(mainAxisSize: MainAxisSize.min, children: [
      const Icon(Icons.star, color: accent, size: 18),
      const SizedBox(width: 4),
      Text('${r.average} (${r.count})', style: const TextStyle(fontWeight: FontWeight.w600)),
    ]);
  }
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.action, this.onAction});
  final String text;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 18, 8, 8),
        child: Row(children: [
          Expanded(child: Text(text, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700))),
          if (action != null) TextButton(onPressed: onAction, child: Text(action!)),
        ]),
      );
}

/// Bouton plein avec indicateur de chargement : empêche les doubles envois.
class BusyButton extends StatefulWidget {
  const BusyButton({super.key, required this.label, required this.onPressed, this.icon});
  final String label;
  final Future<void> Function()? onPressed;
  final IconData? icon;

  @override
  State<BusyButton> createState() => _BusyButtonState();
}

class _BusyButtonState extends State<BusyButton> {
  bool _busy = false;

  Future<void> _run() async {
    if (_busy || widget.onPressed == null) return;
    setState(() => _busy = true);
    try {
      await widget.onPressed!();
    } catch (e) {
      if (mounted) context.toastError(e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final child = _busy
        ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
        : Text(widget.label);
    if (widget.icon != null && !_busy) {
      return FilledButton.icon(onPressed: widget.onPressed == null ? null : _run, icon: Icon(widget.icon), label: child);
    }
    return FilledButton(onPressed: widget.onPressed == null ? null : _run, child: child);
  }
}
