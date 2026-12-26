import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createDocument } from "@mixmark-io/domino";
import TurndownService from "turndown";

const pages = JSON.parse(await readFile("src/lib/public-pages.json", "utf8"));
const converter = new TurndownService({ headingStyle: "atx", bulletListMarker: "*" });
for (const { path } of pages) {
  const directory = "dist/client" + path;
  const document = createDocument(await readFile(directory + "index.html", "utf8"));
  const main = document.querySelector("main");
  const heading = document.querySelector("h1");
  const origin = document.querySelector('link[rel="canonical"]')?.getAttribute("href");
  if (!main || !heading || origin !== "https://www.impactpockets.com" + path) {
    throw new Error("Unexpected page structure at " + path);
  }
  for (const element of Array.from(main.querySelectorAll('script, style, [hidden], [aria-hidden="true"]'))) {
    element.parentNode.removeChild(element);
  }
  if (!main.querySelector("h1")) main.insertBefore(heading.cloneNode(true), main.firstChild);
  for (const [selector, attr] of [["a[href]", "href"], ["img[src]", "src"]]) {
    for (const link of Array.from(main.querySelectorAll(selector))) {
      link.setAttribute(attr, new URL(link.getAttribute(attr), origin).href);
    }
  }
  const text = converter.turndown(main.innerHTML).trim();
  if (!/^# /m.test(text)) throw new Error("Missing heading at " + path);
  await writeFile(directory + (path === "/" ? "home.md" : "page.md"), text + "\n");
}

const dist = "dist/client/.well-known/agent-skills";
const name = "find-impact-pockets-pages";
const skill = await readFile(dist + "/" + name + "/SKILL.md");
const digest = createHash("sha256").update(skill).digest("hex");
await mkdir(dist, {recursive:true});
await writeFile(dist + "/index.json", JSON.stringify({
  $schema:"https://schemas.agentskills.io/discovery/0.2.0/schema.json",
  skills:[{name, type:"skill-md", description:"Find Impact Pockets pages about fund formation, services, the team and contact options.", url:"https://www.impactpockets.com/.well-known/agent-skills/" + name + "/SKILL.md", digest:"sha256:" + digest}]
}, null, 2) + "\n");
