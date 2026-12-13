import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import * as E from '../public/engine.mjs';
function harness(){
 const element={addEventListener(){}};
 const listeners={};
 const context=vm.createContext({E,document:{querySelector:()=>element,addEventListener(name,fn){(listeners[name]??=[]).push(fn);}},localStorage:{setItem(){}},crypto:{randomUUID:()=> 'same-request'},setTimeout(){},AbortSignal});
 const source=fs.readFileSync(new URL('../public/multiplayer.mjs',import.meta.url),'utf8').replace("import * as E from './engine.mjs';",'').replace(/boot\(\);\s*$/,'');
 context.testingListeners=listeners;
 vm.runInContext(source+`\nglobalThis.realRender=render;render=()=>{};notify=()=>{};session={code:'ABCDEFGH',token:'test'};state={code:'ABCDEFGH',version:5,you:0,hand:[{id:'a',rank:8,suit:'clubs'},{id:'b',rank:2,suit:'hearts'}],game:{round:0,turn:0,phase:'play',roundOver:false,players:[{down:false}]}};`,context);
 return code=>vm.runInContext(code,context);
}
test('multiplayer sorting supports rank and suit without changing selected cards',()=>{
 const run=harness();run("selected.add('a');sortMode='rank';sortHand()");assert.equal(run('order.join()'),'b,a');assert.equal(run("selected.has('a')"),true);
 run("sortMode='suit';sortHand()");assert.equal(run('order.join()'),[...run('state.hand')].sort((a,b)=>E.SUITS.indexOf(a.suit)-E.SUITS.indexOf(b.suit)).map(c=>c.id).join());
});
test('a delayed poll cannot overwrite a newer move response',()=>{const run=harness();run('accept({...state,version:4,hand:[]})');assert.equal(run('state.version'),5);assert.equal(run('state.hand.length'),2);});
test('discard retries a version conflict once with the same move ID',async()=>{
 const run=harness();run(`let attempts=[];api=async input=>{if(input.op==='view')return {...state,version:6};attempts.push(input);if(attempts.length===1)throw Object.assign(Error('Conflict'),{status:409});return {...state,version:7,hand:[]};};`);
 assert.equal(await run("move('discard',{card:'a'})"),true);assert.equal(run('attempts.length'),2);assert.equal(run('attempts[1].version'),6);assert.equal(run('attempts[0].requestId===attempts[1].requestId'),true);
});
test('a discard conflict does not retry after the turn changes',async()=>{
 const run=harness();run(`let attempts=0;api=async input=>{if(input.op==='view')return {...state,version:6,game:{...state.game,turn:1}};attempts++;throw Object.assign(Error('Conflict'),{status:409});};`);
 assert.equal(await run("move('discard',{card:'a'})"),false);assert.equal(run('attempts'),1);
});

test('custom multiplayer order preserves selected cards and survives later sorting',()=>{
 const run=harness();run("order=['a','b'];selected.add('a');moveHandCard('a','b',true)");assert.equal(run('order.join()'),'b,a');assert.equal(run('sortMode'),'manual');assert.equal(run("selected.has('a')"),true);assert.equal(run("moveHandCard('missing','a')"),false);
});
test('eight-player round four reserves three groups per player without exposing spectator hand controls',()=>{
 const run=harness();run(`const g=E.newGame(Array.from({length:8},(_,i)=>'P'+i));g.round=3;state={code:'ABCDEFGH',version:1,you:-1,spectator:true,host:false,hostId:0,members:[],hand:[],game:{...g,stockCount:g.stock.length,discard:g.discard.at(-1),players:g.players.map(p=>({...p,count:p.hand.length}))}};lastSignature='';realRender();`);
 assert.equal(run("(root.innerHTML.match(/class=\"owner-panel/g)||[]).length"),8);
 assert.equal(run("(root.innerHTML.match(/data-slots=\"3\"/g)||[]).length"),8);
 assert.equal(run("root.innerHTML.includes('Spectator view')"),true);assert.equal(run("root.innerHTML.includes('data-action=\"discard\"')"),false);
});

test('unchanged lobby polls do not replace buttons while someone is tapping',()=>{const run=harness();run("state.status='waiting';let paints=0;waiting=()=>paints++;lastSignature='';realRender();realRender();");assert.equal(run('paints'),1);run('state.version++;realRender()');assert.equal(run('paints'),2);});

test('the recovery dialog submit is intercepted outside the game root',async()=>{const run=harness();run("let prevented=false,recovered=null;globalThis.FormData=class{get(){return 'private-code'}};recoverSeat=async value=>{recovered=value;};");await run("testingListeners.submit[0]({target:{id:'recovery-form'},preventDefault(){prevented=true;}})");assert.equal(run('prevented'),true);assert.equal(run('recovered'),'private-code');});
