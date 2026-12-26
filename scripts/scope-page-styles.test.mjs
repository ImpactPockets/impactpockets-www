import assert from "node:assert/strict";
import test from "node:test";
import { scopePageStyles } from "./scope-page-styles.mjs";
import { optimizeScopedStyles } from "./optimize-scoped-styles.mjs";

test("keeps logical and physical spacing in cascade order during restructuring", () => {
  const css = '.header{padding:22px}.header{padding-block:15px}.header{padding:20px}@media(max-width:600px){.faq p{margin-block:0}.faq p{margin-bottom:24px}}.header{padding-block:10px}';
  const result = optimizeScopedStyles(css);
  assert.ok(result.indexOf('padding:22px') < result.indexOf('padding-block:15px'));
  assert.ok(result.indexOf('padding-block:15px') < result.indexOf('padding:20px'));
  assert.ok(result.indexOf('margin-block:0') < result.indexOf('margin-bottom:24px'));
  assert.ok(result.indexOf('padding:20px') < result.indexOf('padding-block:10px'));
});

test("keeps variable-dependent shorthands after earlier literal fallbacks", () => {
  const result = optimizeScopedStyles('.header{padding:22px 0}.header{padding:var(--spacing-sm) 0}:root{--spacing-sm:15px}.faq p{margin-bottom:24px}.faq p{margin:var(--zero)}');
  assert.ok(result.indexOf('padding:22px 0') < result.indexOf('padding:var(--spacing-sm)'));
  assert.ok(result.indexOf('margin-bottom:24px') < result.indexOf('margin:var(--zero)'));
});

test("prunes only another page's positive root while preserving cascade and interactive states", () => {
  const css = '.shared{color:red}main[data-page-archetype="other"] .card,.shared:hover{color:#00f}@media(max-width:600px){main[data-page-archetype="home"] .nav.active{display:block}main[data-page-archetype="other"] .card{display:none}}main:not([data-page-archetype="other"]){color:green}.shared{color:black}';
  const result = scopePageStyles(css, "home");
  assert.equal(result, '.shared{color:red}.shared:hover{color:#00f}@media (max-width:600px){main[data-page-archetype=home] .nav.active{display:block}}main:not([data-page-archetype=other]){color:green}.shared{color:#000}');
});

test("retains shared keyframes and custom properties with an unknown page", () => {
  const result = scopePageStyles(':root{--accent:red}@keyframes pulse{from{opacity:0}to{opacity:1}}.open{animation:pulse 1s}main[data-page-archetype=other]{color:red}', "new-page");
  assert.match(result, /--accent:red/);
  assert.match(result, /@keyframes pulse/);
  assert.match(result, /\.open\{animation:pulse 1s\}/);
  assert.doesNotMatch(result, /data-page-archetype/);
});


test("removes absent legacy classes while retaining script states, negation and selector alternatives", () => {
  const source = '<nav class="nav"><button class="toggle"></button></nav> document.documentElement.classList.add("story-motion-ready"); menu.classList.toggle("active");';
  const result = scopePageStyles('.unused{color:red}.nav.active{display:block}.nav:not(.hidden){color:green}.missing,.toggle:focus-visible{outline:2px solid}.story-motion-ready .nav{opacity:1}', 'home', source);
  assert.doesNotMatch(result, /\.unused|\.missing/);
  assert.match(result, /\.nav\.active/);
  assert.match(result, /:not\(\.hidden\)/);
  assert.match(result, /\.toggle:focus-visible/);
  assert.match(result, /\.story-motion-ready/);
});
