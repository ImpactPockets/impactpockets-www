import { minify, syntax } from "csso";

// Keep logical aliases and variable-dependent shorthands out of restructuring.
// Their final physical values depend on the live cascade. Treat their containing
// rules, including at-rules, as barriers between independently optimized chunks.
export function optimizeScopedStyles(source) {
  const ast = syntax.parse(source);
  let pending = "";
  let output = "";
  const flush = () => {
    if (pending) output += minify(pending, { restructure: true }).css;
    pending = "";
  };
  ast.children.forEach((node) => {
    let barrier = false;
    syntax.walk(node, {
      enter(item) {
        if (item.type === "Declaration" && (
          item.property.startsWith("--")
          || /(?:^|-)(?:inline|block)(?:-|$)/.test(item.property)
          || ["writing-mode", "direction"].includes(item.property))) barrier = true;
        if (item.type === "Function" && item.name === "var") barrier = true;
      }
    });
    const css = syntax.generate(node);
    if (barrier) {
      flush();
      output += minify(css, { restructure: false }).css;
    } else {
      pending += css;
    }
  });
  flush();
  return output;
}
