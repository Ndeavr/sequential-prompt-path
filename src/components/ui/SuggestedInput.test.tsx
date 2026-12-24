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
