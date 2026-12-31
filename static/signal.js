'use strict';

// Decorative ribbons, independent of monitoring data. Repaint only during entry or resize.
customElements.define('relay-signal', class extends HTMLElement {
  connectedCallback(){
    const canvas=document.createElement('canvas');
    this.replaceChildren(canvas);
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const compact=!!this.closest('.focus-strip');
    // A data refresh must not replay the entrance every 30 seconds.
    const animate=!compact||!this.constructor.seen;
    if(compact)this.constructor.seen=true;
    const start=performance.now();
    let width,height,last=0;
    const draw=now=>{
      const reduced=motion.matches||document.body.dataset.motion==='reduce';
      const progress=(reduced||!animate) ? 1 : Math.min(1,Math.max(0,(now-start)/4600));
      if(progress<1)this.frame=requestAnimationFrame(draw);
      if(progress<1&&now-last<40)return;
      last=now;
      const phase=1.65*(1-(1-progress)**2);
      const scale=Math.min(width/880,1);
      ctx.clearRect(0,0,width,height);
      ctx.globalCompositeOperation='lighter';
      // Each thread follows the same two harmonics, with a small phase shift across the band.
      const curve=(x,v)=>{
        const u=x*(compact?9:12);
        return height*(.52+.19*Math.sin(u+phase+v*1.65)
          +.11*Math.sin(u*1.53+v*3.3-phase*.39)+v*.063*Math.cos(u*.51+phase));
      };
      for(let i=-28;i<=28;i++){
        const v=i/28;
        ctx.beginPath();
        ctx.lineWidth=i%7===0?1.15:.72;
        ctx.strokeStyle=`rgba(${v<0?'26,181,222':'44,246,182'},${.11+.23*(1-Math.abs(v))})`;
        for(let x=0;x<width+5;x+=4)ctx.lineTo(x,curve(x/width,v));
        ctx.stroke();
      }
      const centre=compact ? .62 : width<800 ? .77 : .45;
      const pulse=[[0,0],[.04,-.09],[.08,0],[.12,0],[.15,.12],[.19,-.86],[.23,.42],[.27,-.04],[.32,0],[.38,0],[.44,-.14],[.5,0]];
      const beat=width*centre,span=Math.min(260*scale,height*1.15);
      const fade=ctx.createLinearGradient(beat-span,0,beat+span,0);
      fade.addColorStop(0,'transparent');
      fade.addColorStop(.5,'#acffec');
      fade.addColorStop(1,'transparent');
      ctx.strokeStyle=fade;
      ctx.lineWidth=1.65;
      ctx.shadowBlur=9;
      ctx.shadowColor='#58ffe1';
      ctx.beginPath();
      const base=height*(.5+.018*Math.sin(phase*3));
      ctx.moveTo(beat-span,base);
      for(const [x,y] of pulse)ctx.lineTo(beat+(x-.19)*span,base+y*span*.38);
      ctx.lineTo(beat+span,base);
      ctx.stroke();
      ctx.shadowBlur=0;
    };
    const resize=()=>{
      const dpr=Math.min(2,window.devicePixelRatio||1);
      width=this.clientWidth;
      height=this.clientHeight;
      canvas.width=Math.round(width*dpr);
      canvas.height=Math.round(height*dpr);
      ctx.scale(dpr,dpr);
      cancelAnimationFrame(this.frame);
      last=-100;
      if(width&&height)draw(performance.now());
    };
    this.observer=new ResizeObserver(resize);
    this.observer.observe(this);
    motion.addEventListener('change',resize);
    this.unsubscribe=()=>motion.removeEventListener('change',resize);
  }
  disconnectedCallback(){
    cancelAnimationFrame(this.frame);
    this.observer?.disconnect();
    this.unsubscribe?.();
  }
});
