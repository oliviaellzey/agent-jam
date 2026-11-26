import { FAIR } from './config.ts';
import type { Company } from './types.ts';

/** Plain-text version of My List for copy / email (name, booth, website, LinkedIn). */
export function exportText(companies: Company[], visited: (id: string) => boolean = () => false): string {
  const lines = [`My ${FAIR.name} ${FAIR.year} list (${FAIR.dateLabel})`, ''];
  companies.forEach((c, i) => {
    lines.push(`${i + 1}. ${c.name}${c.boothNumber ? ` (Booth ${c.boothNumber})` : ''}${visited(c.id) ? ' ✓ visited' : ''}`);
    if (c.websiteUrl) lines.push(`   Website: ${c.websiteUrl}`);
    if (c.linkedinCompanyUrl) lines.push(`   LinkedIn: ${c.linkedinCompanyUrl}`);
    for (const r of c.reps) lines.push(`   Met: ${r.name}${r.title ? `, ${r.title}` : ''}${r.linkedinUrl ? ` (${r.linkedinUrl})` : ''}`);
  });
  lines.push('', 'Book coffee chats after the fair through CMC.');
  return lines.join('\n');
}
