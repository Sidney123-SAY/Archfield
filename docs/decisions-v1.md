# Archfield V1 : décisions de conception

Ce que la première version publiée fait, et ce qu'elle ne fait pas encore. Maquettes cliquables : canvas « Archfield —
direction artistique » (étapes 2 et 3).

## Le principe

Une application de suivi, simple et fiable. Pas d'argent qui circule dans l'application : les coûts se suivent par les
devis et les factures, que le client approuve ou conteste.

## Les personnes

| Qui | Ce qu'il fait |
|---|---|
| **Client** (souvent dans la diaspora) | S'inscrit, crée son chantier, invite qui suit sur place, valide les devis et les étapes, retire ou change une personne. |
| **Suivi sur place** : chef de chantier **ou** proche (famille, ami) | Même interface, mêmes possibilités : rapport du jour, photos, devis, factures, livraisons, échanges. Ne valide rien à la place du client. |

- Pas de notion d'entreprise en V1 : beaucoup de particuliers construisent sans entreprise.
- Plusieurs personnes peuvent suivre le même chantier (par exemple un proche et le chef).
- Une personne peut suivre plusieurs chantiers : l'accueil montre les 3 plus récents, « Tout voir » les liste tous.

## Inscription, connexion, invitation

- Inscription classique : prénom, nom, e-mail, téléphone, mot de passe et confirmation. Google et Apple en option.
  Code de confirmation par SMS.
- Connexion : e-mail ou téléphone avec mot de passe ; empreinte ensuite ; code SMS en secours.
- Le client invite par WhatsApp, SMS ou lien. Le lien installe l'application et ouvre l'invitation.

## Retirer une personne

- Le client retire ou change la personne qui suit, à tout moment. L'accès est coupé tout de suite, sur tous ses appareils.
- La personne retirée voit qui l'a retirée et quand, et seulement ses derniers envois. Plus d'avancement ni d'échanges.
- Les rapports, devis et factures restent dans le journal du client : il en reste propriétaire.

## Les étapes

Non figées : on en ajoute, retire, réordonne ; plusieurs peuvent avancer en même temps (un chantier peut commencer par la
plomberie). La vidéo est facultative, à la demande du client.

## Fonctionnalités retenues

V1 :
1. Rappel du rapport (au suivi vers 17 h ; au client après 2 jours sans nouvelles).
2. Photos vérifiées sur place (date et position à la prise).
3. Alerte quand une étape dépasse son budget.
4. Plusieurs personnes par chantier, avec retrait et changement.
5. Export PDF du dossier (rapports, devis, factures).

Ensuite :
- Approuver un gros devis avec l'empreinte.
- Passation entre deux personnes (historique technique transmis, pas les échanges privés).
- Avant / après et petit film du chantier.
- Planning des étapes et alerte de retard.
- Lecture automatique d'un devis ou d'une facture photographiés (ce qui a été acheté, quantités, montants).

## Reporté, avec les contrats

- Vérification d'identité (KYC) : avec un prestataire, et les déclarations de protection des données (RGPD, APDP).
- Paiements Mobile Money : après accord avec les opérateurs.
- Espace entreprise.
