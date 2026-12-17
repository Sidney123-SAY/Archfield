// Conditions d'utilisation et politique de confidentialité (exigées par Apple et Google, et par le RGPD).
// Accessibles sans compte : /v1/conditions et /v1/confidentialite (adresses à donner aux stores).
//
// VERSION PROVISOIRE : les mentions « À compléter » (société, adresse, contact) se remplissent une fois la société
// créée, et l'ensemble doit être relu par un juriste avant la publication sur les stores.
import { Back, Screen } from "../ui";

const SOCIETE = "Archfield (société en cours de création en France, à compléter : raison sociale, adresse, numéro RCS)";
const CONTACT = "l'adresse de contact (à compléter : par exemple contact@ votre domaine)";
const MAJ = "17 décembre 2026";

const CONDITIONS = {
  title: "Conditions d'utilisation",
  intro: `Ces conditions encadrent l'utilisation de l'application Archfield, éditée par ${SOCIETE}. En créant un compte, vous les acceptez.`,
  sections: [
    ["Ce que fait Archfield", "Archfield permet de suivre un chantier à distance : étapes, rapports du jour avec photos, devis et factures, échanges entre le propriétaire et les personnes sur place. Archfield est un outil de suivi : aucun paiement ne passe par l'application."],
    ["Votre compte", "Vous donnez des informations exactes (nom, téléphone ou e-mail) et gardez votre mot de passe secret. Vous êtes responsable de ce qui est fait avec votre compte. Vous devez avoir au moins 16 ans."],
    ["Les rôles sur un chantier", "Le propriétaire crée le chantier, invite les personnes qui le suivent, et peut retirer leur accès à tout moment ; le retrait est immédiat. La personne sur place (chef de chantier ou proche) publie les rapports, les devis et les factures. Seul le propriétaire approuve ou conteste les devis et les factures."],
    ["Devis et factures", "Approuver un devis dans Archfield indique votre accord dans l'outil de suivi. Cela ne remplace pas un contrat écrit avec l'entreprise ou l'artisan, et Archfield n'est pas partie aux contrats de travaux. Les montants affichés sont ceux saisis par les utilisateurs : Archfield ne les vérifie pas."],
    ["Ce que vous publiez", "Vous êtes responsable des photos, textes et documents que vous publiez, et vous garantissez en avoir le droit. Vous accordez à Archfield le droit de les stocker et de les afficher aux personnes du chantier, seulement pour faire fonctionner le service. Il est interdit de publier des contenus illégaux, trompeurs, injurieux, ou des photos de personnes sans leur accord."],
    ["Disponibilité", "Nous faisons notre possible pour que l'application fonctionne en continu, sans pouvoir le garantir (maintenance, panne, réseau). Gardez une copie de vos documents importants : le récapitulatif PDF du chantier sert à cela."],
    ["Suspension et fin", "Vous pouvez supprimer votre compte à tout moment depuis « Mon compte ». Nous pouvons suspendre un compte qui ne respecte pas ces conditions, après vous avoir prévenu sauf urgence."],
    ["Responsabilité", "Archfield ne répond pas de la qualité des travaux, des retards, ni des relations entre le propriétaire et les personnes sur place. Notre responsabilité est limitée aux dommages directs causés par une faute de notre part, dans les limites prévues par la loi."],
    ["Modifications", "Nous pouvons faire évoluer ces conditions. En cas de changement important, vous êtes prévenu dans l'application avant qu'il s'applique."],
    ["Droit applicable", `Ces conditions sont soumises au droit français. En cas de difficulté, écrivez-nous d'abord à ${CONTACT} : nous cherchons une solution amiable. Les consommateurs peuvent aussi recourir gratuitement à un médiateur de la consommation (à compléter une fois désigné).`]
  ]
};

const CONFIDENTIALITE = {
  title: "Politique de confidentialité",
  intro: `Vos chantiers sont privés. Cette page explique quelles données Archfield utilise, pourquoi, et vos droits. Responsable du traitement : ${SOCIETE}.`,
  sections: [
    ["Les données utilisées", "Votre compte : prénom, nom, téléphone et/ou e-mail, mot de passe (enregistré sous une forme illisible). Vos chantiers : nom, ville, budget, étapes, rapports, photos, devis, factures, messages. La position d'une photo, seulement au moment où elle est prise dans l'application et si vous l'autorisez : elle prouve que la photo a été prise sur le chantier. L'identifiant de votre téléphone pour les notifications, si vous les activez. Des journaux techniques (date de connexion, erreurs) pour la sécurité."],
    ["Pourquoi", "Faire fonctionner le suivi du chantier (exécution du contrat). Vous envoyer les codes de confirmation et les notifications que vous avez activées. Protéger les comptes contre la fraude et les abus (intérêt légitime). Nous ne vendons pas vos données, nous ne faisons pas de publicité, et nous n'utilisons pas vos photos pour autre chose que votre chantier."],
    ["Qui les voit", "Les personnes qui suivent le chantier, selon leur rôle. Une personne retirée ne voit plus que ce qu'elle avait elle-même envoyé. Nos prestataires techniques, seulement pour le service : hébergement en Europe ; envoi des SMS (Twilio) et des e-mails (Brevo) ; notifications (Google Firebase pour Android, Apple pour iPhone). Quand un prestataire traite des données hors de l'Union européenne, il est encadré par les clauses contractuelles types de la Commission européenne."],
    ["Combien de temps", "Tant que votre compte existe. Si vous supprimez votre compte, vos données de compte sont effacées immédiatement, ainsi que les chantiers que vous avez créés (photos et documents compris) ; elles disparaissent des sauvegardes sous 30 jours. Ce que vous avez publié sur le chantier de quelqu'un d'autre y reste, sans votre nom, car il fait partie de l'historique de ce chantier. Les journaux techniques sont gardés 12 mois au plus. Les codes de confirmation expirent au bout de 10 minutes."],
    ["Sécurité", "Connexion chiffrée (HTTPS), mots de passe hachés, liens de photos signés et limités dans le temps, notifications sans montant ni contenu de message sur l'écran verrouillé, accès retiré immédiatement quand le propriétaire le décide."],
    ["Cookies", "Un seul cookie, nécessaire à la connexion sur le site web. Aucun cookie publicitaire ni traceur de mesure d'audience."],
    ["Vos droits", `Vous pouvez accéder à vos données, les corriger, les effacer, les récupérer dans un format lisible, vous opposer à un traitement ou en demander la limitation. Écrivez à ${CONTACT}. Vous pouvez aussi déposer une réclamation auprès de la CNIL (cnil.fr). La suppression du compte se fait directement dans l'application, rubrique « Mon compte ».`],
    ["Permissions du téléphone", "Appareil photo : pour les photos du chantier. Position : pour indiquer qu'une photo a été prise sur place. Notifications : pour être prévenu d'un rapport, d'un devis ou d'un message. Chacune est demandée au moment où elle sert, et vous pouvez la retirer dans les réglages du téléphone."]
  ]
};

export default function Legal({ page }) {
  const t = page === "confidentialite" ? CONFIDENTIALITE : CONDITIONS;
  return (
    <Screen className="af-legal">
      <Back fallback="/bienvenue" />
      <h1 style={{ fontSize: 30, lineHeight: 1.08, letterSpacing: "-0.03em", margin: "6px 0 8px" }}>{t.title}</h1>
      <p className="af-small">Mise à jour le {MAJ} · version provisoire, à faire relire avant publication</p>
      <p>{t.intro}</p>
      {t.sections.map(([h, txt]) => (
        <section key={h}>
          <h2 style={{ fontSize: 18, margin: "22px 0 6px" }}>{h}</h2>
          <p style={{ color: "var(--af-muted, #A09D96)", lineHeight: 1.55, margin: 0 }}>{txt}</p>
        </section>
      ))}
      <div style={{ height: 40 }} />
    </Screen>
  );
}
