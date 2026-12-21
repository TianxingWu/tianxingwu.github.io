/* Every view of an experiment uses the same source frame. A browser may skip
   video frames on a busy machine, but it cannot advance only one modality. */
(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));
  const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const gentle = () => motion.matches || !!navigator.connection?.saveData ||
    ['slow-2g','2g'].includes(navigator.connection?.effectiveType);
  const playIcon = (button, playing, what) => {
    const title = (playing ? 'Pause ' : 'Play ') + what;
    if (button.title === title && button.childElementCount) return;
    button.title = title;
    button.setAttribute('aria-label', title);
    button.innerHTML = icon(playing ? 'pause' : 'play');
  };
  const rangePaint = input => input.style.setProperty('--progress', (input.valueAsNumber - Number(input.min)) /
    (Number(input.max) - Number(input.min)) * 100 + '%');
  const pressed = (nodes, which) => nodes.forEach(b => b.setAttribute('aria-pressed', String(b === which)));
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const wrap = (n, count) => (n + count) % count;
  const pad = x => String(x).padStart(2, '0');
  const seconds = s => Math.floor(s / 60) + ':' + pad(Math.floor(s) % 60);
  const block = n => Math.min(15,Math.floor((n+2)/8));
  function paintState(ctx,source,index) {
    if(!source?.naturalWidth)return;
    ctx.save();ctx.imageSmoothingEnabled=false;
    ctx.drawImage(source,0,14*index,24,14,0,0,ctx.canvas.width,ctx.canvas.height);
    ctx.restore();
  }
  const players = new Set();
  const film = $('#film-video');
  const groups = new Map();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      for (const player of groups.get(entry.target) || []) {
        player.inView = entry.isIntersecting;
        player.update();
      }
    }
  }, {rootMargin:'0px 0px 0px 0px'});
  function refresh() {
    for (const p of players) p.update();
    document.dispatchEvent(new Event('wf-visibility'));
  }
  document.addEventListener('visibilitychange', refresh);
  // While a visitor watches the film, hold the other in-page clips in place.
  // Resume only the ones they had left playing.
  for (const event of ['play','pause','ended']) film.addEventListener(event,refresh);
  motion.addEventListener('change', () => {
    if (motion.matches) for (const p of players) p.setPlaying(false);
    refresh();
  });

  function show(dialog) {
    if(!dialog.contains(film))film.pause();
    dialog.showModal();
    document.documentElement.classList.add('has-dialog');
    refresh();
  }
  for (const dialog of $$('dialog')) {
    $('.close',dialog).addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
      document.documentElement.classList.toggle('has-dialog', !!$('dialog[open]'));
      refresh();
    });
  }

  // Draw a single track from a video atlas, or the same track from a poster.
  function cell(ctx, source, columns, index, x=0, y=0, w=ctx.canvas.width, h=ctx.canvas.height) {
    const sw = (source.videoWidth || source.naturalWidth || source.width) / columns;
    if (!sw) return;
    const sh = sw * 7 / 12;
    ctx.drawImage(source, (index%columns)*sw, Math.floor(index/columns)*sh, sw,sh,x,y,w,h);
  }
  const image = (url, ready) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => ready?.(img);
    img.src = url;
    return img;
  };

  // Image-heavy sections and optional metadata stay outside the initial requests.
  // Return an explicit trigger so a click need never wait for observation.
  function onView(element, prepare) {
    let done=false;
    const watch=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)) activate();
    });
    function activate(){
      if(done)return;
      done=true;
      watch.disconnect();
      prepare();
    }
    watch.observe(element);
    return activate;
  }
  const scripts=new Map();
  function loadScript(path) {
    if(!scripts.has(path)) {
      const task=new Promise((resolve,reject)=>{
        const tag=document.createElement('script');
        tag.onload=()=>{tag.remove();resolve()};
        tag.onerror=()=>{
          scripts.delete(path);
          tag.remove();
          reject(new Error('Could not load '+path));
        };
        tag.src=path;
        document.head.appendChild(tag);
      });
      scripts.set(path,task);
    }
    return scripts.get(path);
  }

  class Player {
    constructor({host, file, url, poster=file, render, controls, playing=!gentle(), change, start=0, posterFrame=start, loadPaused=false, immediate=false, advance=null}) {
      this.host = host;
      this.dialog = host.closest('dialog');
      this.url = url || 'assets/media/'+file+'.mp4';
      this.posterName = poster;
      this.render = render;
      this.change = change;
      this.advance = advance;
      this.wants = playing;
      this.loadPaused = loadPaused;
      this.frame = posterFrame;
      this.start = !playing && poster ? posterFrame : start;
      this.loaded = false;
      this.immediate = immediate;
      this.inView = !!this.dialog;
      this.video = document.createElement('video');
      const v = this.video;
      v.muted = v.defaultMuted = v.playsInline = true;
      v.loop = !advance;
      v.preload = 'none';
      v.disablePictureInPicture = true;
      v.className = 'atlas-source';
      v.tabIndex = -1;
      v.setAttribute('aria-hidden','true');
      host.appendChild(v);
      if (controls) this.transport(controls);
      // If a tab or a modal hides the clip exactly at its end, v.ended
      // stays set until the next visible update can advance the example.
      if (advance) v.onended = () => this.update(true);
      v.onloadedmetadata = () => {
        if (this.start > 0 && v.duration) v.currentTime = (this.start+.1)/24;
      };
      v.onloadeddata = () => { if (!v.seeking) this.draw(); };
      v.onseeked = () => { this.draw(); this.tick(); };
      v.onplaying = () => { this.draw(); this.tick(); };
      v.onpause = () => {
        this.cancelTick();
        if (!this.disposed && !v.seeking && (!v.requestVideoFrameCallback || !this.source)) this.draw();
      };
      v.onerror = () => {
        if (this.disposed || this.problem) return;
        this.wants = false;
        this.failed = true;
        this.update();
        const notice = document.createElement('div');
        notice.className = 'media-problem';
        notice.innerHTML = '<button type="button">Retry video</button>';
        this.problem = notice;
        $('button',notice).onclick = () => this.setPlaying(true);
        host.appendChild(notice);
      };
      players.add(this);
      if (!groups.has(host)) {
        groups.set(host, new Set());
        observer.observe(host);
      }
      groups.get(host).add(this);
      this.update();
    }
    transport(row) {
      const restore = row.contains(document.activeElement) ? document.activeElement.tagName : null;
      row.innerHTML = '<button type="button" class="bare"></button><input type="range" aria-label="Video frame" min="0" max="119" step="1" value="0"><output aria-hidden="true">0:00 / 0:05</output>';
      const button = $('button',row), range = $('input',row), output = $('output',row);
      button.addEventListener('click', () => this.toggle());
      let resume=false;
      range.addEventListener('pointerdown',e => {
        resume = this.wants;
        range.setPointerCapture(e.pointerId);
        this.setPlaying(false);
      });
      range.addEventListener('input', () => this.seek(range.valueAsNumber));
      range.addEventListener('lostpointercapture', () => {
        if (resume) this.setPlaying(true);
        resume = false;
      });
      range.addEventListener('keydown',e => {
        if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(e.key)) this.setPlaying(false);
      });
      this.controls = {button, range, output};
      this.paint();
      if (restore === 'BUTTON' || restore === 'INPUT') {
        (restore === 'BUTTON' ? button : range).focus({preventScroll:true});
      }
    }
    paint() {
      if (!this.controls) return;
      const {range, output} = this.controls;
      const t = this.frame / 24;
      range.value = this.frame;
      range.setAttribute('aria-valuetext','Frame ' + (this.frame+1) + ' of 120, ' + t.toFixed(2) + ' seconds');
      rangePaint(range);
      const text = this.dialog ? t.toFixed(2) + ' / 5.00 s' : seconds(t) + ' / 0:05';
      if (output.textContent !== text) output.textContent = text;
    }
    draw(time) {
      if (this.disposed) return;
      const v = this.video;
      if (v.readyState >= 2 && !v.seeking) {
        this.frame = clamp(Math.floor(((time ?? v.currentTime) + 0.0001) * 24), 0,119);
        this.source = v;
      }
      if (this.source && !v.seeking) this.render(this.source,this.frame);
      this.paint();
    }
    redraw() {
      if (this.source && !this.disposed && !this.video.seeking) this.render(this.source,this.frame);
    }
    tick() {
      const v = this.video;
      if (this.queued != null || v.paused || this.disposed) return;
      const render = (_, frame) => {
        this.queued = null;
        if (this.disposed || v.paused) return;
        this.draw(frame?.mediaTime);
        this.tick();
      };
      this.queued = v.requestVideoFrameCallback ? v.requestVideoFrameCallback(render) : requestAnimationFrame(render);
    }
    cancelTick() {
      if (this.queued == null) return;
      const v = this.video;
      if (v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(this.queued);
      else cancelAnimationFrame(this.queued);
      this.queued = null;
    }
    load() {
      if (this.loaded || this.disposed || this.failed) return;
      this.loaded = true;
      this.resumeFrame = false;
      const v = this.video;
      v.preload = 'auto';
      v.src = this.url;
      v.load();
    }
    update(immediate=false) {
      if (this.disposed) return;
      const v = this.video;
      const visible = this.inView && !document.hidden &&
        (this.dialog ? this.dialog.open : film.paused && !$('dialog[open]'));
      if (visible) {
        clearTimeout(this.releaseTimer);
        this.releaseTimer=null;
      }
      if (visible && this.wants && !this.failed && this.advance && !v.loop && v.ended) {
        this.advance();
        return;
      }
      if (visible && !this.poster && this.posterName) {
        this.poster = image('assets/stills/' + this.posterName + '.jpg', img => {
          if (this.disposed || this.source) return;
          this.source = img;
          this.redraw();
        });
      }
      if (this.controls) playIcon(this.controls.button,this.wants,'clip');
      this.change?.(this.wants);
      clearTimeout(this.delay);
      if (visible && !this.failed && (this.wants || this.loadPaused || this.resumeFrame || !this.posterName)) {
        // In-page navigation can fly over several galleries. Show their JPEGs,
        // but fetch the larger atlases only when scrolling settles.
        if (!immediate && !this.immediate && !this.dialog && this.host.id !== 'teaser' && !this.loaded) {
          this.delay = setTimeout(() => this.update(true), 230);
          return;
        }
        this.immediate=false;
        this.load();
      }
      if (visible && this.wants && !this.failed) {
        if (v.paused) v.play().catch(err => {
          if (!this.disposed && err.name !== 'AbortError') this.setPlaying(false);
        });
      } else {
        v.pause();
        this.cancelTick();
        // A paused video may still download the rest of its file. Leave the
        // painted canvas in place and release inactive, offscreen decoders.
        if (!visible && !this.dialog && this.loaded && !this.failed && !this.releaseTimer) {
          this.releaseTimer=setTimeout(()=>{
            this.releaseTimer=null;
            if(this.disposed || !this.loaded || !v.paused || this.failed || v.ended)return;
            this.start=this.frame;
            this.resumeFrame=true;
            this.loaded=false;
            this.source=null;
            v.preload='none';
            v.removeAttribute('src');
            v.load();
          },4000);
        }
      }
    }
    setPlaying(value) {
      if (value && this.failed) {
        this.failed = false;
        this.loaded = false;
        this.problem?.remove();
        this.problem = null;
        this.start = this.frame;
      }
      this.wants = value;
      this.update(true);
    }
    toggle() { this.setPlaying(!this.wants); }
    seek(frame) {
      this.load();
      this.frame = this.start = clamp(Math.round(frame),0,119);
      if (this.video.readyState) this.video.currentTime = (this.frame + .1)/24;
      this.paint();
    }
    destroy() {
      this.disposed = true;
      clearTimeout(this.delay);
      clearTimeout(this.releaseTimer);
      this.problem?.remove();
      this.cancelTick();
      this.video.onended=null;
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.load();
      this.video.remove();
      const group = groups.get(this.host);
      group.delete(this);
      if (!group.size) { groups.delete(this.host); observer.unobserve(this.host); }
      players.delete(this);
      this.source = this.poster = null;
    }
  }

  // Comparison geometry is independent of video timing. Dragging while paused
  // changes only the reveal mask, never the video or projection data.
  class Compare {
    constructor(el, redraw) {
      this.el=el; this.redraw=redraw;
      this.range=$('input',el);
      this.ctx=$('canvas',el).getContext('2d',{alpha:false});
      this.range.addEventListener('input', () => {
        if (this.mode === 'split') this.position(this.range.valueAsNumber);
      });
      const move = e => {
        if (this.mode !== 'lens') return;
        const rect = this.el.getBoundingClientRect();
        this.y = clamp((e.clientY-rect.top)/rect.height,0,1);
        this.position(100 * (e.clientX-rect.left)/rect.width);
      };
      this.range.addEventListener('pointermove', move);
      this.range.addEventListener('pointerdown', e => {
        if (this.mode==='lens') this.range.setPointerCapture(e.pointerId);
        move(e);
      });
      this.range.addEventListener('keydown', e => {
        if (this.mode !== 'lens' || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
        e.preventDefault();
        this.y = clamp(this.y + (e.key==='ArrowDown' ? .04 : e.key==='ArrowUp' ? -.04 : 0), 0, 1);
        this.position(this.x*100 + (e.key==='ArrowLeft' ? -4 : e.key==='ArrowRight' ? 4 : 0));
      });
      this.mode='split'; this.y=.5;
      this.x=this.range.valueAsNumber/100;
      this.labels=[$('.tag-left',el),$('.tag-right',el)];
      const observer=new ResizeObserver(()=>this.fitLabels());
      [el,...this.labels].forEach(node=>observer.observe(node));
    }
    fitLabels(){
      // A tag is only valid over the portion of the view that it describes.
      const width=this.el.clientWidth;
      this.labels.forEach((label,i)=>{
        const portion=width*(i?1-this.x:this.x);
        const clipped=this.mode==='split' && portion<label.offsetWidth+23;
        label.classList.toggle('clipped',clipped);
      });
    }
    position(percent) {
      this.x=clamp(percent,0,100)/100;
      this.range.value=this.x*100;
      this.el.style.setProperty('--pos', this.x*100+'%');
      this.fitLabels();
      this.redraw();
    }
    view(mode) {
      this.mode = this.el.dataset.mode = mode;
      this.fitLabels();
      if (mode!=='single') this.range.setAttribute('aria-label',mode==='lens'?'Lens position, use arrow keys':'Original view percentage');
      this.redraw();
    }
    draw(source, columns, index, custom, underlay) {
      const ctx=this.ctx;
      const {width:w,height:h}=ctx.canvas;
      const x=Math.round(w*this.x), y=Math.round(h*this.y);
      if (this.mode!=='single') {
        if (underlay) underlay(ctx,w,h);
        else cell(ctx,source,columns,0);
      }
      ctx.save();
      ctx.beginPath();
      if (this.mode==='split') ctx.rect(x,0,w-x,h);
      else if (this.mode==='lens') ctx.arc(x,y,w*.177,0,Math.PI*2);
      else ctx.rect(0,0,w,h);
      ctx.clip();
      if (custom) custom(ctx,w,h);
      else cell(ctx,source,columns,index);
      ctx.restore();
      if (this.mode==='lens') {
        ctx.lineWidth=2.3;ctx.strokeStyle='white';ctx.stroke();
      }
    }
  }
  window.WF = {$,$$,icon,seconds,pad,image,onView,loadScript,gentle,motion,playIcon,rangePaint,pressed,clamp,wrap,show,cell,block,paintState,Player,Compare};
})();
