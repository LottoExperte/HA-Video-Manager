/**
 * Hoffmann Medien-Manager Home Assistant V1.0.8
 * No AI, no images, no user management, no external servers.
 * Uses authenticated Home Assistant WebSocket and a fresh media-source URL per play.
 */
class HoffmannVideoHAPanel extends HTMLElement {
  // Extensions are explicit: .nfo, subtitles and pictures never appear as films.
  static FORMAT_GROUPS = [
    {id:'avi', label:'AVI', extensions:['avi']},
    {id:'mpg', label:'MPG/MPEG', extensions:['mpg','mpeg','m2v']},
    {id:'mp4', label:'MP4/M4V', extensions:['mp4','m4v']},
    {id:'mkv', label:'MKV', extensions:['mkv']},
    {id:'ts', label:'TS', extensions:['ts']},
    {id:'m2ts', label:'M2TS/MTS', extensions:['m2ts','mts','m2t','trp','tp']},
    {id:'mov', label:'MOV', extensions:['mov']},
    {id:'wmv', label:'WMV', extensions:['wmv']},
    {id:'webm', label:'WEBM', extensions:['webm']},
    {id:'flv', label:'FLV', extensions:['flv']},
    {id:'vob', label:'VOB', extensions:['vob']},
    {id:'3gp', label:'3GP', extensions:['3gp']},
  ];
  static VIDEO_EXTENSIONS = new Set(HoffmannVideoHAPanel.FORMAT_GROUPS.flatMap(g=>g.extensions));
  static FORMAT_STORAGE_KEY = 'hoffmann_video_ha.selected_formats.v1';
  static extensionOf(movie) {
    const ext = String(movie.extension || String(movie.filename||'').split('.').pop()).trim().toLowerCase().replace(/^\./,'');
    return ext;
  }
  static groupForExtension(extension) {
    const ext=String(extension||'').toLowerCase().replace(/^\./,'');
    return HoffmannVideoHAPanel.FORMAT_GROUPS.find(g=>g.extensions.includes(ext))?.id || null;
  }
  constructor() {
    super();
    this.attachShadow({mode:'open'});
    this._hass = null;
    this._ready = false;
    this._started = false;
    this._library = [];
    this._filtered = [];
    this._page = 0;
    this._pageSize = 70;
    this._genres = [];
    this._busy = false;
    this._lastRandomId = null;
    this._detailFilm = null;
    this._musicLibrary=[];
    this._musicFiltered=[];
    this._musicById=new Map();
    this._musicPage=0;
    this._musicPageSize=70;
    this._musicBusy=false;
    this._musicLoaded=false;
    this._musicPlaylists=[];
    this._musicPlaylistId='standard';
    this._musicQueue=[];
    this._musicQueueIndex=-1;
    this._musicPlayingId='';
    this._musicPlayRequest=0;
    this._musicShuffle=false;
    this._musicRepeat='off';
    this._musicSingle=false;
    this._musicQueueIsShuffled=false;
    this._activeTab=new URLSearchParams(window.location.search).get('tab')==='musik'?'musik':'video';
    // Only a local display preference; the central media catalog remains untouched.
    this._selectedFormats = new Set(HoffmannVideoHAPanel.FORMAT_GROUPS.map(g=>g.id));
    try {
      const saved=JSON.parse(localStorage.getItem(HoffmannVideoHAPanel.FORMAT_STORAGE_KEY)||'null');
      if(Array.isArray(saved)) {
        const allowed=new Set(HoffmannVideoHAPanel.FORMAT_GROUPS.map(g=>g.id));
        this._selectedFormats=new Set(saved.filter(id=>allowed.has(id)));
      }
    } catch { /* Private browsing or storage may be unavailable. */ }
  }
  set hass(value) {
    this._hass = value;
    if (this.isConnected && this._ready && !this._started) {
      this._started = true;
      void this._load(false);
      if(this._activeTab==='musik')void this._loadMusic(false);
    }
  }
  get hass() { return this._hass; }
  connectedCallback() {
    if (!this._ready) this._init();
    if(this._hass && !this._started) {
      this._started = true;
      void this._load(false);
      if(this._activeTab==='musik')void this._loadMusic(false);
    }
  }
  disconnectedCallback() {
    this._stopPlayer();
    if(this._ready){this.$('audio').pause();this.$('audio').removeAttribute('src');}
    if(this._escHandler)window.removeEventListener('keydown',this._escHandler);
  }
  _init() {
    const s = this.shadowRoot;
    s.innerHTML = `
<style>
:host{display:block;height:100%;color:var(--primary-text-color,#202630);background:var(--primary-background-color,#fff);font:14px/1.45 system-ui,-apple-system,Segoe UI,Arial,sans-serif}
*{box-sizing:border-box}button,input,select{font:inherit}button{cursor:pointer}button:disabled{opacity:.55;cursor:wait}
main{max-width:1600px;margin:0 auto;padding:18px 20px 30px}
header{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px}
h1{font-size:22px;line-height:1.25;margin:0;font-weight:650}.header-actions{display:flex;flex-wrap:wrap;gap:8px}.muted{color:var(--secondary-text-color,#707782)}.meta{font-size:12px;min-height:19px}
.toolbar{display:flex;gap:9px;flex-wrap:wrap;align-items:center;padding:11px 0 14px}.toolbar input,.toolbar select{border:1px solid var(--divider-color,#d2d7dc);color:var(--primary-text-color,#1e2630);background:var(--card-background-color,#fff);border-radius:7px;padding:9px 11px;min-height:39px}
.toolbar input{flex:1 1 270px;min-width:150px}.toolbar select{flex:0 1 auto;max-width:220px}
.formatbar{display:flex;align-items:center;gap:9px;flex-wrap:wrap;border-top:1px solid var(--divider-color,#d2d7dc);border-bottom:1px solid var(--divider-color,#d2d7dc);padding:9px 0;margin-bottom:9px}
.formatbar strong{font-size:13px;white-space:nowrap}.format-options{display:flex;gap:5px 12px;flex-wrap:wrap;align-items:center;flex:1 1 450px}
.format-option{display:inline-flex;gap:5px;align-items:center;font-size:12px;white-space:nowrap;cursor:pointer;user-select:none}
.format-option input{margin:0;accent-color:var(--primary-color,#1976d2);width:15px;height:15px;cursor:pointer}
.format-option .format-number{color:var(--secondary-text-color,#707782);font-size:11px}
.formatbar .button{min-height:29px;padding:4px 10px;font-size:12px}
.button{border:1px solid var(--divider-color,#c7ccd1);color:var(--primary-text-color,#1e2630);background:var(--card-background-color,#fff);border-radius:7px;padding:8px 11px;min-height:36px;white-space:nowrap}
.button:hover{background:var(--secondary-background-color,#eef1f4)}.primary{color:var(--text-primary-color,#fff);background:var(--primary-color,#1976d2);border-color:var(--primary-color,#1976d2)}.primary:hover{filter:brightness(.92);background:var(--primary-color,#1976d2)}
.count{padding:6px 0 11px;font-size:13px;color:var(--secondary-text-color,#66717e)}.status{min-height:23px;font-size:13px}.status.error{color:var(--error-color,#c62828)}
.table-wrap{border:1px solid var(--divider-color,#d8dfe5);border-radius:8px;overflow:auto;background:var(--card-background-color,#fff)}
table{width:100%;border-collapse:collapse;min-width:680px}th{text-align:left;font-size:12px;background:var(--secondary-background-color,#f1f4f6);padding:10px 12px;color:var(--secondary-text-color,#5e6775);font-weight:650;white-space:nowrap}
td{border-top:1px solid var(--divider-color,#e4e7ec);padding:8px 12px;vertical-align:middle}tbody tr:hover{background:var(--secondary-background-color,#f6f8fa)}
.name{font-weight:600}.sub{font-size:11px;color:var(--secondary-text-color,#717b88);white-space:normal;overflow-wrap:anywhere}.nowrap{white-space:nowrap}.actions{display:flex;gap:5px;justify-content:end}.actions button{padding:6px 9px;min-height:32px}.tiny{font-size:11px}
.paging{display:flex;justify-content:center;align-items:center;gap:14px;padding:16px 0}.paging button{min-width:90px}.empty{padding:30px;text-align:center;color:var(--secondary-text-color,#66717e)}
dialog{background:var(--card-background-color,#fff);color:var(--primary-text-color,#202630);border:1px solid var(--divider-color,#ccc);border-radius:10px;max-width:min(720px,calc(100vw - 24px));width:650px;max-height:85vh;overflow:auto;box-shadow:0 10px 50px #0004;padding:20px}dialog::backdrop{background:#0009}
dialog h2{font-size:20px;margin:0 30px 13px 0}.detail{display:grid;grid-template-columns:125px minmax(0,1fr);gap:8px 14px;margin:12px 0}.detail dt{font-weight:650;color:var(--secondary-text-color,#67707c)}.detail dd{margin:0;overflow-wrap:anywhere}.plot{white-space:pre-wrap;line-height:1.55}.detail-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:15px}
a{color:var(--primary-color,#1976d2)}
.overlay{position:fixed;inset:0;z-index:1000;background:#000e;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px 12px 25px;gap:12px;color:#fff}
.overlay[hidden], [hidden]{display:none!important}.playerbar{width:min(1200px,96vw);display:flex;justify-content:space-between;align-items:center;gap:10px}.playerbar strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
video{display:block;width:min(1200px,96vw);max-height:calc(100vh - 130px);background:#000}.overlay button{color:#fff;background:#333;border:1px solid #777;border-radius:7px;padding:8px 13px}.playerror{font-size:13px;text-align:center;color:#ffe6c0;max-width:900px}
@media(max-width:750px){table{min-width:0}main{padding:12px 9px 25px}h1{font-size:19px}th,td{padding:8px}.toolbar{gap:6px}.toolbar input{flex-basis:100%}.actions button{font-size:12px}.hide-sm{display:none}}

.media-tabs{display:flex;gap:8px;margin:12px 0 4px;flex-wrap:wrap}
.media-tabs button{font-weight:650;padding:10px 20px;border-radius:8px;border:1px solid var(--divider-color,#ccc);background:var(--card-background-color,#fff);color:var(--primary-text-color,#333);cursor:pointer}
.media-tabs button[aria-selected="true"]{background:var(--primary-color,#1976d2);color:white;border-color:var(--primary-color,#1976d2)}
.music-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,350px);gap:16px;align-items:start}
.music-playlist{border:1px solid var(--divider-color,#ddd);border-radius:8px;padding:12px;background:var(--card-background-color,#fff)}
.music-playlist h2{font-size:16px;margin:0 0 10px}
.music-playlist select{max-width:100%;min-width:130px}
.music-playlist-actions{display:flex;flex-wrap:wrap;gap:6px;margin:9px 0}
.music-pl-items{max-height:420px;overflow:auto;list-style:none;padding:0;margin:0}
.music-pl-items li{display:flex;gap:6px;align-items:center;border-top:1px solid var(--divider-color,#eee);padding:6px 0}
.music-pl-items li .pltitle{flex:1;min-width:0;overflow-wrap:anywhere;font-size:12px}
.music-pl-items .button{padding:3px 6px;min-height:27px}
.music-player{position:sticky;bottom:0;background:var(--card-background-color,#fff);border-top:1px solid var(--divider-color,#ddd);padding:12px 16px;box-shadow:0 -2px 7px #0001;z-index:3}
.music-player audio{width:100%;margin-top:6px;min-height:42px}
.music-player-controls{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.music-player-controls .now{flex:1;min-width:170px;overflow-wrap:anywhere;font-size:13px}
.music-queue-info{display:flex;align-items:baseline;gap:4px 16px;flex-wrap:wrap;margin:8px 0 2px;padding:7px 10px;border-radius:7px;background:var(--secondary-background-color,#f2f4f6);font-size:12px}
.music-queue-info[hidden]{display:none}
.music-queue-progress{font-weight:650;white-space:nowrap}
.music-queue-next{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}
.music-buttons{display:flex;gap:6px;flex-wrap:wrap}
.music-buttons button{padding:5px 9px;min-height:30px}
.music-controls{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin-bottom:10px}
.music-controls input,.music-controls select{max-width:100%;border:1px solid var(--divider-color,#ddd);border-radius:7px;padding:8px;background:var(--card-background-color,#fff);color:var(--primary-text-color,#222);min-height:38px}
.music-controls input[type=search]{flex:1 1 220px}
.music-controls input[type=number]{max-width:88px}
.music-controls select{max-width:180px}
.music-muted{color:var(--secondary-text-color,#777);font-size:12px}
@media(max-width:980px){.music-layout{grid-template-columns:minmax(0,1fr)}}
</style>
<main>
 <header><div><h1>Hoffmann Medien-Manager</h1><div class="meta muted">Version 1.0.8 · Home Assistant · Videos und Musik aus „Meine Medien“</div></div>
 <div class="header-actions" id="videoHeaderActions"><button type="button" id="random" class="button" disabled title="Zufallsfilm aus den aktuellen Such- und Filterergebnissen auswählen">🎲 Zufallsfilm</button><button type="button" id="scan" class="button">↻ Filme neu einlesen</button></div></header>
 <nav class="media-tabs" role="tablist" aria-label="Medienart"><button type="button" id="tabVideo" role="tab" aria-selected="true">🎬 Videos</button><button type="button" id="tabMusic" role="tab" aria-selected="false">♫ Musik</button><a class="button" href="/" title="Zurück zum Home-Assistant-Dashboard">⌂ Dashboard</a></nav>
 <section id="videoSection" role="tabpanel">
 <div id="status" class="status muted" role="status">Katalog wird geladen …</div>
 <div class="toolbar">
  <input type="search" id="search" aria-label="Film suchen" placeholder="Film suchen (Titel, Jahr, Genre, Darsteller, Ordner) …" autocomplete="off">
  <select id="genre" aria-label="Genre"><option value="">Alle Genres</option></select>
  <select id="seen" aria-label="Gesehen"><option value="">Alle Filme</option><option value="unseen">Noch nicht gesehen</option><option value="seen">Schon gesehen</option><option value="favorites">Favoriten</option><option value="nfo">Mit NFO</option><option value="no-nfo">Ohne NFO</option></select>
  <select id="rating" aria-label="Mindestbewertung" title="Filme nach Mindestbewertung filtern"><option value="">Alle Bewertungen</option><option value="rated">Mit Bewertung</option><option value="unrated">Ohne Bewertung</option><option value="5">Ab 5,0 Punkten</option><option value="6">Ab 6,0 Punkten</option><option value="6.5">Ab 6,5 Punkten</option><option value="7">Ab 7,0 Punkten</option><option value="7.5">Ab 7,5 Punkten</option><option value="8">Ab 8,0 Punkten</option><option value="8.5">Ab 8,5 Punkten</option><option value="9">Ab 9,0 Punkten</option><option value="9.5">Ab 9,5 Punkten</option></select>
  <select id="ratingSource" aria-label="Bewertungsquelle" title="KI-Schätzungen von echten IMDb-Bewertungen unterscheiden"><option value="">Alle Bewertungsquellen</option><option value="imdb">Nur IMDb-Bewertungen</option><option value="no-ai">Ohne KI-Schätzungen</option></select>
  <select id="duration" aria-label="Laufzeitbereich" title="Filme nach Laufzeitbereichen filtern (bei 30, 60, 90 und 180 Minuten inklusive der kürzeren Gruppe)"><option value="">Alle Laufzeiten</option><option value="0-30">0–30 Minuten</option><option value="30-60">30–60 Minuten</option><option value="60-90">60–90 Minuten</option><option value="90-180">90–180 Minuten</option><option value="over180">Über 180 Minuten</option><option value="unknown">Laufzeit unbekannt</option></select>
  <select id="sort" aria-label="Sortieren"><option value="title">Titel A–Z</option><option value="year-desc">Jahr absteigend</option><option value="year-asc">Jahr aufsteigend</option><option value="folder">Ordner</option><option value="rating-desc">Bewertung absteigend</option><option value="duration-asc">Laufzeit aufsteigend</option></select>
 </div>
 <div class="formatbar" aria-label="Videoformate filtern">
   <strong>Dateiformate:</strong>
   <div id="formats" class="format-options" role="group" aria-label="Videoformate auswählen"></div>
   <button type="button" id="formatsAll" class="button" title="Alle Videoformate anzeigen">Alle</button>
 </div>
 <div id="count" class="count"></div>
 <div class="table-wrap"><table><thead><tr><th>Film</th><th>Jahr</th><th class="hide-sm">Genre</th><th>Bewertung</th><th class="hide-sm">Laufzeit</th><th class="hide-sm">Ordner</th><th style="text-align:right">Aktion</th></tr></thead><tbody id="rows"></tbody></table><div id="empty" class="empty" hidden>Keine Filme gefunden.</div></div>
 <div class="paging" id="paging"><button type="button" id="prev" class="button">← Zurück</button><span id="pageinfo"></span><button type="button" id="next" class="button">Weiter →</button></div>
 </section>
 <section id="musicSection" role="tabpanel" hidden>
 <div class="header-actions" style="justify-content:flex-end;margin:9px 0"><button type="button" id="musicRandom" class="button" title="Einen zufällig ausgewählten Titel abspielen und danach stoppen">🎲 Zufallstitel (1 Lied)</button><button type="button" id="musicRandomContinuous" class="button" title="Alle gefilterten Titel in zufälliger Reihenfolge abspielen">🔀 Zufallsmix</button><button type="button" id="musicScan" class="button">↻ Musik neu einlesen</button></div>
 <div id="musicStatus" class="status muted" role="status">Musikbibliothek wird beim ersten Öffnen geladen …</div>
 <div class="music-controls">
  <input type="search" id="musicSearch" placeholder="Titel, Interpret, Album oder Ordner suchen …" aria-label="Musik suchen">
  <select id="musicArtist" aria-label="Interpret"><option value="">Alle Interpreten</option></select>
  <select id="musicGenre" aria-label="Musikgenre"><option value="">Alle Genres</option></select>
  <select id="musicDance" aria-label="Tanzart"><option value="">Alle Tanzarten</option></select>
  <label class="music-muted">BPM von <input id="musicBpmMin" type="number" min="0" max="400" placeholder="0" aria-label="BPM mindestens"></label>
  <label class="music-muted">bis <input id="musicBpmMax" type="number" min="0" max="400" placeholder="400" aria-label="BPM höchstens"></label>
  <select id="musicRating" aria-label="Mindestbewertung"><option value="">Alle Bewertungen</option><option value="rated">Mit Bewertung</option><option value="3">Ab 3 Sternen</option><option value="4">Ab 4 Sternen</option><option value="5">5 Sterne</option></select>
  <select id="musicSort" aria-label="Musik sortieren"><option value="title">Titel A–Z</option><option value="artist">Interpret</option><option value="album">Album</option><option value="year">Jahr (neu zuerst)</option><option value="bpm">BPM</option><option value="rating">Bewertung</option></select>
 </div>
 <div class="music-layout">
  <div>
   <div id="musicCount" class="count"></div>
   <div class="table-wrap"><table><thead><tr><th>Titel / Interpret</th><th class="hide-sm">Album</th><th class="hide-sm">Tanz / BPM</th><th>Bew.</th><th class="hide-sm">Dauer</th><th style="text-align:right">Aktion</th></tr></thead><tbody id="musicRows"></tbody></table><div id="musicEmpty" class="empty" hidden>Keine Musiktitel gefunden. Musikordner und Filter prüfen.</div></div>
   <div class="paging" id="musicPaging"><button type="button" id="musicPrev" class="button">← Zurück</button><span id="musicPageInfo"></span><button type="button" id="musicNext" class="button">Weiter →</button></div>
  </div>
  <aside class="music-playlist"><h2>Playlists</h2><div class="music-controls"><select id="playlistSelect" aria-label="Playlist auswählen"></select></div>
   <div class="music-playlist-actions"><button type="button" id="playlistNew" class="button">＋ Neu</button><button type="button" id="playlistRename" class="button">Umbenennen</button><button type="button" id="playlistDelete" class="button">Löschen</button><button type="button" id="playlistClear" class="button">Leeren</button></div>
   <div class="music-playlist-actions"><button type="button" id="playlistPlay" class="button primary">▶ Playlist abspielen</button></div>
   <div id="playlistCount" class="music-muted"></div><ol class="music-pl-items" id="playlistRows"></ol>
   <p class="music-muted">Playlists werden zentral in Home Assistant gespeichert und sind für angemeldete HA-Benutzer gemeinsam sichtbar. Quelldateien bleiben unverändert.</p>
  </aside>
 </div>
 </section>
</main>
<div id="musicDock" class="music-player" hidden>
 <div class="music-player-controls"><strong class="now" id="musicNow">Keine Musik ausgewählt</strong><div class="music-buttons"><button type="button" class="button" id="musicBack">⏮</button><button type="button" class="button" id="musicPlayPause">▶/⏸</button><button type="button" class="button" id="musicForward">⏭</button><button type="button" class="button" id="musicShuffle">🔀 Aus</button><button type="button" class="button" id="musicRepeat">🔁 Aus</button><button type="button" class="button" id="musicStop">■ Stopp</button></div></div>
 <div id="musicQueueInfo" class="music-queue-info" role="status" aria-live="polite" hidden><span id="musicQueueProgress" class="music-queue-progress"></span><span id="musicQueueNext" class="music-queue-next"></span></div>
 <audio id="audio" controls preload="metadata"></audio><div id="musicPlayerError" class="music-muted" role="status"></div>
</div>
<dialog id="details"><h2 id="detailTitle"></h2><dl class="detail" id="detailFields"></dl><div class="plot" id="detailPlot"></div><div class="detail-foot"><a id="imdbLink" target="_blank" rel="noopener noreferrer" hidden>IMDb öffnen</a><button type="button" class="button primary" id="detailPlay">▶ Abspielen</button><button type="button" class="button" id="detailClose">Schließen</button></div></dialog>
<div id="overlay" class="overlay" hidden><div class="playerbar"><strong id="playerTitle"></strong><button type="button" id="playerClose">✕ Schließen</button></div><video id="player" controls playsinline preload="metadata"></video><div id="playerror" class="playerror"></div></div>`;
    this._ready = true;
    this.$ = (id) => s.getElementById(id);
    this.$('tabVideo').addEventListener('click',()=>this._switchTab('video'));
    this.$('tabMusic').addEventListener('click',()=>this._switchTab('musik'));
    this._initMusic();
    this._switchTab(this._activeTab, false);
    this.$('scan').addEventListener('click',()=>void this._load(true));
    this.$('search').addEventListener('input',()=>this._applyFilters());
    this.$('genre').addEventListener('change',()=>this._applyFilters());
    this.$('seen').addEventListener('change',()=>this._applyFilters());
    this.$('rating').addEventListener('change',()=>{
      // Source filtering cannot apply to movies without any rating.
      this.$('ratingSource').disabled=this.$('rating').value==='unrated';
      this._applyFilters();
    });
    this.$('ratingSource').addEventListener('change',()=>this._applyFilters());
    this.$('sort').addEventListener('change',()=>this._applyFilters());
    this.$('duration').addEventListener('change',()=>this._applyFilters());
    this.$('random').addEventListener('click',()=>this._pickRandomFilm());
    this.$('formatsAll').addEventListener('click',()=>{
      this._selectedFormats=new Set(HoffmannVideoHAPanel.FORMAT_GROUPS.map(g=>g.id));
      this._saveFormatSelection();this._renderFormatFilters();this._applyFilters();
    });
    this.$('prev').addEventListener('click',()=>{this._page=Math.max(0,this._page-1);this._renderRows();});
    this.$('next').addEventListener('click',()=>{this._page++;this._renderRows();});
    this.$('detailClose').addEventListener('click',()=>this.$('details').close());
    this.$('detailPlay').addEventListener('click',()=>{const selected=this._detailFilm;this.$('details').close();if(selected)void this._play(selected);});
    this.$('playerClose').addEventListener('click',()=>this._stopPlayer());
    this.$('overlay').addEventListener('click',(e)=>{if(e.target===this.$('overlay'))this._stopPlayer();});
    this.$('player').addEventListener('error',()=>{if(!this.$('overlay').hidden)this.$('playerror').textContent='Dieses Videoformat wird von diesem Browser eventuell nicht unterstützt. Prüfe, ob derselbe Film unter Home Assistant → Medien abgespielt wird.';});
    this.$('player').addEventListener('loadeddata',()=>this.$('playerror').textContent='');
    this._escHandler=e=>{if(e.key==='Escape'&&!this.$('overlay').hidden)this._stopPlayer();};
    window.addEventListener('keydown',this._escHandler);
  }
  async _load(refresh) {
    if(!this._hass||this._busy)return;
    this._busy=true;
    const btn=this.$('scan');btn.disabled=true;
    this._setStatus(refresh?'Lese Filmordner und NFO-Dateien neu ein …':'Lade zentralen Filmkatalog …');
    try {
      const data=await this._hass.connection.sendMessagePromise({type:'hoffmann_video_ha/library',refresh:Boolean(refresh)});
      if(!Array.isArray(data.movies))throw Error('Die Serverantwort enthält keine Filmliste.');
      // Keep the table video-only even if an older cache or upstream API returns sidecars.
      const minBytes=Number(data.min_video_bytes)||0;
      this._library=data.movies.filter(m=>
        HoffmannVideoHAPanel.VIDEO_EXTENSIONS.has(HoffmannVideoHAPanel.extensionOf(m))
        && !String(m.filename||'').startsWith('.')
        && (m.size_bytes == null || m.size_bytes >= minBytes));
      this._genres=[...new Set(this._library.flatMap(m=>Array.isArray(m.genres)?m.genres:[]))]
        .filter(Boolean).sort((a,b)=>a.localeCompare(b,'de'));
      const genre=this.$('genre');const previous=genre.value;
      genre.replaceChildren(new Option('Alle Genres',''));
      for(const name of this._genres)genre.add(new Option(name,name));
      if(this._genres.includes(previous))genre.value=previous;
      this._renderFormatFilters();
      const when=data.scanned_at ? new Date(data.scanned_at).toLocaleString('de-DE') : 'unbekannt';
      const details=[];
      if(data.skipped_small)details.push(`${data.skipped_small} unter 1 MB ausgeblendet`);
      if(data.skipped_hidden)details.push(`${data.skipped_hidden} versteckte Begleitdateien ignoriert`);
      if(data.removed_count)details.push(`${data.removed_count} alte Katalogeinträge entfernt`);
      if(data.errors?.length)details.push(`Hinweise: ${data.errors.slice(0,2).join(' | ')}`);
      this._setStatus(`${this._library.length} Videos · NFO: ${data.nfo_count} · Katalog vom ${when}${details.length ? ' · '+details.join(' · ') : ''}`);
      this._applyFilters();
    } catch(err) {
      this._setStatus(`Katalog konnte nicht geladen werden: ${err?.message||String(err)}. Medienpfad in configuration.yaml prüfen.`,true);
    } finally {btn.disabled=false;this._busy=false;}
  }
  _setStatus(message,error=false){const el=this.$('status');el.textContent=message;el.className=error?'status error':'status muted';}
  _saveFormatSelection(){
    try { localStorage.setItem(HoffmannVideoHAPanel.FORMAT_STORAGE_KEY,JSON.stringify([...this._selectedFormats])); }
    catch { /* In private mode the selection remains valid for this page. */ }
  }
  _renderFormatFilters(){
    const holder=this.$('formats');holder.replaceChildren();
    const counts=new Map(HoffmannVideoHAPanel.FORMAT_GROUPS.map(g=>[g.id,0]));
    for(const movie of this._library){
      const id=HoffmannVideoHAPanel.groupForExtension(HoffmannVideoHAPanel.extensionOf(movie));
      if(id)counts.set(id,(counts.get(id)||0)+1);
    }
    // Keep commonly requested formats visible even when no films of that type were found.
    const basic=new Set(['avi','mpg','mp4','mkv','ts','mov']);
    for(const group of HoffmannVideoHAPanel.FORMAT_GROUPS){
      const count=counts.get(group.id)||0;
      if(!count&&!basic.has(group.id))continue;
      const label=this._node('label','format-option');
      const checkbox=document.createElement('input');checkbox.type='checkbox';
      checkbox.checked=this._selectedFormats.has(group.id);
      checkbox.setAttribute('aria-label',`${group.label} anzeigen (${count} Filme)`);
      checkbox.addEventListener('change',()=>{
        if(checkbox.checked)this._selectedFormats.add(group.id);
        else this._selectedFormats.delete(group.id);
        this._saveFormatSelection();this._applyFilters();
      });
      label.append(checkbox,this._node('span','',group.label),this._node('span','format-number',`(${count})`));
      holder.append(label);
    }
  }
  _applyFilters(){
    const q=this.$('search').value.trim().toLocaleLowerCase('de');
    const g=this.$('genre').value, seen=this.$('seen').value, sort=this.$('sort').value;
    const ratingFilter=this.$('rating').value, ratingSourceFilter=this.$('ratingSource').value;
    const durationFilter=this.$('duration').value;
    this._filtered=this._library.filter(m=>{
      const formatId=HoffmannVideoHAPanel.groupForExtension(HoffmannVideoHAPanel.extensionOf(m));
      if(!formatId||!this._selectedFormats.has(formatId))return false;
      if(q&&![m.title,m.original_title,m.year,m.genre,m.director,m.actors,m.filename,m.folder].join(' ').toLocaleLowerCase('de').includes(q))return false;
      if(g&&!(m.genres||[]).includes(g))return false;
      if(seen==='seen'&&!(m.playcount>0||m.seen_date))return false;
      if(seen==='unseen'&&(m.playcount>0||m.seen_date))return false;
      if(seen==='favorites'&&!m.favorite)return false;
      if(seen==='nfo'&&!m.has_nfo)return false;
      if(seen==='no-nfo'&&m.has_nfo)return false;
      if(!HoffmannVideoHAPanel.matchesDuration(m,durationFilter))return false;
      const value=HoffmannVideoHAPanel.ratingValue(m);
      if(ratingFilter==='rated'&&value===null)return false;
      if(ratingFilter==='unrated')return value===null;
      if(ratingFilter!==''&&ratingFilter!=='rated'&&value!==null&&value<Number(ratingFilter))return false;
      if(ratingFilter!==''&&ratingFilter!=='rated'&&value===null)return false;
      // A source filter is only relevant when a rating exists.
      if(value!==null){
        if(ratingSourceFilter==='imdb' && (m.rating_estimated||String(m.rating_source||'').trim().toLowerCase()!=='imdb'))return false;
        if(ratingSourceFilter==='no-ai' && (m.rating_estimated||String(m.rating_source||'').toLowerCase().includes('schätzung')))return false;
      } else if(ratingSourceFilter==='imdb')return false;
      return true;
    });
    const cmp=(a,b)=>String(a||'').localeCompare(String(b||''),'de',{numeric:true,sensitivity:'base'});
    this._filtered.sort((a,b)=>{
      switch(sort){
        case 'year-desc':return (b.year||0)-(a.year||0)||cmp(a.title,b.title);
        case 'year-asc':return (a.year||9999)-(b.year||9999)||cmp(a.title,b.title);
        case 'folder':return cmp(a.folder,b.folder)||cmp(a.title,b.title);
        case 'rating-desc':return (HoffmannVideoHAPanel.ratingValue(b)||0)-(HoffmannVideoHAPanel.ratingValue(a)||0)||cmp(a.title,b.title);
        case 'duration-asc':return (HoffmannVideoHAPanel.durationSeconds(a)||Infinity)-(HoffmannVideoHAPanel.durationSeconds(b)||Infinity)||cmp(a.title,b.title);
        default:return cmp(a.title,b.title);
      }
    });
    this._page=0;this._renderRows();
  }
  _node(tag,cls,txt){const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined&&txt!==null)el.textContent=String(txt);return el;}
  _renderRows(){
    const rows=this.$('rows');rows.replaceChildren();
    const start=this._page*this._pageSize,items=this._filtered.slice(start,start+this._pageSize);
    const fragment=document.createDocumentFragment();
    for(const m of items){
      const tr=this._node('tr');
      const titleCell=this._node('td');titleCell.append(this._node('div','name',m.title||m.filename));
      const hint=[HoffmannVideoHAPanel.extensionOf(m).toUpperCase(),m.favorite?'★ Favorit':'',m.playcount>0?'Gesehen':''].filter(Boolean).join(' · ');
      if(hint)titleCell.append(this._node('div','sub',hint));tr.append(titleCell);
      tr.append(this._node('td','nowrap',m.year||'–'));
      const genreCell=this._node('td','hide-sm',m.genre||'–');tr.append(genreCell);
      const ratingCell=this._node('td','nowrap',this._ratingLabel(m));
      ratingCell.title=this._ratingDescription(m);
      tr.append(ratingCell);
      const length=m.duration_seconds?`${Math.ceil(m.duration_seconds/60)} min`:'–';tr.append(this._node('td','hide-sm nowrap',length));
      const folderCell=this._node('td','hide-sm');folderCell.append(this._node('div','sub',m.folder||'Hauptordner'));tr.append(folderCell);
      const actionCell=this._node('td');const actionWrap=this._node('div','actions');
      const detail=this._node('button','button tiny','Info');detail.type='button';detail.title='Filminformationen anzeigen';detail.addEventListener('click',()=>this._showDetails(m));
      const play=this._node('button','button primary tiny','▶ Abspielen');play.type='button';play.addEventListener('click',()=>void this._play(m));
      actionWrap.append(detail,play);actionCell.append(actionWrap);tr.append(actionCell);fragment.append(tr);
    }
    rows.append(fragment);
    this.$('empty').hidden=this._filtered.length>0;
    this.$('count').textContent=`${this._filtered.length.toLocaleString('de-DE')} von ${this._library.length.toLocaleString('de-DE')} Filmen`;
    this.$('random').disabled=this._filtered.length===0;
    const pages=Math.max(1,Math.ceil(this._filtered.length/this._pageSize));
    this.$('paging').hidden=pages===1;
    this.$('pageinfo').textContent=`Seite ${this._page+1} von ${pages}`;
    this.$('prev').disabled=this._page===0;
    this.$('next').disabled=this._page>=pages-1;
  }
  static durationSeconds(m){
    // Unknown, invalid or zero duration must never pass a 'bis X Minuten' filter.
    const value=Number(m?.duration_seconds);
    return Number.isFinite(value)&&value>0?value:0;
  }
  static matchesDuration(movie,filter){
    const seconds=HoffmannVideoHAPanel.durationSeconds(movie);
    if(!filter)return true;
    if(filter==='unknown')return seconds===0;
    if(seconds===0)return false; // Unbekannte Laufzeit nicht als Kurzfilm behandeln.
    // Grenzwerte gehören zur jeweils kürzeren Gruppe: 30:00 => 0–30,
    // 60:00 => 30–60, 90:00 => 60–90, 180:00 => 90–180.
    switch(filter){
      case '0-30':return seconds<=30*60;
      case '30-60':return seconds>30*60&&seconds<=60*60;
      case '60-90':return seconds>60*60&&seconds<=90*60;
      case '90-180':return seconds>90*60&&seconds<=180*60;
      case 'over180':return seconds>180*60;
      default:return false;
    }
  }
  _pickRandomFilm(){
    // _filtered covers ALL pages and respects genre, rating, formats, search, duration.
    const choices=this._filtered;
    if(!choices.length){this._setStatus('Für die aktuellen Filter gibt es keinen Zufallsfilm.',true);return;}
    let index=Math.floor(Math.random()*choices.length);
    if(choices.length>1&&choices[index].id===this._lastRandomId){
      index=(index+1+Math.floor(Math.random()*(choices.length-1)))%choices.length;
    }
    const movie=choices[index];
    this._lastRandomId=movie.id;
    this._showDetails(movie);
  }
  static ratingValue(m){
    if(m.rating===null||m.rating===undefined||m.rating==='')return null;
    const v=Number(String(m.rating).replace(',','.'));
    return Number.isFinite(v)&&v>0&&v<=10?v:null;
  }
  _ratingLabel(m){
    const v=HoffmannVideoHAPanel.ratingValue(m);
    if(v===null)return '–';
    const formatted=v.toLocaleString('de-DE',{minimumFractionDigits:1,maximumFractionDigits:1});
    if(m.rating_estimated||String(m.rating_source||'').toLowerCase().includes('schätzung'))return `≈ ${formatted} (KI)`;
    return `${formatted} / 10`;
  }
  _ratingDescription(m){
    if(this._ratingLabel(m)==='–')return 'Keine Bewertung in NFO vorhanden';
    const source=String(m.rating_source||'NFO');
    return source==='IMDb'?'IMDb-Bewertung aus lokaler NFO (möglicherweise nicht aktuell)':`Bewertungsquelle: ${source}`;
  }
  _showDetails(m){
    this._detailFilm=m;
    this.$('detailTitle').textContent=m.title||m.filename;
    const dl=this.$('detailFields');dl.replaceChildren();
    const fields=[['Originaltitel',m.original_title],['Titelquelle',m.title_source||(m.has_nfo?'NFO':'Dateiname')],['Jahr',m.year],['Genre',m.genre],['Regie',m.director],['Darsteller',m.actors],['Laufzeit',m.duration_seconds?`${Math.ceil(m.duration_seconds/60)} Minuten`:null],['IMDb-ID',m.imdb_id],['Wikidata',m.wikidata_id],['Bewertung',this._ratingLabel(m)==='–'?null:this._ratingLabel(m)],['Bewertungsquelle',m.rating_source||null],['Eigene Bewertung',m.own_rating],['Gesehen',m.seen_date||((m.playcount>0)?'Ja':null)],['Datei',m.filename],['Ordner',m.folder||'Hauptordner'],['Zusatzdatei',m.has_nfo?'NFO vorhanden':'Keine NFO']];
    for(const [label,value] of fields){if(value===null||value===undefined||value==='')continue;dl.append(this._node('dt','',label),this._node('dd','',value));}
    this.$('detailPlot').textContent=m.plot||'';
    const imdb=this.$('imdbLink');
    if(/^tt\d{7,12}$/.test(m.imdb_id||'')){imdb.href=`https://www.imdb.com/title/${m.imdb_id}/`;imdb.hidden=false;}
    else{imdb.removeAttribute('href');imdb.hidden=true;}
    this.$('details').showModal();
  }
  async _play(m){
    this._setStatus(`Hole gültigen Wiedergabelink: ${m.title} …`);
    try{
      if(!this._hass)throw Error('Keine Home-Assistant-Verbindung');
      const result=await this._hass.connection.sendMessagePromise({type:'media_source/resolve_media',media_content_id:m.media_source_id});
      if(!result||!result.url)throw Error('Home Assistant hat keinen Wiedergabelink geliefert.');
      // Never store authSig URLs. Only use this fresh one for this playback instance.
      const url=new URL(result.url,window.location.href);
      if(url.origin!==window.location.origin)throw Error('Die Medienadresse liegt außerhalb der angemeldeten Home-Assistant-Adresse.');
      this._stopPlayer();
      this.$('overlay').hidden=false;
      this.$('playerTitle').textContent=m.title;
      this.$('playerror').textContent='';
      const player=this.$('player');
      player.src=url.href;
      player.load();
      try{await player.play();}catch{ /* Browsers may require a second click */ }
      this._setStatus(`Wiedergabe: ${m.title}`);
    }catch(err){
      this._setStatus(`Abspielen fehlgeschlagen: ${err?.message||String(err)}. Film bitte zum Vergleich direkt unter Home Assistant → Medien öffnen.`,true);
    }
  }
  _stopPlayer(){
    if(!this._ready)return;
    const player=this.$('player');
    player.pause();player.removeAttribute('src');player.load();
    this.$('overlay').hidden=true;
    this.$('playerror').textContent='';
  }
  _switchTab(tab, updateAddress=true) {
    this._activeTab=tab==='musik'?'musik':'video';
    this.$('videoSection').hidden=this._activeTab!=='video';
    this.$('videoHeaderActions').hidden=this._activeTab!=='video';
    this.$('musicSection').hidden=this._activeTab!=='musik';
    this.$('tabVideo').setAttribute('aria-selected',String(this._activeTab==='video'));
    this.$('tabMusic').setAttribute('aria-selected',String(this._activeTab==='musik'));
    if(updateAddress){
      try{
        const url=new URL(window.location.href);
        if(this._activeTab==='musik')url.searchParams.set('tab','musik');
        else url.searchParams.delete('tab');
        window.history.replaceState(window.history.state,'',url.pathname+url.search+url.hash);
      }catch{}
    }
    if(this._activeTab==='musik'&&!this._musicLoaded&&this._hass)void this._loadMusic(false);
  }
  _initMusic() {
    const watched=['musicSearch','musicArtist','musicGenre','musicDance','musicBpmMin','musicBpmMax','musicRating','musicSort'];
    watched.forEach(id=>this.$(id).addEventListener(['musicSearch','musicBpmMin','musicBpmMax'].includes(id)?'input':'change',()=>this._filterMusic()));
    this.$('musicScan').addEventListener('click',()=>void this._loadMusic(true));
    this.$('musicRandom').addEventListener('click',()=>{
      if(!this._musicFiltered.length)return;
      const track=this._musicFiltered[Math.floor(Math.random()*this._musicFiltered.length)];
      // "Zufallstitel" is a single-song action, not a whole-library queue.
      void this._startMusic(track,[track.id],{single:true});
    });
    this.$('musicRandomContinuous').addEventListener('click',()=>{
      if(!this._musicFiltered.length)return;
      // Fisher-Yates: each matching song occurs only once until the queue ends.
      const ids=this._musicFiltered.map(x=>x.id);
      for(let i=ids.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [ids[i],ids[j]]=[ids[j],ids[i]];
      }
      void this._startMusic(this._musicById.get(ids[0]),ids,{randomQueue:true});
    });
    this.$('musicBack').addEventListener('click',()=>this._nextMusic(-1));
    this.$('musicForward').addEventListener('click',()=>this._nextMusic(1));
    this.$('musicPlayPause').addEventListener('click',()=>{
      const a=this.$('audio');if(!a.src)return;
      if(a.paused)void a.play().catch(e=>this._musicMessage('Wiedergabe: '+e.message,true));else a.pause();
    });
    this.$('musicStop').addEventListener('click',()=>this._stopMusic());
    this.$('musicShuffle').addEventListener('click',()=>{
      this._musicShuffle=!this._musicShuffle;
      this.$('musicShuffle').textContent=this._musicShuffle?'🔀 An':'🔀 Aus';
      this.$('musicShuffle').setAttribute('aria-pressed',String(this._musicShuffle));
      this._renderMusicQueueStatus();
    });
    this.$('musicRepeat').addEventListener('click',()=>{
      this._musicRepeat=({off:'all',all:'one',one:'off'})[this._musicRepeat];
      this.$('musicRepeat').textContent=({off:'🔁 Aus',all:'🔁 Alle',one:'🔂 Titel'})[this._musicRepeat];
      this._renderMusicQueueStatus();
    });
    this.$('audio').addEventListener('ended',()=>{
      // A random *single* track always stops, even if repeat is enabled.
      if(this._musicSingle){this._stopMusic();return;}
      if(this._musicRepeat==='one'){this.$('audio').currentTime=0;void this.$('audio').play();}
      else this._nextMusic(1,true);
    });
    this.$('audio').addEventListener('error',()=>{
      const el=this.$('musicPlayerError');
      if(this.$('audio').getAttribute('src'))el.textContent='Audio konnte nicht abgespielt werden. Dateiformat/Codec oder Medienfreigabe prüfen.';
    });
    this.$('audio').addEventListener('loadeddata',()=>this.$('musicPlayerError').textContent='');
    this.$('musicPrev').addEventListener('click',()=>{this._musicPage=Math.max(0,this._musicPage-1);this._renderMusicRows();});
    this.$('musicNext').addEventListener('click',()=>{this._musicPage+=1;this._renderMusicRows();});
    this.$('playlistSelect').addEventListener('change',()=>{this._musicPlaylistId=this.$('playlistSelect').value;this._renderMusicPlaylist();});
    this.$('playlistNew').addEventListener('click',async()=>{
      const name=window.prompt('Name der neuen Playlist:','Neue Playlist');
      if(name===null||!name.trim())return;
      await this._musicPlaylistAction('create',{name:name.trim()});
      const created=this._musicPlaylists[this._musicPlaylists.length-1];
      if(created){this._musicPlaylistId=created.id;this._renderMusicPlaylist();}
    });
    this.$('playlistRename').addEventListener('click',async()=>{
      const current=this._currentMusicPlaylist();if(!current)return;
      const name=window.prompt('Playlist umbenennen:',current.name);
      if(name===null||!name.trim())return;
      await this._musicPlaylistAction('rename',{name:name.trim()});
    });
    this.$('playlistDelete').addEventListener('click',async()=>{
      const current=this._currentMusicPlaylist();
      if(!current||!window.confirm(`Playlist „${current.name}“ wirklich entfernen? Die Musikdateien bleiben bestehen.`))return;
      await this._musicPlaylistAction('delete');
      this._musicPlaylistId=this._musicPlaylists[0]?.id||'';
      this._renderMusicPlaylist();
    });
    this.$('playlistClear').addEventListener('click',async()=>{
      if(!this._currentMusicPlaylist()||!window.confirm('Alle Titel aus dieser Playlist entfernen? Musikdateien bleiben unverändert.'))return;
      await this._musicPlaylistAction('clear');
    });
    this.$('playlistPlay').addEventListener('click',()=>{
      const items=(this._currentMusicPlaylist()?.track_ids||[]).filter(id=>this._musicById.has(id));
      if(!items.length){this._musicMessage('Diese Playlist enthält keine aktuell verfügbaren Titel.',true);return;}
      const ids=this._musicShuffle?[...items].sort(()=>Math.random()-.5):items;
      void this._startMusic(this._musicById.get(ids[0]),ids);
    });
  }
  _musicMessage(text,error=false) {
    const node=this.$('musicStatus');
    node.textContent=text;node.className=error?'status error':'status muted';
  }
  async _loadMusic(refresh) {
    if(!this._hass||this._musicBusy)return;
    this._musicBusy=true;
    this.$('musicScan').disabled=true;
    this._musicMessage(refresh?'Musikordner und .music.json werden neu gelesen …':'Musikkatalog wird geladen …');
    try{
      const data=await this._hass.connection.sendMessagePromise({type:'hoffmann_video_ha/music',refresh:!!refresh});
      if(!data.configured){
        this._musicLoaded=true;
        this._musicLibrary=[];this._musicById.clear();this._musicFiltered=[];
        this._musicMessage('Musik noch nicht eingerichtet. Bitte music_root in der configuration.yaml auf den Home-Assistant-Medienordner setzen und Home Assistant neu starten.');
        this._renderMusicRows();return;
      }
      if(!Array.isArray(data.tracks))throw Error('Ungültiger Musikkatalog');
      this._musicLibrary=data.tracks;
      this._musicById=new Map(this._musicLibrary.map(t=>[t.id,t]));
      this._musicLoaded=true;
      this._refreshMusicSelections();
      this._filterMusic();
      const stamp=data.scanned_at?new Date(data.scanned_at).toLocaleString('de-DE'):'unbekannt';
      const warnings=data.errors?.length?' · '+data.errors.slice(0,2).join(' | '):'';
      this._musicMessage(`${data.count} Titel · Zusatzdateien: ${data.sidecar_count} · Katalog vom ${stamp}${warnings}`);
      await this._loadMusicPlaylists();
    }catch(e){this._musicMessage(`Musikkatalog nicht verfügbar: ${e?.message||e}. music_root und Samba-Freigabe prüfen.`,true);}
    finally{this._musicBusy=false;this.$('musicScan').disabled=false;}
  }
  _refreshMusicSelections(){
    const fields=[['musicArtist','artist','Alle Interpreten'],['musicGenre','genre','Alle Genres'],['musicDance','dance','Alle Tanzarten']];
    for(const [id,key,label] of fields){
      const box=this.$(id),old=box.value;
      const values=[...new Set(this._musicLibrary.map(t=>String(t[key]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'de'));
      box.replaceChildren(new Option(label,''));
      for(const text of values)box.add(new Option(text,text));
      if(values.includes(old))box.value=old;
    }
  }
  _filterMusic(){
    const q=this.$('musicSearch').value.trim().toLocaleLowerCase('de');
    const artist=this.$('musicArtist').value,genre=this.$('musicGenre').value,dance=this.$('musicDance').value;
    const min=Number(this.$('musicBpmMin').value)||0,max=Number(this.$('musicBpmMax').value)||0;
    const rating=this.$('musicRating').value,sort=this.$('musicSort').value;
    this._musicFiltered=this._musicLibrary.filter(t=>{
      if(q&&![t.title,t.artist,t.album,t.year,t.folder,t.filename].join(' ').toLocaleLowerCase('de').includes(q))return false;
      if(artist&&t.artist!==artist)return false;
      if(genre&&t.genre!==genre)return false;
      if(dance&&t.dance!==dance)return false;
      if(min&&!(Number(t.bpm)>=min))return false;
      if(max&&!(Number(t.bpm)>0&&Number(t.bpm)<=max))return false;
      if(rating==='rated'&&!(Number(t.rating)>0))return false;
      if(rating!==''&&rating!=='rated'&&!(Number(t.rating)>=Number(rating)))return false;
      return true;
    });
    const cmp=(a,b)=>String(a||'').localeCompare(String(b||''),'de',{numeric:true,sensitivity:'base'});
    this._musicFiltered.sort((a,b)=>{
      switch(sort){
        case 'artist':return cmp(a.artist,b.artist)||cmp(a.title,b.title);
        case 'album':return cmp(a.album,b.album)||cmp(a.title,b.title);
        case 'year':return Number(b.year||0)-Number(a.year||0)||cmp(a.title,b.title);
        case 'bpm':return Number(a.bpm||999)-Number(b.bpm||999)||cmp(a.title,b.title);
        case 'rating':return Number(b.rating||0)-Number(a.rating||0)||cmp(a.title,b.title);
        default:return cmp(a.title,b.title);
      }
    });
    this._musicPage=0;
    this._renderMusicRows();
  }
  _renderMusicRows(){
    const rows=this.$('musicRows');rows.replaceChildren();
    const pageCount=Math.max(1,Math.ceil(this._musicFiltered.length/this._musicPageSize));
    this._musicPage=Math.min(this._musicPage,pageCount-1);
    const start=this._musicPage*this._musicPageSize;
    const tracks=this._musicFiltered.slice(start,start+this._musicPageSize);
    const fragment=document.createDocumentFragment();
    for(const t of tracks){
      const tr=this._node('tr');
      const title=this._node('td');title.append(this._node('div','name',t.title||t.filename));
      title.append(this._node('div','sub',`${t.artist||'Interpret unbekannt'} · ${t.extension?.replace('.','').toUpperCase()||''}`));tr.append(title);
      tr.append(this._node('td','hide-sm',t.album||'–'));
      tr.append(this._node('td','hide-sm',`${t.dance||'–'} · ${t.bpm?`${t.bpm} BPM`:'BPM –'}`));
      tr.append(this._node('td','nowrap',t.rating?`${t.rating}/5`:'–'));
      tr.append(this._node('td','hide-sm nowrap',t.duration_seconds?`${Math.ceil(Number(t.duration_seconds)/60)} min`:'–'));
      const actionCell=this._node('td');
      const actions=this._node('div','actions');
      const play=this._node('button','button primary tiny','▶');play.type='button';play.title='Titel abspielen';
      play.addEventListener('click',()=>void this._startMusic(t,this._musicFiltered.map(x=>x.id)));
      const add=this._node('button','button tiny','＋ Liste');add.type='button';add.title='Zur ausgewählten Playlist hinzufügen';
      add.addEventListener('click',()=>void this._musicPlaylistAction('add',{track_id:t.id}));
      actions.append(play,add);actionCell.append(actions);tr.append(actionCell);fragment.append(tr);
    }
    rows.append(fragment);
    this.$('musicEmpty').hidden=this._musicFiltered.length>0;
    this.$('musicCount').textContent=`${this._musicFiltered.length.toLocaleString('de-DE')} von ${this._musicLibrary.length.toLocaleString('de-DE')} Titeln`;
    this.$('musicRandom').disabled=!this._musicFiltered.length;
    this.$('musicRandomContinuous').disabled=!this._musicFiltered.length;
    this.$('musicPaging').hidden=pageCount===1;
    this.$('musicPageInfo').textContent=`Seite ${this._musicPage+1} von ${pageCount}`;
    this.$('musicPrev').disabled=this._musicPage===0;
    this.$('musicNext').disabled=this._musicPage>=pageCount-1;
  }
  async _loadMusicPlaylists(){
    try{
      const result=await this._hass.connection.sendMessagePromise({type:'hoffmann_video_ha/playlists',action:'list'});
      this._musicPlaylists=Array.isArray(result?.playlists)?result.playlists:[];
      this._renderMusicPlaylist();
    }catch(e){this._musicMessage('Playlists konnten nicht geladen werden: '+(e?.message||e),true);}
  }
  _currentMusicPlaylist(){return this._musicPlaylists.find(p=>p.id===this._musicPlaylistId)||this._musicPlaylists[0];}
  _renderMusicPlaylist(){
    const select=this.$('playlistSelect');select.replaceChildren();
    for(const p of this._musicPlaylists)select.add(new Option(`${p.name} (${p.track_ids?.length||0})`,p.id));
    const selected=this._currentMusicPlaylist();
    if(selected){this._musicPlaylistId=selected.id;select.value=selected.id;}
    const ids=selected?.track_ids||[];
    const seconds=ids.reduce((total,id)=>total+Math.max(0,Number(this._musicById.get(id)?.duration_seconds)||0),0);
    const duration=seconds?` · ${Math.floor(seconds/3600)} h ${Math.floor(seconds%3600/60)} min`:'';
    this.$('playlistCount').textContent=`${ids.length} Titel in Playlist${duration}${ids.some(x=>!this._musicById.has(x))?' · einige Dateien nicht im aktuellen Katalog':''}`;
    const list=this.$('playlistRows');list.replaceChildren();
    for(let index=0;index<Math.min(300,ids.length);index++){
      const t=this._musicById.get(ids[index]);
      const li=this._node('li');const label=this._node('span','pltitle',`${index+1}. ${t?`${t.title} – ${t.artist||''}`:'[Datei fehlt]'}`);
      const play=this._node('button','button tiny','▶');play.title='Ab hier wiedergeben';
      play.addEventListener('click',()=>{if(t)void this._startMusic(t,ids.filter(x=>this._musicById.has(x)));});
      const up=this._node('button','button tiny','↑');up.title='Nach oben';up.disabled=index===0;
      up.addEventListener('click',()=>void this._musicPlaylistAction('move',{index,direction:-1}));
      const down=this._node('button','button tiny','↓');down.title='Nach unten';down.disabled=index>=ids.length-1;
      down.addEventListener('click',()=>void this._musicPlaylistAction('move',{index,direction:1}));
      const del=this._node('button','button tiny','✕');del.title='Aus Playlist entfernen';
      del.addEventListener('click',()=>void this._musicPlaylistAction('remove',{index}));
      li.append(label,play,up,down,del);list.append(li);
    }
    if(ids.length>300)list.append(this._node('li','music-muted',`… weitere ${ids.length-300} Titel (bis 300 in der Ansicht)`));
    this.$('playlistDelete').disabled=this._musicPlaylists.length<=1;
    this.$('playlistPlay').disabled=!ids.some(x=>this._musicById.has(x));
  }
  async _musicPlaylistAction(action,args={}){
    if(!this._hass)return;
    try{
      const result=await this._hass.connection.sendMessagePromise({
        type:'hoffmann_video_ha/playlists',action,playlist_id:this._musicPlaylistId,...args
      });
      if(!Array.isArray(result?.playlists))throw Error('Ungültige Playlist-Antwort');
      this._musicPlaylists=result.playlists;
      this._renderMusicPlaylist();
    }catch(e){this._musicMessage(`Playlist: ${e?.message||e}`,true);}
  }
  async _startMusic(track,queueIds,options={}){
    if(!track)return;
    this._musicPlayRequest++;
    const serial=this._musicPlayRequest;
    try{
      const result=await this._hass.connection.sendMessagePromise({type:'media_source/resolve_media',media_content_id:track.media_source_id});
      if(serial!==this._musicPlayRequest)return;
      if(!result?.url)throw Error('Home Assistant hat keinen Musiklink geliefert');
      const url=new URL(result.url,window.location.href);
      if(url.origin!==window.location.origin)throw Error('Die Audioadresse liegt außerhalb von Home Assistant');
      const audio=this.$('audio');
      this._musicQueue=Array.isArray(queueIds)&&queueIds.length?queueIds:[track.id];
      this._musicQueueIndex=this._musicQueue.indexOf(track.id);
      this._musicSingle=options.single===true;
      this._musicQueueIsShuffled=options.randomQueue===true;
      this.$('musicBack').disabled=this._musicSingle;
      this.$('musicForward').disabled=this._musicSingle;
      this._musicPlayingId=track.id;
      this.$('musicNow').textContent=`♫ ${track.title} – ${track.artist||'Interpret unbekannt'}`;
      this._renderMusicQueueStatus();
      this.$('musicDock').hidden=false;
      this.$('musicPlayerError').textContent='';
      audio.src=url.href;audio.load();
      try{await audio.play();}catch{this.$('musicPlayerError').textContent='Falls der Browser die automatische Wiedergabe blockiert, bitte direkt auf ▶ im Player klicken.';}
    }catch(e){this._musicMessage(`Titel konnte nicht gestartet werden: ${e?.message||e}`,true);}
  }
  _renderMusicQueueStatus(){
    const panel=this.$('musicQueueInfo');
    const ids=this._musicQueue.filter(id=>this._musicById.has(id));
    const index=ids.indexOf(this._musicPlayingId);
    if(index<0){
      panel.hidden=true;
      this.$('musicQueueProgress').textContent='';
      this.$('musicQueueNext').textContent='';
      return;
    }
    panel.hidden=false;
    const label=this._musicSingle?'🎲 Zufallstitel':this._musicQueueIsShuffled?'🔀 Zufallsmix':'♫ Titelliste';
    const remaining=Math.max(0,ids.length-index-1);
    this.$('musicQueueProgress').textContent=`${label} · Titel ${index+1} von ${ids.length} · noch ${remaining}`;
    let nextText;
    if(this._musicSingle){
      nextText='Danach: Wiedergabe endet';
    }else if(this._musicRepeat==='one'){
      nextText='Als Nächstes: Dieser Titel wird wiederholt';
    }else if(this._musicShuffle&&!this._musicQueueIsShuffled&&ids.length>1){
      // Normal playlists in shuffle mode choose the next track only at skip time.
      nextText='Als Nächstes: Zufälliger Titel';
    }else{
      const nextIndex=index+1;
      if(nextIndex>=ids.length&&this._musicRepeat!=='all'){
        nextText='Danach: Wiedergabe endet';
      }else{
        const next=this._musicById.get(ids[nextIndex<ids.length?nextIndex:0]);
        const person=next?.artist||'Interpret unbekannt';
        nextText=`Als Nächstes: ${person} – ${next?.title||'Unbekannter Titel'}`;
        if(nextIndex>=ids.length)nextText+=' (Wiederholung)';
      }
    }
    this.$('musicQueueNext').textContent=nextText;
  }
  _nextMusic(direction,fromEnded=false){
    if(this._musicSingle){if(fromEnded)this._stopMusic();return;}
    if(!this._musicQueue.length)return;
    const list=this._musicQueue.filter(id=>this._musicById.has(id));
    if(!list.length)return;
    const current=list.indexOf(this._musicPlayingId);
    let next;
    if(this._musicShuffle&&!this._musicQueueIsShuffled&&direction>0&&list.length>1){
      next=Math.floor(Math.random()*(list.length-1));if(next>=current)next++;
    }else{
      next=current+direction;
      if(next<0)next=list.length-1;
      if(next>=list.length){
        if(fromEnded&&this._musicRepeat==='off'){this._stopMusic();return;}
        next=0;
      }
    }
    void this._startMusic(this._musicById.get(list[next]),list,{randomQueue:this._musicQueueIsShuffled});
  }
  _stopMusic(){
    this._musicPlayRequest++;
    const audio=this.$('audio');audio.pause();audio.removeAttribute('src');audio.load();
    this.$('musicNow').textContent='Keine Musik ausgewählt';
    this.$('musicDock').hidden=true;
    this._musicPlayingId='';
    this._musicQueue=[];
    this._musicQueueIndex=-1;
    this._musicSingle=false;
    this._musicQueueIsShuffled=false;
    this.$('musicBack').disabled=false;
    this.$('musicForward').disabled=false;
    this._renderMusicQueueStatus();
  }

}
if(!customElements.get('hoffmann-video-ha-panel'))customElements.define('hoffmann-video-ha-panel',HoffmannVideoHAPanel);
