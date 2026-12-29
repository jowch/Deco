import fs from 'node:fs';
import path from 'node:path';
// Exit code 0 means nothing got worse: every check passes, or fails exactly as known.json says it does.
export function report(done, { known, checks, TASKS, OUT, build, secs }) {
  const later = new Set(checks.filter(c => c.later).map(c => c.id)), day = done.filter(r => !later.has(r.id)), rest = done.filter(r => later.has(r.id)), good = l => l.filter(r => r.pass).length;
  const news = done.filter(r => !r.pass && !known[r.id]), fixed = done.filter(r => r.pass && known[r.id]), line = r => `- \`${r.id}\` ${r.title}\n  - ${r.why.replace(/\n\s*/g, '\n  - ')}${known[r.id] ? `\n  - Known: ${known[r.id]}` : ''}${r.shot ? `\n  - [screenshot](${r.shot})` : ''}`;
  const o = [`# Deco, measured against TARGET.md`, '', `Built from ${build || 'the working copy'}. ${good(day)} of ${day.length} day-one checks pass${rest.length ? `, and ${good(rest)} of ${rest.length} later ones` : ''}. ${Math.round(secs)} seconds.`, ''];
  if (news.length) o.push(`**${news.length} failing that known.json does not list.**`, ''); if (fixed.length) o.push(`**Now passing, so take out of known.json:** ${fixed.map(r => '`' + r.id + '`').join(', ')}`, '');
  o.push('| | Target | Pass |', '| --- | --- | --- |'); for (const [t, s] of Object.entries(TASKS)) { const l = day.filter(r => r.task === t); if (l.length) o.push(`| ${good(l) === l.length ? '✓' : '✗'} **${t}** | ${s} | ${good(l)}/${l.length} |`); }
  for (const [h, l] of [['Day one, failing', day], ['Later, failing', rest]]) { const f = l.filter(r => !r.pass); if (f.length) o.push('', `## ${h}`, '', ...f.map(line)); }
  fs.writeFileSync(path.join(OUT, 'report.md'), o.join('\n') + '\n'); fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(done, null, 1));
  console.log(`\n${good(day)}/${day.length} day-one checks pass${rest.length ? `, ${good(rest)}/${rest.length} later ones` : ''}, in ${Math.round(secs)} s. ${news.length} new failures.${fixed.length ? ` ${fixed.length} known ones now pass; take them out of known.json: ${fixed.map(r => r.id).join(', ')}.` : ''}\nverify/out/report.md`);
  return news.length || fixed.length ? 1 : 0;
}
