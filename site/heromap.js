/* Pitlean website: full-screen rotating 3D map (hero on the home page, and the blurred backdrop behind
   sign-in on computers). Same map look as the app's Live map: the style below is copied from Map3D in
   index.html (m3Style world branch, custom Burj Khalifa model). Interaction is off; it only flies and turns.
   Usage: PLHero.mount(el, { tour: true|false, blur: false }) -> { stop() }
   To swap the home hero for a video later, see site/site.js (data-video on .hero-media). */
(function () {
  'use strict';
  const ROOT = '/';
  const m3FC = f => ({ type: 'FeatureCollection', features: f });
  const m3StyleLocal = () => null;
  const BURJ={lng:55.274156,lat:25.19722,top:828,ids:[1371403310,1371403582,1371403452,1371403662,1371403402,1371403542,1371403552,1371403742,1371403712,1371403682,1371403482,1371403632,1371403612,1371531392,1371531412,1371531402,4466462062,1371531382,1371531372,1371531352,6179123952,1371531362,1371531312,1371477122,1371531432,1371531422,1371531442,1371477152]};
  function m3Burj(){if(BURJ.fc)return BURJ.fc;const{lng,lat}=BURJ,kx=1/(111320*Math.cos(lat*Math.PI/180)),ky=1/110540,A0=-95*Math.PI/180,R=Math.PI/180,f=[];
    const ll=(x,y)=>[+(lng+x*kx).toFixed(7),+(lat+y*ky).toFixed(7)],add=(r,b,t)=>{r.push(r[0]);f.push({type:'Feature',properties:{b,t},geometry:{type:'Polygon',coordinates:[r.map(q=>ll(q[0],q[1]))]}})};
    /* Y outline: each wing = straight sides + round nose; inner corners sit on the bisectors between wings */
    const Y=(L,w)=>{const o=[];for(let k=0;k<3;k++){const a=A0+k*2*Math.PI/3,ca=Math.cos(a),sa=Math.sin(a),l=Math.max(L[k],w/Math.sin(Math.PI/3)+2),d=w/Math.sin(Math.PI/3),b=a-Math.PI/3;
        o.push([d*Math.cos(b),d*Math.sin(b)]);const e=l-w;for(let j=0;j<=8;j++){const t=-Math.PI/2+j*Math.PI/8;o.push([ca*(e+w*Math.cos(t))-sa*(w*Math.sin(t)),sa*(e+w*Math.cos(t))+ca*(w*Math.sin(t))])}}return o};
    const circ=(r,n,rot)=>{const o=[];for(let i=0;i<n;i++){const a=rot+i*2*Math.PI/n;o.push([r*Math.cos(a),r*Math.sin(a)])}return o};
    const H=[0,42,84,124,164,204,242,280,318,354,390,426,460,494,528,560],L=[62,62,62];
    for(let i=0;i<H.length-1;i++){const w=15-4*H[i]/560;add(Y(L,w),H[i],H[i+1]);L[i%3]-=8.2}
    /* core above the last wing setback, then the spire */
    [[560,600,13],[600,640,11],[640,676,9],[676,706,7.2]].forEach(([b,t,r],i)=>add(circ(r,6,A0+i*R*10),b,t));
    for(let i=0,n=10;i<n;i++){const b=706+i*(BURJ.top-706)/n,t=b+(BURJ.top-706)/n,r=5.2*(1-i/n)+.7;add(circ(r,8,0),b,+t.toFixed(1))}
    return BURJ.fc=m3FC(f)}
  const m3BurjLayer=()=>({id:'burj',type:'fill-extrusion',source:'burj',minzoom:12,paint:{
    'fill-extrusion-color':['interpolate',['linear'],['get','b'],0,'#34373d',300,'#4a4f57',600,'#646b75',828,'#80878f'],
    'fill-extrusion-height':['interpolate',['linear'],['zoom'],12,0,13.5,['get','t']],'fill-extrusion-base':['interpolate',['linear'],['zoom'],12,0,13.5,['get','b']],
    'fill-extrusion-opacity':.97,'fill-extrusion-opacity-transition':{duration:1400,delay:0},'fill-extrusion-vertical-gradient':true}});
  const M3W={url:'https://tiles.openfreemap.org/planet',glyphs:'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',dxb:[54.9,24.75,55.65,25.40]};
  let m3World=function(){return !window.BRG_LOCALMAP&&!M3.noWorld&&navigator.onLine!==false}
  function m3Style(D,loc){if(loc||!m3World()){const st=m3StyleLocal(D);st.projection={type:'globe'};st.sky=m3Sky();return st}
    const rw=(a,b,z0)=>['interpolate',['exponential',1.6],['zoom'],z0||5,a,18,b],LN=['match',['geometry-type'],['LineString','MultiLineString'],true,false],
      cls=(...c)=>['all',LN,['match',['get','class'],c,true,false]],nm=['coalesce',['get','name:en'],['get','name:latin'],['get','name']],
      rd={'line-cap':'round','line-join':'round'},T=(id,f,mz,xz,sz,font,col)=>({id,type:'symbol',source:'ofm','source-layer':'place',filter:f,minzoom:mz,maxzoom:xz,
        layout:{'text-field':nm,'text-font':[font||'Noto Sans Regular'],'text-size':sz,'text-max-width':8,'text-letter-spacing':.02,'text-padding':6},paint:{'text-color':col||'#d8d8de','text-halo-color':'rgba(5,5,6,.9)','text-halo-width':1.2}});
    /* Ali 10:11Z: buildings with no height in the tiles made the colour expression fail = black boxes */
    const bc=['interpolate',['linear'],['coalesce',['get','render_height'],6],0,'#232326',60,'#28282b',200,'#2e2e31',500,'#353539'];
    return{version:8,glyphs:M3W.glyphs,projection:{type:'globe'},sky:m3Sky(),
      sources:{ofm:{type:'vector',url:M3W.url,maxzoom:14},bld:{type:'geojson',data:D.bld,tolerance:.3},bldlo:{type:'geojson',data:m3FC([]),tolerance:.4},burj:{type:'geojson',data:m3Burj(),tolerance:.05},minor:{type:'geojson',data:m3FC([])},trk:{type:'geojson',data:m3FC([])}},
      layers:[{id:'bg',type:'background',paint:{'background-color':'#414143'}},
        {id:'ice',type:'fill',source:'ofm','source-layer':'landcover',filter:['==',['get','class'],'ice'],paint:{'fill-color':'#4b4b4e','fill-antialias':false}},
        {id:'sand',type:'fill',source:'ofm','source-layer':'landcover',filter:['==',['get','class'],'sand'],paint:{'fill-color':'#3b3b3d','fill-antialias':false}},
        {id:'park',type:'fill',source:'ofm','source-layer':'park',minzoom:8,paint:{'fill-color':'#363a37','fill-antialias':false}},
        {id:'water',type:'fill',source:'ofm','source-layer':'water',filter:['!=',['get','brunnel'],'tunnel'],paint:{'fill-color':'#18191b','fill-antialias':false}},
        {id:'wway',type:'line',source:'ofm','source-layer':'waterway',minzoom:9,paint:{'line-color':'#18191b','line-width':rw(.5,6,9)}},
        {id:'bnd',type:'line',source:'ofm','source-layer':'boundary',filter:['all',['==',['get','admin_level'],2],['!=',['get','maritime'],1]],paint:{'line-color':'#68686d','line-width':['interpolate',['linear'],['zoom'],0,.5,6,1.2,10,1.6]}},
        {id:'minor',type:'line',source:'ofm','source-layer':'transportation',filter:cls('minor','service'),minzoom:12.5,paint:{'line-opacity-transition':{duration:1400,delay:0},'line-color':'#8d8c91','line-width':rw(.4,10,12)},layout:rd},
        {id:'r3',type:'line',source:'ofm','source-layer':'transportation',filter:cls('tertiary'),minzoom:10,paint:{'line-opacity-transition':{duration:1400,delay:0},'line-color':'#929196','line-width':rw(.6,13,9)},layout:rd},
        {id:'r2',type:'line',source:'ofm','source-layer':'transportation',filter:cls('secondary'),minzoom:8,paint:{'line-opacity-transition':{duration:1400,delay:0},'line-color':'#9c9ba0','line-width':rw(.6,17,7)},layout:rd},
        {id:'r1',type:'line',source:'ofm','source-layer':'transportation',filter:cls('primary'),minzoom:6,paint:{'line-opacity-transition':{duration:1400,delay:0},'line-color':'#a7a7aa','line-width':rw(.6,24,6)},layout:rd},
        {id:'r1i',type:'line',source:'ofm','source-layer':'transportation',filter:cls('primary'),minzoom:12,paint:{'line-opacity-transition':{duration:1400,delay:0},'line-color':'#77767b','line-width':rw(.6,17,8)},layout:rd},
        {id:'r0',type:'line',source:'ofm','source-layer':'transportation',filter:cls('motorway','trunk'),minzoom:4,paint:{'line-opacity-transition':{duration:1400,delay:0},'line-color':'#c9c9cc','line-width':rw(.5,32,5)},layout:rd},
        {id:'obld',type:'fill-extrusion',source:'ofm','source-layer':'building',minzoom:13,filter:['all',['!=',['get','hide_3d'],true],['!',['in',['id'],['literal',BURJ.ids]]]],paint:{'fill-extrusion-color':bc,
          'fill-extrusion-height':['interpolate',['linear'],['zoom'],13,0,14,['coalesce',['get','render_height'],6]],'fill-extrusion-base':['coalesce',['get','render_min_height'],0],'fill-extrusion-opacity':.94,'fill-extrusion-opacity-transition':{duration:1400,delay:0},'fill-extrusion-vertical-gradient':true}},
        {id:'bld',type:'fill-extrusion',source:'bld',minzoom:12,layout:{visibility:'none'},paint:{'fill-extrusion-color':['interpolate',['linear'],['get','h'],0,'#232326',60,'#28282b',200,'#2e2e31',500,'#353539'],
          'fill-extrusion-height':['interpolate',['linear'],['zoom'],12,0,13.5,['get','h']],'fill-extrusion-base':0,'fill-extrusion-opacity':.94,'fill-extrusion-opacity-transition':{duration:1400,delay:0},'fill-extrusion-vertical-gradient':true}},
        {id:'bldlo',type:'fill-extrusion',source:'bldlo',minzoom:13.5,layout:{visibility:'none'},paint:{'fill-extrusion-color':'#242427','fill-extrusion-height':['interpolate',['linear'],['zoom'],13.5,0,14.5,['get','h']],'fill-extrusion-base':0,'fill-extrusion-opacity':.94,'fill-extrusion-opacity-transition':{duration:1400,delay:0},'fill-extrusion-vertical-gradient':true}},
        m3BurjLayer(),
        /* wireframe outlines: shown while the map builds in (first Live open), then the solid buildings fade in over them */
        {id:'wobld',type:'line',source:'ofm','source-layer':'building',minzoom:13,paint:{'line-color':'#8d8c91','line-width':.8,'line-opacity':0,'line-opacity-transition':{duration:1400,delay:0}}},
        {id:'wbld',type:'line',source:'bld',minzoom:12,layout:{visibility:'none'},paint:{'line-color':'#8d8c91','line-width':.8,'line-opacity':0,'line-opacity-transition':{duration:1400,delay:0}}},
        {id:'wbldlo',type:'line',source:'bldlo',minzoom:13.5,layout:{visibility:'none'},paint:{'line-color':'#8d8c91','line-width':.7,'line-opacity':0,'line-opacity-transition':{duration:1400,delay:0}}},
        {id:'trkG',type:'line',source:'trk',paint:{'line-color':'#9b4dff','line-width':['interpolate',['linear'],['zoom'],10,8,17,26],'line-opacity':.35,'line-blur':['interpolate',['linear'],['zoom'],10,4,17,12]},layout:rd},{id:'trk',type:'line',source:'trk',paint:{'line-color':'#9b4dff','line-width':['interpolate',['linear'],['zoom'],10,3,17,9],'line-opacity':.95},layout:rd},
        {id:'ocean',type:'symbol',source:'ofm','source-layer':'water_name',maxzoom:6,filter:['match',['get','class'],['ocean','sea'],true,false],layout:{'text-field':nm,'text-font':['Noto Sans Italic'],'text-size':['interpolate',['linear'],['zoom'],0,10,5,13],'text-max-width':7,'text-letter-spacing':.12},paint:{'text-color':'#6b6b72'}},
        {id:'wname',type:'symbol',source:'ofm','source-layer':'water_name',minzoom:9,filter:['all',['match',['geometry-type'],['Point','MultiPoint'],true,false],['!',['match',['get','class'],['ocean','sea'],true,false]]],layout:{'text-field':nm,'text-font':['Noto Sans Italic'],'text-size':11},paint:{'text-color':'#6b6b72'}},
        {id:'rname',type:'symbol',source:'ofm','source-layer':'transportation_name',minzoom:13.5,filter:['has','name'],layout:{'symbol-placement':'line','text-field':nm,'text-font':['Noto Sans Regular'],'text-size':['interpolate',['linear'],['zoom'],14,10,18,13],'text-max-angle':30,'text-padding':6,'symbol-spacing':260},paint:{'text-color':'#e2e2e6','text-halo-color':'rgba(5,5,6,.92)','text-halo-width':1.3}},
        {id:'poi',type:'symbol',source:'ofm','source-layer':'poi',minzoom:14.5,filter:['all',['has','name'],['<=',['coalesce',['get','rank'],99],['step',['zoom'],6,15.5,14,16.5,30,17.5,99]]],layout:{'text-field':nm,'text-font':['Noto Sans Regular'],'text-size':11,'text-max-width':8,'text-padding':4},paint:{'text-color':'#a9a9b0','text-halo-color':'rgba(5,5,6,.92)','text-halo-width':1.1}},
        {id:'hnum',type:'symbol',source:'ofm','source-layer':'housenumber',minzoom:17.5,layout:{'text-field':['get','housenumber'],'text-font':['Noto Sans Regular'],'text-size':10,'text-padding':2},paint:{'text-color':'#77767b','text-halo-color':'rgba(5,5,6,.9)','text-halo-width':1}},
        {id:'aero',type:'symbol',source:'ofm','source-layer':'aerodrome_label',minzoom:9,layout:{'text-field':nm,'text-font':['Noto Sans Bold'],'text-size':11},paint:{'text-color':'#b8b8c0','text-halo-color':'rgba(5,5,6,.9)','text-halo-width':1.1}},
        T('pVil',['==',['get','class'],'village'],11,17,11,null,'#9a9aa4'),
        T('pSub',['match',['get','class'],['suburb','quarter','neighbourhood'],true,false],12,19,['interpolate',['linear'],['zoom'],12,10,16,12],null,'#9a9aa4'),
        T('pTown',['==',['get','class'],'town'],9,16,12),
        T('pCity',['==',['get','class'],'city'],3.5,16,['interpolate',['linear'],['zoom'],4,11,10,15]),
        T('pCountry',['==',['get','class'],'country'],1,7,['interpolate',['linear'],['zoom'],1,10,6,15],'Noto Sans Bold','#b8b8c0')],
      light:{anchor:'viewport',color:'#ffffff',intensity:.28,position:[1.2,200,40]}}}
  /* flat space behind the globe, no atmosphere glow (flat 2D rule) */
  function m3Sky(){return{'sky-color':'#0b0b0d','horizon-color':'#0b0b0d','fog-color':'#0b0b0d','sky-horizon-blend':0,'horizon-fog-blend':0,'fog-ground-blend':1,'atmosphere-blend':0}}
  m3World = () => true;
  /* places the camera visits, slowly turning at each (Dubai first: where Pitlean started) */
  const STOPS = [
    { c: [55.2744, 25.1972], z: 14.4, p: 62 },   /* Downtown, Burj Khalifa */
    { c: [55.1400, 25.0805], z: 14.2, p: 64 },   /* Dubai Marina */
    { c: [55.2560, 25.2290], z: 13.9, p: 60 },   /* Sheikh Zayed Road / DIFC */
    { c: [55.3470, 25.2420], z: 13.8, p: 58 }    /* Dubai Creek */
  ];
  let LIB = null;
  function lib() {
    if (window.maplibregl) return Promise.resolve(window.maplibregl);
    if (LIB) return LIB;
    LIB = new Promise((ok, no) => {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = ROOT + 'ml/maplibre-gl.css'; document.head.append(l);
      const s = document.createElement('script'); s.src = ROOT + 'ml/maplibre-gl.js'; s.onload = () => window.maplibregl ? ok(window.maplibregl) : no(new Error('no lib')); s.onerror = no; document.head.append(s);
    });
    return LIB;
  }
  function webgl() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (_) { return false; } }

  /* riders on the map right now, as coarse areas only (Ali 08:25Z Dec 16): public.live_areas() rounds every visible
     rider to a ~5 km grid cell and returns cell centres + counts, so nobody's spot shows before sign-in. */
  const CFG = () => window.PITLEAN_CONFIG || {};
  async function liveAreas() {
    const c = CFG(); if (!c.supabaseUrl || !c.supabaseAnonKey) return [];
    try {
      const r = await fetch(c.supabaseUrl.replace(/\/$/, '') + '/rest/v1/rpc/live_areas', { method: 'POST', headers: { apikey: c.supabaseAnonKey, authorization: 'Bearer ' + c.supabaseAnonKey, 'content-type': 'application/json' }, body: '{}' });
      if (!r.ok) return [];
      const d = await r.json(); return Array.isArray(d) ? d.filter(a => isFinite(a.lat) && isFinite(a.lng)) : [];
    } catch (_) { return []; }
  }
  /* glow radius ~1.8 km on the ground, whatever the zoom */
  const R10 = 1800 / (156543 * 0.906 / 1024);
  const rad = k => ['interpolate', ['exponential', 2], ['zoom'], 8, R10 / 4 * k, 18, R10 * 256 * k];
  function addLive(map) {
    const src = { type: 'geojson', data: m3FC([]) };
    map.addSource('live', src);
    map.addLayer({ id: 'liveGlow', type: 'circle', source: 'live', paint: { 'circle-color': '#e8304a', 'circle-radius': rad(1), 'circle-blur': 1, 'circle-opacity': .55, 'circle-pitch-alignment': 'map' } });
    map.addLayer({ id: 'liveRing', type: 'circle', source: 'live', paint: { 'circle-color': 'rgba(0,0,0,0)', 'circle-radius': rad(1), 'circle-stroke-color': '#ff4d63', 'circle-stroke-width': 2, 'circle-stroke-opacity': .8, 'circle-pitch-alignment': 'map' } });
    map.addLayer({ id: 'liveCore', type: 'circle', source: 'live', paint: { 'circle-color': '#ff5a6e', 'circle-radius': rad(.18), 'circle-blur': .6, 'circle-opacity': .9, 'circle-pitch-alignment': 'map' } });
    let A = [];
    const load = async () => { A = await liveAreas(); try { map.getSource('live').setData(m3FC(A.map(a => ({ type: 'Feature', properties: { n: a.n || 1 }, geometry: { type: 'Point', coordinates: [a.lng, a.lat] } })))); } catch (_) {} };
    load(); const iv = setInterval(load, 30000);
    return {
      areas: () => A,
      tick(t) { /* breathe: glow swells, a ring runs outward and fades */
        const f = (t / 2200) % 1, b = 0.5 + 0.5 * Math.sin(t / 2200 * Math.PI * 2);
        try { map.setPaintProperty('liveGlow', 'circle-radius', rad(0.85 + 0.3 * b)); map.setPaintProperty('liveGlow', 'circle-opacity', 0.35 + 0.3 * b);
          map.setPaintProperty('liveRing', 'circle-radius', rad(0.25 + 1.1 * f)); map.setPaintProperty('liveRing', 'circle-stroke-opacity', 0.85 * (1 - f)); } catch (_) {}
      },
      stop() { clearInterval(iv); }
    };
  }
  /* o.globe: { center:[lng,lat], zoom } = start as an interactive spinning globe (drag to turn, scroll to zoom) */
  /* Ali 10:22Z: the hero tour gets a darker "stealth" look with more depth: near-black ground, buildings that get
     lighter the taller they are, lit from one side. The globe hand-over keeps the app's own colours. */
  function heroDark(st) {
    const R = { minor: '#2c2c2f', r3: '#3a3a3d', r2: '#46464a', r1: '#55555a', r1i: '#3a3a3d', r0: '#8a8a90' };
    const H = ['coalesce', ['get', 'render_height'], ['get', 'h'], 6];
    (st.layers || []).forEach(L => {
      const p = L.paint = L.paint || {};
      if (L.type === 'background') p['background-color'] = '#0b0b0c';
      else if (L.type === 'fill') { p['fill-color'] = /water/.test(L.id) ? '#000000' : L.id === 'park' ? '#0e110f' : /sand|ice/.test(L.id) ? '#0f0f10' : L.id === 'world' || L.id === 'land' ? '#0c0c0d' : p['fill-color']; }
      else if (L.type === 'line') { if (L.id in R) p['line-color'] = R[L.id]; else if (L.id === 'wway') p['line-color'] = '#000000'; }
      else if (L.type === 'fill-extrusion' && L.id !== 'burj') { p['fill-extrusion-color'] = ['interpolate', ['linear'], H, 0, '#1c1c1f', 25, '#232327', 80, '#2d2d32', 200, '#3a3a40', 400, '#4a4a51']; p['fill-extrusion-vertical-gradient'] = true; }
      else if (L.type === 'symbol') { L.layout = Object.assign(L.layout || {}, { visibility: 'none' }); } /* Ali 11:36Z: no labels on the website */
    });
    st.light = { anchor: 'map', color: '#ffffff', intensity: 0.55, position: [1.4, 215, 35] };
    return st;
  }
  function mount(el, o) {
    o = o || {};
    let dead = false, map = null, raf = 0, i = 0, tt = 0, user = false;
    const reduce = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } })();
    const api = { map: null, live: null, hold: false, cine: null, occ: null, stop() { dead = true; try { api.occ && api.occ.stop(); } catch (_) {} try { api.cine && api.cine.stop(); } catch (_) {} try { api.live && api.live.stop(); } catch (_) {} cancelAnimationFrame(raf); clearTimeout(tt); try { map && map.remove(); } catch (_) {} } };
    if (!webgl()) { el.classList.add('hm-fail'); o.onFail && o.onFail(); return api; }
    lib().then(ml => {
      if (dead) return;
      const st = STOPS[0], G = o.globe;
      map = api.map = new ml.Map({ container: el, style: G ? m3Style({ bld: m3FC([]) }) : heroDark(m3Style({ bld: m3FC([]) })),
        center: G ? G.center : st.c, zoom: G ? G.zoom : st.z, pitch: G ? 0 : st.p, bearing: G ? 0 : -20,
        interactive: !!G, attributionControl: false, fadeDuration: 450, maxPitch: 75, renderWorldCopies: false,
        /* Ali 16:00Z: lighter on cheap PCs: no high-DPI rendering for the background map */
        pixelRatio: G ? Math.min(2, devicePixelRatio || 1) : Math.min(1.5, devicePixelRatio || 1), /* Ali 10:23Z Dec 17: 1x looked blurred on a Retina Mac in Safari */ maxTileCacheSize: 120 });
      if (G) { map.dragRotate.disable(); map.touchZoomRotate.disableRotation(); map.keyboard.disable();
        ['mousedown', 'touchstart', 'wheel'].forEach(ev => el.addEventListener(ev, () => { user = true; clearTimeout(tt); tt = setTimeout(() => { user = false; }, 6000); }, { passive: true })); }
      map.on('error', () => {});
      if (!G) {
        /* Ali 11:40Z: cameras/cursors/tags hide behind 3D buildings; nothing under the heading */
        const hero = el.closest('.hero'), hz = hero ? [...hero.querySelectorAll('h1,.lead')] : [];
        if (window.PLOcc) api.occ = PLOcc.attach(map, { ml, ms: 220, avoid: () => hz.map(n => { const r = n.getBoundingClientRect(); return { left: r.left - 16, right: r.right + 16, top: r.top - 12, bottom: r.bottom + 12 }; }) });

      }
      map.once('load', () => {
        /* Ali 11:42Z: no buildings popping in/out. Keep building-detail tiles further out in the pitched view */
        el.classList.add('hm-on'); o.onLoad && o.onLoad(map);
        const live = o.live ? addLive(map) : null; api.live = live;
        if (reduce) return;
        let last = performance.now();
        const spin = t => { if (dead) return; const dt = Math.min(64, t - last); last = t;
          if (G) { if (!user && !api.hold && !map.isMoving() && map.getZoom() < 3) { const c = map.getCenter(); map.setCenter([c.lng - dt * 0.004, c.lat]); } }
          else if (!api.cine && !map.isMoving()) map.setBearing(map.getBearing() + dt * 0.006);
          spin.n = (spin.n || 0) + 1; if (live && spin.n % 2 === 0) live.tick(t);
          raf = requestAnimationFrame(spin); };
        raf = requestAnimationFrame(spin);
        /* Ali 13:36Z: the homepage hero is one continuous world (site/cinema.js): riders always riding, only the camera moves */
        if (!G && o.tour !== false && window.PLCinema && PLCinema.world) { api.cine = PLCinema.world(map, ml);
          /* if the machine can't keep up (under ~40 fps over the first seconds), render the map at lower resolution */
          let n = 0, t1 = 0; const probe = t => { if (dead) return; if (!t1) t1 = t; n++; if (t - t1 < 3000) return requestAnimationFrame(probe);
            const fps = n * 1000 / (t - t1); /* Safari often caps animations at 30 fps: only a truly slow machine (under 24) drops to 1x, never below */
            if (fps < 24 && (devicePixelRatio || 1) > 1) { try { map.setPixelRatio(1); } catch (_) {} el.classList.add('hm-lite'); } };
          setTimeout(() => requestAnimationFrame(probe), 4000); return; }
        if (!G && o.tour !== false) {
          let hops = 0;
          const next = () => { if (dead) return;
            /* Ali 10:13Z: every few stops, the staged drone run down Sheikh Zayed Road (site/cinema.js) */
            if (window.PLCinema && hops++ % 3 === 0) { /* Ali 11:36Z: the scene plays first, over Downtown */
              api.cine = PLCinema.run(map, ml); api.cine.done.then(() => { api.cine = null; if (dead) return;
                const s = STOPS[0]; map.flyTo({ center: s.c, zoom: s.z, pitch: s.p, bearing: map.getBearing() + 30, duration: 4200, curve: 1.2, easing: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, essential: true });
                map.once('moveend', () => { if (dead) return; tt = setTimeout(next, 12000); }); });
              return; }
            const hot = live ? live.areas().slice().sort((a, b) => (b.n || 1) - (a.n || 1)).slice(0, 3).map(a => ({ c: [a.lng, a.lat], z: 13.4, p: 60 })) : [];
            const L = hot.concat(STOPS); i = (i + 1) % L.length; const s = L[i];
            map.flyTo({ center: s.c, zoom: s.z, pitch: s.p, bearing: map.getBearing() + 40, duration: 6500, curve: 1.3, essential: true });
            map.once('moveend', () => { if (dead) return; tt = setTimeout(next, 16000); }); };
          tt = setTimeout(next, 2500);
        }
      });
    }).catch(() => { el.classList.add('hm-fail'); o.onFail && o.onFail(); });
    return api;
  }
  window.PLHero = { mount };
})();
