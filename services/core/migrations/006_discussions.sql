-- Discussions du chantier comme sur WhatsApp : une discussion de groupe (recipient_id vide) et une discussion par
-- personne (recipient_id). Messages avec pièce jointe : photo ou vidéo (personne sur place seulement), fichier (plan,
-- document à signer : tout le monde), note vocale (tout le monde).
ALTER TABLE messages ADD COLUMN recipient_id UUID REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE messages ADD COLUMN file_id UUID REFERENCES files(id) ON DELETE SET NULL;
ALTER TABLE messages ADD COLUMN file_name TEXT CHECK (file_name IS NULL OR length(file_name) <= 200);
ALTER TABLE messages ADD COLUMN duration_s INT CHECK (duration_s IS NULL OR duration_s BETWEEN 0 AND 3600);
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_kind_check;
ALTER TABLE messages ADD CONSTRAINT messages_kind_check CHECK (kind IN ('text', 'video_request', 'photo', 'video', 'file', 'audio'));
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_body_check;
ALTER TABLE messages ADD CONSTRAINT messages_body_check CHECK (length(body) <= 4000);
CREATE INDEX messages_direct ON messages (project_id, recipient_id, author_id, created_at);

-- Dernière lecture de chaque discussion. peer_id : l'autre personne, ou 00000000-… pour le groupe.
CREATE TABLE message_reads (
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  peer_id UUID NOT NULL,
  read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id, peer_id)
);
-- Ce qui était lu dans l'ancienne discussion unique l'est dans le groupe.
INSERT INTO message_reads (project_id, user_id, peer_id, read_at)
  SELECT project_id, user_id, '00000000-0000-0000-0000-000000000000', last_read_at FROM project_members;
