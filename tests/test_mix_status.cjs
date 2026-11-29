const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('custom_components/hoffmann_video_ha/frontend/panel.js','utf8');
const Panel=vm.runInNewContext(source+'\nHoffmannVideoHAPanel',{
  HTMLElement:class{},customElements:{get(){return null},define(){}},URLSearchParams,URL,
  window:{location:{search:'',href:'http://homeassistant.local:8123/hoffmann-video',origin:'http://homeassistant.local:8123'}}
});
const p=Object.create(Panel.prototype),controls={},events={};
const audio={src:'',pause(){},removeAttribute(name){if(name==='src')this.src=''},load(){},async play(){},addEventListener(name,cb){events['audio.'+name]=cb;}};
p.$=id=>id==='audio'?audio:(controls[id]??={hidden:true,textContent:'',disabled:false,addEventListener(name,cb){events[id+'.'+name]=cb},setAttribute(){}});
p._hass={connection:{async sendMessagePromise(){return {url:'/media/local/test.mp3?authSig=dummy'}}}};
p._musicById=new Map([
 ['a',{id:'a',title:'Dancing Queen',artist:'ABBA',media_source_id:'media-source://a'}],
 ['b',{id:'b',title:'Daddy Cool',artist:'Boney M.',media_source_id:'media-source://b'}],
 ['c',{id:'c',title:'Test',artist:'',media_source_id:'media-source://c'}]
]);
p._musicQueue=[];p._musicQueueIndex=-1;p._musicPlayingId='';p._musicPlayRequest=0;
p._musicSingle=false;p._musicQueueIsShuffled=false;p._musicShuffle=false;p._musicRepeat='off';
const status=()=>[controls.musicQueueProgress.textContent,controls.musicQueueNext.textContent];
(async()=>{
  p._renderMusicQueueStatus();assert.equal(controls.musicQueueInfo.hidden,true);
  await p._startMusic(p._musicById.get('b'),['b','a','c'],{randomQueue:true});
  assert.equal(controls.musicQueueInfo.hidden,false);
  assert.match(status()[0],/Zufallsmix.*Titel 1 von 3.*noch 2/);
  assert.equal(status()[1],'Als Nächstes: ABBA – Dancing Queen');
  await p._startMusic(p._musicById.get('a'),['b','a','c'],{randomQueue:true});
  assert.match(status()[0],/Titel 2 von 3.*noch 1/);
  assert.equal(status()[1],'Als Nächstes: Interpret unbekannt – Test');
  await p._startMusic(p._musicById.get('c'),['b','a','c'],{randomQueue:true});
  assert.match(status()[0],/Titel 3 von 3.*noch 0/);
  assert.equal(status()[1],'Danach: Wiedergabe endet');
  p._musicRepeat='all';p._renderMusicQueueStatus();
  assert.equal(status()[1],'Als Nächstes: Boney M. – Daddy Cool (Wiederholung)');
  p._musicRepeat='one';p._renderMusicQueueStatus();
  assert.equal(status()[1],'Als Nächstes: Dieser Titel wird wiederholt');
  p._musicRepeat='off';p._musicShuffle=true;p._renderMusicQueueStatus();
  assert.equal(status()[1],'Danach: Wiedergabe endet','Feste Mixreihenfolge trotz Shuffle-Schalter');
  p._stopMusic();assert.equal(controls.musicQueueInfo.hidden,true);
  await p._startMusic(p._musicById.get('a'),['a'],{single:true});
  assert.match(status()[0],/Zufallstitel.*Titel 1 von 1/);
  assert.equal(status()[1],'Danach: Wiedergabe endet');
  p._stopMusic();
  p._musicShuffle=true;
  await p._startMusic(p._musicById.get('a'),['a','b']);
  assert.equal(status()[1],'Als Nächstes: Zufälliger Titel');
  console.log('OK: Zufallsmix-Anzahl, tatsächlicher nächster Titel, Wiederholung, Einzel- und Playlistmodus');
})().catch(e=>{console.error(e);process.exitCode=1});
