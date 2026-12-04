# Pub cinématique — Peugeot 308 (2020) · 1.6 BlueHDi

Vidéo de vente au style cinéma : étalonnage film, bandes 2.39:1, ralentis, textes HUD animés
(point + trait + étiquette) qui montrent chaque équipement au moment où il apparaît à l'écran.

## 1. Fiche technique (recherche)

> ⚠️ « 1.6 HDE » = en fait **1.6 HDi / BlueHDi** (le diesel PSA de 1560 cm³). En 2020, il existait en
> **100, 115 ou 120 ch** selon le pays et la finition. On vérifie avec la **carte grise** (puissance, boîte)
> avant le rendu final.

| Élément | Valeur | Statut |
|---|---|---|
| Moteur | 1.6 BlueHDi, 4 cylindres, turbo diesel, 1560 cm³ | ✅ |
| Puissance | 120 ch (88 kW) — ou 100/115 ch selon version | ⚠️ à confirmer |
| Couple | 300 Nm | ✅ (115 et 120 ch) |
| Boîte | Manuelle 6 (BVM6) ou automatique EAT6 | ⚠️ à confirmer |
| 0–100 km/h | ≈ 9,5 à 10,6 s (120 ch) | indicatif |
| Vitesse max | ≈ 186 à 196 km/h (120 ch) | indicatif |
| Consommation mixte | ≈ 3,8 à 4,5 L/100 km | indicatif |
| CO₂ | ≈ 95 à 101 g/km | indicatif |
| Dépollution | Euro 6, SCR + AdBlue, filtre à particules | ✅ |

**Équipements typiques de la 308 phase 2 (selon finition Active / Allure / GT Line — à cocher) :**
- **Peugeot i-Cockpit** : petit volant, combiné tête haute (numérique sur la 308 « Collection 2020 »)
- **Écran tactile** ≈ 9,7" · navigation · **Mirror Screen** (Apple CarPlay / Android Auto)
- **Caméra de recul HD 180° (Visiopark 1)** avec buse de nettoyage sur le pare-chocs arrière
- **Radars de stationnement** avant / arrière · **Park Assist** (créneau automatique)
- **Active Safety Brake** (freinage d'urgence automatique, caméra + radar)
- Alerte / maintien de voie, reconnaissance des panneaux, surveillance des angles morts
- **Feux Full LED** (Allure / GT Line) · jantes alliage 16" à 18"
- Coffre ≈ 420 L (berline) / ≈ 610 L (SW)

Sources : AutoScout24 (fiches 1.6 BlueHDi 120 ch EAT6 / BVM6, GT Line STT), Auto-Sélection, L'Argus
(308 « Collection 2020 »), brochure Peugeot France, Motor.es, tarifs 2021 Peugeot.

## 2. Storyboard (~60 s)

| # | Plan | Texte à l'écran |
|---|---|---|
| 0 | Écran noir | À VENDRE · **PEUGEOT 308** · 1.6 BlueHDi · 2020 |
| 1 | Gros plan calandre / lion, ralenti | — |
| 2 | 3/4 avant, on tourne lentement | **Design** — Élégance · Caractère |
| 3 | Phares en gros plan | callout **Feux Full LED** |
| 4 | Jantes | callout **Jantes alliage** |
| 5 | Voiture qui passe de profil, ralenti | — |
| 6 | Arrière | callouts **Caméra de recul HD 180°** + **Radars de recul** |
| 7 | Capot ouvert, moteur | callout **Moteur 1.6 BlueHDi · 120 ch · 300 Nm** + **≈ 4 L/100 km** |
| 8 | Démarrage (on garde le son du moteur) | — |
| 9 | i-Cockpit | callouts **i-Cockpit**, **Écran tactile**, **Volant compact** |
| 10 | Sièges / intérieur | — |
| 11 | Pare-brise (caméra/radar) | callout **Active Safety Brake** |
| 12 | Coffre ouvert | callout **Coffre ≈ 420 L** |
| 13 | Roulage, ralenti | — |
| 14 | Écran final | **Prix · Kilométrage · Ville · Téléphone** |

## 3. Comment filmer (pour un résultat vraiment cinéma)

- Téléphone **à l'horizontale**, **4K** si possible, **60 i/s** pour les plans à ralentir (5, 13, 1).
- **Heure dorée** (1 h avant le coucher du soleil) ou ciel couvert, voiture **lavée**, fond dégagé.
- Mouvements **lents et continus** (marcher doucement, pas de zoom), **5 à 10 s** par plan.
- Garde l'objet **immobile 2–3 s** au centre (phare, caméra, moteur) : c'est là que le texte s'affiche.
- Un fichier par plan, nommé comme dans le tableau (ex. `07_moteur.mp4`) — sinon je les renomme.

## 4. Version actuelle (tes 3 vidéos Messenger)

Les 3 vidéos reçues sont verticales et très compressées (368×654). Chaîne utilisée :
1. `upscale.py` : upscaling IA Real-ESRGAN (realesr-general-x4v3) → 1080×1920, dans `rushes/hd/`
2. `build.py montage.json` : stabilisation, ralentis interpolés, étalonnage, textes HUD suivis
   (OpenCV), musique ElevenLabs 100 BPM, coupes calées sur le tempo, feux arrière sur le « drop ».

Plans : intro → face avant « Élégance » → capot **MOTEUR 1.6 HDi** → **FEUX LED** → **JANTES ALLIAGE**
→ profil « 5 portes » → **FEUX ARRIÈRE LED** → **CAMÉRA DE RECUL** + **RADARS DE RECUL** + **ATTELAGE**
→ 3/4 arrière « 308 » → fiche technique → fin « À VENDRE ».

```bash
python3 upscale.py rushes/v1_avant_cote.mp4 rushes/hd/v1_avant_cote.mp4 --weights realesr-general-x4v3.pth
```

## 5. Fabriquer la vidéo

```bash
python3 build.py montage.json                  # aperçu 1080p
python3 build.py montage.json --res 4k         # final 4K (upscaling + netteté)
python3 build.py montage.json --format 9:16    # version Reels / TikTok / Stories
```

- Rushes dans `rushes/`, musique (libre de droits) dans `music/`, rendus dans `output/`.
- Dans `montage.json`, chaque plan règle : `in`/`out` (secondes), `speed` (0.5 = ralenti),
  `move` (left/right/up/down), `stabilize`, `audio` (garder le son), `titles`, `callouts`
  (`x`,`y` = position de l'objet de 0 à 1 dans l'image).
