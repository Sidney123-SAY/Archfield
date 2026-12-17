import { useCallback, useEffect, useRef, useState } from "react";
import { useIonViewDidLeave, useIonViewWillEnter } from "@ionic/react";

// Charge des données à l'arrivée sur l'écran, et à chaque retour (ce qui a changé ailleurs se voit tout de suite).
// every : recharge toutes les N ms tant que l'écran est affiché (échanges).
export function useLoad(fn, deps, { every } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const load = useCallback(() => Promise.resolve(fnRef.current()).then((d) => { setData(d); setError(""); return d; }, (e) => setError(e.message)), []);
  useEffect(() => { setData(null); load(); }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  const timer = useRef(null);
  const start = () => { if (every && !timer.current) timer.current = setInterval(() => { if (document.visibilityState === "visible") load(); }, every); };
  const stop = () => { clearInterval(timer.current); timer.current = null; };
  useIonViewWillEnter(() => { load(); start(); });
  useIonViewDidLeave(stop);
  useEffect(() => { start(); return stop; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Retour dans l'application mobile après une absence, ou notification reçue : on recharge.
  useEffect(() => { window.addEventListener("af:resume", load); return () => window.removeEventListener("af:resume", load); }, [load]);
  return { data, setData, error, reload: load };
}
