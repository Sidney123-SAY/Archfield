// Sprint 5 : rappel du rapport du jour.
//
// À 17 h, heure du chantier, si personne n'a envoyé de rapport aujourd'hui, la personne sur place (chef ou proche)
// reçoit une notification. Un seul rappel par chantier et par jour ; jamais le dimanche ; jamais pour un chantier
// terminé ou sans personne sur place. Le serveur vérifie toutes les 10 minutes (REPORT_REMINDER=off pour couper).
const { all, query } = require("./db");
const notify = require("./notify");

const HOUR = Number(process.env.REPORT_REMINDER_HOUR || 17);
// Fuseau horaire du chantier selon le pays (les pays proposés à la création d'un chantier).
const ZONES = {
  BJ: "Africa/Porto-Novo", TG: "Africa/Lome", CI: "Africa/Abidjan", SN: "Africa/Dakar", BF: "Africa/Ouagadougou",
  ML: "Africa/Bamako", NE: "Africa/Niamey", CM: "Africa/Douala", GA: "Africa/Libreville", CG: "Africa/Brazzaville",
  CD: "Africa/Kinshasa", GN: "Africa/Conakry", GH: "Africa/Accra", NG: "Africa/Lagos", FR: "Europe/Paris"
};
const zoneOf = (country) => ZONES[country] || "Africa/Abidjan";

// Date du jour (AAAA-MM-JJ), heure et jour de la semaine à l'heure du chantier.
function localNow(now, zone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short" })
    .formatToParts(now).map((p) => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), sunday: parts.weekday === "Sun" };
}

async function run(now = new Date()) {
  const projects = await all(`SELECT p.id, p.name, p.country FROM projects p
    WHERE p.finished_at IS NULL AND EXISTS (SELECT 1 FROM project_members m WHERE m.project_id = p.id AND m.role = 'onsite' AND m.removed_at IS NULL)`);
  let sent = 0;
  for (const p of projects) {
    const zone = zoneOf(p.country), t = localNow(now, zone);
    if (t.sunday || t.hour < HOUR) continue;
    // Un rapport envoyé aujourd'hui (heure du chantier) : pas de rappel.
    const done = await all("SELECT 1 FROM reports WHERE project_id = $1 AND (created_at AT TIME ZONE $2)::date = $3::date LIMIT 1", [p.id, zone, t.day]);
    if (done.length) continue;
    // Réserve le rappel du jour avant d'envoyer : deux serveurs ne l'enverront pas deux fois.
    const claimed = await query("INSERT INTO report_reminders (project_id, day) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING day", [p.id, t.day]);
    if (!claimed.rows.length) continue;
    await notify.send(p.id, "onsite", null, { title: p.name, body: "Pas encore de rapport aujourd'hui : deux photos suffisent.", path: `/chantier/${p.id}/nouveau-rapport` });
    sent++;
  }
  return sent;
}

function start() {
  if (process.env.REPORT_REMINDER === "off") return;
  const tick = () => run().catch((e) => console.error("rappel du rapport :", e.message));
  setTimeout(tick, 30e3).unref();
  setInterval(tick, 10 * 60e3).unref();
}

module.exports = { run, start, zoneOf, localNow };
