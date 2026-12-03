/* Urban Climate Atlas · Cesium Globe Edition
 * Uses the original project data files. No synthetic city observations are created.
 */
(() => {
  'use strict';
  const DATA = window.WEBGIS_DATA || {};
  const CONFIG = window.WEBGIS_CONFIG;
  const CENTRES = DATA.CENTRES || [];
  // Chinese labels include explicitly marked nearby-place descriptions.
  // Latin-only aliases are intentionally excluded rather than machine-translated.
  const VISIBLE_CENTRES = CENTRES.filter(c => /[\u3400-\u9fff]/u.test(String(c.name || '')));
  const WINDOWS = DATA.WINDOWS || {};
  const LOCALMAPS = DATA.LOCALMAPS || {};
  const PARKS = DATA.PARKS || {};
  const $ = id => document.getElementById(id);
  const GROUPS = ['京津冀','长三角','粤港澳','成渝','长江中游','中原','山东半岛'];
  const WEIGHTS = [[.4,.35,.25],[1/3,1/3,1/3],[.25,.25,.5]];
  const PALETTES = {
    heat:['#4d8bd1','#45c5c2','#b6df91','#f5d36b','#f49a59','#e45b58','#a94367'],
    cool:['#4c86c7','#43b6c4','#70d4c1','#c0e6a0','#f0e6a0'],
    green:['#3f7e6a','#56ad7d','#9bd28a','#d9e7a0','#f2e6ae'],
    priority:['#4c82c2','#46b7bb','#a8d98f','#f0d06b','#f49b5c','#e25c5a','#a94367']
  };
  const METRICS = {
    temp:{name:'夏季地表温度',unit:'°C',palette:'heat',min:15,max:45},
    span:{name:'城市内部温差',unit:'°C',palette:'heat',min:0,max:6},
    weighted:{name:'人口加权地表温度',unit:'°C',palette:'heat',min:15,max:45},
    hot:{name:'高温暴露人口',unit:'人',palette:'heat',min:0,max:5000000,log:true},
    share:{name:'高温暴露人口占比',unit:'%',palette:'heat',min:0,max:100},
    density:{name:'城市人口密度',unit:'人/km²',palette:'cool',min:100,max:30000,log:true},
    green:{name:'林灌草覆盖率',unit:'%',palette:'green',min:0,max:100},
    per:{name:'人均林灌草面积',unit:'m²/人',palette:'green',min:0,max:200,log:true},
    priority:{name:'综合优先关注指数',unit:'分',palette:'priority',min:0,max:100}
  };
  const LOCAL_METRICS = {
    temp:{name:'地表温度',unit:'°C',min:15,max:45,palette:'heat'},
    pop:{name:'网格人口',unit:'人',min:0,max:20000,log:true,palette:'cool'},
    green:{name:'林灌草覆盖',unit:'%',min:0,max:100,palette:'green'},
    water:{name:'水体覆盖',unit:'%',min:0,max:100,palette:'cool'},
    distance:{name:'最近公园直线距离',unit:'km',min:0,max:5,palette:'green',reverse:true},
    hot:{name:'高温暴露人口',unit:'人',min:0,max:20000,log:true,palette:'heat'},
    priority:{name:'高温且少绿网格',unit:'',min:0,max:1,palette:'priority'}
  };
  const CHAPTERS = [
    ['热环境全景','夏季地表有多热？','先看地图点的颜色：颜色越暖，城市夏季地表温度越高。再看右侧排名，比较同一年、同一昼夜条件下的高温城市；切换年份可观察整体热环境变化。','temp'],
    ['城市群差异','同一城市群，热得一样吗？','本章使用城市内部温差（P90−P50）。颜色越暖表示同一城市内部冷热差异越大，排名用于寻找内部温差突出的城市，而不是比较城市群面积或人口总量。','span'],
    ['人口热暴露','高温落在哪些居民区？','颜色表示高温暴露人口占比，右侧数值表示达到阈值的有效人口比例。0%表示没有有效人口落入高温网格，100%表示全部有效人口均处于高温网格；先看占比，再结合高温暴露人口判断规模。','share'],
    ['绿色空间','城市居民共享多少绿色空间？','颜色越暖表示人均林灌草面积越高，右侧指标图例给出单位。比较城市时要同时关注人均面积与覆盖率：前者反映资源分摊，后者反映城市中心实际被绿色覆盖的程度。','per'],
    ['适应优先区','哪些城市值得优先关注？','综合指数把内部温差、高温暴露比例和人均绿色资源放在一起判断。排名靠前表示热环境压力更集中且清凉资源相对不足，适合优先查看城市详情和精细样区。','priority']
  ];
  const CHAPTER_METRICS = [
    ['temp','span'],
    ['span','temp'],
    ['hot'],
    ['green'],
    ['priority']
  ];
  const HISTORICAL_YEARS=[2000,2005,2010,2015,2020];
  const YEAR_STEPS=[2000,2005,2010,2015,2020,2025];
  const state = {year:2025,tod:'D',metric:'temp',localMetric:'temp',chapter:0,customMetric:false,region:'',previewGroup:'',selectedCity:null,local:null,selectedCell:null,weight:0,ascending:false,view:'national'};
  const cityById = new Map(VISIBLE_CENTRES.map(c => [c.id,c]));
  const cityVisuals = new Map();
  const cityLabelEntities = new Map();
  const cellVisuals = new Map();
  let viewer = null, priorityMap = new Map(), hovered = null, hoverHalo = null, selectedHalo = null, selectedLabel = null, countryLabel = null, focusHalos = [];
  let playTimer = null, storyTimer = null, localOrigin = null, activeCells = [];
  let hideLoadingTimer = null;

  const finite = Number.isFinite;
  const clamp = (v,a=0,b=1) => Math.max(a,Math.min(b,v));
  const fmt = (v,d=1) => finite(v) ? Number(v).toLocaleString('zh-CN',{maximumFractionDigits:d}) : '缺测';
  const fmtCompact = v => !finite(v) ? '缺测' : Math.abs(v)>=1e8 ? (v/1e8).toFixed(2)+'亿' : Math.abs(v)>=1e4 ? (v/1e4).toFixed(1)+'万' : Number(v).toLocaleString('zh-CN',{maximumFractionDigits:1});
  const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const seriesKey = () => `${state.year}${state.tod}`;
  const series = c => {
    const key=seriesKey();
    if(c?.series?.[key])return c.series[key];
    if(window.HISTORICAL_TEMPERATURE?.[key])return [window.HISTORICAL_TEMPERATURE[key][String(c.id)],null,null,null,null,null];
    return [];
  };
  const metricMeta = () => state.view==='local' ? LOCAL_METRICS[state.localMetric] : METRICS[state.metric];

  function percentileRanks(values) {
    const sorted = values.map(v=>v.value).sort((a,b)=>a-b), ranks = new Map();
    for(let i=0;i<sorted.length;){let j=i+1;while(j<sorted.length&&sorted[j]===sorted[i])j++;ranks.set(sorted[i],(i+j-1)*50/Math.max(1,sorted.length-1));i=j;}
    return ranks;
  }
  function computePriority() {
    const eligible = CENTRES.filter(c=>[series(c)[1],series(c)[4],c.per].every(finite));
    const rs = ['span','share','per'].map(k=>percentileRanks(eligible.map(c=>({value:k==='span'?series(c)[1]:k==='share'?series(c)[4]:c.per}))));
    priorityMap = new Map();
    for(const c of eligible){
      const scores=[rs[0].get(series(c)[1]),rs[1].get(series(c)[4]),100-rs[2].get(c.per)];
      priorityMap.set(c.id,scores.reduce((sum,v,i)=>sum+v*WEIGHTS[state.weight][i],0));
    }
  }
  function cityValue(c,k=state.metric) {
    const a=series(c);
    if(k==='priority') return priorityMap.get(c.id) ?? null;
    if(k==='density') return c.area>0&&finite(c.pop) ? c.pop/c.area : null;
    if(k==='green'||k==='per') return finite(c[k]) ? c[k] : null;
    const index={temp:0,span:1,weighted:2,hot:3,share:4}[k];
    return finite(a[index]) ? a[index] : null;
  }
  function localValue(w,i,k=state.localMetric) {
    const a=w.series?.[seriesKey()]||[];
    if(k==='temp') return finite(a[i])?a[i]:null;
    if(k==='pop') return finite(w.pop[i])?w.pop[i]:null;
    if(k==='green') return finite(w.green[i])?w.green[i]:null;
    if(k==='water') return finite(w.water[i])?w.water[i]:null;
    if(k==='distance') return finite(PARKS[w.name]?.distance?.[i])?PARKS[w.name].distance[i]:null;
    if(k==='hot'){const v=a[i],p=w.pop[i];return finite(v)&&finite(p)?(v>=(state.tod==='D'?35:25)?p:0):null;}
    if(k==='priority'){const v=a[i],p=w.pop[i],g=w.green[i];return finite(v)&&finite(p)&&finite(g)?Number(v>=(state.tod==='D'?35:25)&&g<20&&p>0):null;}
    return null;
  }
  function metricNorm(v,k=state.metric,local=false) {
    if(!finite(v)) return 0;
    const m=(local?LOCAL_METRICS:METRICS)[k];
    let n=m.log?Math.log1p(Math.max(0,v))/Math.log1p(Math.max(1,m.max)):(v-m.min)/(m.max-m.min);
    n=clamp(n);if(m.reverse)n=1-n;return n;
  }
  function mixHex(a,b,t) {
    const A=Cesium.Color.fromCssColorString(a),B=Cesium.Color.fromCssColorString(b),out=new Cesium.Color();
    Cesium.Color.lerp(A,B,clamp(t),out);return out;
  }
  function colorFor(v,k=state.metric,local=false) {
    if(!finite(v)) return Cesium.Color.fromCssColorString('#8396a2');
    const meta=(local?LOCAL_METRICS:METRICS)[k],pal=PALETTES[meta.palette]||PALETTES.heat;
    const n=metricNorm(v,k,local)*(pal.length-1),i=Math.min(pal.length-2,Math.floor(n));
    return mixHex(pal[i],pal[i+1],n-i);
  }
  function brighter(color,amount=.28){const out=new Cesium.Color();return Cesium.Color.lerp(color,Cesium.Color.WHITE,amount,out);}
  function selectedSeriesValues(c){const a=series(c);return {weighted:a[2],share:a[4],span:a[1],per:c.per};}
  function getCity(c){return typeof c==='number'?cityById.get(c):c;}
  function validCityList(){return VISIBLE_CENTRES.filter(c=>(!state.region||c.group===state.region)&&($('showAll').checked||c.sites?.length)&&finite(cityValue(c)));}

  function initGlobe() {
    if(!window.Cesium){$('loading').innerHTML='<strong>数字地球引擎加载失败</strong><small>请检查网络连接，确保可以访问 Cesium CDN。</small>';$('systemStatus').textContent='CESIUM CDN UNAVAILABLE';return;}
    const C=Cesium;
    try {
      viewer = new C.Viewer('globe',{
        animation:false,timeline:false,baseLayerPicker:false,geocoder:false,homeButton:false,sceneModePicker:false,
        navigationHelpButton:false,fullscreenButton:false,infoBox:false,selectionIndicator:false,vrButton:false,
        scene3DOnly:true,shouldAnimate:true,baseLayer:false,terrainProvider:new C.EllipsoidTerrainProvider(),
        contextOptions:{webgl:{alpha:false,antialias:true,preserveDrawingBuffer:false}}
      });
    } catch (err) {
      console.error('Cesium viewer initialization failed:',err);
      $('loading').innerHTML='<strong>无法创建三维地球场景</strong><small>请使用最新版 Chrome / Edge，启用 WebGL 硬件加速后重新打开。</small>';
      $('systemStatus').textContent='WEBGL INITIALIZATION FAILED';
      return;
    }
    viewer.resolutionScale=Math.min(window.devicePixelRatio||1,1.5);
    viewer.scene.backgroundColor=C.Color.fromCssColorString('#020813');
    viewer.scene.globe.baseColor=C.Color.fromCssColorString('#0b2537');
    viewer.scene.globe.enableLighting=false;
    viewer.scene.globe.showGroundAtmosphere=true;
    viewer.scene.skyAtmosphere.show=true;
    viewer.scene.globe.maximumScreenSpaceError=2.0;
    viewer.scene.fog.enabled=true;
    viewer.scene.postProcessStages.fxaa.enabled=true;
    viewer.scene.screenSpaceCameraController.minimumZoomDistance=18000;
    viewer.scene.screenSpaceCameraController.maximumZoomDistance=42000000;
    viewer.scene.screenSpaceCameraController.inertiaSpin=0.88;
    viewer.scene.screenSpaceCameraController.inertiaTranslate=0.88;
    viewer.scene.screenSpaceCameraController.inertiaZoom=0.82;
    // 限制滚轮单次位移，避免全国视角下缩放跳跃过大。
    viewer.scene.screenSpaceCameraController.maximumMovementRatio=0.03;
    // Ctrl + 滚轮用于精细缩放；普通滚轮仍由 Cesium 处理。
    viewer.canvas.addEventListener('wheel',event=>{
      if(!event.ctrlKey)return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const height=viewer.camera.positionCartographic.height;
      const distance=Math.max(120,Math.min(height*.012,180000));
      if(event.deltaY<0)viewer.camera.zoomIn(distance);else viewer.camera.zoomOut(distance);
    },{capture:true,passive:false});
    viewer.scene.screenSpaceCameraController.enableCollisionDetection=true;

    window.initBasemaps(viewer,CONFIG);
    viewer.camera.setView({destination:C.Cartesian3.fromDegrees(105,32,9800000),orientation:{heading:0,pitch:-C.Math.PI_OVER_TWO,roll:0}});

    computePriority();
    buildCityEntities();
    buildFocusHalos();
    updateCityStyles();
    bindGlobeEvents();
    viewer.camera.changed.addEventListener(updateCameraReadout);
    viewer.scene.globe.tileLoadProgressEvent.addEventListener(remaining=>{if(remaining===0)hideLoadingSoon(500);});
    hideLoadingTimer=setTimeout(()=>hideLoadingSoon(0),8500);
    setTimeout(()=>hideLoadingSoon(900),1600);
    $('systemStatus').textContent='GLOBE ENGINE ONLINE';
    $('sceneModeLabel').textContent='EARTH / ORBITAL VIEW';
    $('renderCount').textContent=`${VISIBLE_CENTRES.length.toLocaleString('zh-CN')} 个城市中心已载入（含附近地名描述）`;
    updateAll();
  }
  function hideLoadingSoon(delay=0){if(hideLoadingTimer){clearTimeout(hideLoadingTimer);hideLoadingTimer=null;}setTimeout(()=>{$('loading').hidden=true;},delay);}

  function buildCityEntities() {
    for(const c of VISIBLE_CENTRES){
      if(!finite(c.lon)||!finite(c.lat)) continue;
      const point=viewer.entities.add({
        id:`city-point-${c.id}`,name:c.name,
        position:Cesium.Cartesian3.fromDegrees(c.lon,c.lat,1600),
        point:{pixelSize:5,color:colorFor(cityValue(c)),outlineColor:Cesium.Color.fromCssColorString('#071522'),outlineWidth:1,scaleByDistance:new Cesium.NearFarScalar(100000,1,22000000,1),translucencyByDistance:new Cesium.NearFarScalar(15000000,1,35000000,.7),disableDepthTestDistance:0},
        properties:{kind:'city',cityId:c.id,role:'point'}
      });
      const height=columnHeight(c),radius=columnRadius(c);
      const center=Cesium.Cartesian3.fromDegrees(c.lon,c.lat,height/2+1200);
      const column=viewer.entities.add({
        id:`city-column-${c.id}`,name:c.name,
        position:center,
        orientation:Cesium.Transforms.headingPitchRollQuaternion(center,new Cesium.HeadingPitchRoll(0,0,0)),
        cylinder:{length:height,topRadius:radius*.62,bottomRadius:radius,material:colorFor(cityValue(c)).withAlpha(.82),outline:true,outlineColor:brighter(colorFor(cityValue(c)),.42).withAlpha(.78),numberOfVerticalLines:0,slices:8},
        properties:{kind:'city',cityId:c.id,role:'column'}
      });
      cityVisuals.set(c.id,{point,column,city:c,currentHeight:height,currentRadius:radius,animToken:0});
    }
    countryLabel=viewer.entities.add({position:Cesium.Cartesian3.fromDegrees(103.5,35.5,95000),label:{text:'中国',font:'700 23px \"Noto Sans SC\",sans-serif',fillColor:Cesium.Color.fromCssColorString('#f0fbff').withAlpha(.88),outlineColor:Cesium.Color.fromCssColorString('#14344a'),outlineWidth:4,style:Cesium.LabelStyle.FILL_AND_OUTLINE,showBackground:true,backgroundColor:Cesium.Color.fromCssColorString('#0a2435').withAlpha(.36),backgroundPadding:new Cesium.Cartesian2(9,5),scaleByDistance:new Cesium.NearFarScalar(1000000,1.0,17000000,.45),distanceDisplayCondition:new Cesium.DistanceDisplayCondition(1000000,17000000)},properties:{kind:'country-label'}});
    const majorByPopulation=VISIBLE_CENTRES.filter(c=>finite(c.pop)).slice().sort((a,b)=>b.pop-a.pop).slice(0,28);
    const labelIds=new Set([...VISIBLE_CENTRES.filter(c=>c.sites?.length),...majorByPopulation].map(c=>c.id));
    for(const c of VISIBLE_CENTRES.filter(c=>labelIds.has(c.id))){
      const label=viewer.entities.add({
        id:`city-label-${c.id}`,
        position:Cesium.Cartesian3.fromDegrees(c.lon,c.lat,24000),
        label:{text:c.name,font:'600 12px "Noto Sans SC",sans-serif',fillColor:Cesium.Color.fromCssColorString('#f4fffd'),outlineColor:Cesium.Color.fromCssColorString('#173246'),outlineWidth:3,style:Cesium.LabelStyle.FILL_AND_OUTLINE,showBackground:true,backgroundColor:Cesium.Color.fromCssColorString('#0b2637').withAlpha(.76),backgroundPadding:new Cesium.Cartesian2(6,4),pixelOffset:new Cesium.Cartesian2(0,-14),scaleByDistance:new Cesium.NearFarScalar(100000,1.0,9000000,.55),distanceDisplayCondition:new Cesium.DistanceDisplayCondition(0,c.sites?.length?12500000:7200000),disableDepthTestDistance:500000},
        properties:{kind:'city-label',cityId:c.id}
      });
      cityLabelEntities.set(c.id,label);
    }
    applyCityVisibility();
  }
  function columnHeight(c){const v=cityValue(c);return 9000+metricNorm(v)*112000;}
  function columnRadius(c){const maxPop=55000000;const p=finite(c.pop)?Math.sqrt(clamp(c.pop/maxPop)):0;return 9000+p*15500+(c.sites?.length?4000:0);}
  function applyCityStyle(c,highlight=false,animate=false) {
    const visual=cityVisuals.get(c.id);if(!visual)return;
    const value=cityValue(c),base=finite(value)?colorFor(value):Cesium.Color.fromCssColorString('#71828e');
    const col=highlight?brighter(base,.48):base;
    visual.point.point.color=col.withAlpha(finite(value)?1:.55);
    visual.point.point.outlineColor=highlight?Cesium.Color.WHITE.withAlpha(.95):Cesium.Color.fromCssColorString('#061522').withAlpha(.95);
    const sizeMetric=['hot','density','priority'].includes(state.metric);
    const valueNorm=metricNorm(value);
    visual.point.point.pixelSize=highlight?12:(sizeMetric?5+Math.round(valueNorm*5):(c.sites?.length?7:5));
    visual.point.point.outlineWidth=state.metric==='span'?2:1;
    const targetHeight=columnHeight(c)*(highlight?1.055:1),targetRadius=columnRadius(c)*(highlight?1.12:1);
    visual.column.cylinder.material=col.withAlpha(highlight?.98:.82);
    visual.column.cylinder.outlineColor=brighter(col,highlight?.6:.38).withAlpha(highlight?1:.78);
    const setGeometry=(h,r)=>{
      const pos=Cesium.Cartesian3.fromDegrees(c.lon,c.lat,h/2+1200);
      visual.column.position=pos;
      visual.column.orientation=Cesium.Transforms.headingPitchRollQuaternion(pos,new Cesium.HeadingPitchRoll(0,0,0));
      visual.column.cylinder.length=h;visual.column.cylinder.topRadius=r*.62;visual.column.cylinder.bottomRadius=r;
      visual.currentHeight=h;visual.currentRadius=r;
    };
    visual.animToken++;
    const token=visual.animToken,fromH=visual.currentHeight||targetHeight,fromR=visual.currentRadius||targetRadius;
    if(!animate){setGeometry(targetHeight,targetRadius);return;}
    const start=performance.now(),duration=220;
    const step=now=>{
      if(token!==visual.animToken)return;
      const t=clamp((now-start)/duration),e=1-Math.pow(1-t,3);
      setGeometry(fromH+(targetHeight-fromH)*e,fromR+(targetRadius-fromR)*e);
      if(t<1)requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function applyCityVisibility() {
    if(!viewer)return;
    const altitude=viewer.camera.positionCartographic.height;
    // 城市样本统一使用稳定的屏幕像素点，避免柱体在缩放后产生夸张体积。
    const columnsVisible=false;
    for(const [id,v] of cityVisuals){
      const allowed=(!state.region||v.city.group===state.region)&&(!state.previewGroup||v.city.group===state.previewGroup)&&($('showAll').checked||!!v.city.sites?.length)&&state.view==='national';
      const valid=/[\u3400-\u9fff]/u.test(String(v.city.name||''))&&finite(cityValue(v.city));
      v.point.show=allowed&&valid;
      v.column.show=false;
      const label=cityLabelEntities.get(id);
      if(label)label.show=allowed&&valid&&altitude>150000&&altitude<12500000;
    }
    focusHalos.forEach(h=>{const c=cityById.get(h._cityId);h.show=$('showFocus').checked&&state.view==='national'&&(!state.region||h._group===state.region)&&(!state.previewGroup||h._group===state.previewGroup)&&!!c&&finite(cityValue(c));});
    if(countryLabel)countryLabel.show=state.view==='national'&&altitude<17000000;
    const selectedAllowed=!state.previewGroup||state.selectedCity?.group===state.previewGroup;
    if(selectedHalo)selectedHalo.show=state.view==='national'&&selectedAllowed;
    if(selectedLabel)selectedLabel.show=state.view==='national'&&selectedAllowed;
    if(state.view==='local'){
      for(const v of cityVisuals.values()){v.point.show=false;v.column.show=false;}
      for(const label of cityLabelEntities.values())label.show=false;
      if(countryLabel)countryLabel.show=false;
      focusHalos.forEach(h=>h.show=false);
    }
  }
  function buildFocusHalos() {
    focusHalos.forEach(h=>viewer.entities.remove(h));focusHalos=[];
    VISIBLE_CENTRES.filter(c=>c.sites?.length&&finite(c.lon)&&finite(c.lat)).forEach(c=>{
      const e=viewer.entities.add({position:Cesium.Cartesian3.fromDegrees(c.lon,c.lat,500),ellipse:{semiMajorAxis:43000,semiMinorAxis:43000,material:Cesium.Color.fromCssColorString('#65e5c8').withAlpha(.055),outline:true,outlineColor:Cesium.Color.fromCssColorString('#71efd0').withAlpha(.45),outlineWidth:1},properties:{kind:'focus',cityId:c.id}});
      e._group=c.group;e._cityId=c.id;focusHalos.push(e);
    });
    applyCityVisibility();
  }
  function bindGlobeEvents() {
    const handler=viewer.screenSpaceEventHandler;
    const pickFeature = position => {
      const picks=viewer.scene.drillPick(position,8);
      for(const picked of picks){
        const entity=picked?.id&&picked.id.properties?picked.id:null;
        const kind=entity?.properties?.kind?.getValue(Cesium.JulianDate.now());
        if(kind==='city'||kind==='cell')return entity;
      }
      return null;
    };
    handler.setInputAction(movement=>{
      const cursorPoint=viewer.camera.pickEllipsoid(movement.endPosition,viewer.scene.globe.ellipsoid);
      if(cursorPoint){const p=Cesium.Cartographic.fromCartesian(cursorPoint);const lon=Cesium.Math.toDegrees(p.longitude),lat=Cesium.Math.toDegrees(p.latitude);$('cameraReadout').textContent=`${Math.abs(lon).toFixed(2)}°${lon>=0?'E':'W'}  ${Math.abs(lat).toFixed(2)}°${lat>=0?'N':'S'}`;}
      const entity=pickFeature(movement.endPosition);
      const kind=entity?.properties?.kind?.getValue(Cesium.JulianDate.now());
      if(kind==='city'){
        const id=entity.properties.cityId.getValue(Cesium.JulianDate.now());
        const c=cityById.get(Number(id));
        if(c){setHoverCity(c);showCityTip(c,movement.endPosition);viewer.canvas.style.cursor='pointer';return;}
      }else if(kind==='cell'){
        const idx=entity.properties.index.getValue(Cesium.JulianDate.now());
        setHoverCell(Number(idx));showCellTip(Number(idx),movement.endPosition);viewer.canvas.style.cursor='pointer';return;
      }
      clearHover();viewer.canvas.style.cursor='grab';
      if($('mapTip').classList.contains('visible'))hideTip();
    },Cesium.ScreenSpaceEventType.MOUSE_MOVE);
    handler.setInputAction(click=>{
      const entity=pickFeature(click.position);
      if(!entity)return;
      const kind=entity.properties.kind?.getValue(Cesium.JulianDate.now());
      if(kind==='city'){
        const id=Number(entity.properties.cityId.getValue(Cesium.JulianDate.now()));
        const c=cityById.get(id);if(c)selectCity(c,true);
      }else if(kind==='cell'){
        const idx=Number(entity.properties.index.getValue(Cesium.JulianDate.now()));
        selectCell(idx);
      }
    },Cesium.ScreenSpaceEventType.LEFT_CLICK);
    viewer.canvas.addEventListener('mouseleave',()=>{clearHover();hideTip();});
  }
  function setHoverCity(c) {
    if(hovered?.type==='city'&&hovered.id===c.id)return;
    clearHover();hovered={type:'city',id:c.id};applyCityStyle(c,true,true);
    if(hoverHalo)viewer.entities.remove(hoverHalo);
    const pulse=new Cesium.CallbackProperty(()=>54000+Math.sin(performance.now()*.004)*4500,false);
    hoverHalo=viewer.entities.add({position:Cesium.Cartesian3.fromDegrees(c.lon,c.lat,1900),ellipse:{semiMajorAxis:pulse,semiMinorAxis:pulse,material:Cesium.Color.fromCssColorString('#8bffe0').withAlpha(.16),outline:true,outlineColor:Cesium.Color.fromCssColorString('#b5fff0').withAlpha(.95),outlineWidth:2},properties:{kind:'hover'}});
  }
  function setHoverCell(index) {
    if(hovered?.type==='cell'&&hovered.id===index)return;
    clearHover();hovered={type:'cell',id:index};
    const cell=cellVisuals.get(index);if(cell){cell.polygon.material=colorFor(localValue(WINDOWS[state.local],index),state.localMetric,true).withAlpha(.98);cell.polygon.outlineColor=Cesium.Color.WHITE.withAlpha(.98);cell.polygon.outlineWidth=2;}
  }
  function clearHover() {
    if(hovered?.type==='city'){
      const c=cityById.get(hovered.id);if(c)applyCityStyle(c,state.selectedCity?.id===c.id,true);
    }else if(hovered?.type==='cell'){
      const cell=cellVisuals.get(hovered.id);if(cell)styleCell(cell.index,false);
    }
    hovered=null;
    if(hoverHalo){viewer.entities.remove(hoverHalo);hoverHalo=null;}
  }
  function showCityTip(c,pos) {
    const tip=$('mapTip'),v=cityValue(c),meta=METRICS[state.metric];
    tip.innerHTML=`<strong>${esc(c.name)} <em>${esc(c.prov||'')}</em></strong><span>${esc(meta.name)}：<em>${fmt(v,1)} ${esc(meta.unit)}</em></span>`;
    positionTip(pos);tip.hidden=false;requestAnimationFrame(()=>tip.classList.add('visible'));
  }
  function showCellTip(i,pos) {
    const w=WINDOWS[state.local],v=localValue(w,i),meta=LOCAL_METRICS[state.localMetric];
    const park=PARKS[state.local],distance=park?.distance?.[i];
    $('mapTip').innerHTML=`<strong>${esc(state.local)} · 样区第 ${Math.floor(i/WINDOWS[state.local].m)+1} 行、第 ${i%WINDOWS[state.local].m+1} 列</strong><span>${esc(meta.name)}：<em>${fmt(v,1)} ${esc(meta.unit)}</em></span><span>最近公园直线距离：${fmt(distance,2)} km</span>`;
    positionTip(pos);$('mapTip').hidden=false;requestAnimationFrame(()=>$('mapTip').classList.add('visible'));
  }
  function positionTip(pos) {
    const tip=$('mapTip'),rect=$('globeShell').getBoundingClientRect();
    const x=pos.x+rect.left-rect.left+16,y=pos.y+rect.top-rect.top-14;
    tip.style.left=`${Math.min(Math.max(12,x),rect.width-245)}px`;
    tip.style.top=`${Math.min(Math.max(55,y),rect.height-105)}px`;
  }
  function hideTip(){const tip=$('mapTip');tip.classList.remove('visible');setTimeout(()=>{if(!tip.classList.contains('visible'))tip.hidden=true;},180);}

  function updateCityStyles() {
    for(const c of VISIBLE_CENTRES)applyCityStyle(c,hovered?.type==='city'&&hovered.id===c.id||state.selectedCity?.id===c.id);
    applyCityVisibility();
  }
  function updateCameraReadout() {
    if(!viewer)return;
    const carto=viewer.camera.positionCartographic;
    if(carto){const lon=Cesium.Math.toDegrees(carto.longitude),lat=Cesium.Math.toDegrees(carto.latitude);$('cameraReadout').textContent=`${Math.abs(lon).toFixed(2)}°${lon>=0?'E':'W'}  ${Math.abs(lat).toFixed(2)}°${lat>=0?'N':'S'}`;}
    applyCityVisibility();
  }
  function flyChina(duration=1.65) {
    state.view='national';state.local=null;state.selectedCell=null;state.region='';$('regionSelect').value='';clearLocalLayer();applyCityVisibility();
    $('localToolbar').hidden=true;$('backNational').hidden=true;
    viewer.camera.flyTo({destination:Cesium.Cartesian3.fromDegrees(105,32,9800000),orientation:{heading:0,pitch:-Cesium.Math.PI_OVER_TWO,roll:0},duration});
    $('sceneModeLabel').textContent='CHINA / NATIONAL OVERVIEW';$('globeCaption').textContent='CHINA URBAN CLIMATE · NATIONAL OVERVIEW';updateAll();setNav('chinaMode');
  }
  function flyWorld() {
    if(state.view==='local')returnNational(false);
    state.region='';$('regionSelect').value='';applyCityVisibility();
    viewer.camera.flyTo({destination:Cesium.Cartesian3.fromDegrees(12,18,24500000),orientation:{heading:0,pitch:-Cesium.Math.PI_OVER_TWO,roll:0},duration:2.0});
    $('sceneModeLabel').textContent='EARTH / ORBITAL VIEW';$('globeCaption').textContent='PLANETARY VIEW · CHINA URBAN CLIMATE DATA';updateAll();setNav('globeMode');
  }
  function flyToCity(c,detail=false) {
    if(!c||!viewer)return;
    const height=detail?76000:1850000;
    viewer.camera.flyTo({destination:Cesium.Cartesian3.fromDegrees(c.lon,c.lat,height),orientation:{heading:0,pitch:-Cesium.Math.PI_OVER_TWO,roll:0},duration:detail?1.7:1.45});
  }
  function selectCity(c,fly=false) {
    if(!c||!/[\u3400-\u9fff]/u.test(String(c.name||''))||!finite(cityValue(c)))return;
    if(state.view==='local')returnNational(false);
    clearHover();
    if(state.selectedCity&&state.selectedCity.id!==c.id)applyCityStyle(state.selectedCity,false,true);
    state.selectedCity=c;applyCityStyle(c,true,true);updateSelectedHalo();updateInspector();updateRanking();document.body.classList.add('has-selection');
    if(fly)flyToCity(c,false);
    setNav('chinaMode');
  }
  function updateSelectedHalo() {
    if(selectedHalo){viewer.entities.remove(selectedHalo);selectedHalo=null;}
    if(selectedLabel){viewer.entities.remove(selectedLabel);selectedLabel=null;}
    const c=state.selectedCity;if(!c||state.view==='local')return;
    const pulse=new Cesium.CallbackProperty(()=>72000+Math.sin(performance.now()*.0028)*4200,false);
    selectedHalo=viewer.entities.add({position:Cesium.Cartesian3.fromDegrees(c.lon,c.lat,2200),ellipse:{semiMajorAxis:pulse,semiMinorAxis:pulse,material:Cesium.Color.fromCssColorString('#ffc66f').withAlpha(.075),outline:true,outlineColor:Cesium.Color.fromCssColorString('#ffd28b').withAlpha(.95),outlineWidth:2},properties:{kind:'selected'}});
    selectedLabel=viewer.entities.add({position:Cesium.Cartesian3.fromDegrees(c.lon,c.lat,68000),label:{text:c.name,font:'600 14px Manrope, Noto Sans SC, sans-serif',fillColor:Cesium.Color.fromCssColorString('#f1fff9'),outlineColor:Cesium.Color.fromCssColorString('#071522'),outlineWidth:3,style:Cesium.LabelStyle.FILL_AND_OUTLINE,showBackground:true,backgroundColor:Cesium.Color.fromCssColorString('#071a29').withAlpha(.82),backgroundPadding:new Cesium.Cartesian2(9,6),pixelOffset:new Cesium.Cartesian2(0,-20),scaleByDistance:new Cesium.NearFarScalar(100000,1.0,12000000,.6),disableDepthTestDistance:1000000},properties:{kind:'selected-label'}});
  }

  function setMetric(k,manual=false) {
    if(!METRICS[k])return;state.metric=k;state.customMetric=manual;computePriority();updateCityStyles();updateAll();
  }
  function selectChapter(i) {
    i=((i%CHAPTERS.length)+CHAPTERS.length)%CHAPTERS.length;
    state.chapter=i;state.metric=CHAPTERS[i][3];state.customMetric=false;state.region='';state.ascending=(i===3);$('regionSelect').value='';$('sortToggle').textContent=state.ascending?'升序 ↑':'降序 ↓';document.body.classList.add('story-open');$('chapterSelect').value=String(i);
    updateTopicMetrics();
    if(state.view==='local')returnNational(false);
    setMetric(state.metric);
    const cameraTargets=[
      [105,32,9800000], [108,33,7600000], [106,31,9000000], [103,29,8500000], [105,32,8200000]
    ];
    const target=cameraTargets[i];
    const insight=chapterInsight(i);
    if(i>=2&&insight.lead){selectCity(insight.lead,false);flyToCity(insight.lead,false);}
    else if(viewer)viewer.camera.flyTo({destination:Cesium.Cartesian3.fromDegrees(target[0],target[1],target[2]),orientation:{heading:0,pitch:-Cesium.Math.PI_OVER_TWO,roll:0},duration:1.8});
    const labels=['CHINA / NATIONAL OVERVIEW','URBAN CLUSTERS / 城市群比较','POPULATION EXPOSURE / 人口热暴露','GREEN INFRASTRUCTURE / 绿色空间','ADAPTATION PRIORITY / 适应优先区'];
    $('sceneModeLabel').textContent=labels[i];
    document.querySelectorAll('.chapter').forEach((b,j)=>b.classList.toggle('active',j===i));
    updateAll();
  }
  function updateTopicMetrics(){
    const select=$('topicMetricSelect');if(!select)return;
    const allowed=HISTORICAL_YEARS.includes(state.year)?['temp']:(CHAPTER_METRICS[state.chapter]||[CHAPTERS[state.chapter][3]]);
    select.innerHTML=allowed.map(k=>`<option value="${k}">${esc(METRICS[k]?.name||k)}</option>`).join('');
    select.value=allowed.includes(state.metric)?state.metric:CHAPTERS[state.chapter][3];
  }
  function setYear(year){
    state.year=YEAR_STEPS.includes(year)?year:2025;
    if(HISTORICAL_YEARS.includes(state.year)&&state.view==='local')returnNational(false);
    if(HISTORICAL_YEARS.includes(state.year)&&state.metric!=='temp'){state.metric='temp';state.customMetric=false;}
    updateTopicMetrics();computePriority();updateCityStyles();if(state.view==='local')rebuildCellLayer();updateAll();
  }
  function setRegion(g) {
    state.region=g;state.previewGroup='';if(state.view==='local')returnNational(false);updateCityStyles();updateAll();
    if(g){const sample=VISIBLE_CENTRES.filter(c=>c.group===g&&finite(c.lon)&&finite(c.lat)&&finite(cityValue(c)));if(sample.length){const avgLon=sample.reduce((s,c)=>s+c.lon,0)/sample.length,avgLat=sample.reduce((s,c)=>s+c.lat,0)/sample.length;viewer.camera.flyTo({destination:Cesium.Cartesian3.fromDegrees(avgLon,avgLat,3600000),duration:1.35,orientation:{heading:0,pitch:-Cesium.Math.PI_OVER_TWO,roll:0}});}}
  }
  function openLocal(site) {
    stopStoryAuto();
    const w=WINDOWS[site];if(!w)return;
    const c=VISIBLE_CENTRES.find(v=>v.id===w.id)||state.selectedCity;
    if(!c)return;
    state.view='local';state.local=site;state.localMetric='temp';state.selectedCity=c;state.selectedCell=null;
    clearHover();clearLocalLayer();
    if(selectedHalo){viewer.entities.remove(selectedHalo);selectedHalo=null;}
    if(selectedLabel){viewer.entities.remove(selectedLabel);selectedLabel=null;}
    for(const v of cityVisuals.values()){v.point.show=false;v.column.show=false;}
    for(const label of cityLabelEntities.values())label.show=false;
    if(countryLabel)countryLabel.show=false;
    focusHalos.forEach(h=>h.show=false);
    buildCellLayer();
    $('localToolbar').hidden=false;$('localCityName').textContent=site;$('localMetricSelect').value='temp';
    $('sceneModeLabel').textContent='CITY DETAIL / 精细样区';$('globeCaption').textContent=`${site.toUpperCase()} · APPROX. 1 KM GRID ANALYSIS`;
    $('viewKicker').textContent='CITY DETAIL / 城市精细视图';$('mapTitle').textContent=`${site} · 城市热环境精细分析`;$('mapSubtitle').textContent='点击立体网格查看温度、人口、植被、水体与最近公园距离；网格位置为约 1 km 定位示意。';
    $('backNational').hidden=false;setNav('cityMode');updateAll();flyToCity(c,true);
  }
  function buildCellLayer() {
    const w=WINDOWS[state.local],c=state.selectedCity;if(!w||!c)return;
    clearLocalLayer();
    const m=w.m||17,n=w.n||17,p0=w.xy[0],pc=w.xy[1],pr=w.xy[m];
    const cv=[pc[0]-p0[0],pc[1]-p0[1]],rv=[pr[0]-p0[0],pr[1]-p0[1]];
    const det=cv[0]*rv[1]-rv[0]*cv[1]||1;
    const cos=Math.max(.25,Math.cos(Cesium.Math.toRadians(c.lat)));
    const cellLon=.0076/cos,cellLat=.0076;
    w.xy.forEach((xy,i)=>{
      const dx=xy[0]-p0[0],dy=xy[1]-p0[1];
      const col=(dx*rv[1]-rv[0]*dy)/det,row=(cv[0]*dy-dx*cv[1])/det;
      const lon=c.lon+(col-(m-1)/2)*(.009/cos);
      const lat=c.lat- (row-(n-1)/2)*.009;
      const value=localValue(w,i);
      if(!finite(value))return; // no observation: no polygon, no placeholder cell
      const norm=metricNorm(value,state.localMetric,true),height=400+norm*4200;
      const halfLon=cellLon/2,halfLat=cellLat/2;
      const hierarchy=Cesium.Cartesian3.fromDegreesArray([lon-halfLon,lat-halfLat,lon+halfLon,lat-halfLat,lon+halfLon,lat+halfLat,lon-halfLon,lat+halfLat]);
      const base=colorFor(value,state.localMetric,true);
      const entity=viewer.entities.add({
        id:`grid-${i}`,name:`${siteLabel(state.local)} 样区第 ${Math.floor(i/WINDOWS[state.local].m)+1} 行、第 ${i%WINDOWS[state.local].m+1} 列`,
        polygon:{hierarchy,height:0,extrudedHeight:height,material:base.withAlpha(w.urban[i]?.78:.35),outline:true,outlineColor:base.withAlpha(.85),outlineWidth:1,closeTop:true,closeBottom:true},
        properties:{kind:'cell',index:i}
      });
      cellVisuals.set(i,{entity,polygon:entity.polygon,index:i,base,lon,lat});
    });
    localOrigin=viewer.entities.add({position:Cesium.Cartesian3.fromDegrees(c.lon,c.lat,1000),ellipse:{semiMajorAxis:11500,semiMinorAxis:11500,material:Cesium.Color.fromCssColorString('#72f0d2').withAlpha(.045),outline:true,outlineColor:Cesium.Color.fromCssColorString('#9dffe7').withAlpha(.65),outlineWidth:2}});
    const localCount=$('localDataCount');if(localCount)localCount.textContent=`当前指标有效网格：${cellVisuals.size} / ${w.xy.length}`;
  }
  function siteLabel(s){return s||'城市';}
  function styleCell(i,highlight) {
    const cell=cellVisuals.get(i);if(!cell)return;
    const w=WINDOWS[state.local],v=localValue(w,i),base=colorFor(v,state.localMetric,true);
    cell.polygon.material=(highlight?brighter(base,.45):base).withAlpha(highlight?.98:(w.urban[i]?.78:.35));
    cell.polygon.outlineColor=highlight?Cesium.Color.WHITE.withAlpha(1):base.withAlpha(.82);
    cell.polygon.outlineWidth=highlight?2:1;
  }
  function clearLocalLayer() {
    for(const cell of cellVisuals.values())viewer?.entities.remove(cell.entity);
    cellVisuals.clear();activeCells=[];
    if(localOrigin&&viewer){viewer.entities.remove(localOrigin);localOrigin=null;}
    if(hovered?.type==='cell')hovered=null;
  }
  function selectCell(i) {
    state.selectedCell=i;state.selectedCity=state.selectedCity;styleCell(i,true);updateInspector();
  }
  function returnNational(fly=true) {
    clearHover();clearLocalLayer();state.view='national';state.local=null;state.selectedCell=null;
    $('localToolbar').hidden=true;$('backNational').hidden=true;
    updateCityStyles();updateSelectedHalo();$('sceneModeLabel').textContent='CHINA / NATIONAL OVERVIEW';$('globeCaption').textContent='CHINA URBAN CLIMATE · NATIONAL OVERVIEW';
    $('viewKicker').textContent='全国城市气候';$('mapTitle').textContent='热浪之下，城市如何纳凉？';$('mapSubtitle').textContent='从地表温度、人口暴露与绿色空间出发，读懂城市里的热与凉。';
    if(fly)flyChina(1.5);else updateAll();setNav('chinaMode');
  }

  function chapterInsight(index){
    const metric=CHAPTERS[index][3];
    const rows=VISIBLE_CENTRES.filter(c=>(!state.region||c.group===state.region)&&finite(cityValue(c,metric)));
    const ascending=index===3;
    rows.sort((a,b)=>ascending?cityValue(a,metric)-cityValue(b,metric):cityValue(b,metric)-cityValue(a,metric));
    const lead=rows[0]||null;
    const count=rows.length;
    const label=METRICS[metric].name;
    const value=lead?`${fmt(cityValue(lead,metric),1)} ${METRICS[metric].unit}`:'暂无有效样本';
    let note='当前筛选范围内的有效中文地名城市中心';
    let text='本章仅展示具有对应有效观测值的城市中心；没有该项数据的区域不会绘制符号，也不会参与排名。';
    if(index===1){
      const groupStats=GROUPS.map(g=>{const vals=VISIBLE_CENTRES.filter(c=>(!state.region||c.group===state.region)&&c.group===g&&finite(cityValue(c,metric))).map(c=>cityValue(c,metric));return {name:g,n:vals.length,value:vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null};}).filter(g=>g.n>0).sort((a,b)=>b.value-a.value);
      const topGroup=groupStats[0]||null;
      return {lead:topGroup?{name:topGroup.name}:null,count,value:topGroup?`${fmt(topGroup.value,2)} °C`:'暂无有效样本',note:'代表城市群样本等权均值最高',text:`城市群对比以已有归属的代表城市中心为样本，对各组有效城市中心的内部温差取等权平均。当前共有 ${count.toLocaleString('zh-CN')} 个城市中心具备内部温差数据；${topGroup?`${topGroup.name} 的代表样本均值最高（${topGroup.n} 个有效城市中心）。`:'当前没有可比较的城市群样本。'}该结果不代表城市群全域平均，也不等同于城乡热岛强度。`};
    }
    if(index===0){
      text=`先从夏季地表温度观察城市热环境的空间差异。当前 ${count.toLocaleString('zh-CN')} 个中文地名城市中心具有 ${state.year} 年${state.tod==='D'?'昼间':'夜间'}有效温度记录。地表温度反映卫星观测时地表状态，不等同于近地面气温。`;
      note='最高地表温度样本 · 仅比较当前有效记录';
    }else if(index===1){
      text=`城市内部温差采用城市中心内部温度 P90−P50，描述样区内热端差异。当前 ${count.toLocaleString('zh-CN')} 个城市中心有可用结果；它不是城乡参照法计算的城市热岛强度。`;
      note='内部温差较高样本 · P90−P50';
    }else if(index===2){
      text=`人口热暴露将温度阈值与固定年份人口背景叠加。昼间阈值为 35°C、夜间为 25°C。当前 ${count.toLocaleString('zh-CN')} 个城市中心有可用暴露比例；人口背景并非逐年动态人口。`;
      note='高温暴露人口占比较高样本';
    }else if(index===3){
      text=`绿色资源指标来自城市中心内林地、灌丛和草本覆盖统计。当前 ${count.toLocaleString('zh-CN')} 个城市中心有可用人均绿色资源值；它不等同于居民可进入的公园面积。公园邻近分析仅在具备精细样区数据的城市开展。`;
      note='人均林灌草面积较低样本 · 资源缺口提示';
    }else{
      text=`综合优先关注指数由城市内部温差、高温暴露人口占比和反向人均林灌草面积的百分位秩加权构成。当前 ${count.toLocaleString('zh-CN')} 个城市中心三项数据齐全。它是课程研究中的空间初筛指标，不是健康风险预测。`;
      note='综合优先关注指数较高样本 · 启发式权重';
    }
    return {lead,count,label,value,note,text};
  }
  function renderStory(){
    const title=$('storyTitle'),body=$('storyText'),statLabel=$('storyStatLabel'),statValue=$('storyStatValue'),statNote=$('storyStatNote'),progress=$('storyProgress'),next=$('storyNext');
    if(!title)return;
    if(state.customMetric){
      const rows=validCityList().sort((a,b)=>cityValue(b)-cityValue(a)),lead=rows[0]||null,meta=METRICS[state.metric];
      title.textContent=`${meta.name} · 自定义图层`;
      body.textContent=`当前正在浏览${meta.name}。地图只绘制当前 ${state.year} 年${state.tod==='D'?'昼间':'夜间'}具有有效指标值的中文地名城市中心；缺测城市不显示，也不参与当前排名。你可以继续切换年份、昼夜或空间筛选，观察有效样本的变化。`;
      statLabel.textContent=`当前指标有效样本 · ${rows.length.toLocaleString('zh-CN')} 个`;
      statValue.textContent=lead?lead.name:'暂无数据';statNote.textContent=lead?`${fmt(cityValue(lead),1)} ${meta.unit}`:'当前指标无可用记录';
      progress.style.width='100%';$('storyChapterNo').textContent='CUSTOM';
      document.querySelectorAll('.chapter').forEach(b=>b.classList.remove('active'));
      next.textContent='返回地图故事 →';return;
    }
    const item=CHAPTERS[state.chapter],insight=chapterInsight(state.chapter);
    title.textContent=item[1];body.textContent=insight.text;statLabel.textContent=`${insight.note} · ${insight.count.toLocaleString('zh-CN')} 个有效样本`;
    statValue.textContent=insight.lead?insight.lead.name:'暂无数据';statNote.textContent=insight.lead?insight.value:'当前指标无可用记录';
    progress.style.width=`${(state.chapter+1)/CHAPTERS.length*100}%`;
    $('storyChapterNo').textContent=`${String(state.chapter+1).padStart(2,'0')} / ${String(CHAPTERS.length).padStart(2,'0')}`;
    next.textContent=state.chapter===CHAPTERS.length-1?'重新观看 ↺':'继续下一章 →';
  }
  function stopStoryAuto(){if(storyTimer){clearInterval(storyTimer);storyTimer=null;}const b=$('storyAuto');if(b)b.textContent='自动讲述';}
  function toggleStoryAuto(){
    if(storyTimer){stopStoryAuto();return;}
    if(state.view==='local')return;
    if(state.customMetric)selectChapter(state.chapter);else if(state.chapter>=CHAPTERS.length-1)selectChapter(0);
    $('storyAuto').textContent='停止讲述';
    storyTimer=setInterval(()=>{
      if(state.chapter>=CHAPTERS.length-1){stopStoryAuto();return;}
      selectChapter(state.chapter+1);
    },7500);
  }

  function updateLegend() {
    const local=state.view==='local',m=local?LOCAL_METRICS[state.localMetric]:METRICS[state.metric],pal=PALETTES[m.palette];
    $('legendMetric').textContent=m.name;
    $('legendRamp').style.background=`linear-gradient(90deg,${pal.join(',')})`;
    $('legendMin').textContent=m.min===0?'LOW':fmt(m.min,0)+(m.unit?' '+m.unit:'');
    $('legendMax').textContent=fmt(m.max,0)+(m.unit?' '+m.unit:'');
    const encoding=$('encodingText');if(encoding){const wording={temp:'颜色表示地表温度高低。',weighted:'颜色表示人口加权温度高低。',span:'颜色表示城市内部温差，描边强调差异。',hot:'点大小表示高温暴露人口，颜色表示数量等级。',share:'颜色表示高温暴露人口占比。',green:'绿色深浅表示林灌草覆盖率。',per:'绿色深浅表示人均林灌草面积。',priority:'颜色和点大小共同表示综合优先关注程度。',density:'点大小表示人口密度。'};encoding.textContent=(wording[state.view==='local'?state.localMetric:state.metric]||'颜色表示当前指标等级。')+' 缺测样本不参与排名。';}
    const topic=$('topicLegendRamp');if(topic){topic.style.background=`linear-gradient(90deg,${pal.join(',')})`;$('topicLegendMetric').textContent=m.name;$('topicLegendMin').textContent=m.min===0?'低':fmt(m.min,0)+(m.unit?' '+m.unit:'');$('topicLegendMax').textContent=fmt(m.max,0)+(m.unit?' '+m.unit:'');}
  }
  function updateHeading() {
    if(state.view==='local')return;
    const chapter=CHAPTERS[state.chapter];
    $('viewKicker').textContent=state.region?`${state.region} / REGIONAL VIEW`:'PLANETARY VIEW / 全国城市气候';
    $('mapTitle').textContent=state.region?`${state.region} · 城市热环境比较`:'热浪之下，城市如何纳凉？';
    $('mapSubtitle').textContent=chapter[2];
  }
  function updateInspector() {
    const c=state.selectedCity;
    if(state.view==='local'&&state.selectedCell!==null){
      const w=WINDOWS[state.local],i=state.selectedCell,v=localValue(w,i),m=LOCAL_METRICS[state.localMetric],park=PARKS[state.local],near=park?.nearest?.[i],parkInfo=Number.isInteger(near)?park.parks[near]:null;
      $('selectedName').textContent=`${state.local} · 样区第 ${Math.floor(i/WINDOWS[state.local].m)+1} 行、第 ${i%WINDOWS[state.local].m+1} 列`;$('selectedMeta').textContent='约 1 km 样区像元 · 地理位置为中心定位示意';$('selectedMetricName').textContent=m.name;$('selectedUnit').textContent=m.unit||'网格分类';$('selectedValue').textContent=fmt(v,1);
      $('detailGrid').innerHTML=[['地表温度',fmt(w.series[seriesKey()]?.[i])+' °C'],['网格人口',fmt(w.pop[i],0)+' 人'],['林灌草覆盖',fmt(w.green[i])+' %'],['水体覆盖',fmt(w.water[i])+' %'],['最近公园距离',fmt(park?.distance?.[i],2)+' km'],['最近公园',parkInfo?.[0]||'缺测']].map(([k,x])=>`<div><span>${k}</span><b>${esc(x)}</b></div>`).join('');
      $('cellDetails').hidden=false;$('cellDetails').innerHTML=`<div class="cell-detail-note">网格数据为原项目真实属性；网格经纬度为近似定位，不用于精确测量。</div>`;
      $('enterCityBtn').disabled=true;$('enterCityBtn').textContent='精细样区已打开';return;
    }
    $('cellDetails').hidden=true;
    if(!c){$('selectedName').textContent='选择一个城市';$('selectedMeta').textContent='将光标移至地球上的城市光柱，或从排行榜选择城市。';$('selectedMetricName').textContent=METRICS[state.metric].name;$('selectedUnit').textContent=METRICS[state.metric].unit||'当前指标';$('selectedValue').textContent='—';$('detailGrid').innerHTML='<div><span>人口加权温度</span><b>—</b></div><div><span>高温暴露占比</span><b>—</b></div><div><span>城市内部温差</span><b>—</b></div><div><span>人均林灌草</span><b>—</b></div>';$('enterCityBtn').disabled=true;$('enterCityBtn').textContent='进入精细样区 ↗';return;}
    const v=cityValue(c),a=series(c);$('selectedName').textContent=c.name;$('selectedMeta').textContent=`${c.prov||'省级归属待核实'} · ${c.group||'未归类'}`;$('selectedMetricName').textContent=METRICS[state.metric].name;$('selectedUnit').textContent=METRICS[state.metric].unit||'当前指标';$('selectedValue').textContent=fmt(v,1);
    $('detailGrid').innerHTML=[['人口加权温度',fmt(a[2])+' °C'],['高温暴露占比',fmt(a[4])+' %'],['城市内部温差',fmt(a[1])+' °C'],['人均林灌草',fmt(c.per)+' m²']].map(([k,x])=>`<div><span>${k}</span><b>${x}</b></div>`).join('');
    const hasSite=c.sites?.some(s=>WINDOWS[s]);$('enterCityBtn').disabled=!hasSite;$('enterCityBtn').textContent=hasSite?'进入精细样区 ↗':'暂无精细样区';
  }
  function updateRanking() {
    const list=validCityList().filter(c=>finite(cityValue(c))).sort((a,b)=>(state.ascending?1:-1)*(cityValue(a)-cityValue(b))).slice(0,8);
    const max=Math.max(1,...list.map(c=>Math.abs(cityValue(c))));
    $('rankingTitle').textContent=`${METRICS[state.metric].name} TOP ${list.length}`;$('rankUnit').textContent=METRICS[state.metric].unit;
    $('rankingList').innerHTML=list.map((c,i)=>{const v=cityValue(c),n=clamp(Math.abs(v)/max)*100,col=colorFor(v).toCssHexString();return `<button class="rank-row" data-city-id="${c.id}"><span class="rank-no">${String(i+1).padStart(2,'0')}</span><span class="rank-main"><span class="rank-name">${esc(c.name)}</span><span class="rank-bar"><i style="--width:${n}%;--bar:${col}"></i></span></span><strong class="rank-value">${fmt(v,1)}</strong></button>`;}).join('')||'<p class="group-note">当前筛选范围暂无有效样本。</p>';
  }
  function updateGroups() {
    const averages=GROUPS.map(g=>{const arr=VISIBLE_CENTRES.filter(c=>c.group===g).map(c=>cityValue(c)).filter(finite);return {name:g,value:arr.length?arr.reduce((s,v)=>s+v,0)/arr.length:null,n:arr.length};}).filter(a=>a.n>0);
    const max=Math.max(1,...averages.map(a=>Math.abs(a.value||0)));
    $('groupList').innerHTML=averages.map(a=>`<button class="group-row" data-group="${a.name}" title="${a.n} 个有效城市样本"><span class="group-name">${a.name}</span><span class="group-bar"><i style="width:${Math.abs(a.value||0)/max*100}%;"></i></span><strong class="group-value">${fmt(a.value,1)}</strong></button>`).join('')||'<p class="group-note">当前指标没有可用的城市群样本。</p>';
  }
  function updateAll() {
    computePriority();
    if(state.view==='national'&&state.selectedCity&&(!finite(cityValue(state.selectedCity))||(state.region&&state.selectedCity.group!==state.region)||(!$('showAll').checked&&!state.selectedCity.sites?.length))){const old=state.selectedCity;applyCityStyle(old,false);state.selectedCity=null;if(selectedHalo){viewer?.entities.remove(selectedHalo);selectedHalo=null;}if(selectedLabel){viewer?.entities.remove(selectedLabel);selectedLabel=null;}}
    updateHeading();updateLegend();updateInspector();updateRanking();updateGroups();renderStory();
    $('metricSelect').value=state.metric;$('regionSelect').value=state.region;$('weightWrap').hidden=state.metric!=='priority';$('weightSelect').value=String(state.weight);
    $('yearSlider').value=state.year;$('yearLabel').textContent=`${state.year} 年夏季`;$('dayBtn').classList.toggle('selected',state.tod==='D');$('nightBtn').classList.toggle('selected',state.tod==='N');$('timeDescription').textContent=HISTORICAL_YEARS.includes(state.year)?'MODIS 长期温度序列 · 仅地表温度':`夏季${state.tod==='D'?'昼间':'夜间'}地表温度`;$('timeDescription').nextElementSibling.textContent=HISTORICAL_YEARS.includes(state.year)?'历史节点：2000—2020':'当前公平性指标：2023—2025';
    const valid=validCityList().length;$('renderCount').textContent=`${valid.toLocaleString('zh-CN')} 个城市中心具备当前指标`;
    $('localToolbar').hidden=state.view!=='local';$('metricSelect').disabled=state.view==='local';$('regionSelect').disabled=state.view==='local';$('localCityName').textContent=state.local||'';$('localMetricSelect').value=state.localMetric;$('siteSelect').value=state.local||'';$('backNational').hidden=state.view!=='local';
    if(state.view==='local'){$('sceneModeLabel').textContent='CITY DETAIL / 精细样区';$('globeCaption').textContent=`${state.local} · APPROX. 1 KM GRID ANALYSIS`;}
    $('systemStatus').textContent=state.view==='local'?'CITY DETAIL ACTIVE':`GLOBE ONLINE · ${valid.toLocaleString('zh-CN')} VALID CENTRES`;
  }
  function setNav(id){['globeMode','chinaMode','cityMode'].forEach(k=>$(k).classList.toggle('active',k===id));}
  function resetSelected(){if(state.selectedCity)applyCityStyle(state.selectedCity,false);state.selectedCity=null;state.selectedCell=null;if(selectedHalo){viewer.entities.remove(selectedHalo);selectedHalo=null;}if(selectedLabel){viewer.entities.remove(selectedLabel);selectedLabel=null;}document.body.classList.remove('has-selection');updateInspector();}
  function startPlay(){
    if(playTimer){clearInterval(playTimer);playTimer=null;$('playBtn').textContent='▶';return;}
    $('playBtn').textContent='Ⅱ';playTimer=setInterval(()=>{const i=YEAR_STEPS.indexOf(state.year);setYear(YEAR_STEPS[(i+1)%YEAR_STEPS.length]);$('yearSlider').value=state.year;},1800);
  }
  function rebuildCellLayer(){if(state.view!=='local')return;const old=state.selectedCell;buildCellLayer();if(old!==null)styleCell(old,true);}
  function initControls() {
    $('metricSelect').addEventListener('change',e=>setMetric(e.target.value,true));
    $('chapterSelect').addEventListener('change',e=>selectChapter(+e.target.value));
    $('topicMetricSelect').addEventListener('change',e=>{ $('metricSelect').value=e.target.value; setMetric(e.target.value,false); });
    $('regionSelect').addEventListener('change',e=>setRegion(e.target.value));
    $('weightSelect').addEventListener('change',e=>{state.weight=+e.target.value;computePriority();updateCityStyles();updateAll();});
    $('siteSelect').innerHTML='<option value="">选择城市样区</option>'+Object.keys(WINDOWS).map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('');
    $('siteSelect').addEventListener('change',e=>{if(e.target.value)openLocal(e.target.value);});
    const citySearch=$('citySearch'),cityResults=$('citySearchResults');
    const searchLabel=citySearch.closest('.filter-section')?.querySelector('label[for="citySearch"]');
    const searchWrap=citySearch.closest('.city-search');
    const mapSearch=document.createElement('div');mapSearch.className='map-city-search';mapSearch.append(searchWrap,cityResults);$('globeShell').append(mapSearch);
    function renderCitySearch(){
      const q=citySearch.value.trim();
      if(!q){cityResults.innerHTML='';cityResults.hidden=true;return;}
      const groups=[...new Set(VISIBLE_CENTRES.map(c=>c.group).filter(Boolean))].filter(g=>g.includes(q)).slice(0,3);
      const sites=Object.keys(WINDOWS||{}).filter(s=>s.includes(q)).slice(0,4);
      const rows=VISIBLE_CENTRES.filter(c=>/^[\u3400-\u9fff]/u.test(String(c.name||''))&&(String(c.name).includes(q)||String(c.group||'').includes(q)||(c.sites||[]).some(s=>String(s).includes(q)))).slice(0,8);
      const groupHtml=groups.map(g=>`<button type="button" data-group="${esc(g)}" role="option"><b>${esc(g)}</b><small>城市群</small></button>`).join('');
      const siteHtml=sites.map(s=>`<button type="button" data-site="${esc(s)}" role="option"><b>${esc(s)}</b><small>重点样区</small></button>`).join('');
      const cityHtml=rows.map(c=>`<button type="button" data-city-id="${c.id}" role="option"><b>${esc(c.name)}</b><small>${esc(c.group||'重点城市')}</small></button>`).join('');
      cityResults.innerHTML=groupHtml+siteHtml+cityHtml||( '<div class="city-search-empty">没有找到对应城市、城市群或样区</div>' );
      cityResults.hidden=false;
    }
    citySearch.addEventListener('input',renderCitySearch);
    citySearch.addEventListener('keydown',e=>{if(e.key==='Enter'){const first=cityResults.querySelector('[data-city-id]');if(first)first.click();}});
    $('clearCitySearch').addEventListener('click',()=>{citySearch.value='';renderCitySearch();citySearch.focus();});
    cityResults.addEventListener('click',e=>{const b=e.target.closest('[data-city-id],[data-group],[data-site]');if(!b)return;if(b.dataset.group){setRegion(b.dataset.group);citySearch.value=b.dataset.group;cityResults.hidden=true;return;}if(b.dataset.site){openLocal(b.dataset.site);citySearch.value=b.dataset.site;cityResults.hidden=true;return;}const c=cityById.get(+b.dataset.cityId);if(c){selectCity(c,true);citySearch.value=c.name;cityResults.hidden=true;}});
    $('showAll').addEventListener('change',()=>{applyCityVisibility();updateAll();});
    $('showFocus').addEventListener('change',applyCityVisibility);
    $('dayBtn').addEventListener('click',()=>{state.tod='D';computePriority();updateCityStyles();if(state.view==='local')rebuildCellLayer();updateAll();});
    $('nightBtn').addEventListener('click',()=>{state.tod='N';computePriority();updateCityStyles();if(state.view==='local')rebuildCellLayer();updateAll();});
    $('yearSlider').addEventListener('input',e=>setYear(+e.target.value));
    $('playBtn').addEventListener('click',startPlay);
    $('stepBtn').addEventListener('click',()=>{const i=YEAR_STEPS.indexOf(state.year);setYear(YEAR_STEPS[(i+1)%YEAR_STEPS.length]);$('yearSlider').value=state.year;});
    $('resetView').addEventListener('click',()=>flyChina());$('zoomIn').addEventListener('click',()=>viewer.camera.zoomIn(1100000));$('zoomOut').addEventListener('click',()=>viewer.camera.zoomOut(1500000));
    $('globeMode').addEventListener('click',flyWorld);$('chinaMode').addEventListener('click',()=>flyChina());$('cityMode').addEventListener('click',()=>{
      if(state.view==='local')returnNational(false);
      state.view='national';state.local=null;state.region='';resetSelected();
      $('showAll').checked=false;$('showFocus').checked=true;
      document.body.classList.remove('map-focus');document.body.classList.add('story-open');
      $('focusBtn').setAttribute('aria-pressed','false');$('focusBtn').textContent='收起面板';$('focusBtn').title='收起详情面板';
      setNav('cityMode');applyCityVisibility();updateAll();
      viewer.camera.flyTo({destination:Cesium.Cartesian3.fromDegrees(105,32,9800000),orientation:{heading:0,pitch:-Cesium.Math.PI_OVER_TWO,roll:0},duration:1.4});
    });
    $('localMetricSelect').addEventListener('change',e=>{state.localMetric=e.target.value;state.selectedCell=null;clearLocalLayer();buildCellLayer();updateLegend();updateInspector();});
    $('enterCityBtn').addEventListener('click',()=>{const c=state.selectedCity;if(!c?.sites?.length)return;const site=c.sites.find(s=>WINDOWS[s]);if(site)openLocal(site);});
    $('backNational').addEventListener('click',()=>returnNational(true));
    $('clearSelection').addEventListener('click',resetSelected);
    $('sortToggle').addEventListener('click',()=>{state.ascending=!state.ascending;$('sortToggle').textContent=state.ascending?'升序 ↑':'降序 ↓';updateRanking();});
    $('chapters').addEventListener('click',e=>{const b=e.target.closest('[data-chapter]');if(b)selectChapter(+b.dataset.chapter);});
    $('storyNext').addEventListener('click',()=>selectChapter(state.customMetric?state.chapter:state.chapter+1));
    $('storyAuto').addEventListener('click',toggleStoryAuto);
    $('rankingList').addEventListener('pointerover',e=>{const b=e.target.closest('[data-city-id]');if(!b)return;const c=cityById.get(+b.dataset.cityId);if(c)setHoverCity(c);});
    $('rankingList').addEventListener('pointerout',e=>{const from=e.target.closest('[data-city-id]'),to=e.relatedTarget?.closest?.('[data-city-id]');if(from&&!to)clearHover();});
    $('rankingList').addEventListener('click',e=>{const b=e.target.closest('[data-city-id]');if(!b)return;const c=cityById.get(+b.dataset.cityId);if(c)selectCity(c,true);});
    $('groupList').addEventListener('pointerover',e=>{const b=e.target.closest('[data-group]');if(!b)return;state.previewGroup=b.dataset.group;applyCityVisibility();});
    $('groupList').addEventListener('pointerout',e=>{const from=e.target.closest('[data-group]'),to=e.relatedTarget?.closest?.('[data-group]');if(from&&!to){state.previewGroup='';applyCityVisibility();}});
    $('groupList').addEventListener('click',e=>{const b=e.target.closest('[data-group]');if(b)setRegion(state.region===b.dataset.group?'':b.dataset.group);});
    $('methodsBtn').addEventListener('click',()=>$('methodsDialog').showModal());$('footerMethods').addEventListener('click',()=>$('methodsDialog').showModal());$('closeMethods').addEventListener('click',()=>$('methodsDialog').close());
    $('fullscreenBtn').addEventListener('click',()=>{const el=$('globeShell');if(!document.fullscreenElement)el.requestFullscreen?.();else document.exitFullscreen?.();});
    $('focusBtn').addEventListener('click',()=>{
      const active=document.body.classList.toggle('map-focus');
      $('focusBtn').setAttribute('aria-pressed',String(active));
      if(!active)document.body.classList.add('story-open');
      $('focusBtn').title=active?'展开左侧与右侧详情面板':'收起详情面板';
      $('focusBtn').setAttribute('aria-label',$('focusBtn').title);
      $('focusBtn').textContent=active?'展开详情':'收起面板';
      setTimeout(()=>viewer?.resize(),180);
    });
    document.addEventListener('fullscreenchange',()=>setTimeout(()=>viewer?.resize(),120));
    window.addEventListener('resize',()=>viewer?.resize());
    new ResizeObserver(()=>{viewer?.resize();viewer?.scene.requestRender();}).observe($('globeShell'));
  }

  function boot() {
    initControls();
    updateTopicMetrics();
    setNav('chinaMode');
    document.body.classList.add('map-focus');
    $('focusBtn').setAttribute('aria-pressed','true');
    $('focusBtn').textContent='展开详情';
    $('focusBtn').title='展开左侧与右侧详情面板';
    $('focusBtn').setAttribute('aria-label',$('focusBtn').title);
    if(!CENTRES.length){$('loading').innerHTML='<strong>未找到城市数据</strong><small>请确认 data/centres.js、windows.js 等数据文件仍在项目目录。</small>';return;}
    if(!VISIBLE_CENTRES.length){$('loading').innerHTML='<strong>没有可显示的中文地名记录</strong><small>当前数据中没有可核验的中文地名。</small>';return;}
    initGlobe();
  }
  boot();
})();



