import { useState } from "react";

import type { ColumnPreview, MappingChoice } from "./api";

/** Files with the same column names, in any order or case, share one mapping. */
export const headerKey = (kind: string, headers: string[]) =>
  `columns:${kind}:${JSON.stringify(headers.map((h) => h.toLowerCase()).sort())}`;

export const remember = (key: string, choice: MappingChoice) => localStorage.setItem(key, JSON.stringify(choice));

/** The last choice for these headers, spelled as this file spells them. */
function remembered(key: string, headers: string[]): MappingChoice | null {
  const saved: MappingChoice | null = JSON.parse(localStorage.getItem(key) ?? "null");
  if (!saved) return null;
  const spelled = (name: string) => headers.find((h) => h.toLowerCase() === name.toLowerCase()) ?? "";
  return {
    ...saved,
    mapping: Object.fromEntries(Object.entries(saved.mapping).map(([field, name]) => [field, spelled(name)])),
    extra: saved.extra?.map(spelled).filter(Boolean),
  };
}

export interface MappingRequest {
  title: string;
  storageKey: string; // where the choice is remembered; not `key`, which React takes
  fields: readonly string[];
  found: ColumnPreview;
  /** Telemetry only: re-reads the file, and turns on the date format choice. */
  preview?: (choice: MappingChoice) => Promise<ColumnPreview>;
}

export type Asking = MappingRequest & { initial: MappingChoice; onDone: (choice: MappingChoice | null) => void };

/** `ask` opens the mapping dialog and resolves with the confirmed choice, or null on Cancel. */
export function useMappingDialog() {
  const [asking, setAsking] = useState<Asking | null>(null);
  const ask = (request: MappingRequest) =>
    new Promise<MappingChoice | null>((resolve) =>
      setAsking({
        ...request,
        initial: remembered(request.storageKey, request.found.headers) ?? { mapping: request.found.mapping, date_format: "auto", pattern: "" },
        onDone: (choice) => {
          setAsking(null);
          resolve(choice);
        },
      }),
    );
  return { asking, ask };
}
