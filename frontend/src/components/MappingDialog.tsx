import { useEffect, useState, type FormEvent } from "react";

import type { DateFormat } from "../lib/api";
import type { Asking } from "../lib/mapping";

const FORMATS: [DateFormat, string][] = [
  ["auto", "Auto"],
  ["dmy", "DD/MM/YYYY HH:mm:ss"],
  ["mdy", "MM/DD/YYYY HH:mm:ss"],
  ["iso", "ISO (YYYY-MM-DD HH:mm:ss)"],
  ["custom", "Custom pattern"],
];

const FIELD = "mt-1 w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1";

export default function MappingDialog({ title, fields, found, preview, initial, onDone }: Asking) {
  const [choice, setChoice] = useState(initial);
  const [shown, setShown] = useState(found);
  const [error, setError] = useState("");
  // Apart from `choice`: ticking a column must not upload the file again for a new preview.
  const [extra, setExtra] = useState(initial.extra ?? []);
  const [checked, setChecked] = useState<typeof initial | null>(null); // the choice `shown` was read with
  const dates = preview !== undefined;

  useEffect(() => {
    if (!preview) return;
    let stale = false;
    // Wait for typing to stop: every preview uploads the whole file.
    const timer = setTimeout(() => {
      // Only matched fields are sent, so a half-filled mapping can still be previewed.
      const mapping = Object.fromEntries(Object.entries(choice.mapping).filter(([, name]) => name));
      preview({ ...choice, mapping }).then(
        (next) => {
          if (stale) return;
          setShown(next);
          setError("");
          setChecked(choice);
        },
        (failure: Error) => {
          if (stale) return;
          setError(failure.message);
          setChecked(null);
        },
      );
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [choice]); // eslint-disable-line react-hooks/exhaustive-deps

  // Import only what the preview on screen shows.
  const ready = (!dates || checked === choice) && fields.every((field) => choice.mapping[field]);
  const headers = [...new Set(found.headers.filter(Boolean))];
  const optional = headers.filter((name) => !Object.values(choice.mapping).includes(name));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (ready) onDone(dates ? { ...choice, extra: optional.filter((name) => extra.includes(name)) } : choice);
  }

  return (
    <div className="fixed inset-0 z-[1200] grid place-items-center bg-navy/60 p-4">
      <form
        role="dialog"
        aria-label={title}
        onSubmit={submit}
        onKeyDown={(event) => event.key === "Escape" && onDone(null)}
        className="flex max-h-full w-full max-w-2xl flex-col gap-3 overflow-y-auto rounded-xl bg-white p-5 text-sm"
      >
        <h2 className="font-semibold wrap-anywhere">{title}</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {fields.map((field, i) => (
            <label key={field} className="min-w-0">
              {field}
              <select
                autoFocus={i === 0}
                value={choice.mapping[field] ?? ""}
                onChange={(e) => setChoice({ ...choice, mapping: { ...choice.mapping, [field]: e.target.value } })}
                className={FIELD}
              >
                <option value="">-- choose --</option>
                {headers.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </label>
          ))}
        </div>

        {dates && optional.length > 0 && (
          <fieldset className="flex shrink-0 flex-wrap gap-x-4 gap-y-1">
            <legend>Extra columns to show in playback (optional)</legend>
            {optional.map((name) => (
              <label key={name} className="flex min-w-0 items-center gap-1 wrap-anywhere">
                <input
                  type="checkbox"
                  checked={extra.includes(name)}
                  onChange={(e) => setExtra(e.target.checked ? [...extra, name] : extra.filter((other) => other !== name))}
                />
                {name}
              </label>
            ))}
          </fieldset>
        )}

        <div className="shrink-0 overflow-x-auto">
          <table aria-label="Sample rows" className="w-full text-left font-mono text-xs whitespace-nowrap">
            <thead>
              <tr>
                {found.headers.map((name, i) => (
                  <th key={i} className="border-b border-slate-300 pr-3">{name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {found.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j} className="pr-3">{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {dates && (
          <>
            <div className="flex flex-wrap gap-2">
              <label className="min-w-0 flex-1">
                Date format
                <select value={choice.date_format} onChange={(e) => setChoice({ ...choice, date_format: e.target.value as DateFormat })} className={FIELD}>
                  {FORMATS.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
              {choice.date_format === "custom" && (
                <label className="min-w-0 flex-1">
                  Pattern
                  <input
                    value={choice.pattern}
                    maxLength={60}
                    placeholder="DD-MMM-YYYY HH:mm:ss"
                    onChange={(e) => setChoice({ ...choice, pattern: e.target.value })}
                    className={`${FIELD} font-mono`}
                  />
                  <span className="text-xs text-slate-500">YYYY, MM, MMM (Jan), DD, HH, hh with A (AM/PM), mm, ss</span>
                </label>
              )}
            </div>
            {error ? (
              <p role="alert" className="text-red-700">{error}</p>
            ) : checked !== choice ? (
              <p className="text-slate-500">Reading the file...</p>
            ) : (
              <div>
                {shown.samples && shown.samples.length > 0 && (
                  <table aria-label="Parsed times" className="text-left font-mono text-xs tabular-nums">
                    <thead>
                      <tr>
                        <th className="pr-6">In the file</th>
                        <th>Read as (UTC+7)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.samples.map(({ text, parsed }, i) => (
                        <tr key={i}>
                          <td className="pr-6">{text}</td>
                          <td className={parsed ? "" : "text-red-700"}>{parsed ?? "unreadable"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {shown.samples && shown.samples.length > 0 && (
                  <p className={shown.bad_time ? "text-red-700" : "text-slate-500"}>
                    {shown.bad_time} of {shown.rows_read} rows have an unreadable time
                    {shown.bad_time ? `, for example "${shown.first_bad_time}". They will be dropped.` : "."}
                  </p>
                )}
                {shown.note && <p className="font-semibold text-amber-700">{shown.note}</p>}
              </div>
            )}
          </>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => onDone(null)} className="rounded-lg px-3 py-1">Cancel</button>
          <button type="submit" disabled={!ready} className="rounded-lg bg-action px-3 py-1 font-semibold text-white disabled:opacity-50">
            Import
          </button>
        </div>
      </form>
    </div>
  );
}
