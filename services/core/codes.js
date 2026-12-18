// Codes à 6 chiffres envoyés par SMS ou par e-mail.
// Sans service d'envoi configuré (développement), le code est écrit dans le journal du serveur et, hors production,
// renvoyé dans la réponse (test_code) pour les tests. En production, il ne sort jamais du serveur autrement que par SMS/e-mail.
const { query, one } = require("./db");
const { sha, newCode, sameHash } = require("./security");

const CODE_MIN = 10, MAX_TRIES = 5, RESEND_S = 45, MAX_PER_HOUR = 6;
const PROD = process.env.NODE_ENV === "production";
const fail = (m, status = 400) => { const e = new Error(m); e.status = status; throw e; };

const smsEnabled = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM);
const mailEnabled = () => { try { return !!require("../api/mail").mailEnabled; } catch { return false; } };
// Où envoyer le code d'une personne : par SMS si elle a un numéro et que les SMS marchent, sinon par e-mail si elle en a
// un et que les e-mails marchent (ex. : pas encore de compte Twilio, mais Brevo branché), sinon le numéro.
function targetOf(u) {
  if (u.phone && (smsEnabled() || !u.email || !mailEnabled())) return u.phone;
  return u.email || u.phone;
}

async function deliver(target, code) {
  if (target.startsWith("+")) {
    if (smsEnabled()) {
      const sid = process.env.TWILIO_ACCOUNT_SID;
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: { Authorization: "Basic " + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ To: target, From: process.env.TWILIO_FROM, Body: `Archfield : votre code est ${code}. Valable ${CODE_MIN} minutes.` })
      });
      if (!r.ok) fail("Le SMS n'a pas pu partir. Vérifiez le numéro, ou réessayez dans un instant.", 502);
      return true;
    }
  } else {
    let mail = null;
    try { mail = require("../api/mail"); } catch {}
    if (mail?.mailEnabled) {
      const ok = await mail.sendMail({ to: target, subject: `Archfield : votre code ${code}`, text: `Bonjour,\n\nVotre code Archfield : ${code}\n\nIl est valable ${CODE_MIN} minutes. Si vous n'avez rien demandé, ignorez ce message.` });
      if (!ok) fail("L'e-mail n'a pas pu partir. Réessayez dans un instant.", 502);
      return true;
    }
  }
  // En production, ni le code ni l'adresse complète ne vont dans le journal (le journal peut être lu par d'autres).
  if (PROD) console.warn(`[code] aucun service d'envoi configuré pour ${target.startsWith("+") ? "les SMS" : "les e-mails"} : code non envoyé`);
  else if (process.env.NODE_ENV !== "test") console.log(`[code] ${target} : ${code} (aucun service d'envoi configuré)`);
  return false;
}

async function send(target, purpose) {
  const last = await one("SELECT created_at FROM codes WHERE target = $1 AND purpose = $2 ORDER BY created_at DESC LIMIT 1", [target, purpose]);
  if (last && Date.now() - new Date(last.created_at).getTime() < RESEND_S * 1000) fail(`Patientez ${RESEND_S} secondes avant de demander un nouveau code.`, 429);
  const n = (await one("SELECT COUNT(*)::int AS n FROM codes WHERE target = $1 AND created_at > now() - interval '1 hour'", [target])).n;
  if (n >= MAX_PER_HOUR) fail("Trop de codes demandés. Réessayez dans une heure.", 429);
  const code = newCode();
  await query("INSERT INTO codes (target, purpose, code_hash, expires_at) VALUES ($1, $2, $3, now() + make_interval(mins => $4))", [target, purpose, sha(target + ":" + code), CODE_MIN]);
  const sent = await deliver(target, code);
  return { wait: RESEND_S, ...(!sent && !PROD ? { test_code: code } : {}) };
}

async function check(target, purpose, code) {
  const c = String(code || "").replace(/\D/g, "");
  const row = await one("SELECT * FROM codes WHERE target = $1 AND purpose = $2 AND used_at IS NULL ORDER BY created_at DESC LIMIT 1", [target, purpose]);
  if (!row || new Date(row.expires_at) < new Date()) fail("Ce code a expiré. Demandez-en un nouveau.");
  if (row.attempts >= MAX_TRIES) fail("Trop d'essais avec ce code. Demandez-en un nouveau.", 429);
  await query("UPDATE codes SET attempts = attempts + 1 WHERE id = $1", [row.id]);
  if (c.length !== 6 || !sameHash(sha(target + ":" + c), row.code_hash)) fail("Code incorrect. Vérifiez les 6 chiffres reçus.");
  await query("UPDATE codes SET used_at = now() WHERE id = $1", [row.id]);
  return true;
}

module.exports = { send, check, targetOf, RESEND_S };
