// Vérification de la configuration au démarrage.
//
// En production (NODE_ENV=production), le serveur refuse de démarrer s'il manque un réglage indispensable :
// mieux vaut un arrêt net, visible tout de suite, qu'un site qui tourne avec des données en danger
// (base embarquée au lieu de PostgreSQL, liens de photos qui cessent de marcher à chaque redémarrage…).
// Les services optionnels (SMS, e-mail, notifications) donnent seulement un avertissement.
// Les valeurs des clés ne sont jamais écrites dans le journal : seulement leur nom.

function problems(env = process.env) {
  const errors = [], warnings = [];
  if (env.NODE_ENV !== "production") return { errors, warnings };

  if (!/^postgres(ql)?:\/\//.test(env.DATABASE_URL || "")) errors.push("DATABASE_URL (adresse de la base PostgreSQL, postgres://…)");
  if ((env.FILE_SECRET || "").length < 32) errors.push("FILE_SECRET (au moins 32 caractères aléatoires : openssl rand -hex 32)");
  if (!/^https:\/\//.test(env.BASE_URL || "")) errors.push("BASE_URL (adresse publique du site en https://…)");
  if (env.SHOW_TEST_CODES === "on") errors.push("SHOW_TEST_CODES=on est interdit en production (les codes de connexion seraient affichés)");

  const sms = env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM;
  if (!sms) warnings.push("aucun envoi de SMS (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM) : inscription par numéro impossible");
  if (!env.SMTP_URL) warnings.push("aucun envoi d'e-mails (SMTP_URL) : inscription par e-mail impossible");
  if (!env.FCM_SERVICE_ACCOUNT_FILE && !env.FCM_SERVICE_ACCOUNT_JSON) warnings.push("pas de notifications sur les téléphones (FCM_SERVICE_ACCOUNT_FILE)");
  if (!env.TRUST_PROXY) warnings.push("TRUST_PROXY absent : derrière Caddy, les limites d'essais compteraient tout le monde comme une seule personne");
  return { errors, warnings };
}

function checkOrExit(env = process.env, log = console) {
  const { errors, warnings } = problems(env);
  for (const w of warnings) log.warn(`[config] Attention : ${w}.`);
  if (errors.length) {
    log.error("[config] Démarrage refusé, réglages manquants dans .env :\n  - " + errors.join("\n  - "));
    process.exit(1);
  }
}

module.exports = { problems, checkOrExit };
