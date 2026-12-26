import { minify, syntax } from "csso";

// Every page owns one immutable main[data-page-archetype] value. Remove only
// positive selectors rooted in a different value, keeping shared, negated,
// interactive and unfamiliar selectors in their original cascade order.
export function scopePageStyles(source, archetype, usageSources) {
  return minify(source, {
    restructure: false,
    // Keep every literal identifier in the markup, layout and browser scripts.
    // This deliberately over-retains tokens so dynamic menu and form states survive.
    usage: usageSources ? { classes: [...new Set(usageSources.match(/[A-Za-z_][A-Za-z0-9_-]*/g) ?? [])] } : null,
    beforeCompress(ast) {
      syntax.walk(ast, {
        visit: "Rule",
        enter(rule, item, list) {
          if (rule.prelude?.type !== "SelectorList") return;
          rule.prelude.children = rule.prelude.children.filter((selector) => {
            const text = syntax.generate(selector);
            const scope = /^main\[data-page-archetype=(?:"([^"]+)"|'([^']+)'|([^\]]+))\]/.exec(text);
            return !scope || (scope[1] ?? scope[2] ?? scope[3]) === archetype;
          });
          if (rule.prelude.children.isEmpty && list) list.remove(item);
        }
      });
    }
  }).css;
}
