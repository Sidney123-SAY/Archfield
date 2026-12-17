-- Sprint 5 : rappel du rapport du jour (un seul par chantier et par jour, à l'heure du chantier).
CREATE TABLE IF NOT EXISTS report_reminders (
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, day)
);
