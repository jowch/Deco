import test from 'node:test';
import assert from 'node:assert/strict';
import { Deck } from '../src/core.js';
import { Figure } from '../src/figure.js';
const D = Deck, G = Figure;
const plain = v => typeof v === 'string' ? v : JSON.stringify(v), eq = (name, a, b) => test(name, () => assert.equal(plain(a), plain(b)));

const m=(t,f)=>t.length*.5*parseFloat(f.match(/(\d+)px/)[1]),im={'a.png':{w:15,h:10},'b.png':{w:10,h:10}},sol=s=>D.solve(D.parse(s)[0],{measure:m,images:im});
const B='a b\n\n[a] a.png\n    crop 3,9 44x37\n    label Control[^s]\n[b] group 4:3\n    b.png at 0,0 wide 60\n    box 1,1 20x10 hi\n    box 1,50 5x5',S='# T\n\n- text\n\n{left 2/3}\n```figure\n'+B+'\n```\n\nafter\n\n[^s]: Ref\n';
let P=D.parse(S),c=P[0].cells;eq('cells',c.map(x=>D.isFig(x)),[false,false,true,false]);eq('ref',P[0].refs.length,1);eq('inner',S.slice(...c[2].figs[0][0].inner),B);
let R=sol(S);eq('warn',R.warnings,[]);const N=R.nodes.filter(n=>n.item);eq('kinds',N.map(n=>n.kind).join(),'img,text,zone,img,text,box');eq('inside left 2/3',N.every(n=>n.x>=63&&n.x+n.w<=64+770&&n.y>=55&&n.y+n.h<=665),true);
eq('ratio',Math.abs(N[0].w/N[0].h-(15*44)/(10*37))<.01,true);eq('sup',N[1].paras[0].runs.map(r=>r.t+(r.sup||'')).join(),'Control,11');
eq('move whole',D.setPlaces(S,[{cell:c[2],g:null}]).src,S.replace('{left 2/3}\n',''));eq('place',D.place(S.replace('{left 2/3}\n',''),D.parse(S.replace('{left 2/3}\n',''))[0].cells[2],D.tagToGrid(D.parseTag('left 2/3'))).src,S);
eq('remove',D.remove(S,[c[2]]).src.includes('figure'),false);eq('set',D.setFigure(S,c[2],'X').src,S.replace(B,'X'));eq('set span',(q=>q.src.slice(q.from,q.to))(D.setFigure(S,c[2],'X')),'{left 2/3}\n```figure\nX\n```');
let u=D.parse('# a\n\n```figure\na\n\n[a] a.png\n## next\n\nhi');eq('unclosed',[u.length,u[0].cells[1].figs[0][0].figure.bad.length,u[1].cells.length],[2,1,2]);
for(const t of ['```figure\n```','```figure','```figure\n\n\n```','# a\n```figure\n[a] a.png\n```','{full}\n```figure\n[a] a.png\n```','```js\n```figure\nx\n```'])try{sol(t);eq('no crash '+JSON.stringify(t),1,1)}catch(e){eq('no crash '+t,e.message,1)}
// trims on the line above
const C='# T\n\n{right 1/2}\n{crop top 20 | crop 3,9 44x37}\n![A](a.png) ![B](b.png)\nx | y\n{| crop left 5}\n![B](b.png) ![A](a.png)\n';c=D.parse(C)[0].cells;eq('one cell',c.length,2);eq('trims',c[1].figs.map(r=>r.map(f=>f.crop&&D.cropToTag(f.crop))),[['crop top 20','crop 3,9 44x37'],[null,'crop left 5']]);eq('caps',c[1].figs[0].map(f=>f.cap),['x','y']);eq('grid',c[1].grid.w,6);
eq('set trim',D.setCrop(C,c[1],{ri:0,ci:0},null).src,C.replace('{crop top 20 |','{|'));eq('trim one of two',D.setCrop(C,c[1],{ri:0,ci:1},null).src,C.replace(' | crop 3,9 44x37',''));
eq('old form read, new written',D.setCrop('![A](a.png) {crop top 5} ![B](b.png)',D.parse('![A](a.png) {crop top 5} ![B](b.png)')[0].cells[0],{ri:0,ci:1},{l:1,t:1,r:1,b:0}).src,'{crop top 5 | crop 1,1 98x99}\n![A](a.png) ![B](b.png)');
eq('text then trims',D.parse('hello\n{crop top 5}\n![A](a.png)')[0].cells.map(x=>!!x.figs),[false,true]);eq('too many',D.parse('{crop top 5 | crop top 6}\n![A](a.png)')[0].unknown.length,1);
const f=D.toFigure(C,c[1]);eq('to figure',f.put,'{right 1/2}\n```figure\na b\nc d\n\n[a] a.png\n    crop top 20\n    label x\n[b] b.png\n    crop 3,9 44x37\n    label y\n[c] b.png\n[d] a.png\n    crop left 5\n```');eq('to figure ok',sol(f.src).warnings,[]);
const T='![A](a.png) ![B](b.png)\n![A](a.png)\nwhole';eq('uneven',D.toFigure(T,D.parse(T)[0].cells[0]).src,'```figure\na b\nc c\n\n[a] a.png\n[b] b.png\n[c] a.png\n    label whole\n```');
const F1='```figure\n[a] a.png\n```\n';eq('add to mapless',D.addPictures(F1,D.parse(F1)[0],D.imageTokens('![B](b.png) ![A](a.png)')).src,'```figure\na b c\n\n[a] a.png\n[b] b.png\n[c] a.png\n```\n');
const E='```figure\n```\n';eq('add to empty',D.addPictures(E,D.parse(E)[0],D.imageTokens('![B](b.png)')).src,'```figure\na\n\n[a] b.png\n```\n');
