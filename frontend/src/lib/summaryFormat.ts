/** Block of a weekly summary as shown on the week page (Figma "과목 - 요약본"). */
export type SummaryBlock = { type: 'paragraph'; text: string } | { type: 'list'; items: string[] };
export interface SummarySection { heading: string | null; blocks: SummaryBlock[] }

const headingLine = /^\s*(?:#{1,6}\s+(.+?)\s*#*\s*|\*\*(.+?)\*\*\s*:?\s*|\[(.+?)\]\s*)$/;
const listLine = /^\s*(?:[-*•·]|\d+[.)])\s+(.*)$/;

/**
 * Splits AI summary text into sections. The summary is free text, so this reads the common shapes:
 * markdown or bold headings, "-", "•" and numbered list items, and plain paragraphs.
 * Text before the first heading becomes a section without a heading.
 */
export function parseSummary(text: string): SummarySection[] {
  const sections: SummarySection[] = [{ heading: null, blocks: [] }];
  let paragraph: string[] = [];
  const current = () => sections[sections.length - 1];
  const flush = () => { if (paragraph.length) { current().blocks.push({ type: 'paragraph', text: paragraph.join('\n') }); paragraph = []; } };
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) { flush(); continue; }
    const heading = line.match(headingLine);
    if (heading) { flush(); sections.push({ heading: (heading[1] || heading[2] || heading[3]).trim(), blocks: [] }); continue; }
    const item = line.match(listLine);
    if (item) {
      flush();
      const blocks = current().blocks;
      const last = blocks[blocks.length - 1];
      if (last?.type === 'list') last.items.push(item[1].trim()); else blocks.push({ type: 'list', items: [item[1].trim()] });
      continue;
    }
    // An indented line right after a list item continues that item.
    const last = current().blocks[current().blocks.length - 1];
    if (!paragraph.length && last?.type === 'list' && /^\s+/.test(raw)) { last.items[last.items.length - 1] += '\n' + line.trim(); continue; }
    paragraph.push(line.trim());
  }
  flush();
  return sections.filter((s, i) => i > 0 || s.blocks.length);
}
