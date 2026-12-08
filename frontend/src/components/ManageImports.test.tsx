import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Dataset } from "../lib/api";
import ManageImports from "./ManageImports";

const make = (id: number, vessel: string, month: string, imported_at: number | null) => ({ id, vessel, month, points: 1200 * id, imported_at }) as Dataset;
const data = [make(1, "MV A", "2026-10", 1790900000), make(2, "MV B", "2026-11", null)];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ManageImports", () => {
  it("lists imports and keeps Delete disabled until something is selected", () => {
    render(<ManageImports datasets={data} onDelete={vi.fn()} />);
    const list = screen.getByRole("list", { name: "Imported data" }).textContent;
    expect(list).toContain("2,400 rows");
    expect(list).toContain("2026-10-02");
    const del = screen.getByRole<HTMLButtonElement>("button", { name: /Delete/ });
    expect(del.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select MV A 2026-10" }));
    expect(del.disabled).toBe(false);
  });

  it("deletes the selected imports only after the popup states the count", async () => {
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    render(<ManageImports datasets={data} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all" }));
    fireEvent.click(screen.getByRole("button", { name: /Delete \(2\)/ }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Delete 2 imported files?"));
    expect(onDelete).not.toHaveBeenCalled(); // declined

    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: /Delete \(2\)/ }));
    await vi.waitFor(() => expect(onDelete).toHaveBeenCalledWith([1, 2]));
  });
});
