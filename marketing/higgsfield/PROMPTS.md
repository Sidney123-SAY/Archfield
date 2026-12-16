# Accueil : photos de la maison qui se construit

**Version en ligne (sans abonnement)** : 2 photos, dans `marketing/accueil/` : la villa finie (`ext-fini.jpg`) et les
fondations (`ext-fondations.jpg`). Le plan bleu lumineux est tiré automatiquement de la villa finie, et les passages
(fondu, maison qui monte du sol) sont fabriqués par `node tools/sequence.js`.

**Pour aller plus loin avec les 10 crédits gratuits de Higgsfield** : générez une ou deux images de plus avec le modèle
économique Nano Banana (prompts A4 et A5 ci-dessous, en mettant `marketing/accueil/ext-fini.jpg` en référence), enregistrez-les
sous `ext-murs.jpg` et `ext-gros-oeuvre.jpg` dans `marketing/accueil/`, puis relancez `node tools/sequence.js`.
Pour l'intérieur, ajoutez `int-brut.jpg` et `int-fini.jpg` (prompts A7 et A6) : le salon apparaît alors après la maison.

---

# Higgsfield : images et vidéos pour l'accueil « la maison se construit »

À faire dans l'application Higgsfield, toujours dans le même ordre. Quand c'est fini, dites « c'est fait » à Claude :
il récupère les résultats avec le connecteur Higgsfield et les met sur le site.

Réglages communs : format **16:9**, la meilleure résolution disponible, **sans son**.
Gardez exactement la même maison et le même cadrage : chaque image utilise la précédente comme **référence**.

## Étape A : les images (modèle Nano Banana Pro, 2K)

**A1. La maison finie** (sans référence)

> Photorealistic architectural photograph of a newly finished modern two-storey family villa in West Africa. Rendered concrete walls painted warm off-white, terracotta hip roof, large dark aluminium windows, a covered entrance porch with two white columns and a small balcony above it, low boundary wall, palm trees and bougainvillea, red laterite ground with fresh paving. Straight-on front view at eye level, house centred, wide angle, golden late-afternoon light, clear sky. No people, no text, no watermark.

**A2. Le plan lumineux** (référence : A1)

> Same house, exact same camera position and framing as the reference, shown as an architect's glowing holographic blueprint: thin luminous electric-blue wireframe lines tracing every wall, window, column and the roof, floating over a dark navy night scene with faint silhouettes of the palm trees. No people, no text, no watermark.

**A3. Les fondations** (référence : A1)

> Same plot, exact same camera position and framing as the reference, at the start of construction: the house is not built yet. Cleared red laterite ground, freshly poured grey concrete foundations tracing the footprint of the house, steel rebar starter bars sticking up where the columns will be, stacks of grey concrete blocks and cement bags, the same palm trees, golden late-afternoon light. Photorealistic construction-site photo. No people, no text, no watermark.

**A4. Les murs** (référence : A1)

> Same house, exact same camera position and framing as the reference, during construction: ground-floor walls of raw grey hollow concrete blocks, reinforced concrete columns with rebar sticking out of the top, empty window and door openings, simple scaffolding, cement bags and sand piles on red laterite ground, the same palm trees, golden late-afternoon light. Photorealistic construction-site photo. No people, no text, no watermark.

**A5. Le gros œuvre** (référence : A1)

> Same house, exact same camera position and framing as the reference, structural shell complete but unfinished: two storeys of raw grey concrete blocks and concrete columns, upper floor slab poured, roof frame being installed, no render, no paint, no windows fitted yet, scaffolding on one side, the same palm trees, golden late-afternoon light. Photorealistic construction-site photo. No people, no text, no watermark.

**A6. Le salon fini** (sans référence)

> Photorealistic interior photograph of the finished living room of a modern villa in West Africa: large light porcelain floor tiles, warm white walls, a tall dark aluminium sliding window onto a garden with palm trees, ceiling fan, beige sofa with wax-print cushions, wooden coffee table, indoor plants, soft natural daylight. Straight-on view of the window wall, eye level, wide angle. No people, no text, no watermark.

**A7. Le salon en gros œuvre** (référence : A6)

> Same room, exact same camera position and framing as the reference, during construction: bare grey concrete block walls, rough concrete floor, window opening without frame, electrical conduits on the walls, sunlight streaming in, a few cement bags. Photorealistic. No people, no text, no watermark.

**A8. Le salon enduit** (référence : A6)

> Same room, exact same camera position and framing as the reference, walls plastered and primed white, window frame installed, floor tiles half laid, no furniture yet. Photorealistic. No people, no text, no watermark.

## Étape B : les vidéos de passage (modèle Seedance 2.0, 5 s, 1080p, son coupé)

Chaque vidéo part d'une image (**start image**) et arrive à la suivante (**end image**). Caméra fixe : la maison ne bouge pas, seul le chantier avance.

| Vidéo | Image de départ | Image d'arrivée | Texte à donner |
|---|---|---|---|
| B1 | A2 (plan) | A3 (fondations) | The glowing blueprint lines fade as night turns into golden daylight and real concrete foundations appear. Static camera. |
| B2 | A3 | A4 | Time-lapse: the block walls of the ground floor rise course by course, scaffolding goes up. Static camera. |
| B3 | A4 | A5 | Time-lapse: the floor slab is poured and the upper floor walls rise, the roof frame is installed. Static camera. |
| B4 | A5 | A1 | Time-lapse: roof tiles are laid, walls are rendered and painted, windows and doors are fitted, the garden appears, scaffolding is removed. Static camera. |
| B5 | A1 | A7 | Smooth camera push-in through the front door into the living room under construction. |
| B6 | A7 | A8 | Time-lapse: the walls are plastered and the window frame is installed, tiles are laid. Static camera. |
| B7 | A8 | A6 | Time-lapse: the room is painted and furnished, sofa, rug, plants and lights appear. Static camera. |

## Après la génération (Claude s'en charge)

1. Récupérer les 7 vidéos (connecteur Higgsfield) dans `video/higgsfield/B1.mp4` … `B7.mp4`.
2. `node tools/sequence.js` : les vidéos deviennent une suite d'images (ordinateur et téléphone) dans `apps/web/img/sequence/`.
3. La page d'accueil passe toute seule en mode photo : les images défilent avec la molette, les textes, les fiches de
   l'application, le nom de l'étape et la barre de progression restent. Pour revenir aux dessins : supprimer `apps/web/img/sequence/`.

## Crédits

Le compte est en offre gratuite avec 10 crédits : c'est trop peu pour 8 images et 7 vidéos. Il faut un abonnement payant
pour la durée de la production (les vidéos sont la partie la plus chère).
