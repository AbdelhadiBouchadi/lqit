// one piece of a Stagehand selector, and how to go on from the element it ends on
export interface XPathHop {
  path: string;
  enter: "frame" | "shadow" | null;
}

const FRAME_STEP = /^i?frame(\[\d+\])?$/i;

// Stagehand 4 writes one XPath across frames and shadow roots: after an iframe[n] step the path goes on
// in that frame's document, and a "//" after an element goes on inside its shadow root
export const splitDeepXPath = (raw: string): XPathHop[] => {
  const xpath = raw.trim().replace(/^xpath=/i, "");
  const hops: XPathHop[] = [];
  let path = "";
  let index = 0;
  while (index < xpath.length) {
    const descendant = xpath.startsWith("//", index);
    index += descendant ? 2 : xpath[index] === "/" ? 1 : 0;
    const end = xpath.indexOf("/", index);
    const step = xpath.slice(index, end === -1 ? xpath.length : end).trim();
    index = end === -1 ? xpath.length : end;
    if (!step) continue;
    let separator = descendant ? "//" : "/";
    // a leading "//" is a plain search from the top; later, it enters a shadow root, whose children follow
    if (descendant && path) {
      hops.push({ path, enter: "shadow" });
      path = "";
      separator = "/";
    }
    path += `${separator}${step}`;
    if (FRAME_STEP.test(step)) {
      hops.push({ path, enter: "frame" });
      path = "";
    }
  }
  if (path || hops.length === 0) hops.push({ path: path || "/", enter: null });
  return hops;
};
