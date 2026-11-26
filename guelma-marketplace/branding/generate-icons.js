// Génère toutes les icônes de l'application à partir des SVG du logo.
// Usage : node branding/generate-icons.js   (depuis guelma-marketplace/, après `npm install` dans backend/)
const path = require('node:path');
const fs = require('node:fs');
const sharp = require(path.join(__dirname, '../backend/node_modules/sharp'));

const root = path.join(__dirname, '..');
const mobile = path.join(root, 'mobile');
const rounded = fs.readFileSync(path.join(__dirname, 'mark-a-echoppe.svg'));
const fullBleed = fs.readFileSync(path.join(__dirname, 'mark-a-fullbleed.svg'));
const GREEN = '#1F7A4D';

const png = (svg, size) => sharp(svg, { density: 384 }).resize(size, size).png().toBuffer();

async function write(file, buffer) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buffer);
  console.log('  ', path.relative(root, file));
}

/** Icône « maskable » : le dessin réduit à 80 % pour rester dans la zone sûre du masque. */
async function maskable(size) {
  const inner = Math.round(size * 0.8);
  const mark = await png(fullBleed, inner);
  return sharp({ create: { width: size, height: size, channels: 4, background: GREEN } })
    .composite([{ input: mark, gravity: 'center' }])
    .png()
    .toBuffer();
}

async function main() {
  // Android : icône classique (coins arrondis déjà dessinés).
  const android = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [density, size] of Object.entries(android)) {
    await write(path.join(mobile, `android/app/src/main/res/mipmap-${density}/ic_launcher.png`), await png(rounded, size));
  }

  // iOS : carré plein sans transparence (iOS applique lui-même l'arrondi).
  const iosDir = path.join(mobile, 'ios/Runner/Assets.xcassets/AppIcon.appiconset');
  const contents = JSON.parse(fs.readFileSync(path.join(iosDir, 'Contents.json'), 'utf8'));
  for (const img of contents.images) {
    const base = parseFloat(img.size.split('x')[0]);
    const scale = parseInt(img.scale, 10);
    const buffer = await sharp(await png(fullBleed, Math.round(base * scale))).flatten({ background: GREEN }).png().toBuffer();
    await write(path.join(iosDir, img.filename), buffer);
  }

  // Web (PWA).
  await write(path.join(mobile, 'web/icons/Icon-192.png'), await png(rounded, 192));
  await write(path.join(mobile, 'web/icons/Icon-512.png'), await png(rounded, 512));
  await write(path.join(mobile, 'web/icons/Icon-maskable-192.png'), await maskable(192));
  await write(path.join(mobile, 'web/icons/Icon-maskable-512.png'), await maskable(512));
  await write(path.join(mobile, 'web/favicon.png'), await png(rounded, 64));

  // Logo utilisé dans l'application (écran de bienvenue, en-tête).
  await write(path.join(mobile, 'assets/logo.png'), await png(rounded, 512));

  // Fichiers pour les stores et les réseaux sociaux.
  await write(path.join(__dirname, 'export/icon-1024.png'), await sharp(await png(fullBleed, 1024)).flatten({ background: GREEN }).png().toBuffer());
  await write(path.join(__dirname, 'export/icon-512-play-store.png'), await sharp(await png(fullBleed, 512)).flatten({ background: GREEN }).png().toBuffer());
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
