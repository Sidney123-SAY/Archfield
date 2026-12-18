-- Notifications web (iPhone avec Archfield sur l'écran d'accueil, navigateurs des ordinateurs) : un abonnement par
-- navigateur, chiffré pour lui seul (p256dh, auth).
CREATE TABLE IF NOT EXISTS web_push (
  endpoint TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS web_push_user ON web_push(user_id);
