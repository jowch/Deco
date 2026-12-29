import test from 'node:test';
import assert from 'node:assert/strict';
import { Deck } from '../src/core.js';
import { Figure } from '../src/figure.js';
const G = Figure;
const plain = v => typeof v === 'string' ? v : JSON.stringify(v), eq = (name, a, b) => test(name, () => assert.equal(plain(a), plain(b)));

const im={'p.png':{w:1500,h:1050},'c.png':{w:800,h:1100}},L=t=>{const F=G.parse(t);return Object.assign(F,{L:G.layout(F,im)})};
const A='a b\nc b\n\n[a] p.png\n    crop 3,9 44x37\n    label Control\n[c] p.png\n    crop 3,59 44x37\n[b] group 4:3\n    label Zoom\n    c.png at 0,0 wide 50\n    p.png at 40,5 wide 55\n        crop 50,9 47x38\n        label Inset\n    box 42,10 20x8 20 um';
let f=L(A);eq('bad',f.bad,[]);eq('order',f.L.out.filter(o=>o.cell.name==='b').map(o=>o.k).join(),'group,text,img,img,text,box');eq('crop on inset',f.cells[2].kids[2].crop.l,50);
const near=(a,b)=>Math.abs(a-b)<1.2,abs=(F,n)=>n.box.map(v=>v*100);
eq('label words',G.parse('[a] p.png\n    top label Top view\n    left label Day 1').cells[0].kids.map(k=>k.side+'|'+k.text).join(),'top|Top view,left|Day 1');
eq('swap whole group',G.swap(f,f.cells[0],f.cells[2]).slice(0,7),'b a\nc a');eq('swap touches only map',G.swap(f,f.cells[0],f.cells[2]).slice(7),A.slice(7));
eq('drag inside',G.place(f,f.cells[2].kids[2],[30,10,55]),A.replace('at 40,5','at 30,10'));eq('drag box',G.place(f,f.cells[2].kids[3],[1,2,20,8]),A.replace('box 42,10','box 1,2'));
eq('back',G.restack(f,f.cells[2].kids[2],-1).split('\n').slice(10).join('|'),'    p.png at 40,5 wide 55|        crop 50,9 47x38|        label Inset|    c.png at 0,0 wide 50|    box 42,10 20x8 20 um');
eq('front then back',G.restack(L(G.restack(f,f.cells[2].kids[2],1)),L(G.restack(f,f.cells[2].kids[2],1)).cells[2].kids.at(-1),-1),A);
eq('move group',G.move(f,f.cells[2],f.cells[0],'left').slice(0,11),'b a\n. c\n\n[a');
let u=L(G.ungroup(f,f.cells[2]));eq('ungroup',u.lines.join('|'),'a b d|c b d||[a] p.png|    crop 3,9 44x37|    label Control|[c] p.png|    crop 3,59 44x37|[b] c.png|    label Zoom|[d] p.png|    crop 50,9 47x38|    label Inset|    box 3.6,'+u.lines.at(-1).split(',')[1]);eq('ungroup bad',u.bad,[]);
const P='a b\nc d\n\n[a] p.png\n    label One\n[b] p.png\n[c] c.png\n    crop top 40\n[d] p.png\n';let g=L(P),q=L(G.group(g,[g.cells[0],g.cells[2]]));eq('group map',q.lines.slice(0,2).join('|'),'a b|a d');eq('group bad',q.bad,[]);
for(const [i,o] of [[0,0],[1,2]]){const n=q.cells[0].kids[i],m=g.cells[o];eq('stands still, same relative size',near(n.box[2]/n.box[3],m.box[2]/m.box[3]),true)}
const r0=(g.cells[2].box[1]-g.cells[0].box[1])/g.cells[0].box[2],r1=(q.cells[0].kids[1].box[1]-q.cells[0].kids[0].box[1])/q.cells[0].kids[0].box[2];eq('relative offset kept',Math.abs(r0-r1)<.01,true);
eq('group all merges map',L(G.group(g,g.cells)).lines[0],'a');eq('L-shape refused',G.group(g,g.cells.slice(0,3)),null);
let o=L('a d\nc d\n\n[a] p.png\n[c] c.png\n    crop top 40\n    p.png at 10,10 wide 40\n[d] p.png');let uu=L(G.ungroup(o,o.cells[1]));eq('lift off',uu.lines.join('|'),'a a d|c b d||[a] p.png|[c] c.png|    crop top 40|[b] p.png|[d] p.png');
const z=f.cells[2];eq('crop change',G.crop(f,z.kids[2],{l:0,t:9,r:0,b:0},[45,5,50]),A.replace('at 40,5 wide 55','at 45,5 wide 50').replace('crop 50,9 47x38','crop top 9'));eq('crop new',G.crop(f,z.kids[1],{l:10,t:0,r:0,b:0}),A.replace('wide 50\n','wide 50\n        crop left 10\n'));eq('uncrop',G.crop(f,z.kids[2],{l:0,t:0,r:0,b:0}),A.replace('        crop 50,9 47x38\n',''));
eq('dup inside',G.duplicate(f,z.kids[2]),A.replace('        label Inset\n','        label Inset\n    p.png at 44,9 wide 55\n        crop 50,9 47x38\n        label Inset\n'));let dd=L(G.duplicate(f,f.cells[0]));eq('dup panel',dd.lines.slice(0,2).join('|')+dd.bad.length+dd.cells.length,'a d b|c . b04');eq('dup group',L(G.duplicate(f,z)).bad,[]);eq('box',L(G.addBox(f,z.kids[2])).cells[2].kids[2].kids.length,2);
eq('remove panel',G.remove(g,g.cells[1]).split('\n').slice(0,2).join('|'),'a .|c d');eq('group in group',L('[a] group 1:1\n    group 2:1 at 10,10 wide 50\n        p.png at 0,0 wide 50').L.out.length,3);
eq('errors',G.parse('a b\n\n[a] p.png\n    foo\n    crop x\n[c] p.png at wat').bad.length,5);eq('words panel',L('t t\na b\n\n[t] Both\n[a] p.png\n[b] p.png').L.out[0].text,'Both');
for(const pick of [[0,2],[0,1],[0,1,2,3]]){const q=L(G.group(g,pick.map(i=>g.cells[i])));const back=L(G.ungroup(q,q.cells[0]));eq('group then ungroup '+pick,back.lines.slice(0,2).join('|')+back.bad.length,pick.length===4?'a b|c d0':'a b|c d0');}
eq('hole closes',G.remove(f,f.cells[0]).slice(0,4).trim(),'c b');eq('move closes hole',G.move(f,f.cells[1],f.cells[0],'left').slice(0,6),'c a b\n');
