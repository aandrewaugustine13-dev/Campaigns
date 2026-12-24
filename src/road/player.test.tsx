import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import RoadPlayer from "../RoadPlayer";
import type { Rng } from "./engine";

const clear: Rng = () => 0.99;

function script(values: number[]): Rng {
  let i = 0;
  return () => {
    const value = values[i];
    i += 1;
    return value === undefined ? 0.99 : value;
  };
}

afterEach(cleanup);

function click(name: RegExp) {
  fireEvent.click(screen.getByRole("button", { name }));
}

describe("RoadPlayer", () => {
  it("starts South Pass with the trail, the clock, and the three meters", () => {
    render(<RoadPlayer rng={clear} />);
    expect(screen.getByRole("heading", { name: "South Pass" })).toBeTruthy();
    expect(screen.getByText("129 miles remaining")).toBeTruthy();
    expect(screen.getByText("Day 1")).toBeTruthy();
    expect(screen.getByText("18 days of season")).toBeTruthy();
    expect(screen.getByText("Food")).toBeTruthy();
    expect(screen.getByText("80")).toBeTruthy();
    expect(screen.getByText("Strength")).toBeTruthy();
    expect(screen.getByText("76")).toBeTruthy();
    expect(screen.getByText("Trust")).toBeTruthy();
    expect(screen.getByText("40")).toBeTruthy();
    expect(screen.getAllByRole("paragraph").filter((node) => node.dataset.meter).map((node) => node.dataset.meter)).toEqual([
      "food",
      "strength",
      "trust",
    ]);
    expect(screen.getByText("40 miles")).toBeTruthy();
  });

  it("shows the Sublette choice with both costs, then one line on what happened", () => {
    render(<RoadPlayer rng={clear} />);
    click(/Press on/);
    click(/Press on/);
    const water = screen.getByRole("button", { name: /Keep the water/ });
    const cutoff = screen.getByRole("button", { name: /Take the cutoff/ });
    expect(water.getAttribute("data-legal")).toBe("true");
    expect(cutoff.getAttribute("data-legal")).toBe("true");
    expect(water.textContent).toContain("Cost");
    expect(cutoff.textContent).toContain("Cost");
    expect(water.textContent).toContain("180 miles");
    expect(water.textContent).toContain("13 days");
    expect(cutoff.textContent).toContain("111 miles");
    expect(cutoff.textContent).toContain("8 days");
    expect(cutoff.textContent).toMatch(/Saves 5 days/);
    expect(cutoff.textContent).toContain("52 strength");
    expect(water.textContent).toContain("30 strength");
    click(/Take the cutoff/);
    expect(screen.getByText(/spent the animals/)).toBeTruthy();
    expect(screen.getByText("Through")).toBeTruthy();
  });

  it("keeps an illegal move dark and says why", () => {
    render(<RoadPlayer rng={() => 0} />);
    click(/Press on/);
    const press = screen.getByRole("button", { name: /Press on/ });
    expect(press.getAttribute("data-legal")).toBe("false");
    expect(press.className).toContain("road-illegal");
    expect(press.textContent).toMatch(/storm/i);
    expect(screen.getByRole("button", { name: /Wait/ }).getAttribute("data-legal")).toBe("true");
  });

  it("can end stranded", () => {
    render(<RoadPlayer rng={clear} />);
    for (let i = 0; i < 18; i += 1) click(/Wait/);
    expect(screen.getByRole("status").textContent).toBe("Stranded");
    const press = screen.getByRole("button", { name: /Press on/ });
    expect(press.getAttribute("data-legal")).toBe("false");
    expect(press.textContent).toMatch(/stranded|season/i);
  });

  it("can end broken", () => {
    render(<RoadPlayer rng={script([0, 0.99, 0, 0.99])} />);
    click(/Force the march/);
    click(/Force the march/);
    expect(screen.getByRole("status").textContent).toBe("Broken");
    expect(screen.getByRole("button", { name: /Press on/ }).textContent).toMatch(/broken/i);
  });
});
