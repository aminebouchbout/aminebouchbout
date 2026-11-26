// Données de départ : communes de la wilaya de Guelma et catégories.
// Relançable sans risque (upsert). Les noms peuvent ensuite être corrigés depuis l'admin.
import { CategoryKind, PrismaClient } from '@prisma/client';
import { existsSync } from 'node:fs';

if (require.main === module && existsSync('.env')) process.loadEnvFile('.env');

const prisma = new PrismaClient();

export const COMMUNES: [string, string][] = [
  ['Guelma', 'قالمة'],
  ['Nechmaya', 'النشماية'],
  ['Bouati Mahmoud', 'بوعاتي محمود'],
  ['Oued Zenati', 'وادي الزناتي'],
  ['Tamlouka', 'تاملوكة'],
  ['Oued Fragha', 'وادي فراغة'],
  ['Aïn Sandel', 'عين صندل'],
  ['Ras El Agba', 'رأس العقبة'],
  ['Dahouara', 'الدهوارة'],
  ['Belkheir', 'بلخير'],
  ['Ben Djerrah', 'بن جراح'],
  ['Bou Hamdane', 'بوحمدان'],
  ['Aïn Makhlouf', 'عين مخلوف'],
  ['Aïn Ben Beida', 'عين بن بيضاء'],
  ['Khezarra', 'خزارة'],
  ['Beni Mezline', 'بني مزلين'],
  ['Bou Hachana', 'بوحشانة'],
  ['Guelaat Bou Sbaa', 'قلعة بوصبع'],
  ['Hammam Debagh', 'حمام دباغ'],
  ['El Fedjoudj', 'الفجوج'],
  ['Bordj Sabath', 'برج صباط'],
  ["Hammam N'Bail", 'حمام النبايل'],
  ['Aïn Larbi', 'عين العربي'],
  ['Medjez Amar', 'مجاز عمار'],
  ['Bouchegouf', 'بوشقوف'],
  ['Héliopolis', 'هيليوبوليس'],
  ['Aïn Hessainia', 'عين حساينية'],
  ['Roknia', 'الركنية'],
  ['Salaoua Announa', 'سلاوة عنونة'],
  ['Medjez Sfa', 'مجاز الصفاء'],
  ['Boumahra Ahmed', 'بومهرة أحمد'],
  ['Aïn Reggada', 'عين رقادة'],
  ['Oued Cheham', 'وادي الشحم'],
  ['Djeballah Khemissi', 'جبالة الخميسي'],
];

type Cat = { slug: string; fr: string; ar: string; icon: string; requiresIdentity?: boolean };

export const PRODUCT_CATEGORIES: Cat[] = [
  { slug: 'agriculture-miel', fr: 'Agriculture et miel', ar: 'الفلاحة والعسل', icon: 'agriculture' },
  { slug: 'cuisine-maison', fr: 'Cuisine maison', ar: 'الأكل المنزلي', icon: 'restaurant' },
  { slug: 'artisanat', fr: 'Artisanat', ar: 'الصناعة التقليدية', icon: 'handyman' },
  { slug: 'mode', fr: 'Mode et vêtements', ar: 'الملابس والأزياء', icon: 'checkroom' },
  { slug: 'electronique', fr: 'Électronique et téléphones', ar: 'الإلكترونيات والهواتف', icon: 'smartphone' },
  { slug: 'maison', fr: 'Maison et meubles', ar: 'المنزل والأثاث', icon: 'chair' },
  { slug: 'beaute', fr: 'Beauté et bien-être', ar: 'التجميل والعناية', icon: 'spa' },
  { slug: 'enfants', fr: 'Enfants et jouets', ar: 'الأطفال والألعاب', icon: 'toys' },
  { slug: 'vehicules-pieces', fr: 'Véhicules et pièces', ar: 'السيارات وقطع الغيار', icon: 'directions_car' },
  { slug: 'startups', fr: 'Startups et produits locaux', ar: 'المؤسسات الناشئة والمنتجات المحلية', icon: 'rocket_launch' },
  { slug: 'autres-produits', fr: 'Autres produits', ar: 'منتجات أخرى', icon: 'category' },
];

export const SERVICE_CATEGORIES: Cat[] = [
  { slug: 'plomberie', fr: 'Plombier', ar: 'سباك', icon: 'plumbing' },
  { slug: 'electricite', fr: 'Électricien', ar: 'كهربائي', icon: 'electrical_services' },
  { slug: 'soudure', fr: 'Soudeur', ar: 'لحام', icon: 'construction' },
  { slug: 'peinture', fr: 'Peintre', ar: 'دهان', icon: 'format_paint' },
  { slug: 'maconnerie', fr: 'Maçon et carreleur', ar: 'بناء وتبليط', icon: 'foundation' },
  { slug: 'menuiserie', fr: 'Menuisier', ar: 'نجار', icon: 'carpenter' },
  { slug: 'climatisation', fr: 'Climatisation et froid', ar: 'التكييف والتبريد', icon: 'ac_unit' },
  { slug: 'bricolage', fr: 'Petit bricolage', ar: 'أشغال صغيرة', icon: 'build' },
  { slug: 'demenagement', fr: 'Déménagement', ar: 'نقل الأثاث', icon: 'move_up' },
  {
    slug: 'transport-marchandises',
    fr: 'Transport de marchandises',
    ar: 'نقل البضائع',
    icon: 'local_shipping',
    requiresIdentity: true,
  },
  { slug: 'nettoyage', fr: 'Nettoyage', ar: 'التنظيف', icon: 'cleaning_services' },
  { slug: 'jardinage', fr: 'Jardinage', ar: 'البستنة', icon: 'yard' },
];

export async function seed(client: PrismaClient = prisma) {
  for (const [nameFr, nameAr] of COMMUNES) {
    await client.commune.upsert({ where: { nameFr }, create: { nameFr, nameAr }, update: {} });
  }
  const groups: [CategoryKind, Cat[]][] = [
    ['PRODUCT', PRODUCT_CATEGORIES],
    ['SERVICE', SERVICE_CATEGORIES],
  ];
  for (const [kind, cats] of groups) {
    for (const [position, c] of cats.entries()) {
      await client.category.upsert({
        where: { slug: c.slug },
        create: {
          kind,
          slug: c.slug,
          nameFr: c.fr,
          nameAr: c.ar,
          icon: c.icon,
          position,
          requiresIdentity: c.requiresIdentity ?? false,
        },
        update: {},
      });
    }
  }
}

if (require.main === module) {
  seed()
    .then(() => console.log(`Seed terminé : ${COMMUNES.length} communes, catégories créées.`))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
