-- Sprint 3 : étapes libres, rapports du jour (photos), devis et factures (le client approuve ou conteste), échanges.

CREATE TABLE steps (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  position    INT NOT NULL DEFAULT 0,
  title       TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
  status      TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
  done_at     TIMESTAMPTZ,
  created_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX steps_project ON steps (project_id, position);

-- Fichiers (photos, devis scannés) : stockés hors de la base, servis seulement aux personnes qui ont accès au chantier.
CREATE TABLE files (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL UNIQUE,
  mime        TEXT NOT NULL,
  size        INT NOT NULL,
  uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE reports (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  author_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  step_id     UUID REFERENCES steps(id) ON DELETE SET NULL,
  progress    INT CHECK (progress BETWEEN 0 AND 100),
  workers     INT CHECK (workers BETWEEN 0 AND 500),
  note        TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 4000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX reports_project ON reports (project_id, created_at DESC);

-- Photo d'un rapport ; lat/lng : position du téléphone au moment de la photo (photo « prise sur le chantier »).
CREATE TABLE report_photos (
  report_id   UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  file_id     UUID NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  position    INT NOT NULL DEFAULT 0,
  lat         DOUBLE PRECISION,
  lng         DOUBLE PRECISION,
  taken_at    TIMESTAMPTZ,
  PRIMARY KEY (report_id, file_id)
);

-- Devis (le client approuve ou conteste) et factures (le client confirme ou conteste).
CREATE TABLE documents (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id    UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL CHECK (kind IN ('devis', 'facture')),
  title         TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  supplier      TEXT NOT NULL DEFAULT '' CHECK (length(supplier) <= 120),
  amount        BIGINT NOT NULL CHECK (amount >= 0 AND amount < 10000000000000),
  currency      TEXT NOT NULL,
  note          TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 2000),
  file_id       UUID REFERENCES files(id) ON DELETE SET NULL,
  replaces_id   UUID REFERENCES documents(id) ON DELETE SET NULL,
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'contested', 'withdrawn')),
  decided_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  decided_at    TIMESTAMPTZ,
  decision_note TEXT NOT NULL DEFAULT '' CHECK (length(decision_note) <= 2000),
  author_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX documents_project ON documents (project_id, created_at DESC);

CREATE TABLE messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  author_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  kind        TEXT NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'video_request')),
  body        TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX messages_project ON messages (project_id, created_at);

ALTER TABLE project_members ADD COLUMN last_read_at TIMESTAMPTZ NOT NULL DEFAULT now();
