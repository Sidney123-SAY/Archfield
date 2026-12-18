// La personne connectée, partagée par tous les écrans.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "./api";

const saved = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

const Ctx = createContext(null);

export function SessionProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined : on ne sait pas encore ; null : pas connecté
  const refresh = useCallback(async () => {
    try { setUser((await api("/me")).user); } catch (e) { if (e.status === 401) setUser(null); else setUser((u) => u ?? null); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const logout = useCallback(async () => { await api("/auth/logout", { method: "POST", body: { device_token: saved("af-push-token") || undefined, web_endpoint: saved("af-web-push") || undefined } }).catch(() => {}); setUser(null); }, []);
  return <Ctx.Provider value={{ user, setUser, refresh, logout }}>{children}</Ctx.Provider>;
}
export const useSession = () => useContext(Ctx);
