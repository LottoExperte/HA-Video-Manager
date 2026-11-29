const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('custom_components/hoffmann_video_ha/frontend/panel.js','utf8');
const Panel=vm.runInNewContext(src+'\nHoffmannVideoHAPanel',{HTMLElement:class{},customElements:{get(){return null},define(){}},URLSearchParams,URL,window:{location:{search:'',href:'http://homeassistant.local:8123/hoffmann-video',origin:'http://homeassistant.local:8123'}}});
const p=Object.create(Panel.prototype);
const events={},controls={};
const audio={src:'',currentTime:0,pause(){this.pauses=(this.pauses||0)+1},removeAttribute(k){if(k==='src')this.src=''},load(){},async play(){this.plays=(this.plays||0)+1},getAttribute(k){return k==='src'?this.src:null},addEventListener(name,cb){events['audio.'+name]=cb}};
p.$=id=>{if(id==='audio')return audio;return controls[id]??=( {disabled:false,textContent:'',hidden:false,addEventListener(name,cb){events[id+'.'+name]=cb},setAttribute(){}});};
p._hass={connection:{async sendMessagePromise(){return {url:'/media/local/test.mp3?authSig=dummy'}}}};
p._musicLibrary=[];
p._musicFiltered=[{id:'a',title:'A'},{id:'b',title:'B'},{id:'c',title:'C'}];
p._musicById=new Map(p._musicFiltered.map(t=>[t.id,t]));
p._musicPlayRequest=0;p._musicShuffle=false;p._musicRepeat='all';p._musicSingle=false;p._musicQueueIsShuffled=false;
p._initMusic();
async function flush(){await new Promise(setImmediate);}
(async()=>{
 // Zufallstitel: only one file in queue, stop at end even with repeat all.
 events['musicRandom.click']();await flush();
 assert.equal(p._musicQueue.length,1);assert.equal(p._musicSingle,true);
 assert.equal(controls.musicForward.disabled,true);
 const randomId=p._musicPlayingId;
 assert.ok(['a','b','c'].includes(randomId));
 events['audio.ended']();
 assert.equal(p._musicPlayingId,'');assert.equal(p._musicQueue.length,0);
 assert.equal(controls.musicForward.disabled,false);assert.equal(audio.src,'');
 // Mix: complete shuffled queue, once each, then stop if repeat is off.
 p._musicRepeat='off';
 events['musicRandomContinuous.click']();await flush();
 assert.equal(p._musicQueue.length,3);
 assert.equal(new Set(p._musicQueue).size,3);
 assert.equal(p._musicSingle,false);assert.equal(p._musicQueueIsShuffled,true);
 const seen=[];
 for(let i=0;i<3;i++){
   seen.push(p._musicPlayingId);
   events['audio.ended'](); await flush();
 }
 assert.equal(new Set(seen).size,3);
 assert.equal(p._musicPlayingId,'');assert.equal(audio.src,'');
 // Normal playlist behaviour: advancing through a queue is preserved.
 await p._startMusic(p._musicById.get('a'),['a','b','c']);
 events['audio.ended']();await flush();
 assert.equal(p._musicPlayingId,'b');
 console.log('OK: Zufallstitel endet nach einem Lied; Zufallsmix ohne Dopplungen; Playlists bleiben fortlaufend');
})().catch(e=>{console.error(e);process.exitCode=1});
