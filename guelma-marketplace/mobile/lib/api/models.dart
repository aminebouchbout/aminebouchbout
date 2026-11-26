// Modèles de données reçus de l'API.

String _s(dynamic v) => v?.toString() ?? '';
int? _i(dynamic v) => v is int ? v : (v is num ? v.toInt() : null);
List<String> _strings(dynamic v) => (v as List? ?? const []).map((e) => e.toString()).toList();

class Named {
  const Named(this.nameFr, this.nameAr);
  final String nameFr;
  final String nameAr;
  String name(String lang) => lang == 'ar' && nameAr.isNotEmpty ? nameAr : nameFr;
}

class Commune extends Named {
  const Commune(this.id, String fr, String ar) : super(fr, ar);
  final int id;

  static Commune? fromJson(dynamic j) =>
      j is Map ? Commune(_i(j['id']) ?? 0, _s(j['nameFr']), _s(j['nameAr'])) : null;
}

class Category extends Named {
  const Category({
    required this.id,
    required this.kind,
    required this.slug,
    required String nameFr,
    required String nameAr,
    this.icon,
    this.requiresIdentity = false,
  }) : super(nameFr, nameAr);

  final int id;
  final String kind; // PRODUCT | SERVICE
  final String slug;
  final String? icon;
  final bool requiresIdentity;

  static Category? fromJson(dynamic j) => j is Map
      ? Category(
          id: _i(j['id']) ?? 0,
          kind: _s(j['kind']),
          slug: _s(j['slug']),
          nameFr: _s(j['nameFr']),
          nameAr: _s(j['nameAr']),
          icon: j['icon'] as String?,
          requiresIdentity: j['requiresIdentity'] == true,
        )
      : null;
}

class Rating {
  const Rating(this.average, this.count);
  final double? average;
  final int count;

  static Rating? fromJson(dynamic j) =>
      j is Map ? Rating((j['average'] as num?)?.toDouble(), _i(j['count']) ?? 0) : null;
}

class Me {
  Me({
    required this.id,
    required this.phone,
    required this.firstName,
    required this.lastName,
    required this.username,
    this.whatsapp,
    this.communeId,
  });

  final String id;
  final String phone;
  final String firstName;
  final String lastName;
  final String username;
  final String? whatsapp;
  final int? communeId;

  factory Me.fromJson(Map<String, dynamic> j) => Me(
        id: _s(j['id']),
        phone: _s(j['phone']),
        firstName: _s(j['firstName']),
        lastName: _s(j['lastName']),
        username: _s(j['username']),
        whatsapp: j['whatsapp'] as String?,
        communeId: _i(j['communeId']),
      );
}

class ShopRef {
  const ShopRef(this.id, this.name, this.logoUrl);
  final String id;
  final String name;
  final String? logoUrl;
}

class Listing {
  Listing({
    required this.id,
    required this.title,
    required this.description,
    required this.priceMode,
    required this.condition,
    required this.status,
    required this.images,
    this.price,
    this.urgent = false,
    this.isNew = false,
    this.views = 0,
    this.commune,
    this.category,
    this.shop,
    this.expired = false,
  });

  final String id;
  final String title;
  final String description;
  final int? price;
  final String priceMode;
  final String condition;
  final String status;
  final bool urgent;
  final bool isNew;
  final int views;
  final List<String> images;
  final Commune? commune;
  final Category? category;
  final ShopRef? shop;
  final bool expired;

  factory Listing.fromJson(Map<String, dynamic> j) {
    final shop = j['shop'];
    return Listing(
      id: _s(j['id']),
      title: _s(j['title']),
      description: _s(j['description']),
      price: _i(j['price']),
      priceMode: _s(j['priceMode']),
      condition: _s(j['condition']),
      status: _s(j['status']),
      urgent: j['urgent'] == true,
      isNew: j['isNew'] == true,
      views: _i(j['views']) ?? 0,
      images: _strings(j['images']),
      commune: Commune.fromJson(j['commune']),
      category: Category.fromJson(j['category']),
      shop: shop is Map ? ShopRef(_s(shop['id']), _s(shop['name']), shop['logoUrl'] as String?) : null,
      expired: j['expired'] == true,
    );
  }
}

class Shop {
  Shop({
    required this.id,
    required this.name,
    this.description,
    this.logoUrl,
    this.commune,
    this.category,
    this.rating,
    this.followers = 0,
    this.phone,
    this.whatsapp,
    this.address,
  });

  final String id;
  final String name;
  final String? description;
  final String? logoUrl;
  final Commune? commune;
  final Category? category;
  final Rating? rating;
  final int followers;
  // Présents uniquement pour le propriétaire.
  final String? phone;
  final String? whatsapp;
  final String? address;

  factory Shop.fromJson(Map<String, dynamic> j) => Shop(
        id: _s(j['id']),
        name: _s(j['name']),
        description: j['description'] as String?,
        logoUrl: j['logoUrl'] as String?,
        commune: Commune.fromJson(j['commune']),
        category: Category.fromJson(j['category']),
        rating: Rating.fromJson(j['rating']),
        followers: _i(j['followers']) ?? 0,
        phone: j['phone'] as String?,
        whatsapp: j['whatsapp'] as String?,
        address: j['address'] as String?,
      );
}

class ProviderProfile {
  ProviderProfile({
    required this.id,
    required this.firstName,
    required this.lastName,
    required this.description,
    required this.priceMode,
    required this.availability,
    this.businessName,
    this.category,
    this.commune,
    this.servedCommunes = const [],
    this.price,
    this.yearsExperience,
    this.verified = false,
    this.images = const [],
    this.rating,
    this.verificationStatus,
    this.rejectReason,
    this.phone,
    this.whatsapp,
    this.address,
  });

  final String id;
  final String firstName;
  final String lastName;
  final String? businessName;
  final String description;
  final Category? category;
  final Commune? commune;
  final List<Commune> servedCommunes;
  final String priceMode;
  final int? price;
  final String availability;
  final int? yearsExperience;
  final bool verified;
  final List<String> images;
  final Rating? rating;
  // Présents uniquement pour le prestataire lui-même.
  final String? verificationStatus;
  final String? rejectReason;
  final String? phone;
  final String? whatsapp;
  final String? address;

  String get fullName => '$firstName $lastName';

  factory ProviderProfile.fromJson(Map<String, dynamic> j) => ProviderProfile(
        id: _s(j['id']),
        firstName: _s(j['firstName']),
        lastName: _s(j['lastName']),
        businessName: j['businessName'] as String?,
        description: _s(j['description']),
        category: Category.fromJson(j['category']),
        commune: Commune.fromJson(j['commune']),
        servedCommunes:
            (j['servedCommunes'] as List? ?? const []).map(Commune.fromJson).whereType<Commune>().toList(),
        priceMode: _s(j['priceMode']),
        price: _i(j['price']),
        availability: _s(j['availability']),
        yearsExperience: _i(j['yearsExperience']),
        verified: j['verified'] == true,
        images: _strings(j['images']),
        rating: Rating.fromJson(j['rating']),
        verificationStatus: j['verificationStatus'] as String?,
        rejectReason: j['rejectReason'] as String?,
        phone: j['phone'] as String?,
        whatsapp: j['whatsapp'] as String?,
        address: j['address'] as String?,
      );
}

class Review {
  Review(this.id, this.rating, this.comment, this.author);
  final String id;
  final int rating;
  final String? comment;
  final String author;

  factory Review.fromJson(Map<String, dynamic> j) => Review(
        _s(j['id']),
        _i(j['rating']) ?? 0,
        j['comment'] as String?,
        _s((j['author'] as Map?)?['firstName']),
      );
}

/// Coordonnées révélées après « Contacter ».
class ContactInfo {
  ContactInfo(this.phone, this.whatsapp, this.whatsappUrl, this.callUrl, this.address);
  final String phone;
  final String whatsapp;
  final String whatsappUrl;
  final String callUrl;
  final String? address;

  factory ContactInfo.fromJson(Map<String, dynamic> j) => ContactInfo(
      _s(j['phone']), _s(j['whatsapp']), _s(j['whatsappUrl']), _s(j['callUrl']), j['address'] as String?);
}

class PageResult<T> {
  PageResult(this.items, this.nextCursor);
  final List<T> items;
  final String? nextCursor;

  static PageResult<T> fromJson<T>(dynamic j, T Function(Map<String, dynamic>) map) {
    final m = j as Map<String, dynamic>;
    return PageResult(
      (m['items'] as List).map((e) => map(e as Map<String, dynamic>)).toList(),
      m['nextCursor'] as String?,
    );
  }
}
