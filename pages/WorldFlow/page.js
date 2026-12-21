(() => {
  'use strict';
  const {$,$$,icon,pad,image,gentle,pressed,wrap,show,cell,Player,Compare}=WF;
  const {scenes, edits}=worldflow;
  const {paintState,block}=WF;

  // Fine streamlines break up into the square pixels of the A-Flow mark.
  function contour(host, flip) {
    let seed=flip?37:79;
    const random = () => (seed=seed*16807%2147483647)/2147483647;
    const id=flip?'east':'west';
    let out='<svg viewBox="0 0 520 440" preserveAspectRatio="none"><defs><linearGradient id="'+id+'" x1="0" x2="1">';
    out += '<stop stop-color="#5bafa9" stop-opacity=".47"/><stop offset=".53" stop-color="#68b7b2" stop-opacity=".25"/><stop offset="1" stop-color="#79b8ac" stop-opacity="0"/></linearGradient></defs>';
    out+='<g '+(flip?'transform="translate(520 440) rotate(180)"':'')+'>';
    const paths=[];
    for(let i=0;i<37;i++){
      const t=i/36;
      const d='M-10 '+(54+t*250)+' C165 '+(24+405*t)+' 170 '+(440-235*t)+' 315 '+(253-77*t)+' S448 '+(133+100*t)+' 512 '+(165+67*t);
      paths.push('<path d="'+d+'"/>');
    }
    out+='<g fill="none" stroke-width=".82" stroke="url(#'+id+')">'+paths.join('')+'</g>';
    for(let i=0;i<46;i++){
      const r=random(), x=12+r*340;
      const mid=184+Math.sin((x-30)/95)*68;
      const y=mid+(random()-.5)*(230-r*60);
      const s=2+Math.floor(random()*5);
      out+='<rect x="'+x+'" y="'+y+'" width="'+s+'" height="'+s+'" fill="#429b90" opacity="'+(.06+random()*.31)*(1-.7*r)+'"/>';
    }
    host.innerHTML=out+'</g></svg>';
  }
  contour($('.stream-left'),false); contour($('.stream-right'),true);

  const stars = $$('.author-star'), credit = $('#internship');
  function showCredit(which){
    if(which)credit.textContent=which.getAttribute('aria-label');
    credit.hidden = !which;
    stars.forEach(b=>b.setAttribute('aria-expanded',String(b===which)));
  }
  stars.forEach(b=>{
    b.onclick=()=>showCredit(b);
    b.onfocus=()=>showCredit(b);
    b.onblur=()=>showCredit(null);
    b.onpointerenter=e=>{if(e.pointerType==='mouse')showCredit(b)};
    b.onpointerleave=e=>{if(e.pointerType==='mouse')showCredit(null)};
  });
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.author-star'))showCredit(null)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')showCredit(null)});

  const menu=$('.menu'),nav=$('#navigation');
  const menuState=open=>{
    menu.setAttribute('aria-expanded',open);
    menu.setAttribute('aria-label',open?'Close navigation':'Open navigation');
    nav.classList.toggle('open',open);
    menu.innerHTML=icon(open?'close':'menu');
  };
  menu.onclick=()=>menuState(!nav.classList.contains('open'));
  document.addEventListener('click',e=>{if(nav.classList.contains('open')&&!menu.contains(e.target))menuState(false)});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&nav.classList.contains('open')) {menuState(false);menu.focus();}
  });
  const routes=$$('a',nav).map(a=>[a,$(a.hash)]);
  let marked;
  function highlight(){
    const bottom=window.scrollY+innerHeight>=document.documentElement.scrollHeight-4;
    const current=bottom ? routes.at(-1)[0] : (routes.filter(([,section])=>section.getBoundingClientRect().top<Math.min(210,innerHeight*.3)).at(-1)||routes[0])[0];
    if(current===marked)return;
    marked?.removeAttribute('aria-current');
    current.setAttribute('aria-current','location');
    marked=current;
  }
  addEventListener('scroll',highlight,{passive:true});
  addEventListener('resize',highlight);
  highlight();

  // On-demand lightbox, shared by the generation and appearance galleries.
  const viewer=$('#scene-dialog'), viewArea=$('#big-compare');
  const viewOptions=$$('[data-view]',viewer);
  const trackList=$('#track-list');
  let detail=null, kind='scene', current=0, selected=1, phase=null, previousMode='split';
  const compare=new Compare(viewArea,()=>detail?.redraw());
  const sliceList = $('#slice-list',viewer);
  let showcase=scenes;
  const list=()=>kind==='scene'?showcase:edits;
  const promptPanel=$('.scene-prompt',viewer), promptText=$('#scene-prompt');
  worldflow.prompts=Object.create(null);
  async function showPrompt(){
    if(!promptPanel.open || !viewer.open)return;
    const id=list()[current].id, option=kind==='edit'?selected:0;
    const selectedNow=()=>promptPanel.open && viewer.open && list()[current].id===id
      && (kind!=='edit'||selected===option);
    if(!worldflow.prompts[id]){
      promptText.textContent='Loading prompt…';
      try {await WF.loadScript('assets/prompts/'+id+'.js')}
      catch {
        if(selectedNow())promptText.textContent='Could not load the prompt. Reopen to retry.';
        return;
      }
    }
    if(selectedNow())promptText.textContent=worldflow.prompts[id][option];
  }
  promptPanel.addEventListener('toggle',showPrompt);
  let lastBlock=-1;
  function renderDetail(src,frame) {
    if(kind==='edit')compare.draw(src,2,selected);
    else{
      const k=block(frame);
      const paint=ctx=>paintState(ctx,phase,k);
      // In the research gallery the green state always comes first, on the left.
      // The lens inverts that display so it reveals the state inside RGB.
      const lens=compare.mode==='lens',full=compare.mode==='single';
      compare.draw(src,1,0,lens||(full&&selected===0)?paint:null,lens?null:paint);
      if(k!==lastBlock){
        lastBlock=k;
        $('#detail-step').textContent=pad(k+1)+' / 16';
        pressed($$('button',sliceList),sliceList.children[k]);
      }
    }
  }
  function showDetail(mode) {
    const edit=kind==='edit';
    if(mode!=='single')previousMode=mode;
    compare.view(mode);
    if (mode==='split') compare.range.setAttribute('aria-label', edit?'Original view percentage':'World state percentage');
    const item=list()[current],full=mode==='single',lens=mode==='lens';
    const render=item.options?.[selected];
    $('.tag-left',viewArea).textContent=edit?'Original':lens?'Video':'PCA';
    const label=edit?render.title:(lens||full&&!selected?'PCA':'Video');
    $('.tag-right',viewArea).textContent=(lens?'Lens · ':'')+label;
    compare.fitLabels();
    pressed(viewOptions,viewOptions.find(b=>b.dataset.view===mode));
    pressed($$('button',trackList),trackList.children[edit?selected:full?selected:2]);
    showPrompt();
    $('#prompt-type').textContent=edit?'Rendering prompt':'Generation prompt';
    $('#scene-hint').textContent=edit?
      'The generated state stays fixed. Only the rendering prompt changes.':
      'The green view shows the first principal component of the generated representations. Select a slice to inspect the corresponding frame.';
  }
  for (const b of viewOptions) b.onclick=()=>{
    if(kind==='edit' && !selected && b.dataset.view!=='single')selected=1;
    showDetail(b.dataset.view);
  };
  function selectTrack(n){
    const original=kind==='edit'&&selected===0;
    selected=n;
    if(kind==='scene')showDetail('single');
    else showDetail(n===0?'single':original?previousMode:compare.mode);
  }
  function loadDetail(index,initial,start=0,playing=!gentle(),reuse=false) {
    detail?.destroy();detail=null;
    const edit=kind==='edit';
    const items=list();
    current=wrap(index,items.length);
    const scene=items[current];
    const options=edit?scene.options.map(o=>o.title):['PCA view','Video'];
    const choice=edit?Math.min(initial??1,options.length-1):initial??2;
    selected=choice===2&&!edit?1:choice;
    $('#scene-title').textContent=scene.title;
    $('#scene-index').textContent=pad(current+1)+' / '+pad(items.length);
    $('#option-title').textContent=edit?'Appearance':'Show one view';
    promptPanel.open=false;
    promptText.textContent='';
    $('#time-blocks').hidden=edit;
    trackList.replaceChildren();
    for(const [i,title] of options.entries()){
      const button=document.createElement('button');
      button.type='button';button.textContent=title;button.onclick=()=>selectTrack(i);
      trackList.appendChild(button);
    }
    lastBlock=-1;
    $('#detail-step').textContent='';
    sliceList.replaceChildren();
    phase=edit?null:image('assets/states/'+scene.id+'.png',()=>detail?.redraw());
    if(!edit){
      for(let n=0;n<16;n++){
        const b=document.createElement('button');
        b.type='button';
        b.style.backgroundImage='url("assets/states/'+scene.id+'.png")';
        b.style.backgroundPosition='0 '+100*n/15+'%';
        b.title='Slice '+(n+1);
        b.setAttribute('aria-label','Position video at slice '+(n+1));
        b.onclick=()=>{detail.setPlaying(false);detail.seek(Math.min(119,8*n+2));};
        sliceList.appendChild(b);
      }
    }
    viewArea.classList.add('await-frame');
    compare.ctx.clearRect(0,0,768,448);
    if(!reuse) {
      previousMode='split';
      compare.y=.5;
      compare.position(50);
    }
    showDetail(reuse ? compare.mode : edit ? (choice ? 'split' : 'single') : (choice===2 ? 'split' : 'single'));
    detail=new Player({host:$('.viewer-main',viewer),file:edit?scene.id:'rgb-'+scene.id,poster:null,
      controls:$('.transport',viewer),loadPaused:true,start,playing,
      render:(source,frame)=>{
        if (!edit && !phase?.naturalWidth) return;
        renderDetail(source,frame);
        viewArea.classList.remove('await-frame');
      }});
    viewer.scrollTop=0;
  }
  function openDetail(type,index,initial,start,playing){
    kind=type;
    show(viewer);
    loadDetail(index,initial,start,playing);
  }
  WF.inspect=(id,frame,playing,mode,collection)=>{
    showcase=collection ? collection.map(key=>scenes.find(s=>s.id===key)) : scenes;
    openDetail('scene',showcase.findIndex(s=>s.id===id),mode,frame,playing);
  };
  const browse=d=>loadDetail(current+d,selected,detail?.wants?0:detail?.frame,detail?.wants,true);
  $('#scene-prev').onclick=()=>browse(-1);
  $('#scene-next').onclick=()=>browse(1);
  viewer.addEventListener('close',()=>{detail?.destroy();detail=null;phase=null;});
  viewer.addEventListener('keydown',e=>{
    if(e.target.matches('input')||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();
      const sign=e.key==='ArrowLeft'?-1:1;
      if(e.shiftKey){detail.setPlaying(false);detail.seek(detail.frame+sign);}
      else browse(sign);
    }else if(e.code==='Space'&&!e.target.matches('button,summary')){
      e.preventDefault();detail.toggle();
    }
  });

  // One player, shared by the inline film and the chapter links further down.
  const film=$('#film'), slot=$('#video'), player=$('#film-player');
  const cinema=$('#film-video'), cover=$('.film-cover'), chapters=$$('[data-time]',player);
  const durationLabel=$('.cover-duration',cover), durationText=durationLabel.textContent;
  const playLabel=cover.getAttribute('aria-label');
  const activateCover=WF.onView(slot,()=>{cinema.poster=$('img',cover).src});
  let savedTime=0, releaseFilm;
  function unloadFilm(){
    if(film.open || !cinema.paused || !cinema.hasAttribute('src'))return;
    savedTime=cinema.ended?0:cinema.currentTime;
    cinema.removeAttribute('src');
    cinema.load();
    cinema.inert=true;
    cover.hidden=false;
    const at=savedTime?WF.seconds(savedTime):'';
    durationLabel.textContent=at?at+' / '+durationText:durationText;
    cover.setAttribute('aria-label',at?'Resume Demo Video at '+at:playLabel);
    if(!at)chapters.forEach(b=>b.removeAttribute('aria-current'));
  }
  function playFilm(at,focus=false){
    clearTimeout(releaseFilm);
    activateCover();
    if(!cinema.getAttribute('src')){
      cinema.src='assets/media/worldflow-film.mp4';
      at??=savedTime;
    }
    cover.hidden=true;
    cinema.inert=false;
    if(at!=null)cinema.currentTime=at;
    cinema.play().catch(()=>{ /* Native controls remain available for manual playback. */ });
    if(focus)cinema.focus({preventScroll:true});
  }
  cinema.inert=true;
  cover.onclick=()=>playFilm(null,true);
  $$('[data-film]').forEach(b=>b.onclick=()=>{
    const at=+b.dataset.film;
    if(!at){
      slot.scrollIntoView({block:'center',behavior:gentle()?'instant':'smooth'});
      playFilm(cinema.ended?0:null,true);
      return;
    }
    // Keep the reader's position when opening a chapter from the method.
    slot.style.height=slot.offsetHeight+'px';
    film.append(player);
    show(film);
    playFilm(at);
  });
  const mast=$('.mast');
  chapters.forEach(b=>b.onclick=()=>{
    if(!film.open && cinema.getBoundingClientRect().bottom<=mast.offsetHeight){
      slot.scrollIntoView({block:'center',behavior:gentle()?'instant':'smooth'});
    }
    playFilm(+b.dataset.time);
  });
  // A sliver of the chapter bar can remain behind the sticky masthead at #gallery.
  // Only the picture itself counts as visible for playback with sound.
  let wasVisible=false;
  new IntersectionObserver(([entry])=>{
    if(entry.isIntersecting)clearTimeout(releaseFilm);
    if(wasVisible && !entry.isIntersecting && !film.open && !cinema.matches(':fullscreen')){
      cinema.pause();
      releaseFilm=setTimeout(unloadFilm,4000);
    }
    wasVisible=entry.isIntersecting;
  },{rootMargin:'-'+mast.offsetHeight+'px 0px 0px 0px'}).observe(cinema);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cinema.pause()});
  cinema.addEventListener('timeupdate',()=>{
    if(!cinema.hasAttribute('src'))return;
    const now=chapters.filter(b=>+b.dataset.time<=cinema.currentTime).at(-1);
    if(now&&!now.hasAttribute('aria-current')){
      chapters.forEach(b=>b.removeAttribute('aria-current')); now.setAttribute('aria-current','time');
      const list=now.parentElement;
      if(now.offsetLeft<list.scrollLeft || now.offsetLeft+now.offsetWidth>list.scrollLeft+list.clientWidth) {
        list.scrollLeft=now.offsetLeft;
      }
    }
  });
  film.addEventListener('close',()=>{
    cinema.pause();
    slot.prepend(player);
    slot.style.height='';
    unloadFilm();
  });

  let revert;
  $('#copy-cite').onclick=async event=>{
    const code=$('#bibtex'),btn=event.currentTarget;
    const select=()=>{
      const selection=getSelection();
      const range=document.createRange();
      range.selectNodeContents(code);selection.removeAllRanges();selection.addRange(range);
    };
    let copied=false;
    try { await navigator.clipboard.writeText(code.textContent);copied=true; }
    catch {
      select();
      try { copied=document.execCommand('copy'); } catch {}
      if(copied)getSelection().removeAllRanges();
    }
    if (copied) {
      btn.innerHTML=icon('check')+'Copied';
      $('#copy-status').textContent='BibTeX copied.';
    } else {
      $('#copy-status').textContent='Citation selected. Use ⌘C or Ctrl+C to copy.';
    }
    clearTimeout(revert);
    revert=setTimeout(()=>{btn.innerHTML=icon('copy')+'Copy BibTeX';$('#copy-status').textContent='';},2300);
  };

  // Four recorded conditions, including the all-zero control. Alter only the
  // displayed region of the atlas, keeping seed, time and pixels unchanged.
  const condition=$('#condition');
  const catCtx=$('canvas',condition).getContext('2d',{alpha:false});
  const inputs=[$('#state-switch'),$('#prompt-switch')];
  const answers=[
    ['An orange cat.', 'With both inputs, the cat laps water from a glass bowl.'],
    ['Still a cat.', 'Without text, the cat and bowl remain. The fur turns pale.'],
    ['Still orange.', 'Without the world state, the renderer produces orange fur with no recognizable cat.'],
    ['Both inputs off.', 'The renderer produces black frames when both conditions are removed.']
  ];
  const scoreButtons=$$('[data-condition]');
  let track=0;
  const cat=new Player({host:condition,file:'condition',posterFrame:24,controls:$('.transport',condition),
    render:source=>cell(catCtx,source,2,track)});
  function setCondition(){
    track=(inputs[0].getAttribute('aria-checked')==='true'?0:2)+(inputs[1].getAttribute('aria-checked')==='true'?0:1);
    $('.cat-answer h3').textContent=answers[track][0];
    $('.cat-answer p').textContent=answers[track][1];
    condition.dataset.track=track;
    pressed(scoreButtons,scoreButtons[track - 1]);
    cat.redraw();
  }
  inputs.forEach(b=>b.onclick=()=>{
    b.setAttribute('aria-checked',String(b.getAttribute('aria-checked')!=='true'));
    setCondition();
  });
  scoreButtons.forEach(button=>button.onclick=()=>{
    const n=+button.dataset.condition;
    inputs[0].setAttribute('aria-checked',String(n===1));
    inputs[1].setAttribute('aria-checked',String(n===2));
    setCondition();
  });
  $('#cat-reset').onclick=()=>{inputs.forEach(b=>b.setAttribute('aria-checked','true'));setCondition();cat.seek(0)};
  setCondition();

  const styleHost=$('#styles'),editGrid=$('#edit-grid'),editTabs=$('#edit-tabs');
  let styles;
  function chooseEdit(n) {
    const edit=edits[n],play=styles?.wants??!gentle();
    styles?.destroy();
    editGrid.replaceChildren();
    pressed($$('button',editTabs),editTabs.children[n]);
    editGrid.dataset.group=edit.id;
    const panels=edit.options.map(({title},j)=>{
      const b=document.createElement('button');
      b.className='edit-result';
      b.type='button';
      b.setAttribute('aria-label','Inspect '+title);
      b.setAttribute('aria-haspopup','dialog');
      b.innerHTML='<canvas width="768" height="448" aria-hidden="true"></canvas><span class="edit-name">'+title+'</span><span class="glass">'+icon('expand')+'</span>';
      b.onclick=()=>openDetail('edit',n,j,styles.frame,styles.wants);
      editGrid.appendChild(b);
      return $('canvas',b).getContext('2d',{alpha:false});
    });
    styles=new Player({host:editGrid,file:edit.id,playing:play,posterFrame:44,controls:$('.transport',styleHost),
      render:src=>panels.forEach((ctx,j)=>cell(ctx,src,2,j))});
  }
  edits.forEach(({title},index)=>{
    const b=document.createElement('button');
    b.type='button';b.textContent=title;
    b.onclick=()=>{if(b.getAttribute('aria-pressed')!=='true')chooseEdit(index)};
    editTabs.appendChild(b);
  });
  chooseEdit(0);
})();
