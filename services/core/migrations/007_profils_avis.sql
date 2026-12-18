-- Profil du chef de chantier, avis des clients, tutoriel vu.
--
-- Profil : ce que le chef déclare (expérience, spécialités, zone, présentation). Les chiffres (chantiers suivis,
-- rapports, photos) sont calculés par l'application : le chef ne peut pas les modifier.
CREATE TABLE pro_profiles (
  user_id          UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  experience_years INT CHECK (experience_years BETWEEN 0 AND 70),
  specialties      TEXT[] NOT NULL DEFAULT '{}',
  zone             TEXT NOT NULL DEFAULT '' CHECK (length(zone) <= 80),
  bio              TEXT NOT NULL DEFAULT '' CHECK (length(bio) <= 600),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Avis : le propriétaire d'un chantier note la personne qui en était le chef (étiquette « chef », pas les proches),
-- une fois le chantier terminé ou le chef retiré. Un avis par chantier et par chef ; il peut être modifié.
CREATE TABLE reviews (
  project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  chef_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  rating      INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT NOT NULL DEFAULT '' CHECK (length(comment) <= 1000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, chef_id)
);
CREATE INDEX reviews_chef ON reviews (chef_id, updated_at DESC);

ALTER TABLE users ADD COLUMN tutorial_seen_at TIMESTAMPTZ;
