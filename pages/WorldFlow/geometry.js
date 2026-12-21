// The maps, validation curves and spiral samples use the authors' figures.
(() => {
  'use strict';
  const {$, $$, cell, pressed, Player} = WF;
  const controls = $$('[data-study]');
  const photos = $$('.heat img');
  const slots = ['frame', 'native', 'vae', 'compressed'];
  const dot = $('.query-dot');
  const time = $('#affinity-time');
  const frames = [0,16,32,48];
  const frameOptions = $('.frame-options');
  const findings = {
    cats:[144,272,'In V-JEPA space, a patch of the white cat’s fur matches the black cat more closely than the white blanket. In VAE space, the blanket is the closer match. Compressing V-JEPA features for reconstruction makes the similarity map look more like the VAE’s.','A white cat and a black cat sit beside a white blanket.'],
    stripes:[208,240,'For a patch on the striped shirt, V-JEPA highlights the people. The VAE also matches the stripes on the sofa.','A woman in a striped shirt and a man on a striped sofa.'],
    chairs:[112,144,'V-JEPA matches the wooden chair with the blue chair. The VAE also picks out the wood grain on the table and floor.','Two chairs of different materials stand beside a wooden table.'],
    vases:[688,240,'V-JEPA matches the red vase with the blue vase. In VAE space, the red mug is a closer match.','Blue and red mugs and vases on a table.'],
    time:[400,176,'With the query fixed in frame 32, V-JEPA tracks the animal across frames. VAE latents and compressed V-JEPA features also match regions of the seabed with similar textures.','An animal swimming over the seabed.']
  };
  const source = (sample, field) => 'assets/study/'+sample+'-'+field+'.jpg';
  let example = 'cats', when = 16;
  function showMaps(){
    const temporal = example==='time';
    const [cx,cy,copy,description]=findings[example];
    const target=temporal?'t'+when:example;
    time.hidden=!temporal;
    if(temporal){
      for(const [i,img] of $$('img',frameOptions).entries()){
        if(!img.hasAttribute('src'))img.src=source('t'+frames[i],'frame');
      }
    }
    photos.forEach((img,i)=>{
      const frame = temporal && !i ? 't32' : target;
      img.src=example==='cats'?img.dataset.src:source(frame,slots[i]);
      img.alt=i ? ['','Native V-JEPA','LTX VAE','Compressed V-JEPA'][i]+' cosine similarity'+(temporal?' in frame '+when:'')+'. '+description : description;
    });
    dot.style.left=100*cx/768+'%';
    dot.style.top=100*cy/448+'%';
    $('#query-label').textContent=temporal?'Query · Frame 32':'Query patch';
    $('#finding').textContent=copy;
    pressed(controls,controls.find(c=>c.dataset.study===example));
    pressed($$('button',frameOptions),frameOptions.children[frames.indexOf(when)]);
  }
  for (const step of frames) {
    const b=document.createElement('button');
    b.type='button';
    b.innerHTML='<img width="70" height="41" alt=""><span>Frame '+step+'</span>';
    b.onclick=()=>{when=step;showMaps()};
    frameOptions.appendChild(b);
  }
  controls.forEach(b=>b.onclick=()=>{example=b.dataset.study;showMaps()});
  WF.onView($('#similarity'),showMaps);

  // Orthographic illustration of interpolation in a two-dimensional section
  // of token space. No trained samples or empirical trajectories are implied.
  function interpolation(cx, spherical) {
    const cy=83, r=72, a=-.42, ca=Math.cos(a), sa=Math.sin(a);
    const color=spherical?'#207c6c':'#b96039';
    const xyz = (u,v,w)=>[cx+r*(ca*u-sa*v),cy+r*(sa*u+ca*v),w];
    const point=([x,y])=>x.toFixed(2)+','+y.toFixed(2);
    const path=p=> 'M'+p.map(point).join('L');
    let out='<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="url(#shell)" stroke="#9fbab9" stroke-width="1.2"/>';
    const grid=[];
    const turn=.26;
    function globe(lon,lat) {
      const x=Math.cos(lat)*Math.sin(lon),y=Math.sin(lat),z=Math.cos(lat)*Math.cos(lon);
      return xyz(x,Math.cos(turn)*y+Math.sin(turn)*z,Math.cos(turn)*z-Math.sin(turn)*y);
    }
    for(let k=-4;k<=4;k++) {
      const line=[],meridian=[];
      for(let i=-90;i<=90;i++) {
        const f=i*Math.PI/180;
        line.push(globe(2*f,k*Math.PI/11));
        meridian.push(globe(k*Math.PI/9,f));
      }
      grid.push(line,meridian);
    }
    let ink='';
    for(const line of grid)for(let i=1;i<line.length;i++){
      if(line[i][2]>0)ink+=(line[i-1][2]<=0||i===1?'M'+point(line[i-1]):'')+'L'+point(line[i]);
    }
    out+='<path fill="none" stroke="#99b9b8" opacity=".57" stroke-width=".8" d="'+ink+'"/>';
    const start=2.97, end=.22;
    const arc=t=>{
      const theta=start+(end-start)*t;
      return xyz(Math.cos(theta),.61*Math.sin(theta),Math.sqrt(1-.61**2)*Math.sin(theta));
    };
    const first=arc(0), last=arc(1);
    // Use a Gaussian example outside the sphere. Draw only the interior
    // segment as a dashed line. Both endpoints of the geodesic lie on it.
    const seed=spherical?first:[cx+(first[0]-cx)*1.19,cy+(first[1]-cy)*1.19,first[2]*1.19];
    const line=t=>seed.map((v,i)=>v+(last[i]-v)*t);
    const curve=spherical?arc:line;
    const stroke=(d,extra='')=>'<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="3.6" stroke-linecap="round" '+extra+'/>';
    if(spherical){
      out+=stroke(path(Array.from({length:90},(_,n)=>arc(n/89))));
    }else{
      const direction=[(last[0]-seed[0])/r,(last[1]-seed[1])/r,last[2]-seed[2]];
      const entry=(1.19**2-1)/direction.reduce((s,n)=>s+n*n,0);
      out+=stroke(path([seed,line(entry)]));
      out+=stroke(path([line(entry),last]),'stroke-dasharray="5 6"');
    }
    const [x,y]=curve(.55), after=curve(.555);
    const angle=Math.atan2(after[1]-y,after[0]-x)*180/Math.PI;
    out+='<path d="M8 0L-6 -6L-3 0L-6 6Z" fill="'+color+'" transform="translate('+x+' '+y+') rotate('+angle+')"/>';
    out+='<circle cx="'+seed[0]+'" cy="'+seed[1]+'" r="5" stroke="'+color+'" stroke-width="2.5" fill="white"/>';
    out+='<circle cx="'+last[0]+'" cy="'+last[1]+'" r="6" stroke="white" stroke-width="2" fill="'+color+'"/>';
    const text=(x,y,s,c,w=400,size=16)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="'+size+'" font-weight="'+w+'" fill="'+c+'">'+s+'</text>';
    out+=text(seed[0]-15,seed[1]+23,'Noise','#4f636d')+text(last[0]+16,last[1]-13,'Token','#4f636d');
    return out+text(cx,185,spherical?'Riemannian':'Euclidean',color,700,19);
  }
  $('#flow-paths').innerHTML='<svg viewBox="0 0 500 196" aria-hidden="true"><defs><radialGradient id="shell" cx=".34" cy=".26" r=".8"><stop stop-color="#fdfffe"/><stop offset=".62" stop-color="#edf6f5"/><stop offset="1" stop-color="#d8e8e8"/></radialGradient></defs>'+interpolation(125,false)+interpolation(375,true)+'</svg>';

  // Fig. 7a shows all configurations. The close-up uses the three curves
  // from Fig. 7b and a separate vertical scale, without changing the values.
  const fvd = window.worldflowFVD;
  const runs = [
    ['rfm_v','Riemannian','v','#207c6c'], ['rfm_x','Riemannian','x','#207c6c'],
    ['fm_v','Euclidean','v','#b96039'], ['fm_x','Euclidean','x','#b96039']
  ];
  const steps = fvd.step.map(n=>n/1000);
  const plot = $('#plot'), legend = $('.legend');
  const scaleButtons = $$('[data-plot]');
  const X = i=>48+Math.log10(steps[i]/10)*392;
  let selected=2;

  function selectCheckpoint(current){
    selected=current;
    $$('[data-tick]',plot).forEach((group,i)=>{
      for (const dot of $$('circle,rect',group)) {
        dot.setAttribute('fill',i===current?dot.getAttribute('stroke'):'#fff');
      }
      const label=$('text',group);
      label.setAttribute('fill',i===current?'#107467':'#58646d');
      label.style.fontWeight=i===current?'bold':'normal';
    });
    for(const [id] of runs) $('#'+id).textContent='≈'+fvd[id][current].toFixed(1);
    $('#marker').setAttribute('transform','translate('+X(current)+' 0)');
    pressed($$('button',plot),$$('button',plot)[current]);
  }
  for(const [id,model,target,color] of runs){
    const item=document.createElement('div');
    item.className='trace';
    item.style.setProperty('--curve',color);
    item.innerHTML='<span class="'+target+'">'+model+' · <i>'+target+'</i></span><b id="'+id+'"></b>';
    legend.appendChild(item);
  }
  function chart(zoom){
    const drawn = runs.filter(([id])=>!zoom||id!=='fm_v');
    const limits = zoom?[70,255]:[0,1000];
    const levels = zoom?[80,120,160,200,240]:[0,250,500,750,1000];
    const Y = v=>14+(limits[1]-v)*169/(limits[1]-limits[0]);
    const svg=['<svg aria-hidden="true" viewBox="0 0 480 235" fill="none">'];
    for(const v of levels){
      svg.push(`<path d="M48 ${Y(v)}h392" stroke="#d8e2e3"/><text x="38" y="${Y(v)+4}" text-anchor="end" fill="#5c6f76">${v}</text>`);
    }
    svg.push('<path stroke="#92a9a9" stroke-dasharray="3 4" id="marker" d="M0 14v169"/>');
    for(const [id,,target,color] of drawn){
      const points = fvd[id].map((v,i)=>X(i)+','+Y(v)).join(' ');
      svg.push(`<polyline points="${points}" stroke-width="2.4" stroke="${color}" stroke-dasharray="${target==='x'?'6 4':'none'}"/>`);
    }
    steps.forEach((step,i)=>{
      svg.push(`<g data-tick="${i}">`);
      for(const [id,,target,color] of drawn){
        const x=X(i),y=Y(fvd[id][i]);
        const paint=`fill="white" stroke-width="1.7" stroke="${color}"`;
        svg.push(target==='x'?`<rect x="${x-3.1}" y="${y-3.1}" width="6.2" height="6.2" transform="rotate(45 ${x} ${y})" ${paint}/>`:
          `<circle cx="${x}" cy="${y}" r="3.2" ${paint}/>`);
      }
      svg.push(`<text x="${X(i)}" y="205" text-anchor="middle" fill="#58646d">${step}k</text></g>`);
    });
    svg.push('<text x="244" y="231" fill="#58646d" text-anchor="middle">Training steps (log scale)</text></svg>');
    plot.innerHTML=svg.join('');
    $('#fm_v').parentNode.hidden=zoom;
    $('#plot-note').textContent=zoom?'Approximate FVD. This view excludes Euclidean flow matching with velocity prediction.':'Approximate FVD at each checkpoint. Lower is better.';
    pressed(scaleButtons,scaleButtons[Number(zoom)]);
    steps.forEach((step,i)=>{
      const b=document.createElement('button');
      b.type='button';
      b.style.left=(X(i)-42)/480*100+'%';
      b.style.width=84/480*100+'%';
      b.setAttribute('aria-label',step+'k steps. Approximate FVD. '+drawn.map(([id,m,t])=>m+' '+t+' '+fvd[id][i]).join(', '));
      b.onfocus=b.onpointerenter=()=>selectCheckpoint(i);
      b.onclick=()=>selectCheckpoint(i);
      plot.appendChild(b);
    });
    selectCheckpoint(selected);
  }
  for (const b of scaleButtons) b.onclick=()=>chart(b.dataset.plot==='detail');
  chart(false);

  const refs=$$('#checkpoint canvas').map(c=>c.getContext('2d',{alpha:false}));
  new Player({host:$('#checkpoint'),file:'checkpoint',posterFrame:48,controls:$('#checkpoint .transport'),
    render:src=>refs.forEach((c,i)=>cell(c,src,2,i))});

  // Keep all five panels on one row of the paper, even during fast switching.
  const toy=$('#toy'), choices=$$('[data-dimension]',toy), plots=$$('[data-toy]',toy);
  const observation=$('[data-observation]',toy), highDimension=observation.textContent;
  // Discrete stops only. There are no experimental rows between 64 and 512.
  const slider=$('#dimension'), result=$('#toy-results'), error=$('#toy-error');
  let request=0, displayed=-1;
  function markDimension(index) {
    slider.value=index;
    slider.setAttribute('aria-valuetext',choices[index].textContent);
    WF.rangePaint(slider);
    pressed(choices,choices[index]);
  }
  async function chooseDimension(index) {
    const button=choices[index];
    const d=button.dataset.dimension, current=++request;
    markDimension(index);
    error.hidden=true;
    if(index===displayed) {
      result.removeAttribute('aria-busy');
      return;
    }
    result.setAttribute('aria-busy','true');
    const candidates=plots.map(plot=>{
      const img=new Image();
      img.src=d==='1024'?plot.dataset.src:'assets/study/toy/'+d+'-'+plot.dataset.toy+'.png';
      return img;
    });
    try {
      await Promise.all(candidates.map(img=>img.decode()));
      if(current!==request)return;
      plots.forEach((img,i)=>{img.src=candidates[i].src});
      displayed=index;
      result.setAttribute('aria-label','Samples in '+d+' dimensions, projected back to 2D');
      observation.textContent = +d>=512 ? highDimension
        : 'With Euclidean v-prediction, samples scatter between the arms of the spiral.';
    } catch {
      if(current!==request)return;
      if(displayed>=0)markDimension(displayed);
      error.hidden=false;
    } finally {
      if(current===request)result.removeAttribute('aria-busy');
    }
  }
  choices.forEach((button,i)=>button.onclick=()=>chooseDimension(i));
  slider.oninput=()=>chooseDimension(slider.valueAsNumber);
  const loadFirstRow=()=>{
    if(toy.open && !plots[0].hasAttribute('src') && !result.hasAttribute('aria-busy'))
      chooseDimension(slider.valueAsNumber);
  };
  WF.onView(toy,()=>{
    toy.addEventListener('toggle',loadFirstRow);
    loadFirstRow();
  });
})();
