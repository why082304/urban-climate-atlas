/* Card-based imagery switching inspired by RE_KumikoBench. */
window.initBasemaps = function (viewer, config) {
  const C = Cesium;
  const choices = [
    {id:'satellite',name:'卫星影像',url:config.imageryUrl,level:config.imageryMaximumLevel,credit:config.imageryCredit,saturation:1,brightness:1},
    {id:'topo',name:'地形地图',url:config.topoUrl,level:19,credit:config.topoCredit,saturation:1,brightness:1},
    {id:'relief',name:'地形晕渲',url:config.reliefUrl,level:13,credit:config.reliefCredit,saturation:0,brightness:.65},
    {id:'night',name:'深色夜间',url:config.nightUrl,level:16,credit:config.nightCredit,saturation:1,brightness:1},
  ];
  const root=document.createElement('details');
  root.className='basemap-control';
  root.innerHTML='<summary>切换底图</summary><div class="basemap-panel"><div class="basemap-choices"></div><div class="basemap-live"><button type="button" class="live-heat-toggle" aria-pressed="false">实时地表温度（NASA）</button><small>MODIS Terra · 近实时卫星观测</small></div><p class="basemap-status" role="status"></p><a href="data/china.jpg" target="_blank" rel="noopener">查看中国标准地图原件 ↗</a></div>';
  document.getElementById('globeShell').append(root);
  const mapLegend=document.createElement('div');
  mapLegend.className='live-heat-map-legend';
  mapLegend.innerHTML='<div><span>实时地表温度</span><b>NASA · MODIS Terra</b></div><i></i><p><span>低温</span><span>高温</span></p><small>地表温度（°C）</small>';
  document.getElementById('globeShell').append(mapLegend);
  const status=root.querySelector('.basemap-status');
  const cards=root.querySelector('.basemap-choices');
  let currentLayer=null;
  let currentId=null;
  let requestedId=null;
  let liveLayer=null;
  const liveButton=root.querySelector('.live-heat-toggle');
  const liveCheck=document.getElementById('liveHeatCheck');
  function toggleLiveHeat(enabled){
    if(enabled && !liveLayer){
      const d=new Date(Date.now()-3*86400000).toISOString().slice(0,10);
      const url='https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_Land_Surface_Temp_Day/default/'+d+'/GoogleMapsCompatible_Level7/{z}/{y}/{x}.jpg';
      const provider=new C.UrlTemplateImageryProvider({url,maximumLevel:7,tilingScheme:new C.WebMercatorTilingScheme(),credit:new C.Credit('NASA EOSDIS GIBS · MODIS Terra')});
      liveLayer=viewer.imageryLayers.addImageryProvider(provider,1); liveLayer.alpha=.72; liveLayer.brightness=1.05;
      provider.errorEvent.addEventListener(()=>{status.textContent='实时热图暂时没有可用影像，请稍后重试；底图仍可正常使用。';});
      status.textContent='实时热图已开启 · NASA MODIS Terra（约延迟 3 天）';
    } else if(!enabled && liveLayer){ viewer.imageryLayers.remove(liveLayer,true); liveLayer=null; status.textContent='实时热图已关闭'; }
    liveButton.setAttribute('aria-pressed',String(enabled)); liveButton.classList.toggle('active',enabled); if(liveCheck)liveCheck.checked=enabled; mapLegend.classList.toggle('is-visible',enabled); viewer.scene.requestRender();
  }
  liveButton.onclick=()=>toggleLiveHeat(liveButton.getAttribute('aria-pressed')!=='true');
  if(liveCheck)liveCheck.onchange=()=>toggleLiveHeat(liveCheck.checked);
  function select(id) {
    const choice=choices.find(c=>c.id===id)||choices[0];
    requestedId=choice.id;
    const available=!choice.local||viewer.camera.positionCartographic.height<100000;
    const effective=available?choice:choices[0];
    cards.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.map===effective.id)));
    const sourceName=choice.id==='osm'?'OpenStreetMap':'Esri';
    status.textContent=available?choice.name+' · '+({light:'浅灰配色，突出专题数据',osm:'开源街道、建筑与生活设施',street:'彩色路网与交通地名',satellite:'真实地表影像',topo:'道路、地名与地形综合底图',relief:'仅显示地形起伏阴影',night:'深色背景，适合夜间热环境专题'}[choice.id])+' · 来源：'+sourceName:'当前：卫星影像（全国视角）；放大至城市后恢复'+choice.name+'。';
    root.querySelector('summary').textContent='底图 · '+effective.name+'（'+sourceName+'）';
    const credit=document.querySelector('.globe-credit');
    if(credit)credit.textContent=effective.name+'：'+effective.credit;
    try{localStorage.setItem('urban-atlas-basemap',choice.id)}catch{}
    if(currentId===effective.id)return;
    const previous=currentLayer;
    currentId=effective.id;
    currentLayer=null;
    if(effective.url){
      const provider=new C.UrlTemplateImageryProvider({url:effective.url,maximumLevel:effective.level,tilingScheme:new C.WebMercatorTilingScheme(),credit:new C.Credit(effective.credit)});
      let failures=0;
      provider.errorEvent.addEventListener(()=>{
        if(currentId!==effective.id)return;
        if(++failures>=3)status.textContent=effective.name+'连接异常，请切换其他底图或稍后重试。';
      });
      currentLayer=viewer.imageryLayers.addImageryProvider(provider,0);
      currentLayer.saturation=effective.saturation;
      currentLayer.brightness=effective.brightness;
    }
    if(previous)viewer.imageryLayers.remove(previous,true);
    viewer.scene.requestRender();
  }
  for(const c of choices){
    const button=document.createElement('button');
    button.type='button';button.dataset.map=c.id;button.setAttribute('aria-pressed','false');
    const sourceLabel=c.id==='osm'?'OpenStreetMap':'Esri';
    button.innerHTML='<span class="basemap-preview '+c.id+'" aria-hidden="true"></span><span>'+c.name+'<small class="basemap-source">'+sourceLabel+'</small></span>';
    button.title=c.local?'切换并进入城市尺度查看':'切换为'+c.name+'（'+(c.id==='osm'?'OpenStreetMap':'Esri')+'）';
    button.onclick=()=>{
      select(c.id);
      if(c.local && viewer.camera.positionCartographic.height>=100000){
        const canvas=viewer.scene.canvas;
        const point=viewer.camera.pickEllipsoid(new C.Cartesian2(canvas.clientWidth/2,canvas.clientHeight/2),viewer.scene.globe.ellipsoid);
        const target=point?C.Cartographic.fromCartesian(point):viewer.camera.positionCartographic;
        status.textContent='正在进入城市尺度，加载'+c.name+'…';
        viewer.camera.flyTo({destination:C.Cartesian3.fromRadians(target.longitude,target.latitude,45000),orientation:{heading:0,pitch:-Math.PI/2,roll:0},duration:1.2,complete:()=>select(requestedId),cancel:()=>select(requestedId)});
      }
    };cards.append(button);
  }
  root.addEventListener('keydown',event=>{if(event.key==='Escape'){root.open=false;root.querySelector('summary').focus()}});
  document.addEventListener('pointerdown',event=>{if(!root.contains(event.target))root.open=false});
  let initial='satellite';
  try{initial=localStorage.getItem('urban-atlas-basemap')||initial}catch{}
  select(initial);
  toggleLiveHeat(true);
  viewer.camera.changed.addEventListener(()=>select(requestedId));
  viewer.camera.moveEnd.addEventListener(()=>select(requestedId));
};


