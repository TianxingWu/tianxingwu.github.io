/* One pre-rendered movie per page of nine previews. Each live view loads
   its own point sequence. Playback changes the scene, never the camera. */
(() => {
  'use strict';
  const {$,$$,icon,playIcon,pressed,clamp,rangePaint,gentle,cell,Player,pad,wrap}=WF;
  const items=window.worldflowOrbits, perPage=9, pageCount=Math.ceil(items.length/perPage);
  const wall=$('#orbit-gallery'),toggle=$('#orbit-toggle'),dialog=$('#cloud-dialog');
  const host=$('#cloud-player'),panel=$('#cloud-panel'),canvas=$('#cloud-view');
  const recording=$('#cloud-recording'),zoom=$('#cloud-zoom'),options=$('.cloud-options',host);
  const hint=$('#cloud-hint'),status=$('#cloud-status'),info=$('#cloud-info');
  const paint=recording.getContext('2d',{alpha:false});
  const colors=$$('[data-color]',dialog);
  const liveScenes=items.flatMap((item,i)=>item.live?[i]:[]);
  const recordings=items.flatMap((item,i)=>item.live?[]:[i]);
  let page=0, gallery, collection=liveScenes;
  const fileFor=i=>'orbits-'+(Math.floor(i/perPage)+1);
  function showPage(n){
    page=wrap(n,pageCount);
    const playing=gallery?.wants??!gentle();
    gallery?.destroy();
    wall.replaceChildren();
    const first=page*perPage;
    const tiles=items.slice(first,first+perPage).map(({title,live},i)=>{
      const b=document.createElement('button');
      b.className=live?'cloud-tile live':'cloud-tile';
      b.type='button';
      b.setAttribute('aria-haspopup','dialog');
      b.setAttribute('aria-label',live?'Explore '+title+' in 3D':'Watch '+title+' point cloud');
      b.innerHTML='<canvas width="576" height="336" aria-hidden="true"></canvas>'+
        (live?'<span class="live-label">'+icon('drag')+'Interactive</span>':'')+
        '<span class="orbit-title">'+title+'</span><span class="glass">'+icon('expand')+'</span>';
      b.onclick=()=>{
        const start=gallery.frame,playing=gallery.wants;
        collection=live?liveScenes:recordings;
        color='rgb';
        WF.show(dialog);
        openCloud(first+i,start,playing);
      };
      wall.appendChild(b);
      return $('canvas',b).getContext('2d',{alpha:false});
    });
    $('#orbits-page').textContent=pad(page+1)+' / '+pad(pageCount);
    wall.setAttribute('aria-label','Point clouds '+(first+1)+' to '+(first+tiles.length)+' of '+items.length);
    gallery=new Player({host:wall,file:fileFor(first),posterFrame:16,playing,
      change:on=>playIcon(toggle,on,'point cloud gallery'),
      render:src=>tiles.forEach((ctx,k)=>cell(ctx,src,3,k))});
  }
  $('#orbits-prev').onclick=()=>showPage(page-1);
  $('#orbits-next').onclick=()=>showPage(page+1);
  toggle.onclick=()=>gallery.toggle();
  showPage(0);

  let index=0, session=0, current, meta, raster, drag=null, color='rgb', data;
  let renderer=null,gl,dirty=false,usable=true,yaw=0,pitch=0;
  let frame=-1, lastInk='';
  let pendingStart=0, pendingWants=false, geometryLoad, restoreTimer, redraw=0;
  // A motion preference change can arrive before the geometry and player.
  WF.motion.addEventListener('change',()=>{if(gentle())pendingWants=false});
  const toRad=Math.PI/180;
  const work=()=>{
    const c=document.createElement('canvas');
    c.width=384;c.height=224;
    return c.getContext('2d',{willReadFrequently:true});
  };
  const depth=work(),palette=work();
  function discard(){
    session++;
    clearTimeout(restoreTimer);
    cancelAnimationFrame(redraw);
    redraw=0;
    geometryLoad?.abort();
    geometryLoad=null;
    $('.transport',host).replaceChildren();
    current?.destroy();
    current=null;
    if (raster?.close)raster.close();
    raster=null;
    data=null;
    meta=null;
    frame=-1;
    drag=null;
    lastInk='';
    if(usable)renderer?.clear();
    paint.clearRect(0,0,576,336);
    status.textContent='';
    info.textContent='';
  }
  function applyTone(track){
    color=track;
    pressed(colors,colors.find(b=>b.dataset.color===track));
    current?.redraw();
  }
  async function geometry(url,signal) {
    if(typeof createImageBitmap==='function' && location.protocol!=='file:'){
      const res=await fetch(url,{signal});
      if(!res.ok)throw Error('Missing geometry');
      const bytes=await res.blob();
      if(signal.aborted)throw Error('Scene changed');
      return await createImageBitmap(bytes,{colorSpaceConversion:'none'});
    }
    const img=new Image();
    img.src=url;
    await img.decode();
    return img;
  }

  function useFrame(src,n) {
    if (!raster || !meta || !data || (n===frame && color===lastInk)) return;
    const {width:w,height:h,columns,depths,xRays,yRays}=meta;
    const slot=meta.tracks.indexOf(color);
    const col=slot%meta.colorColumns, row=Math.floor(slot/meta.colorColumns);
    if(n!==frame) {
      depth.drawImage(raster,(n%columns)*w,Math.floor(n/columns)*h,w,h,0,0,w,h);
      const geo=depth.getImageData(0,0,w,h).data;
      // An exact mapping of each valid raster sample to a source PLY point.
      // Float64 ray * depth is rounded to Float32 just once on assignment.
      const xyz=data.xyz, indices=data.indices;
      let j=0, p=0;
      for(let y=0;y<h;y++){
        const ray=yRays[y];
        for(let x=0;x<w;x++,p+=4){
          // Every point present in the source PLY is drawn.
          if(geo[p+1]!==255)continue;
          const d=depths[geo[p]];
          indices[j]=p;
          xyz[j*3]=xRays[x]*d;
          xyz[j*3+1]=ray*d;
          xyz[j*3+2]=-d;
          j++;
        }
      }
      if (meta.counts[n]!==j) throw Error('Invalid point count');
      data.count=j;
      // Freeze all colorings on the same decoded frame for recoloring
      // while paused. The video's currentTime can be between frame times.
      palette.drawImage(src,0,0);
      frame=n;
      info.textContent=j.toLocaleString('en-US')+' points · Frame '+(n+1)+'/120';
    }
    const px=palette.getImageData(col*w,row*h,w,h).data;
    for(let i=0;i<data.count;i++){
      const p=data.indices[i];
      data.rgb[3*i]=px[p];data.rgb[3*i+1]=px[p+1];data.rgb[3*i+2]=px[p+2];
    }
    lastInk=color;
    dirty=true;
    draw();
    if(usable)status.textContent='';
    panel.classList.remove('preparing');
  }
  async function openCloud(n,start=0,playing=!gentle(),fallback=false) {
    discard();
    index=wrap(n,items.length);
    const token=session;
    const item=items[index];
    pendingStart=start;
    pendingWants=playing;
    $('#cloud-title').textContent=item.title;
    $('#cloud-index').textContent=pad(collection.indexOf(index)+1)+' / '+pad(collection.length);
    panel.classList.add('preparing');
    // The gallery and recorded views need no ray tables or PLY metadata.
    if(item.live && !fallback && usable && !window.worldflowClouds){
      status.textContent='Loading point sequence…';
      hint.textContent='';
      options.hidden=true;
      recording.hidden=true;
      canvas.hidden=false;
      try {await WF.loadScript('assets/clouds/sequence.js')}
      catch {fallback=true}
      if(token!==session||!dialog.open)return;
    }
    meta=window.worldflowClouds?.[item.live];
    if(item.live&&(!meta||!usable || !meta.tracks?.length || !meta.available?.length))fallback=true;
    const live=Boolean(item.live)&&!fallback;
    canvas.hidden=!live;
    recording.hidden=live;
    options.hidden=!live;
    host.classList.toggle('manual-camera',live);
    $('.cloud-foot',panel).hidden=!live;
    status.textContent=live?'Loading point sequence…':'Loading recording…';
    if(!live){
      hint.textContent=fallback?'The interactive view could not load. Showing the recorded camera path.':
        'Recorded camera path. Choose a scene marked Interactive to move the camera.';
      current=new Player({host,file:fileFor(index),poster:null,start,playing:pendingWants,loadPaused:true,controls:$('.transport',host),
        render:src=>{
          cell(paint,src,3,index%perPage);
          status.textContent='';
          panel.classList.remove('preparing');
        }});
      return;
    }
    hint.textContent='Drag to change the viewpoint. Double-click for a front view.';
    palette.canvas.width=meta.width*meta.colorColumns;
    palette.canvas.height=meta.height*Math.ceil(meta.tracks.length/meta.colorColumns);
    options.dataset.count=String(meta.available.length);
    const slots=meta.width*meta.height;
    data={count:0,xyz:new Float32Array(3*slots),indices:new Uint32Array(slots),rgb:new Uint8Array(3*slots),pivot:meta.pivot,fov:meta.fov};
    for (const b of colors)b.hidden=!meta.available.includes(b.dataset.color);
    applyTone(meta.available.includes(color)?color:'rgb');
    // The room opens from the left. Other scenes keep their right-side view.
    yaw=meta.initialYaw??12;pitch=3;zoom.value=94;rangePaint(zoom);
    const fail=()=>{
      if(token===session&&dialog.open)openCloud(index,current?.frame??start,current?.wants??pendingWants,true);
    };
    // Wait for geometry first. The clip starts at the actual frame seen on the wall.
    geometryLoad=new AbortController();
    geometry(meta.geometry,geometryLoad.signal).then(bitmap=>{
      if (token!==session||!dialog.open){bitmap.close?.();return}
      raster=bitmap;
      if(bitmap.width!==meta.width*meta.columns||bitmap.height!==meta.height*meta.rows)throw Error('Unexpected atlas shape');
      current=new Player({host,url:meta.colors,poster:null,start,playing:pendingWants,loadPaused:true,
        controls:$('.transport',host),render:(src,k)=>{
          if(token!==session || !dialog.open)return;
          try {useFrame(src,k)} catch(e){fail()}
        }});
      current.video.addEventListener('error',fail,{once:true});
    }).catch(fail);
  }

  // +X right, +Y up, camera toward -Z. The same pivot and relative-depth
  // units are retained for a whole clip and all of its color tracks.
  function camera(){
    const a=yaw*toRad,b=pitch*toRad;
    const sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b);
    const w=canvas.width,h=canvas.height;
    const scale=Math.min(w,h*12/7)*zoom.valueAsNumber/100*.87;
    // Separate adjacent samples on the 384-column grid. Keep individual
    // points visible on small screens and in the CPU rasterizer.
    const spacing=scale/meta.width;
    const size=Math.max(gl ? 1 : Math.SQRT2, spacing*.68);
    return {w,h,right:[ca,0,-sa],up:[-sa*sb,cb,-ca*sb],forward:[-sa*cb,-sb,-ca*cb],
      pivot:data.pivot,focal:scale*.5/Math.tan(data.fov*toRad*.5),size};
  }
  // A perspective projection with a real depth test, never a deformation of
  // an image. No synthesis of occluded surfaces at oblique angles.
  function webgl(gl){
    const vs=`attribute vec3 a_position;
      attribute vec3 a_color;
      varying vec3 v_color;
      uniform vec3 u_right, u_up, u_forward;
      uniform vec2 u_scale;
      uniform float u_pivot;
      uniform mediump float u_size;
      void main() {
        vec3 p=a_position+vec3(0.0,0.0,u_pivot);
        float z=dot(p,u_forward)+u_pivot;
        vec2 plane=vec2(dot(p,u_right),dot(p,u_up));
        gl_Position=vec4(plane*u_scale,1.0010005*z-0.10005,z);
        gl_PointSize=u_size+1.0;
        v_color=a_color;
      }`;
    const fs=`precision mediump float;
      varying vec3 v_color;
      uniform mediump float u_size;
      void main(){
        // A one-pixel edge avoids snapping a fine circular point to a hard
        // square as the camera moves. Use the original color at its center.
        float d=length(gl_PointCoord-vec2(.5))*(u_size+1.0)-u_size*.5;
        float coverage=1.0-smoothstep(-.5,.5,d);
        if(coverage<=0.0)discard;
        gl_FragColor=vec4(v_color*coverage,coverage);
      }`;
    const program=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
    const coords=gl.createBuffer(),palette=gl.createBuffer();
    const vars={};
    for(const key of ['right','up','forward','scale','size','pivot'])vars[key]=gl.getUniformLocation(program,'u_'+key);
    function upload(b,name,arr,type){
      const i=gl.getAttribLocation(program,name);
      gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,3,type,type===gl.UNSIGNED_BYTE,0,0);
    }
    const clear=()=>gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    return {clear, draw(cam){
      if(dirty){
        upload(coords,'a_position',data.xyz,gl.FLOAT);
        upload(palette,'a_color',data.rgb,gl.UNSIGNED_BYTE);
        dirty=false;
      }
      gl.viewport(0,0,cam.w,cam.h);
      clear();
      for(const prop of ['right','up','forward'])gl.uniform3fv(vars[prop],cam[prop]);
      gl.uniform1f(vars.pivot,cam.pivot);
      gl.uniform2f(vars.scale,2*cam.focal/cam.w,2*cam.focal/cam.h);
      gl.uniform1f(vars.size,cam.size);
      gl.drawArrays(gl.POINTS,0,data.count);
    }};
  }
  // Keep the same real point data and camera controls on devices without WebGL.
  function software(ctx){
    let bitmap,zBuffer;
    const clear=()=>ctx.clearRect(0,0,canvas.width,canvas.height);
    return {clear, draw(cam){
      const {w,h,pivot,focal,size,right,up,forward}=cam;
      if(!bitmap||bitmap.width!==w||bitmap.height!==h){
        bitmap=ctx.createImageData(w,h);
        zBuffer=new Float32Array(w*h);
      }
      zBuffer.fill(Infinity);bitmap.data.fill(0);
      const pixels=bitmap.data,points=data.xyz,rgb=data.rgb,r=size*.5;
      for(let i=0;i<data.count*3;i+=3){
        const x=points[i],y=points[i+1],z=points[i+2]+pivot;
        const d=x*forward[0]+y*forward[1]+z*forward[2]+pivot;
        if(d<.05)continue;
        const u=(w-1)*.5+(x*right[0]+z*right[2])*focal/d;
        const v=(h-1)*.5-(x*up[0]+y*up[1]+z*up[2])*focal/d;
        for(let py=Math.max(0,Math.ceil(v-r));py<=Math.min(h-1,v+r);py++){
          for(let px=Math.max(0,Math.ceil(u-r));px<=Math.min(w-1,u+r);px++){
            const j=py*w+px;
            if(d>=zBuffer[j]||(py-v)**2+(px-u)**2>r*r)continue;
            zBuffer[j]=d;
            pixels[j*4]=rgb[i];pixels[j*4+1]=rgb[i+1];pixels[j*4+2]=rgb[i+2];pixels[j*4+3]=255;
          }
        }
      }
      ctx.putImageData(bitmap,0,0);
    }};
  }


  function sizeCanvas(){
    if(!renderer || !canvas.clientWidth)return;
    // Supersample narrow screens so neighboring PLY points remain distinct
    // even when the display area is smaller than the source grid.
    const target=Math.max(devicePixelRatio||1,(gl?1024:720)/canvas.clientWidth);
    const density=Math.min(target,gl?3:2,(gl?2048:940)/canvas.clientWidth);
    const w=Math.round(canvas.clientWidth*density),h=Math.round(canvas.clientHeight*density);
    if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h;}
  }
  function draw(){
    if(!usable||!dialog.open||!data?.count||canvas.hidden)return;
    if(!renderer){
      gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true});
      renderer=gl?webgl(gl):software(canvas.getContext('2d'));
      sizeCanvas();
    }
    renderer.draw(camera());
  }
  function reset(){
    yaw=0;pitch=0;zoom.value=104;rangePaint(zoom);draw();
  }
  function next(direction){
    const target=collection[wrap(collection.indexOf(index)+direction,collection.length)];
    openCloud(target,current?.frame??pendingStart,current?.wants??pendingWants);
  }
  $('#cloud-prev').onclick=()=>next(-1);
  $('#cloud-next').onclick=()=>next(1);
  dialog.addEventListener('close',discard);
  $('#reset-view').onclick=reset;
  colors.forEach(b=>b.onclick=()=>applyTone(b.dataset.color));
  zoom.oninput=()=>{rangePaint(zoom);draw()};
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    usable=false;
    if(!dialog.open||canvas.hidden)return;
    status.textContent='Restoring 3D view…';
    restoreTimer=setTimeout(()=>{
      if(dialog.open&&!canvas.hidden&&!usable)openCloud(index,current?.frame??pendingStart,current?.wants??pendingWants,true);
    },2000);
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    clearTimeout(restoreTimer);
    usable=true;renderer=null;dirty=true;
    if(dialog.open&&!canvas.hidden){
      status.textContent='';
      draw();
    }
  });
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||!data?.count)return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,a:yaw,b:pitch,id:e.pointerId};
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    yaw=clamp(drag.a-(e.clientX-drag.x)*85/canvas.clientWidth,-48,48);
    pitch=clamp(drag.b+(e.clientY-drag.y)*65/canvas.clientHeight,-34,34);
    if(!redraw)redraw=requestAnimationFrame(()=>{redraw=0;draw()});
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null});
  canvas.addEventListener('dblclick',reset);
  dialog.addEventListener('keydown',e=>{
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.matches('input')) return;
    const arrows={ArrowRight:[3,0],ArrowLeft:[-3,0],ArrowUp:[0,3],ArrowDown:[0,-3]};
    if (e.code==='Space' && e.target===canvas) {
      e.preventDefault();current?.toggle();return;
    }
    if (e.key==='Home' && data){e.preventDefault();reset();return}
    if (!Object.hasOwn(arrows,e.key))return;
    e.preventDefault();
    const [dx,dy]=arrows[e.key];
    if(e.shiftKey&&dx){
      current?.setPlaying(false);
      current?.seek(current.frame+Math.sign(dx));return;
    }
    if(!data||e.target!==canvas){
      if(dx)next(Math.sign(dx));
      return;
    }
    yaw=clamp(yaw+dx,-48,48);
    pitch=clamp(pitch+dy,-34,34);
    draw();
  });
  new ResizeObserver(()=>{sizeCanvas();draw()}).observe(canvas);
})();
