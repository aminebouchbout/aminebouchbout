# Identité visuelle — Souk Guelma

Logo retenu : **l'échoppe du souk** (`mark-a-echoppe.svg`). Un auvent rayé vert et miel au-dessus d'une boutique
dont la porte en arc rappelle le théâtre romain de Guelma. Lisible de 16 px à l'affiche.

| Fichier | Usage |
|---|---|
| `mark-a-echoppe.svg` | Symbole seul, coins arrondis (source de toutes les icônes) |
| `mark-a-fullbleed.svg` | Symbole plein carré pour iOS et les stores (le système arrondit lui-même) |
| `export/logo-horizontal.png` | Symbole + nom en français et en arabe, fond transparent (site, documents) |
| `export/logo-vertical.png` | Version empilée (affiches, réseaux sociaux) |
| `export/icon-1024.png` | App Store |
| `export/icon-512-play-store.png` | Google Play |
| `mark-b-epingle.svg`, `mark-c-panier.svg` | Propositions non retenues, conservées pour mémoire |

## Couleurs

| Nom | Hexadécimal | Usage |
|---|---|---|
| Vert olive | `#1F7A4D` | Couleur principale, boutons, fond du logo |
| Miel | `#E09A2B` | Accent, services, nom arabe |
| Crème | `#FFF6E5` | Rayures de l'auvent, fonds doux |
| Fond clair | `#F7F7F4` | Fond des écrans |

## Typographie

- Latin : **Poppins** Bold.
- Arabe : **Cairo** ExtraBold.

## Régénérer les icônes après une modification du SVG

```bash
cd guelma-marketplace
node branding/generate-icons.js
```

Le script met à jour les icônes Android (`mipmap-*`), iOS (`AppIcon.appiconset`), web (`web/icons`, `favicon.png`)
et le logo affiché dans l'application (`mobile/assets/logo.png`).
