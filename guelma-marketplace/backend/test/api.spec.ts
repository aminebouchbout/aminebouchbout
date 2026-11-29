import { generateTotpSecret, hashPassword, totp } from '../src/common/crypto';
import {
  TEST_PASSWORD,
  auth,
  category,
  commune,
  pngBuffer,
  setup,
  signup,
  teardown,
  TestContext,
  TestUser,
  uploadImage,
} from './helpers';

let ctx: TestContext;

beforeAll(async () => {
  ctx = await setup();
});

afterAll(async () => {
  await teardown(ctx);
});

describe('Inscription et connexion par mot de passe', () => {
  it('inscrit avec prénom, nom, téléphone et adresse, puis reconnecte', async () => {
    const user = await signup(ctx, 'Amina');
    const me = await ctx.http.get('/v1/me').set(auth(user)).expect(200);
    expect(me.body).toMatchObject({ firstName: 'Amina', lastName: 'Benali', address: 'Cité Ben Badis, Guelma' });
    expect(me.body.phone).toMatch(/^\+213/);
    expect(me.body.passwordHash).toBeUndefined();

    const login = await ctx.http.post('/v1/auth/login').send({ phone: user.phone, password: TEST_PASSWORD }).expect(200);
    expect(login.body.accessToken).toBeDefined();
    expect(login.body.user.firstName).toBe('Amina');
  });

  it('stocke le mot de passe haché, jamais en clair', async () => {
    const user = await signup(ctx, 'Hachage');
    const row = await ctx.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.passwordHash).toMatch(/^scrypt\$/);
    expect(row.passwordHash).not.toContain(TEST_PASSWORD);
  });

  it("refuse un numéro déjà inscrit", async () => {
    const user = await signup(ctx, 'Double');
    const res = await ctx.http
      .post('/v1/auth/register')
      .send({ firstName: 'Autre', lastName: 'Personne', phone: user.phone, address: 'Guelma', password: TEST_PASSWORD })
      .expect(409);
    expect(res.body.code).toBe('PHONE_TAKEN');
  });

  it('refuse un numéro non algérien, une adresse vide et un mot de passe trop simple', async () => {
    const base = { firstName: 'Test', lastName: 'Test', address: 'Guelma', password: TEST_PASSWORD };
    expect((await ctx.http.post('/v1/auth/register').send({ ...base, phone: '0312345678' }).expect(400)).body.code).toBe('INVALID_PHONE');
    await ctx.http.post('/v1/auth/register').send({ ...base, phone: '0551112200', address: '' }).expect(400);
    await ctx.http.post('/v1/auth/register').send({ ...base, phone: '0551112200', password: 'court' }).expect(400);
    const weak = await ctx.http.post('/v1/auth/register').send({ ...base, phone: '0551112200', password: '12345678' }).expect(400);
    expect(weak.body.code).toBe('WEAK_PASSWORD');
    const asPhone = await ctx.http.post('/v1/auth/register').send({ ...base, phone: '0551112200', password: '0551112200' }).expect(400);
    expect(asPhone.body.code).toBe('WEAK_PASSWORD');
  });

  it('donne le même message pour un numéro inconnu et un mauvais mot de passe', async () => {
    const user = await signup(ctx, 'Message');
    const wrong = await ctx.http.post('/v1/auth/login').send({ phone: user.phone, password: 'mauvais-mot-de-passe' }).expect(401);
    const unknown = await ctx.http.post('/v1/auth/login').send({ phone: '0699999999', password: 'mauvais-mot-de-passe' }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('bloque le compte 15 minutes après 5 mots de passe faux', async () => {
    const user = await signup(ctx, 'Bloque');
    for (let i = 0; i < 5; i++) {
      await ctx.http.post('/v1/auth/login').send({ phone: user.phone, password: 'mauvais-mot-de-passe' }).expect(401);
    }
    // Même le bon mot de passe est refusé pendant le blocage.
    const res = await ctx.http.post('/v1/auth/login').send({ phone: user.phone, password: TEST_PASSWORD }).expect(429);
    expect(res.body.code).toBe('ACCOUNT_LOCKED');
  });

  it('change le mot de passe et déconnecte les autres appareils', async () => {
    const user = await signup(ctx, 'Change');
    await ctx.http
      .post('/v1/auth/password')
      .set(auth(user))
      .send({ currentPassword: 'faux-mot-de-passe', newPassword: 'nouveau-mot-de-passe-1' })
      .expect(400);
    await ctx.http
      .post('/v1/auth/password')
      .set(auth(user))
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'nouveau-mot-de-passe-1' })
      .expect(200);
    await ctx.http.post('/v1/auth/refresh').send({ refreshToken: user.refreshToken }).expect(401);
    await ctx.http.post('/v1/auth/login').send({ phone: user.phone, password: TEST_PASSWORD }).expect(401);
    await ctx.http.post('/v1/auth/login').send({ phone: user.phone, password: 'nouveau-mot-de-passe-1' }).expect(200);
  });

  it('fait tourner le refresh token et détecte sa réutilisation', async () => {
    const user = await signup(ctx, 'Rotation');
    const first = await ctx.http.post('/v1/auth/refresh').send({ refreshToken: user.refreshToken }).expect(200);
    expect(first.body.refreshToken).not.toBe(user.refreshToken);
    // L'ancien jeton revient : toutes les sessions sont coupées, y compris la nouvelle.
    await ctx.http.post('/v1/auth/refresh').send({ refreshToken: user.refreshToken }).expect(401);
    await ctx.http.post('/v1/auth/refresh').send({ refreshToken: first.body.refreshToken }).expect(401);
  });

  it('exige une connexion pour les routes privées', async () => {
    const res = await ctx.http.get('/v1/me').expect(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
    await ctx.http.get('/v1/me').set('Authorization', 'Bearer faux.jeton.ici').expect(401);
  });

  it('rejette les champs inconnus envoyés au serveur', async () => {
    const res = await ctx.http
      .post('/v1/auth/login')
      .send({ phone: '0551112233', password: 'x', role: 'admin' })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION');
  });
});

describe('Mode visiteur', () => {
  it('donne accès aux catégories, communes et annonces sans compte', async () => {
    const cats = await ctx.http.get('/v1/categories?kind=SERVICE').expect(200);
    expect(cats.body.map((c: { slug: string }) => c.slug)).toContain('plomberie');
    const communes = await ctx.http.get('/v1/communes').expect(200);
    expect(communes.body).toHaveLength(34);
    await ctx.http.get('/v1/listings').expect(200);
    await ctx.http.get('/v1/providers').expect(200);
  });
});

describe('Boutiques et annonces', () => {
  let seller: TestUser;
  let buyer: TestUser;
  let shopId: string;
  let listingId: string;

  beforeAll(async () => {
    seller = await signup(ctx, 'VendeurMiel');
    buyer = await signup(ctx, 'Acheteur');
  });

  it('crée une boutique (nom, téléphone, catégorie, adresse facultative)', async () => {
    const res = await ctx.http
      .post('/v1/shops')
      .set(auth(seller))
      .send({
        name: 'Miel de Guelma',
        phone: '0551234567',
        categoryId: await category(ctx, 'agriculture-miel'),
        communeId: await commune(ctx, 'Héliopolis'),
        address: 'Rue des Oliviers',
      })
      .expect(201);
    shopId = res.body.id;
    expect(res.body.phone).toBe('+213551234567');
  });

  it('refuse une catégorie de service pour une boutique', async () => {
    const res = await ctx.http
      .post('/v1/shops')
      .set(auth(seller))
      .send({ name: 'Mauvais', phone: '0551234567', categoryId: await category(ctx, 'plomberie') })
      .expect(400);
    expect(res.body.code).toBe('INVALID_CATEGORY');
  });

  it("publie une annonce avec photo compressée et sans métadonnées", async () => {
    const url = await uploadImage(ctx, seller);
    expect(url).toMatch(/^http:\/\/localhost\/media\/[0-9a-f-]{36}\.webp$/);
    const res = await ctx.http
      .post('/v1/listings')
      .set(auth(seller))
      .send({
        shopId,
        categoryId: await category(ctx, 'agriculture-miel'),
        title: 'Miel de montagne 1 kg',
        description: 'Miel naturel récolté à Héliopolis, pot de 1 kg.',
        price: 4500,
        condition: 'HOMEMADE',
        communeId: await commune(ctx, 'Héliopolis'),
        images: [url],
      })
      .expect(201);
    listingId = res.body.id;
    expect(res.body.status).toBe('AVAILABLE');
    expect(res.body.isNew).toBe(true);
  });

  it("refuse une image qui ne vient pas de notre stockage", async () => {
    const res = await ctx.http
      .post('/v1/listings')
      .set(auth(seller))
      .send({
        shopId,
        categoryId: await category(ctx, 'agriculture-miel'),
        title: 'Miel',
        description: 'Une description assez longue.',
        price: 100,
        communeId: await commune(ctx, 'Guelma'),
        images: ['https://site-externe.example/photo.jpg'],
      })
      .expect(400);
    expect(res.body.code).toBe('INVALID_IMAGE_URL');
  });

  it("refuse un fichier qui n'est pas une image", async () => {
    const res = await ctx.http
      .post('/v1/uploads/images')
      .set(auth(seller))
      .attach('file', Buffer.from('<script>alert(1)</script>'), 'photo.png')
      .expect(415);
    expect(res.body.code).toBe('INVALID_IMAGE');
  });

  it("n'affiche jamais le téléphone ni l'adresse dans les listes publiques", async () => {
    const list = await ctx.http.get('/v1/listings?q=miel').expect(200);
    expect(list.body.items).toHaveLength(1);
    const text = JSON.stringify(list.body);
    expect(text).not.toContain('551234567');
    expect(text).not.toContain('Oliviers');
    const shop = await ctx.http.get(`/v1/shops/${shopId}`).expect(200);
    expect(JSON.stringify(shop.body)).not.toContain('551234567');
    expect(shop.body.hasAddress).toBe(true);
  });

  it('filtre par catégorie, commune et prix', async () => {
    const miel = await category(ctx, 'agriculture-miel');
    const ok = await ctx.http.get(`/v1/listings?categoryId=${miel}&maxPrice=5000`).expect(200);
    expect(ok.body.items).toHaveLength(1);
    const none = await ctx.http.get(`/v1/listings?communeId=${await commune(ctx, 'Bouchegouf')}`).expect(200);
    expect(none.body.items).toHaveLength(0);
  });

  it("interdit à un autre utilisateur de modifier ou supprimer l'annonce", async () => {
    const res = await ctx.http
      .patch(`/v1/listings/${listingId}`)
      .set(auth(buyer))
      .send({ price: 1 })
      .expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
    await ctx.http.delete(`/v1/listings/${listingId}`).set(auth(buyer)).expect(403);
    await ctx.http.patch(`/v1/shops/${shopId}`).set(auth(buyer)).send({ name: 'Piraté' }).expect(403);
    await ctx.http
      .post('/v1/listings')
      .set(auth(buyer))
      .send({
        shopId,
        categoryId: await category(ctx, 'agriculture-miel'),
        title: 'Intrus',
        description: 'Annonce dans la boutique de quelqu’un d’autre.',
        price: 1,
        communeId: await commune(ctx, 'Guelma'),
        images: [await uploadImage(ctx, buyer)],
      })
      .expect(403);
  });

  it('change le statut : réservé puis vendu (retiré de la recherche)', async () => {
    await ctx.http.patch(`/v1/listings/${listingId}/status`).set(auth(seller)).send({ status: 'RESERVED' }).expect(200);
    const reserved = await ctx.http.get('/v1/listings?q=miel').expect(200);
    expect(reserved.body.items[0].status).toBe('RESERVED');
    await ctx.http.patch(`/v1/listings/${listingId}/status`).set(auth(seller)).send({ status: 'SOLD' }).expect(200);
    const sold = await ctx.http.get('/v1/listings?q=miel').expect(200);
    expect(sold.body.items).toHaveLength(0);
    await ctx.http.patch(`/v1/listings/${listingId}/status`).set(auth(seller)).send({ status: 'AVAILABLE' }).expect(200);
  });

  it("masque une annonce expirée, puis la remet en ligne avec Renouveler", async () => {
    await ctx.prisma.listing.update({ where: { id: listingId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await ctx.http.get(`/v1/listings/${listingId}`).expect(404);
    const mine = await ctx.http.get('/v1/listings/mine').set(auth(seller)).expect(200);
    expect(mine.body.items[0].expired).toBe(true);
    await ctx.http.post(`/v1/listings/${listingId}/renew`).set(auth(seller)).expect(200);
    await ctx.http.get(`/v1/listings/${listingId}`).expect(200);
  });

  it('révèle le numéro au contact, avec message WhatsApp prérempli', async () => {
    await ctx.http.post(`/v1/contact/listings/${listingId}`).send({ channel: 'WHATSAPP' }).expect(401);
    const res = await ctx.http
      .post(`/v1/contact/listings/${listingId}`)
      .set(auth(buyer))
      .send({ channel: 'WHATSAPP' })
      .expect(200);
    expect(res.body.phone).toBe('+213551234567');
    expect(res.body.whatsappUrl).toContain('https://wa.me/213551234567?text=');
    expect(decodeURIComponent(res.body.whatsappUrl)).toContain('Miel de montagne');
  });

  it("n'autorise l'avis qu'après un contact, une seule fois", async () => {
    const stranger = await signup(ctx, 'Inconnu');
    const noContact = await ctx.http
      .post('/v1/reviews')
      .set(auth(stranger))
      .send({ shopId, rating: 1 })
      .expect(403);
    expect(noContact.body.code).toBe('CONTACT_REQUIRED');
    await ctx.http.post('/v1/reviews').set(auth(buyer)).send({ shopId, rating: 5, comment: 'Excellent miel' }).expect(201);
    const again = await ctx.http.post('/v1/reviews').set(auth(buyer)).send({ shopId, rating: 4 }).expect(409);
    expect(again.body.code).toBe('REVIEW_EXISTS');
    const own = await ctx.http.post('/v1/reviews').set(auth(seller)).send({ shopId, rating: 5 }).expect(403);
    expect(own.body.code).toBe('OWN_REVIEW');
    const shop = await ctx.http.get(`/v1/shops/${shopId}`).expect(200);
    expect(shop.body.rating).toEqual({ average: 5, count: 1 });
  });

  it('applique la limite quotidienne de contacts (anti-robots)', async () => {
    const bot = await signup(ctx, 'Robot');
    for (let i = 0; i < 5; i++) {
      await ctx.http.post(`/v1/contact/shops/${shopId}`).set(auth(bot)).send({ channel: 'CALL' }).expect(200);
    }
    const res = await ctx.http.post(`/v1/contact/shops/${shopId}`).set(auth(bot)).send({ channel: 'CALL' }).expect(429);
    expect(res.body.code).toBe('CONTACT_LIMIT');
  });

  it('bloque un vendeur : ses annonces disparaissent et le contact est refusé', async () => {
    await ctx.http.post('/v1/blocks').set(auth(buyer)).send({ kind: 'shop', id: shopId }).expect(200);
    const list = await ctx.http.get('/v1/listings?q=miel').set(auth(buyer)).expect(200);
    expect(list.body.items).toHaveLength(0);
    await ctx.http.post(`/v1/contact/shops/${shopId}`).set(auth(buyer)).send({ channel: 'CALL' }).expect(403);
    await ctx.http.delete(`/v1/blocks/${seller.id}`).set(auth(buyer)).expect(200);
  });

  it('gère les favoris et les abonnements', async () => {
    await ctx.http.put(`/v1/favorites/${listingId}`).set(auth(buyer)).expect(200);
    const favs = await ctx.http.get('/v1/favorites').set(auth(buyer)).expect(200);
    expect(favs.body.items).toHaveLength(1);
    await ctx.http.put(`/v1/follows/${shopId}`).set(auth(buyer)).expect(200);
    const shop = await ctx.http.get(`/v1/shops/${shopId}`).expect(200);
    expect(shop.body.followers).toBe(1);
  });

  it('enregistre un signalement', async () => {
    const res = await ctx.http
      .post('/v1/reports')
      .set(auth(buyer))
      .send({ targetType: 'LISTING', targetId: listingId, reason: 'Prix trompeur' })
      .expect(201);
    expect(res.body.status).toBe('OPEN');
  });
});

describe('Services : artisans et transport', () => {
  let plumber: TestUser;
  let driver: TestUser;
  let client: TestUser;
  let plumberId: string;
  let driverId: string;

  beforeAll(async () => {
    plumber = await signup(ctx, 'PlombierKarim');
    driver = await signup(ctx, 'ChauffeurAli');
    client = await signup(ctx, 'Cliente');
  });

  it("inscrit un plombier, visible tout de suite dans la liste des plombiers", async () => {
    const res = await ctx.http
      .post('/v1/providers')
      .set(auth(plumber))
      .send({
        categoryId: await category(ctx, 'plomberie'),
        phone: '0661234567',
        address: 'Cité 500 logements, Guelma',
        communeId: await commune(ctx, 'Guelma'),
        servedCommuneIds: [await commune(ctx, 'Héliopolis'), await commune(ctx, 'Belkheir')],
        description: 'Plombier, 10 ans d’expérience, dépannage rapide.',
        priceMode: 'QUOTE',
        yearsExperience: 10,
      })
      .expect(201);
    plumberId = res.body.id;
    const list = await ctx.http.get(`/v1/providers?categoryId=${await category(ctx, 'plomberie')}`).expect(200);
    expect(list.body.items.map((p: { id: string }) => p.id)).toContain(plumberId);
    expect(JSON.stringify(list.body)).not.toContain('661234567');
    expect(JSON.stringify(list.body)).not.toContain('500 logements');
  });

  it('filtre les prestataires par commune desservie et disponibilité', async () => {
    const helio = await ctx.http.get(`/v1/providers?communeId=${await commune(ctx, 'Héliopolis')}`).expect(200);
    expect(helio.body.items).toHaveLength(1);
    const roknia = await ctx.http.get(`/v1/providers?communeId=${await commune(ctx, 'Roknia')}`).expect(200);
    expect(roknia.body.items).toHaveLength(0);
    await ctx.http.patch('/v1/providers/me/availability').set(auth(plumber)).send({ availability: 'BUSY' }).expect(200);
    const available = await ctx.http.get('/v1/providers?availability=AVAILABLE').expect(200);
    expect(available.body.items).toHaveLength(0);
  });

  it('révèle nom, téléphone et adresse du prestataire au client connecté', async () => {
    const res = await ctx.http
      .post(`/v1/contact/providers/${plumberId}`)
      .set(auth(client))
      .send({ channel: 'CALL' })
      .expect(200);
    expect(res.body).toMatchObject({ phone: '+213661234567', address: 'Cité 500 logements, Guelma', callUrl: 'tel:+213661234567' });
  });

  it('inscrit un chauffeur de camion, visible tout de suite sans carte', async () => {
    const res = await ctx.http
      .post('/v1/providers')
      .set(auth(driver))
      .send({
        categoryId: await category(ctx, 'transport-marchandises'),
        phone: '0771234567',
        communeId: await commune(ctx, 'Oued Zenati'),
        servedCommuneIds: [await commune(ctx, 'Guelma')],
        description: 'Camion 3,5 tonnes, transport de marchandises dans la wilaya.',
        attributes: { vehicle: 'camion', capacityT: 3.5 },
      })
      .expect(201);
    driverId = res.body.id;
    const visible = await ctx.http.get(`/v1/providers/${driverId}`).expect(200);
    expect(visible.body.attributes).toEqual({ vehicle: 'camion', capacityT: 3.5 });
    await ctx.http.post(`/v1/contact/providers/${driverId}`).set(auth(client)).send({ channel: 'CALL' }).expect(200);
  });

  describe('Panneau admin', () => {
    let adminToken: string;
    let moderatorToken: string;
    const secret = generateTotpSecret();
    const modSecret = generateTotpSecret();

    beforeAll(async () => {
      await ctx.prisma.adminUser.create({
        data: { email: 'admin@guelma.test', passwordHash: hashPassword('mot-de-passe-admin-solide'), totpSecret: secret, role: 'SUPER_ADMIN' },
      });
      await ctx.prisma.adminUser.create({
        data: { email: 'modo@guelma.test', passwordHash: hashPassword('mot-de-passe-modo-solide'), totpSecret: modSecret, role: 'MODERATOR' },
      });
    });

    it('refuse la connexion sans le bon code 2FA', async () => {
      const bad = totp(secret) === '000000' ? '111111' : '000000';
      const res = await ctx.http
        .post('/v1/admin/auth/login')
        .send({ email: 'admin@guelma.test', password: 'mot-de-passe-admin-solide', totp: bad })
        .expect(401);
      expect(res.body.code).toBe('ADMIN_LOGIN_FAILED');
    });

    it('connecte le super-admin et le modérateur avec mot de passe + 2FA', async () => {
      const res = await ctx.http
        .post('/v1/admin/auth/login')
        .send({ email: 'admin@guelma.test', password: 'mot-de-passe-admin-solide', totp: totp(secret) })
        .expect(200);
      adminToken = res.body.token;
      const mod = await ctx.http
        .post('/v1/admin/auth/login')
        .send({ email: 'modo@guelma.test', password: 'mot-de-passe-modo-solide', totp: totp(modSecret) })
        .expect(200);
      moderatorToken = mod.body.token;
    });

    it("refuse un jeton d'utilisateur mobile sur l'admin, et inversement", async () => {
      await ctx.http.get('/v1/admin/stats').set(auth(client)).expect(401);
      await ctx.http.get('/v1/me').set('Authorization', `Bearer ${adminToken}`).expect(401);
    });

    it('masque un chauffeur, puis réinitialise le mot de passe oublié, avec journal', async () => {
      const admin = { Authorization: `Bearer ${adminToken}` };
      await ctx.http.patch(`/v1/admin/providers/${driverId}`).set(admin).send({ moderation: 'HIDDEN' }).expect(200);
      await ctx.http.get(`/v1/providers/${driverId}`).expect(404);
      await ctx.http.patch(`/v1/admin/providers/${driverId}`).set(admin).send({ moderation: 'VISIBLE' }).expect(200);

      await ctx.http.post(`/v1/admin/users/${driver.id}/password`).set(admin).send({ password: 'provisoire-2026' }).expect(200);
      await ctx.http.post('/v1/auth/refresh').send({ refreshToken: driver.refreshToken }).expect(401);
      await ctx.http.post('/v1/auth/login').send({ phone: driver.phone, password: 'provisoire-2026' }).expect(200);

      const actions = (await ctx.prisma.auditLog.findMany()).map((l) => l.action);
      expect(actions).toEqual(expect.arrayContaining(['provider.update', 'user.password_reset']));
    });

    it('modifie, masque, supprime puis restaure une annonce', async () => {
      const admin = { Authorization: `Bearer ${adminToken}` };
      const listing = await ctx.prisma.listing.findFirstOrThrow();
      await ctx.http.patch(`/v1/admin/listings/${listing.id}`).set(admin).send({ moderation: 'HIDDEN' }).expect(200);
      await ctx.http.get(`/v1/listings/${listing.id}`).expect(404);
      await ctx.http.patch(`/v1/admin/listings/${listing.id}`).set(admin).send({ moderation: 'VISIBLE', title: 'Miel modifié' }).expect(200);
      await ctx.http.delete(`/v1/admin/listings/${listing.id}`).set(admin).expect(200);
      const trash = await ctx.http.get('/v1/admin/listings?scope=deleted').set(admin).expect(200);
      expect(trash.body.items).toHaveLength(1);
      await ctx.http.post(`/v1/admin/listings/${listing.id}/restore`).set(admin).expect(200);
      const back = await ctx.http.get(`/v1/listings/${listing.id}`).expect(200);
      expect(back.body.title).toBe('Miel modifié');
    });

    it("bannit un utilisateur : ses sessions et son accès sont coupés immédiatement", async () => {
      const admin = { Authorization: `Bearer ${adminToken}` };
      await ctx.http.patch(`/v1/admin/users/${client.id}`).set(admin).send({ status: 'BANNED' }).expect(200);
      await ctx.http.get('/v1/me').set(auth(client)).expect(401);
      await ctx.http.post('/v1/auth/refresh').send({ refreshToken: client.refreshToken }).expect(401);
    });

    it('crée un compte et une boutique à la place d’un vendeur', async () => {
      const admin = { Authorization: `Bearer ${adminToken}` };
      const user = await ctx.http
        .post('/v1/admin/users')
        .set(admin)
        .send({ phone: '0559998877', firstName: 'Fatima', lastName: 'Zohra', address: 'Cité Ben Badis', password: 'provisoire-2026' })
        .expect(201);
      const shop = await ctx.http
        .post('/v1/admin/shops')
        .set(admin)
        .send({ ownerId: user.body.id, name: 'Galettes de Fatima', phone: '0559998877', categoryId: await category(ctx, 'cuisine-maison') })
        .expect(201);
      expect(shop.body.name).toBe('Galettes de Fatima');
    });

    it('réserve la suppression de catégorie et le journal au super-admin', async () => {
      const mod = { Authorization: `Bearer ${moderatorToken}` };
      await ctx.http.get('/v1/admin/audit-logs').set(mod).expect(403);
      await ctx.http.delete(`/v1/admin/categories/${await category(ctx, 'jardinage')}`).set(mod).expect(403);
      const admin = { Authorization: `Bearer ${adminToken}` };
      await ctx.http.delete(`/v1/admin/categories/${await category(ctx, 'jardinage')}`).set(admin).expect(200);
      const inUse = await ctx.http.delete(`/v1/admin/categories/${await category(ctx, 'plomberie')}`).set(admin).expect(409);
      expect(inUse.body.code).toBe('CATEGORY_IN_USE');
      const logs = await ctx.http.get('/v1/admin/audit-logs').set(admin).expect(200);
      expect(JSON.stringify(logs.body)).not.toContain('passwordHash');
    });

    it('purge définitivement ce qui est dans la corbeille depuis plus de 30 jours', async () => {
      const admin = { Authorization: `Bearer ${adminToken}` };
      const listing = await ctx.prisma.listing.findFirstOrThrow();
      await ctx.prisma.listing.update({ where: { id: listing.id }, data: { deletedAt: new Date(Date.now() - 31 * 86_400_000) } });
      const res = await ctx.http.post('/v1/admin/maintenance/purge').set(admin).expect(200);
      expect(res.body.listings).toBe(1);
      expect(await ctx.prisma.listing.findUnique({ where: { id: listing.id } })).toBeNull();
    });
  });
});

describe('Suppression de compte (exigée par Apple)', () => {
  it('anonymise le compte et libère le numéro pour une nouvelle inscription', async () => {
    const user = await signup(ctx, 'Supprime');
    await ctx.http.delete('/v1/me').set(auth(user)).expect(200);
    await ctx.http.get('/v1/me').set(auth(user)).expect(401);
    const row = await ctx.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.phone).toBe(`deleted:${user.id}`);
    expect(row.firstName).toBe('Compte');
    expect(row.address).toBe('');
    await ctx.http.post('/v1/auth/login').send({ phone: user.phone, password: TEST_PASSWORD }).expect(401);
    await ctx.http
      .post('/v1/auth/register')
      .send({ firstName: 'Nouveau', lastName: 'Compte', phone: user.phone, address: 'Guelma', password: TEST_PASSWORD })
      .expect(201);
  });
});
