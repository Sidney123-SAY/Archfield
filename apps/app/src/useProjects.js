import { useCallback, useEffect, useState } from "react";
import { useIonViewWillEnter } from "@ionic/react";
import { api } from "./api";

// Chantiers de la personne ; rechargés à chaque retour sur l'écran (un retrait doit se voir tout de suite).
export function useProjects() {
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(() => api("/projects").then((r) => { setProjects(r.projects); setError(""); }, (e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  useIonViewWillEnter(() => { load(); });
  return { projects, error, reload: load };
}
