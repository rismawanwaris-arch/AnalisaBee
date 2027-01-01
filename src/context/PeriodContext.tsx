import React, { createContext, useContext, useEffect, useState } from "react";
import { computeCurrentPeriod } from "../lib/useMonthPeriod";
import { useAuth } from "./AuthContext";

interface PeriodContextType {
  periodStartDay: number;
  currentPeriod: { from: string; to: string };
  loaded: boolean;
}

const PeriodContext = createContext<PeriodContextType>({
  periodStartDay: 1,
  currentPeriod: computeCurrentPeriod(1),
  loaded: false,
});

export function PeriodProvider({ children }: { children: React.ReactNode }) {
  const { authenticated } = useAuth();
  const [periodStartDay, setPeriodStartDay] = useState(1);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (authenticated !== true) {
      if (authenticated === false) {
        setPeriodStartDay(1);
        setLoaded(true);
      }
      return;
    }
    const ctrl = new AbortController();
    fetch("/api/points/settings", { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.periodStartDay) setPeriodStartDay(Number(data.periodStartDay));
      })
      .catch(() => {})
      .finally(() => {
        if (!ctrl.signal.aborted) setLoaded(true);
      });
    return () => ctrl.abort();
  }, [authenticated]);

  return (
    <PeriodContext.Provider value={{ periodStartDay, currentPeriod: computeCurrentPeriod(periodStartDay), loaded }}>
      {children}
    </PeriodContext.Provider>
  );
}

export function usePeriod() {
  return useContext(PeriodContext);
}
