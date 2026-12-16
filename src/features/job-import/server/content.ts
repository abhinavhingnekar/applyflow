import { parseDocument } from "htmlparser2";
import { hasChildren, isTag, isText, type Element, type ParentNode } from "domhandler";
import { cleanDescription, text } from "../values";

export function parseHtml(value: string) {
  return parseDocument(value);
}

export function* elements(parent: ParentNode): Generator<Element> {
  const pending = [...parent.children].reverse();
  while (pending.length) {
    const node = pending.pop()!;
    if (isTag(node)) yield node;
    if (hasChildren(node)) {
      for (let index = node.children.length - 1; index >= 0; index--) pending.push(node.children[index]);
    }
  }
}

export function findElement(parent: ParentNode | undefined, matches: (element: Element) => boolean) {
  if (parent) {
    for (const element of elements(parent)) if (matches(element)) return element;
  }
}

const hiddenTags = new Set(["script", "style", "noscript", "template", "iframe", "svg", "math", "object", "form", "button"]);
const blockTags = new Set(["p", "div", "section", "article", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "tr"]);

function visibleText(parent: ParentNode) {
  type Child = ParentNode["children"][number];
  const pending: (Child | string)[] = [...parent.children].reverse();
  const chunks: string[] = [];
  while (pending.length) {
    const node = pending.pop()!;
    if (typeof node === "string") {
      chunks.push(node);
    } else if (isText(node)) {
      chunks.push(node.data);
    } else if (isTag(node)) {
      if (hiddenTags.has(node.name) || "hidden" in node.attribs || node.attribs["aria-hidden"] === "true") continue;
      if (node.name === "br") { chunks.push("\n"); continue; }
      if (node.name === "li") chunks.push("• ");
      if (blockTags.has(node.name)) pending.push("\n");
      for (let index = node.children.length - 1; index >= 0; index--) pending.push(node.children[index]);
    }
  }
  return chunks.join("");
}

export function elementValue(element: Element | undefined) {
  return element ? text(element.attribs.content ?? visibleText(element)) : undefined;
}

export function elementDescription(element: Element | undefined) {
  return element ? description(element.attribs.content) ?? cleanDescription(visibleText(element)) : undefined;
}

export function description(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const markup = parseHtml(value);
  const decoded = visibleText(markup);
  // Some public feeds escape the description HTML before serializing it as JSON.
  if (!markup.children.some(isTag) && /<\/?(?:p|div|h[1-6]|br|ul|ol|li)\b/i.test(decoded)) {
    return cleanDescription(visibleText(parseHtml(decoded)));
  }
  return cleanDescription(decoded);
}
