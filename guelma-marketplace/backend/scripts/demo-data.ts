// Données de démonstration pour le développement : quelques vendeurs, produits et artisans.
// Usage (API démarrée) : npx ts-node --transpile-only scripts/demo-data.ts
// Ne jamais lancer contre la production.
import sharp from 'sharp';

const API = process.env.API_URL ?? 'http://localhost:3000';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function call(path: string, init: { method?: string; body?: unknown; token?: string; form?: FormData } = {}): Promise<any> {
  const res = await fetch(`${API}${path}`, {
    method: init.method ?? (init.body || init.form ? 'POST' : 'GET'),
    headers: {
      ...(init.form ? {} : { 'Content-Type': 'application/json' }),
      ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
    },
    body: init.form ?? (init.body ? JSON.stringify(init.body) : undefined),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${path} → ${res.status} ${JSON.stringify(data)}`);
  return data;
}

// Mot de passe commun des comptes de démonstration (développement uniquement).
const DEMO_PASSWORD = 'demo-guelma-2026';

async function user(phone: string, firstName: string, lastName: string, address: string) {
  try {
    const r = await call('/v1/auth/register', { body: { phone, firstName, lastName, address, password: DEMO_PASSWORD } });
    return r.accessToken as string;
  } catch {
    const r = await call('/v1/auth/login', { body: { phone, password: DEMO_PASSWORD } });
    return r.accessToken as string;
  }
}

async function photo(token: string, color: string) {
  const png = await sharp({ create: { width: 800, height: 700, channels: 3, background: color } }).png().toBuffer();
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'photo.png');
  return (await call('/v1/uploads/images', { form, token })).url as string;
}

async function main() {
  const cats: { id: number; slug: string }[] = await call('/v1/categories');
  const communes: { id: number; nameFr: string }[] = await call('/v1/communes');
  const cat = (slug: string) => cats.find((c) => c.slug === slug)!.id;
  const com = (name: string) => communes.find((c) => c.nameFr === name)!.id;

  const fatima = await user('0550100200', 'Fatima', 'Zohra', 'Cité Ben Badis, Guelma');
  const shop1 = await call('/v1/shops', {
    token: fatima,
    body: { name: 'Galettes de Fatima', phone: '0550100200', categoryId: cat('cuisine-maison'), communeId: com('Guelma') },
  });
  const said = await user('0660200300', 'Saïd', 'Bouzid', 'Route de Héliopolis');
  const shop2 = await call('/v1/shops', {
    token: said,
    body: {
      name: 'Miel du Djebel',
      phone: '0660200300',
      categoryId: cat('agriculture-miel'),
      communeId: com('Héliopolis'),
      address: 'Route de Héliopolis',
    },
  });

  const items = [
    [fatima, shop1.id, 'cuisine-maison', 'Galette maison (kesra) x5', 'Kesra traditionnelle cuite au feu de bois, préparée le matin.', 500, 'Guelma', '#d9a35b', 'HOMEMADE'],
    [fatima, shop1.id, 'cuisine-maison', 'Makrout aux dattes 1 kg', 'Makrout fait maison, idéal pour les fêtes.', 1800, 'Guelma', '#b8743a', 'HOMEMADE'],
    [said, shop2.id, 'agriculture-miel', 'Miel de montagne 1 kg', 'Miel naturel récolté dans les montagnes de Héliopolis.', 4500, 'Héliopolis', '#e0a12b', 'HOMEMADE'],
    [said, shop2.id, 'agriculture-miel', "Huile d'olive 5 L", "Huile d'olive vierge de la saison, pressée à froid.", 6000, 'Héliopolis', '#7c8a2d', 'NEW'],
  ] as const;
  for (const [token, shopId, slug, title, description, price, commune, color, condition] of items) {
    await call('/v1/listings', {
      token,
      body: {
        shopId,
        categoryId: cat(slug),
        title,
        description,
        price,
        condition,
        communeId: com(commune),
        images: [await photo(token, color)],
        urgent: title.startsWith('Galette'),
      },
    });
  }

  const karim = await user('0770300400', 'Karim', 'Mebarki', 'Cité 500 logements, Guelma');
  await call('/v1/providers', {
    token: karim,
    body: {
      categoryId: cat('plomberie'),
      phone: '0770300400',
      address: 'Cité 500 logements, Guelma',
      communeId: com('Guelma'),
      servedCommuneIds: [com('Héliopolis'), com('Belkheir'), com('Ben Djerrah')],
      description: 'Plombier, 12 ans d’expérience : fuites, chauffe-eau, sanitaires. Intervention rapide.',
      yearsExperience: 12,
    },
  });
  const nadir = await user('0771400500', 'Nadir', 'Hamdi', 'Centre-ville, Oued Zenati');
  await call('/v1/providers', {
    token: nadir,
    body: {
      categoryId: cat('soudure'),
      phone: '0771400500',
      communeId: com('Oued Zenati'),
      servedCommuneIds: [com('Guelma')],
      description: 'Soudure portails, grilles et escaliers métalliques.',
      priceMode: 'DAILY',
      price: 4000,
    },
  });
  console.log('Données de démonstration créées.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
