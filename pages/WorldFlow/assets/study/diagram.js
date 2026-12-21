/* Two inference paths share a text condition. The state is visualized with the
   PC1 planes of v56 and the final frame is its paired RGB poster. Noise and
   VAE lattices are schematic. No encoded input video enters this path. */
(() => {
  'use strict';
  const { $, $$ } = WF;
  const surface = $('#inference');
  const ink = '#223846', muted = '#516673', green = '#207c6c', blue = '#3878a4';
  const scene = worldflow.scenes.find(s => s.id === 'v56');
  const active = WF.block(scene.posterFrame);

  function rect(x,y,w,h,fill,edge='none',r=9) {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${edge}" stroke-width="1.4"/>`;
  }
  function label(x,y,text,size=16,color=ink,weight=400) {
    return `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" letter-spacing="-.02em" font-weight="${weight}" fill="${color}">${text}</text>`;
  }
  function arrow(path,tone='ink') {
    const color = {ink:'#5a707b',state:green,vae:blue}[tone];
    return `<path d="${path}" stroke="${color}" stroke-width="1.8" fill="none" marker-end="url(#end-${tone})"/>`;
  }
  const markers = [['ink','#5a707b'],['state',green],['vae',blue]].map(([id,fill]) =>
    `<marker id="end-${id}" orient="auto" viewBox="0 0 10 10" markerWidth="6" markerHeight="6" refX="8" refY="5"><path d="M0 0L10 5 0 10 2 5Z" fill="${fill}"/></marker>`
  ).join('');
  function model(x,y,w,h,stage) {
    const one = stage === 1;
    const fill = one ? '#e2f3ed' : '#e6f0f9', line=one?'#84cbbb':'#91b7d7', color=one?green:blue;
    const cx=x+w/2, cy=y+h/2;
    const id=one?'geometry':'editing', name=one?'State generator':'Visual renderer';
    const heading=$('#'+id+' h2');
    return `<a class="stage-link" href="#${id}" aria-label="Stage ${stage} · ${name}" aria-describedby="${heading.id}" style="color:${color}">`
        + rect(x,y,w,h,fill,line,12)
        + label(cx,cy-19,'STAGE '+stage,12,color,700)
        + label(cx,cy+7,name,20,ink,700)
        + label(cx,cy+29,one?'V-JEPA 2.1 space':'VAE latent space',15,color)
        + '</a>';
  }
  function noise(x,y,spherical) {
    // Schematic symbols for independent draws from the two input distributions.
    const color=spherical?green:blue;
    let dots='';
    for(let i=1;i<=39;i++){
      const a=2.399963*i, u=(i-.5)/39;
      const r=spherical?Math.sqrt(1-(2*u-1)**2):Math.sqrt(-Math.log(1-u))*.57;
      dots+=`<circle cx="${(15*r*Math.cos(a)).toFixed(1)}" cy="${(15*r*Math.sin(a)).toFixed(1)}" fill="${color}" r="1.45" opacity="${.45+.5*u}"/>`;
    }
    const mark=`<g transform="translate(${x-67} ${y})">${dots}</g>`;
    const name=(spherical?'Spherical':'Gaussian')+' noise';
    return mark+label(x+25,y+5,name,16,muted);
  }
  function state(x,y,w) {
    const h=w*7/12;
    let tiles='';
    for(let i=4;i>=0;i--) {
      const phase=Math.max(0,active-i);
      tiles+=`<g transform="translate(${x-w/2+12-6*i} ${y-h/2+12-6*i})" opacity="${i===0?1:.46+(4-i)*.12}">
        <svg width="${w}" height="${h}" viewBox="0 ${phase*14} 24 14" overflow="hidden" preserveAspectRatio="none">
          <image data-src="assets/states/v56.png" width="24" height="224" style="image-rendering:pixelated"/>
        </svg>${rect(0,0,w,h,'none','#f2fbf9',1)}</g>`;
    }
    return tiles+label(x,y+80,'World state',17,green,700)+label(x,y+102,'PCA view',14,muted);
  }
  function latent(x,y,s) {
    let grids='';
    for (let k=2;k>=0;k--) {
      const a=5-k*5, b=5-k*5;
      grids+=rect(a-33,b-22,66,44,k?'#adc8dd':'#78a8cb','#f4fbff',3);
      for(let i=1;i<6;i++) grids+=`<path stroke="#eaf4f9" d="M${a-33+i*11} ${b-22}v44"/>`;
      for(let i=1;i<4;i++) grids+=`<path stroke="#eaf4f9" d="M${a-33} ${b-22+i*11}h66"/>`;
    }
    return `<g transform="translate(${x} ${y}) scale(${s})">${grids}</g>`;
  }
  function video(x,y,w) {
    let frames='';
    const h=w*7/12;
    for(let i=2;i>=0;i--){
      const ix=x-w/2+6-i*6, iy=y-h/2+6-i*6;
      frames+=`<image data-src="assets/stills/v56.jpg" x="${ix}" y="${iy}" width="${w}" height="${h}" opacity="${i===0?1:i===1?.72:.42}"/>`;
    }
    return frames;
  }
  function pipeline() {
    return [
      rect(232,15,240,47,'#fff','#c2d0d6',23.5), label(352,45,'Text prompt',18,ink,700),
      arrow('M232 38H141Q128 38 128 51V109'), arrow('M472 38H562Q575 38 575 51V109'),
      model(25,114,206,98,1), model(472,114,206,98,2),
      noise(128,292,true), noise(575,292,false),
      arrow('M128 264V217','state'),arrow('M575 264V217','vae'),
      state(352,163,140), arrow('M237 163H262','state'),arrow('M439 163H467','state'),
      latent(756,163,1),arrow('M684 163H711','vae'),
      label(756,222,'VAE latents',16,blue,700),
      rect(834,128,108,70,'#fff','#9fb7c6'),label(888,158,'VAE',16,ink,700),label(888,179,'decoder',16,ink,700),
      arrow('M801 163H829','vae'),arrow('M948 163H974','vae'),
      video(1057,163,143),label(1057,243,'RGB video',17,ink,700)
    ].join('');
  }
  // Keep a single horizontal diagram at every width, including phones.
  // Zoom enlarges that same SVG. Its two stage links stay native anchors.
  surface.innerHTML='<svg aria-label="Text and spherical noise generate the world state. The renderer uses the state, text and Gaussian noise to generate VAE latents, which are decoded into RGB video." viewBox="0 0 1162 329"><defs>'+markers+'</defs>'+pipeline()+'</svg>';
  WF.onView(surface,()=>{
    for(const el of surface.querySelectorAll('image[data-src]'))el.setAttribute('href',el.dataset.src);
  });
  const tabs=$$('.diagram-switch [role=tab]'), zoom=$('#diagram-zoom');
  const detail=$('#architecture img');
  let panel=surface;
  function magnify(enlarged) {
    panel.classList.toggle('enlarged',enlarged);
    zoom.setAttribute('aria-pressed',String(enlarged));
    $('span',zoom).textContent=enlarged?'Fit to width':'Zoom in';
    if(enlarged)panel.setAttribute('tabindex','0');
    else panel.removeAttribute('tabindex');
    panel.scrollLeft=0;
  }
  zoom.onclick=()=>magnify(!panel.classList.contains('enlarged'));
  function selectView(active) {
    const next=$('#'+active.getAttribute('aria-controls'));
    if(next===panel)return;
    magnify(false);
    panel.hidden=true;
    panel=next;
    if(panel!==surface && !detail.hasAttribute('src'))detail.src=detail.dataset.src;
    panel.hidden=false;
    zoom.setAttribute('aria-controls',panel.id);
    for(const tab of tabs) {
      tab.setAttribute('aria-selected',String(tab===active));
      tab.tabIndex=tab===active?0:-1;
    }
  }
  for(const tab of tabs) {
    tab.onclick=()=>selectView(tab);
    tab.onkeydown=e=>{
      const index=tabs.indexOf(tab);
      const n={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:tabs.length-1}[e.key];
      if(n==null)return;
      e.preventDefault();
      const next=tabs[WF.wrap(n,tabs.length)];
      selectView(next);
      next.focus({preventScroll:true});
    };
  }
})();
