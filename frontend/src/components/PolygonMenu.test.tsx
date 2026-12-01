import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import PolygonMenu from "./PolygonMenu";

afterEach(cleanup);

const location = {
  id: 1, name: "Port", loc_type: "Port", name_cal: "P", lat: 7, lon: 100, disabled: false,
  geometry: { type: "Polygon" as const, coordinates: [[[100, 7], [100, 7.1], [100.1, 7], [100, 7]]] },
};

function open(disabled = false) {
  const actions = { edit: vi.fn(), setDisabled: vi.fn(), remove: vi.fn() };
  const onClose = vi.fn();
  const target = { ...location, disabled };
  render(<PolygonMenu location={target} x={10} y={20} actions={actions} onClose={onClose} />);
  return { actions, onClose, target };
}

const item = (name: string) => screen.getByRole("menuitem", { name });

it.each([
  ["Edit", "edit", false, []],
  ["Disable", "setDisabled", false, [true]],
  ["Enable", "setDisabled", true, [false]],
  ["Delete", "remove", false, []],
] as const)("%s acts on the polygon and closes the menu", (label, action, disabled, extra) => {
  const { actions, onClose, target } = open(disabled);
  fireEvent.click(item(label));
  expect(actions[action]).toHaveBeenCalledWith(target, ...extra);
  expect(onClose).toHaveBeenCalled();
});

it("closes on Escape and on a press outside, not inside", () => {
  const { onClose } = open();
  fireEvent.pointerDown(item("Edit"));
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.pointerDown(document.body);
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(2);
});
