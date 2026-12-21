(() => {
  'use strict';
  const {$,$$,icon,pad,image,gentle,playIcon,pressed,clamp,wrap,cell,block,paintState,Player,Compare}=WF;
  const {scenes,hero,probes}=worldflow;
  const getScene=id=>scenes.find(s=>s.id===id);
  const feature=$('#teaser'), stage=$('.volume canvas',feature), ctx=stage.getContext('2d');
  const rgb=$('.feature-video canvas',feature).getContext('2d',{alpha:false});
  const stateCover=$('.volume img',feature);
  // Verbatim excerpts. Ellipses mark words omitted from long input prompts.
  const prompts={
    v31:'An astronaut clad in a pristine white spacesuit … floats through space.',
    v19:'A couple in formal evening wear … caught in a heavy downpour with umbrellas.',
    v24:'A person … performs a robot dance in a neon-lit room.',
    v16:'A colossal tornado … swirls above a glowing cityscape at night.',
    v56:'Vincent van Gogh … applies strokes to a canvas on an easel.',
    v07:'A rider on a sleek black motorcycle rounds a corner on a winding mountain road.'
  };
  // The shared grid cell reserves enough room for every prompt at this width.
  // Only the active quote is visible or exposed to assistive technology.
  const promptLines=$('.prompt-lines',feature);
  const quotes=hero.map((id,i)=>{
    const line=i?document.createElement('q'):$('#feature-text');
    line.textContent=prompts[id];
    if(i)promptLines.append(line);
    return line;
  });

  // Orthographic view of 16 actual 24×14 temporal planes. The selected
  // plane is brought to the front, with the others remaining in time order.
  function volume(atlas,active) {
    if(!atlas.naturalWidth)return;
    if(!stateCover.hidden)stateCover.hidden=true;
    const tilt=.25, yaw=.54, unit=37;
    const ax=unit*Math.cos(yaw), ay=-unit*Math.sin(yaw)*Math.sin(tilt), by=unit*Math.cos(tilt);
    const dx=unit*Math.sin(yaw),dy=unit*Math.cos(yaw)*Math.sin(tilt);
    const ox=(stage.width-ax*24+dx*15)/2,oy=(stage.height-by*14-ay*24+dy*15)/2;
    const order=[active,...Array.from({length:16},(_,n)=>n).filter(n=>n!==active)];
    ctx.clearRect(0,0,stage.width,stage.height);
    for(let i=15;i>=0;i--){
      ctx.save();
      ctx.transform(ax/unit,ay/unit,0,by/unit,ox-i*dx,oy-i*dy);
      const w=24*unit,h=14*unit;
      ctx.imageSmoothingEnabled=false;
      ctx.globalAlpha=i?.49+.43*(15-i)/15:1;
      ctx.drawImage(atlas,0,order[i]*14,24,14,0,0,w,h);
      ctx.globalAlpha=1;
      ctx.strokeStyle=i?'#65dace97':'#90efdc';
      ctx.lineWidth=i?1.5:2.5;
      ctx.strokeRect(0,0,w,h);
      if(i===0){
        ctx.beginPath();
        ctx.strokeStyle='#091b2d3d';ctx.lineWidth=1.25;
        for(let x=1;x<24;x++){ctx.moveTo(x*unit,0);ctx.lineTo(x*unit,h)}
        for(let y=1;y<14;y++){ctx.moveTo(0,y*unit);ctx.lineTo(w,y*unit)}
        ctx.stroke();
      }
      ctx.restore();
    }
    $('#state-label').textContent='PCA · '+pad(active+1)+'/16';
  }

  let featurePlayer,featureIndex=0;
  let visibleId=hero[0], visibleFrame=getScene(visibleId).posterFrame;
  function setFeature(n) {
    featureIndex=wrap(n,hero.length);
    const index=featureIndex, id=hero[index],s=getScene(id);
    const playing=featurePlayer?.wants??!gentle();
    const usePoster=!featurePlayer || !playing;
    featurePlayer?.destroy();
    // Retain the last matching pair until the new state and RGB are both
    // ready. A slow request must never put two different scenes side by side.
    let last=-1;
    const projection=image('assets/states/'+id+'.png',()=>featurePlayer?.redraw());
    featurePlayer=new Player({host:feature,file:'teaser-'+id,playing,
      poster:usePoster?id:null,posterFrame:usePoster?s.posterFrame:0,
      advance:()=>setFeature(index+1),
      change:on=>feature.dataset.playing=String(on),
      controls:$('.transport',feature),render:(src,frame)=>{
        if(!projection.naturalWidth)return;
        if(last<0) {
          visibleId=id;
          $('#feature-text').removeAttribute('id');
          quotes[index].id='feature-text';
          $('#feature-count').textContent=pad(index+1)+' / '+pad(hero.length);
          $('.feature-video img',feature).hidden=true;
          rgb.canvas.hidden=false;
          $('.feature-video button',feature).setAttribute('aria-label','Inspect '+s.title+' and its world state');
        }
        visibleFrame=frame;
        const k=block(frame);
        if(k!==last){volume(projection,k);last=k;}
        cell(rgb,src,1,0);
      }});
  }
  $$('.flow-stage button').forEach(b=>b.onclick=()=>WF.inspect(visibleId,visibleFrame,featurePlayer.wants,2,hero));
  $('#feature-prev').onclick=()=>setFeature(featureIndex-1);
  $('#feature-next').onclick=()=>setFeature(featureIndex+1);
  setFeature(0);

  $('#example-count').textContent=String(scenes.length);
  const wall=$('#wall'),pageSize=6,total=Math.ceil(scenes.length/pageSize);
  let page=0,mode='rgb',gallery;
  const wallToggle=$('#wall-play');
  function makeGallery() {
    const playing=gallery?.wants??!gentle();
    gallery?.destroy();
    wall.replaceChildren();
    const entries=scenes.slice(page*pageSize,(page+1)*pageSize).map((s,i)=>{
      const tile=document.createElement('button');
      tile.className='tile';tile.type='button';
      tile.setAttribute('aria-haspopup','dialog');
      tile.setAttribute('aria-label','Inspect '+s.title+' and its world state');
      tile.innerHTML='<canvas width="432" height="252" aria-hidden="true"></canvas><span class="tile-caption">'+s.title+'</span><span class="glass">'+icon('expand')+'</span>';
      wall.appendChild(tile);
      const ctx=$('canvas',tile).getContext('2d',{alpha:false});
      const result={ctx,state:null,id:s.id,x:216};
      tile.onclick=()=>WF.inspect(s.id,gallery.frame,gallery.wants,mode==='state'?0:mode==='rgb'?1:2);
      tile.addEventListener('pointermove',event=>{
        if(event.pointerType!=='mouse'||mode!=='compare')return;
        const r=tile.getBoundingClientRect();
        result.x=clamp((event.clientX-r.left)/r.width*432,20,412);
        gallery.redraw();
      });
      tile.addEventListener('pointerleave',()=>{result.x=216;gallery.redraw()});
      return result;
    });
    const columns=Math.min(3,entries.length);
    let last=-1;
    gallery=new Player({host:wall,file:'gallery-'+(page+1),posterFrame:30,playing,
      change:on=>playIcon(wallToggle,on,'gallery'),render:(src,frame)=>{
        const k=block(frame);
        if(mode==='state'&&k===last)return;
        entries.forEach((entry,i)=>{
          if(mode!=='rgb'&&!entry.state){
            entry.state=image('assets/states/'+entry.id+'.png',()=>gallery?.redraw());
          }
          const {ctx,state,x}=entry;
          if(mode!=='state'||!state?.naturalWidth)cell(ctx,src,columns,i);
          if(mode==='compare'){
            ctx.save();ctx.beginPath();
            ctx.moveTo(0,0);ctx.lineTo(x+41,0);ctx.lineTo(x-41,252);ctx.lineTo(0,252);ctx.closePath();
            ctx.clip();paintState(ctx,state,k);ctx.restore();
            ctx.beginPath();ctx.moveTo(x+41,0);ctx.lineTo(x-41,252);
            ctx.lineWidth=1.2;ctx.strokeStyle='#ffffffd9';ctx.stroke();
          } else if(mode==='state')paintState(ctx,state,k);
        });
        last=mode==='state'&&entries.every(e=>e.state.naturalWidth)?k:-1;
      }});
    $('#wall-count').textContent=pad(page+1)+' / '+pad(total);
  }
  for(const b of $$('[data-wall]'))b.onclick=()=>{
    pressed($$('[data-wall]'),b);
    mode=wall.dataset.mode=b.dataset.wall;
    gallery.redraw();
  };
  $('#wall-prev').onclick=()=>{page=wrap(page-1,total);makeGallery()};
  $('#wall-next').onclick=()=>{page=wrap(page+1,total);makeGallery()};
  wallToggle.onclick=()=>gallery.toggle();
  makeGallery();

  // Only the example changes at the end of a clip. The chosen renderer,
  // the comparison boundary and the user's playback preference stay fixed.
  // Button order is independent of the track positions in each video atlas.
  const names={depth:'Depth',instances:'Segmentation',skeleton:'Skeleton',densepose:'DensePose',raft:'Optical flow'};
  const panel=$('#probe'),rail=$('#probe-rail'),tracks=$('#probe-tracks');
  const stateCtx=$('.probe-state canvas').getContext('2d');
  const notes={
    metro72:'A figure rises from a bench on a nearly dark subway platform.',
    v09:'A man lifts a cheeseburger with both hands and takes a bite.',
    v24:'A dancer moves against the neon lights.',
    v56:'A painter reaches across a canvas in a sunlit studio.',
    v06:'A motorcycle glides across a snow-covered field.',
    v31:'An astronaut floats against a field of stars.',
    v19:'Two umbrellas move apart as the couple walks away.'
  };
  const advance=$('#probe-auto'),count=$('#probe-count');
  const examples=probes.map(getScene);
  let probe,layer='depth',current=0,automatic=!gentle();
  const compare=new Compare($('#probe-compare'),()=>probe?.redraw());
  const states=[];
  const eligible=n=>examples[n].tracks.includes(layer);
  function following(){
    for(let i=1;i<=examples.length;i++){
      const n=(current+i)%examples.length;
      if(eligible(n))return n;
    }
    return current;
  }
  function syncOptions(){
    const scene=examples[current];
    const cards=$$('button',rail),choices=$$('button',tracks);
    for(const [i,card] of cards.entries())card.hidden=!eligible(i);
    const visible=cards.filter(b=>!b.hidden);
    pressed(cards,cards[current]);
    count.textContent=pad(visible.indexOf(cards[current])+1)+' / '+pad(visible.length);
    pressed(choices,choices.find(b=>b.dataset.track===layer));
    const mask=choices.find(b=>b.dataset.track==='instances');
    mask.title=scene.tracks.includes('instances')?'Segmentation':'Show the next scene with segmentation';
    $('.tag-right',panel).textContent=names[layer];
    compare.fitLabels();
  }
  function setProbe(n){
    const playing=probe?.wants??!gentle();
    const start=playing?0:probe?.frame??0;
    const immediate=Boolean(probe);
    current=n;
    const scene=examples[n];
    probe?.destroy();probe=null;
    compare.el.classList.add('await-frame');
    stateCtx.clearRect(0,0,168,98);
    $('#probe-title').textContent=scene.title;
    $('#probe-note').textContent=notes[scene.id];
    syncOptions();
    const file='probe-'+scene.id;
    probe=new Player({host:$('.probe-left',panel),file,poster:start?null:file,playing,start,immediate,
      advance:()=>setProbe(following()),controls:$('.transport',panel),render:(src,frame)=>{
        compare.draw(src,2,scene.tracks.indexOf(layer));
        compare.el.classList.remove('await-frame');
        if(!states[n])states[n]=image('assets/states/'+scene.id+'.png',()=>{
          if(n===current)probe?.redraw();
        });
        paintState(stateCtx,states[n],block(frame));
      }});
    probe.video.loop=!automatic;
  }
  for(const [key,name] of Object.entries(names)){
    const b=document.createElement('button');
    b.type='button';b.dataset.track=key;b.textContent=name;
    b.onclick=()=>{
      layer=key;
      if(!eligible(current))setProbe(following());
      else {
        syncOptions();
        probe.redraw();
      }
    };
    tracks.appendChild(b);
  }
  WF.onView(rail,()=>rail.style.setProperty('--rail-image','url("assets/stills/probe-rail.jpg")'));
  rail.style.setProperty('--rail-width',(100*examples.length)+'%');
  examples.forEach(({title},i)=>{
    const b=document.createElement('button');
    b.type='button';b.title=title;
    b.setAttribute('aria-label',title);
    b.style.backgroundPosition=(i*100/(examples.length-1))+'% 50%';
    b.onclick=()=>{if(current!==i)setProbe(i)};
    rail.appendChild(b);
  });
  function setAdvance(enabled){
    automatic=enabled;
    advance.setAttribute('aria-pressed',String(enabled));
    probe.video.loop=!enabled;
  }
  advance.onclick=()=>setAdvance(!automatic);
  WF.motion.addEventListener('change',()=>{if(gentle())setAdvance(false)});
  setProbe(0);
  setAdvance(automatic);
})();
