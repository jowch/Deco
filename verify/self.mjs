// Are the checks any good? Each broken build must be caught by the checks that claim to cover it.
import path from 'node:path';
import { FAULTS } from './faults.mjs';
export async function self({ build, run, checks, jobs, only }) {
  const todo = FAULTS.filter(f => !only || only.some(o => f.name.includes(o))), missed = []; const get = ids => ids.map(id => checks.find(c => c.id === id) || (() => { throw new Error('faults.mjs names a check that does not exist: ' + id); })());
  // The same checks have to pass on the code as it is, or catching the fault proves nothing
  const base = await run(get([...new Set(todo.flatMap(f => [...f.caught, ...(f.passes || [])]))]), path.join(build(), 'dist'), { jobs }), sound = id => base.find(r => r.id === id).pass, queue = [...todo]; for (const r of base) if (!r.pass) console.log(`(on the current code, ${r.id} fails: ${r.why})`);
  await Promise.all(Array.from({ length: jobs }, async () => { for (let f; (f = queue.shift());) {
    const done = await run(get([...f.caught, ...(f.passes || [])]), path.join(build(f.build, f.file && f), 'dist'), { jobs: 1 }), slip = done.filter(r => f.caught.includes(r.id) && r.pass).map(r => r.id + ' did not notice'), wrong = done.filter(r => f.passes?.includes(r.id) && !r.pass).map(r => r.id + ' should pass here'), unsure = f.caught.filter(id => !sound(id)), all = [...slip, ...wrong];
    if (f.caught.every(id => !sound(id))) all.push('every check it names already fails on the current code, so this proves nothing yet');
    console.log(`${all.length ? 'MISSED' : 'caught'}  ${f.name}${all.length ? '\n        ' + all.join('\n        ') : ''}${unsure.length && !all.length ? `\n        (not counting ${unsure.join(', ')}, which fails on the current code too)` : ''}`); if (all.length) missed.push(f);
  } }));
  console.log(`\n${todo.length - missed.length} of ${todo.length} broken builds caught.`); return missed.length ? 1 : 0;
}
