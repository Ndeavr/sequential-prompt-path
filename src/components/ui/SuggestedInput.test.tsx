import {render,fireEvent,screen,cleanup} from "@testing-library/react";
import {useState} from "react";
import {describe,it,expect,afterEach,vi} from "vitest";
import {SuggestedInput} from "./SuggestedInput";
import {suggest} from "@/lib/expectedChoices";

function Field({many=false}:{many?:boolean}){
 const [value,set]=useState("");
 return <SuggestedInput kind="city" many={many} value={value} onChange={e=>set(e.target.value)}/>;
}
afterEach(cleanup);
describe("Expected values",()=>{
 it("completes a city without submitting and accepts free text",()=>{
  const submit=vi.fn();
  render(<form onSubmit={submit}><Field/></form>);
  const field=screen.getByRole("combobox") as HTMLInputElement;
  fireEvent.focus(field);
  fireEvent.change(field,{target:{value:"Hall"}});
  fireEvent.keyDown(field,{key:"Enter"});
  expect(field.value).toBe("Hallandale Beach");
  expect(submit).not.toHaveBeenCalled();
  fireEvent.change(field,{target:{value:"Village hors liste"}});
  expect(field.value).toBe("Village hors liste");
 });
 it("preserves the comma-delimited format and removes a selection",()=>{
  render(<Field many/>);
  const field=screen.getByRole("combobox") as HTMLInputElement;
  fireEvent.focus(field);
  fireEvent.change(field,{target:{value:"Montre"}});
  fireEvent.keyDown(field,{key:"Enter"});
  fireEvent.click(screen.getByRole("option",{name:"Laval"}));
  expect(field.value).toBe("Montréal, Laval");
  fireEvent.click(screen.getByText("Montréal ×"));
  expect(field.value).toBe("Laval");
 });
 it("sends a selected value to existing chip handlers",()=>{
  const add=vi.fn();
  render(<SuggestedInput kind="city" onPick={add}/>);
  const field=screen.getByRole("combobox");
  fireEvent.focus(field);
  fireEvent.change(field,{target:{value:"hall"}});
  fireEvent.keyDown(field,{key:"Enter"});
  expect(add).toHaveBeenCalledWith("Hallandale Beach");
 });
 it("matches accents, aliases and language",()=>{
  expect(suggest("city","Ft Lau",true)[0]).toBe("Fort Lauderdale");
  expect(suggest("trade","elec",false)[0]).toBe("Électricité");
  expect(suggest("trade","plum",true)[0]).toBe("Plumbing");
 });
});

describe("Suggestions inside a transformed dialog", () => {
  afterEach(() => vi.restoreAllMocks());
  function Modal() {
    return <div role="dialog" data-testid="modal" style={{ overflowY: "auto" }}><SuggestedInput kind="city" defaultValue="" /><button>Continuer</button></div>;
  }
  it("anchors to the field using the dialog's own origin and stays inside it", () => {
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} }) as DOMRect;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("role") === "dialog") return rect(100, 50, 360, 600); // translated dialog
      if (this.getAttribute("role") === "combobox") return rect(120, 200, 200, 40);
      if (this.getAttribute("aria-hidden") === "true") return rect(100, 50, 0, 0); // fixed origin = dialog corner
      return rect(0, 0, 0, 0);
    });
    render(<Modal />);
    const field = screen.getByRole("combobox");
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: "Lav" } });
    const list = screen.getByRole("listbox");
    expect(screen.getByTestId("modal").contains(list)).toBe(true);
    expect(list.style.position).toBe("fixed");
    expect(list.style.left).toBe("20px"); // 120 (field) - 100 (dialog origin)
    expect(list.style.top).toBe("194px"); // 240 + 4 - 50
    expect(parseFloat(list.style.width)).toBeLessThanOrEqual(340);
    expect(list.style.pointerEvents).toBe("auto");
  });
  it("opens upward above the field when the keyboard or dialog edge leaves no room below", () => {
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} }) as DOMRect;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("role") === "dialog") return rect(0, 0, 360, 640);
      if (this.getAttribute("role") === "combobox") return rect(20, 560, 320, 44);
      return rect(0, 0, 0, 0);
    });
    render(<Modal />);
    const field = screen.getByRole("combobox");
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: "Lav" } });
    const list = screen.getByRole("listbox");
    expect(list.style.top).toBe("556px");
    expect(list.style.transform).toBe("translateY(-100%)");
    expect(parseFloat(list.style.maxHeight)).toBeLessThanOrEqual(245);
  });
  it("Escape closes the menu without closing the dialog, then selection closes it and keeps focus", () => {
    render(<Modal />);
    const field = screen.getByRole("combobox") as HTMLInputElement;
    field.focus();
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: "Lav" } });
    expect(screen.queryByRole("listbox")).not.toBeNull();
    // fireEvent returns false when the event was prevented: dialog layers ignore a prevented Escape.
    expect(fireEvent.keyDown(field, { key: "Escape" })).toBe(false);
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.change(field, { target: { value: "Lava" } });
    fireEvent.click(screen.getAllByRole("option")[0]);
    expect(field.value).toBe("Laval");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(field);
    expect(screen.getByRole("button", { name: "Continuer" })).toBeTruthy();
  });
});
