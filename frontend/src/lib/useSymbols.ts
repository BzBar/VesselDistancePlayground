import { useEffect, useState } from "react";

import { useToast } from "../components/Toasts";
import { fetchSymbols, saveSymbol, SERVER_DOWN, type VesselSymbol } from "./api";

export function useSymbols() {
  const [symbols, setSymbols] = useState<VesselSymbol[]>([]);
  const toast = useToast();

  useEffect(() => {
    fetchSymbols().then(setSymbols, () => toast("error", SERVER_DOWN));
  }, [toast]);

  async function save(symbol: VesselSymbol): Promise<boolean> {
    try {
      await saveSymbol(symbol);
      setSymbols(await fetchSymbols());
      return true;
    } catch {
      toast("error", "The symbol was not saved.");
      return false;
    }
  }

  return { symbols, save };
}
