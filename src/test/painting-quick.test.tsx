import { it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { PaintingQuickStart } from "../pages/PaintingQuickStart";
import { PUBLIC_PHONE } from "@/config/publicContact";
import { claraEntry } from "@/lib/claraEntry";
for (const lang of ["fr","en"]) it("offers booking, phone and Clara "+lang,()=>{
 const params=new URLSearchParams({lang,utm_source:"chatgpt",utm_medium:"paid",utm_campaign:"peinture_interieure",private:"secret"});
 const pixel=vi.fn();
 Object.assign(window,{oaiq:pixel});
 const view=render(<PaintingQuickStart params={params}/>);
 const links=Array.from(view.container.querySelectorAll("a"));
 expect(links).toHaveLength(3);
 expect(links[0].pathname).toBe("/book/la-boite-a-outils/soumission-gratuite");
 expect(links[1].href).toBe(PUBLIC_PHONE.tel);
 expect(claraEntry(new URL(links[2].href).searchParams)).toBeTruthy();
 for (const link of [links[0],links[2]]) {expect(link.search).toContain("utm_campaign=peinture_interieure");expect(link.search).not.toContain("secret")}
 links.forEach(link=>{link.addEventListener("click",e=>e.preventDefault());link.click()});
 expect(pixel).not.toHaveBeenCalled();
 view.unmount();
});
