// Remark plugin: remove blocks from `markdown_body` that the article page already renders
// from structured frontmatter, so every fact appears exactly once in the HTML:
//   1. every H1 (the page renders `title_h1` as the only <h1>)
//   2. the Answer-First blockquote before the first H2 (rendered from `answer_first_capsule`)
//   3. a trailing disclaimer paragraph and the rule before it (rendered from `disclaimer`)
//   4. an H2 section whose content is only a table (rendered from `comparison_table`)
//   5. the FAQ H2 section (rendered from `faqs` as <details>)

const FAQ_HEADING_RE = /(FAQ|常見問題|問與答|Q\s*&\s*A)/i;
const DISCLAIMER_RE = /^\s*(免責聲明|Disclaimer)/i;
const LEADING_H2_ORDINAL_RE = /^\s*(?:[一二三四五六七八九十百]+[、.．]\s*|\d+[.、．)]\s*)/u;

function stripHeadingOrdinal(headingNode) {
  if (!Array.isArray(headingNode?.children)) return;
  for (const child of headingNode.children) {
    if (child.type === 'text' && typeof child.value === 'string' && child.value.trim()) {
      child.value = child.value.replace(LEADING_H2_ORDINAL_RE, '');
      break;
    }
  }
}

function toText(node) {
  if (!node) return '';
  if (typeof node.value === 'string') return node.value;
  if (Array.isArray(node.children)) return node.children.map(toText).join('');
  return '';
}

const isH2 = (n) => n.type === 'heading' && n.depth === 2;

export default function remarkGeoDedupe() {
  return (tree) => {
    // (1)
    const nodes = tree.children.filter((n) => !(n.type === 'heading' && n.depth === 1));

    // (2)
    const firstH2 = nodes.findIndex(isH2);
    const preambleEnd = firstH2 === -1 ? nodes.length : firstH2;
    const quoteIdx = nodes.slice(0, preambleEnd).findIndex((n) => n.type === 'blockquote');
    if (quoteIdx !== -1) nodes.splice(quoteIdx, 1);

    // (3)
    while (nodes.length > 0) {
      const last = nodes[nodes.length - 1];
      const drop =
        last.type === 'thematicBreak' || (last.type === 'paragraph' && DISCLAIMER_RE.test(toText(last)));
      if (!drop) break;
      nodes.pop();
    }

    // (4)(5)
    const out = [];
    let i = 0;
    while (i < nodes.length) {
      if (!isH2(nodes[i])) {
        out.push(nodes[i]);
        i += 1;
        continue;
      }
      let j = i + 1;
      while (j < nodes.length && !(nodes[j].type === 'heading' && nodes[j].depth <= 2)) j += 1;
      const content = nodes.slice(i + 1, j);
      const isFaq = FAQ_HEADING_RE.test(toText(nodes[i]));
      const isTableOnly = content.length > 0 && content.every((c) => c.type === 'table');
      if (!isFaq && !isTableOnly) {
        stripHeadingOrdinal(nodes[i]);
        out.push(...nodes.slice(i, j));
      }
      i = j;
    }

    tree.children = out;
  };
}
