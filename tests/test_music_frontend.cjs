const fs=require('node:fs');const vm=require('node:vm');const assert=require('node:assert/strict');
const code=fs.readFileSync('custom_components/hoffmann_video_ha/frontend/panel.js','utf8');
const Panel=vm.runInNewContext(code+'\nHoffmannVideoHAPanel',{
  HTMLElement:class{},customElements:{get(){return false},define(){}},
  URLSearchParams,URL,window:{location:{search:''}}
});
const p=Object.create(Panel.prototype);
p._musicLibrary=[
 {id:'a',title:'Dancing Queen',artist:'ABBA',album:'Arrival',genre:'Disco',dance:'Discofox',bpm:101,rating:4,year:1976},
 {id:'b',title:'Mamma Mia',artist:'ABBA',album:'ABBA',genre:'Pop',dance:'Discofox',bpm:137,rating:3,year:1975},
 {id:'c',title:'Test Song',artist:'Other',album:'Test',genre:'Rock',dance:'Rock',bpm:0,rating:0,year:2009},
];
p._musicPage=0;p._musicPageSize=70;
const values={musicSearch:'',musicArtist:'',musicGenre:'',musicDance:'',musicBpmMin:'',musicBpmMax:'',musicRating:'',musicSort:'title'};
p.$=(k)=>({value:values[k]||''});p._renderMusicRows=()=>{};
p._filterMusic();assert.equal(p._musicFiltered.length,3);
values.musicDance='Discofox';values.musicBpmMin='100';values.musicBpmMax='120';values.musicRating='4';
p._filterMusic();assert.deepEqual(Array.from(p._musicFiltered,x=>x.id),['a']);
values.musicBpmMax='';values.musicRating='';p._filterMusic();assert.equal(p._musicFiltered.length,2);
values.musicSearch='mamma';values.musicBpmMin='';p._filterMusic();assert.deepEqual(Array.from(p._musicFiltered,x=>x.id),['b']);
assert.match(code,/media_source\/resolve_media/);
assert.match(code,/id="musicSection"/);
assert.match(code,/Version 1\.0\.7/);
console.log('OK: Musik-Tabs, Tanz-, BPM-, Bewertungs- und Suchfilter');
