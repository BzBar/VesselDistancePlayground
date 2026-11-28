import { Lock } from "lucide-react";
import { useState, type FormEvent } from "react";

import { unlockAdmin } from "../lib/api";

export default function AdminLock({ onUnlocked, onCancel }: { onUnlocked: () => void; onCancel: () => void }) {
  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      if (await unlockAdmin(passphrase)) onUnlocked();
      else setError("Wrong passphrase.");
    } catch {
      setError("Cannot reach the local server.");
    }
  }

  return (
    <div className="absolute inset-0 z-[1200] grid place-items-center bg-navy/60 p-4">
      <form
        role="dialog"
        aria-label="Unlock Admin"
        onSubmit={submit}
        onKeyDown={(event) => event.key === "Escape" && onCancel()}
        className="w-full max-w-xs space-y-3 rounded-xl bg-white p-5 text-sm"
      >
        <h2 className="flex items-center gap-2 font-semibold">
          <Lock size={16} aria-hidden /> Unlock Admin
        </h2>
        <label className="block">
          Passphrase
          <input
            type="password"
            autoFocus
            required
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1"
          />
        </label>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1">Cancel</button>
          <button type="submit" className="rounded-lg bg-action px-3 py-1 font-semibold text-white">Unlock</button>
        </div>
      </form>
    </div>
  );
}
