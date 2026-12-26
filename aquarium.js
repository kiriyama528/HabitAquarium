const canvas=$('aquarium'),ctx=canvas.getContext('2d'),layer=document.createElement('canvas');
layer.setAttribute('aria-hidden','true');
canvas.after(layer);
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),sprite=new Image();
const startTime=performance.now();
let w=1,h=1,lastFrame=-Infinity,renderer=null;
function setup(){
  try{renderer=medakaRenderer(layer,sprite)}catch(error){console.warn(error)}
}
sprite.onload=setup;
sprite.src='assets/elsa.png';
layer.onwebglcontextlost=e=>{e.preventDefault();renderer=null};
layer.onwebglcontextrestored=setup;
new ResizeObserver(()=>{
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  w=rect.width;h=rect.height;
  const ratio=Math.min(2,devicePixelRatio);
  canvas.width=layer.width=w*ratio;
  canvas.height=layer.height=h*ratio;
  ctx.setTransform(ratio,0,0,ratio,0,0);
  lastFrame=-Infinity;
}).observe(canvas);

const {sin,cos,PI}=Math;
function swim(i,t,feed){
  const phase=t*(i?.164:.138)+(i?2.45:-.65)+.13*sin(t*.92+i);
  const speed=cos(phase);
  const depth=.5+.5*sin(t*.36+i*3);
  const length=Math.min(208,w*.306,w*.14+59,h*.29)*(1+(growth.fish[i].size-54)/135)*(.89+.12*depth);
  const lane=Math.min(w*.305,(w-length)/2-8);
  const drift=sin(t*.4+i*3)*.042;
  const x=w*.5+lane*sin(phase)*(1-feed)+(i?1:-1)*length*.52*feed;
  const y=h*((i?.534:.346)+drift)*(1-feed)+h*.23*feed;
  const toward=i?-1:1;
  const heading=speed*(1-feed)+toward*feed;
  return {x,y,length,yaw:Math.atan2(.146,heading),pitch:(.065*sin(.9*t+i)-.18*feed)*heading,
    bend:sin(phase)*Math.exp(-heading*heading*20),beat:t*(i?6.5:7.3)+1.2*sin(t*1.3+i)+i*2,
    tint:.025+.12*(1-depth)};
}
function draw(now){
  requestAnimationFrame(draw);
  if(document.hidden||$('home-view').hidden||now-lastFrame<(reduced.matches?200:32))return;
  lastFrame=now;
  const t=reduced.matches?0:(now-startTime)/1000,age=effect?(now-effect.start)/1000:99;
  const active=age<6&&!reduced.matches;
  const feed=active&&effect.type==='meal'?Math.sin(PI*age/6)**2:0;
  const wash=active&&effect.type==='water'?Math.sin(PI*age/6):0;
  ctx.clearRect(0,0,w,h);
  for(let j=0;j<(wash?95:48);j++){
    const bubble=j>=48;
    const x=(j*173.2+sin(t*.5+j)*6)%w,y=h-((j*91.4+(bubble?age*88:t*6))%h);
    ctx.beginPath();
    ctx.arc(x,y,bubble?1+j%4:.5+j%3*.35,0,2*PI);
    if(bubble){ctx.strokeStyle='rgba(220,255,255,'+wash*.6+')';ctx.stroke()}
    else{ctx.fillStyle='rgba(240,255,240,'+(.23+.17*sin(t+j))+')';ctx.fill()}
  }
  if(wash){
    const light=ctx.createLinearGradient(0,0,w,h);
    light.addColorStop(0,'rgba(168,248,255,'+wash*.36+')');
    light.addColorStop(1,'transparent');
    ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
  }
  if(feed)for(let j=0;j<12;j++){
    const fall=age-j*.09;
    if(fall<0||fall>3.5)continue;
    ctx.fillStyle='rgba(246,189,115,'+Math.min(1,3.5-fall)+')';
    ctx.beginPath();ctx.arc(w*.5+sin(j*5)*w*.052,h*(.06+fall*.057),1.8,0,PI*2);ctx.fill();
  }
  const fish=growth.fish.map((_,i)=>swim(i,t,feed)).sort((a,b)=>b.tint-a.tint);
  if(renderer)renderer(fish);
  else if(sprite.naturalWidth)for(const f of fish){
    ctx.save();ctx.translate(f.x,f.y);ctx.rotate(f.pitch);
    ctx.scale(f.yaw>PI/2?-1:1,1);
    ctx.drawImage(sprite,-f.length/2,-f.length*.31,f.length,f.length*2/3);
    ctx.restore();
  }
}
requestAnimationFrame(draw);
// Cross sections of the silver medaka in texture coordinates: x, back, belly, half-width.
function medakaRenderer(layer, texture) {
  const gl = layer.getContext('webgl2',{alpha:true,antialias:true})||layer.getContext('webgl', {alpha:true,antialias:true});
  if (!gl) return null;
  const program = gl.createProgram();
  function shader(type,source){
    const s=gl.createShader(type);
    gl.shaderSource(s,source);
    gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);
  }
  shader(gl.VERTEX_SHADER,`
    attribute vec3 point;
    attribute vec2 uv;
    uniform vec2 center, scale;
    uniform float yaw, pitch, beat, bend;
    varying vec2 tex;
    varying float sheen;
    void main(){
      vec3 p=point;
      float tail=pow(clamp((1090.-p.x)/1080.,0.,1.),2.);
      float wave=beat+p.x*.005;
      // A travelling lateral wave, with a wider sweep during turns.
      p.z+=tail*(sin(wave)*155.+bend*390.);
      p.x+=tail*(30.*cos(wave)+abs(bend)*120.);
      p.y+=tail*sin(wave*.75)*26.;
      float x=p.x-790.;
      float y=p.y-475.;
      float projected=x*cos(yaw)-p.z*sin(yaw);
      float depth=x*sin(yaw)+p.z*cos(yaw);
      vec2 v=mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch))*vec2(projected,y);
      gl_Position=vec4(center+v*scale,-depth/1600.,1.);
      tex=uv;
      sheen=.96-.00042*y+.06*sin(wave*.42+uv.x*16.)+.04*cos(yaw);
    }`);
  shader(gl.FRAGMENT_SHADER,`
    precision mediump float;
    uniform sampler2D skin;
    uniform float distanceTint;
    varying vec2 tex;
    varying float sheen;
    void main(){
      vec4 c=texture2D(skin,tex,-.72);
      if(c.a<.055)discard;
      vec3 lit=c.rgb*sheen*vec3(.97,1.04,1.06);
      gl_FragColor=vec4(mix(lit,vec3(.03,.33,.39),distanceTint),c.a);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const uniform=name=>gl.getUniformLocation(program,name);
  const [center,scale,yaw,pitch,beat,bend,tint]=['center','scale','yaw','pitch','beat','bend','distanceTint'].map(uniform);
  const vertices=[];
  function strip(a,b){
    for(let j=1;j<a.length;j++)for(const v of [a[j-1],b[j-1],a[j],a[j],b[j-1],b[j]])vertices.push(...v);
  }
  const sections=[[365,423,544,13],[445,419,534,18],[530,410,537,23],[640,394,549,34],[760,371,572,50],[880,355,600,68],[1000,359,622,86],[1110,364,634,95],[1200,373,627,94],[1280,386,600,91],[1360,406,572,78],[1420,423,543,60],[1480,435,500,33],[1518,435,451,3]];
  let previous;
  for(const [x,top,bottom,r] of sections){
    const ring=[];
    for(let j=0;j<=32;j++){
      const a=j*Math.PI/16,y=top+(bottom-top)*(.5-.5*Math.cos(a));
      ring.push([x,y,r*Math.sin(a),x/1536,y/1024]);
    }
    if(previous)strip(previous,ring);
    previous=ring;
  }
  const body=vertices.length/5;
  // Thin translucent fins follow the spine along their roots.
  function fin(x,y1,y2){return [[x,y1,0,x/1536,y1/1024],[x,y2,0,x/1536,y2/1024]]}
  for(let x=0;x<365;x+=10)strip(fin(x,145,855),fin(x+10,145,855));
  for(let n=1;n<sections.length;n++){
    const [x,t,b]=sections[n-1],[u,v,d]=sections[n];
    strip(fin(x,145,t+4),fin(u,145,v+4));
    strip(fin(x,b-4,855),fin(u,d-4,855));
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
  for(const [name,size,offset] of [['point',3,0],['uv',2,12]]){
    const loc=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,size,gl.FLOAT,false,20,offset);
  }
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,texture);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  if(typeof WebGL2RenderingContext!=="undefined" && gl instanceof WebGL2RenderingContext){
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  }else gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  return fish=>{
    gl.viewport(0,0,layer.width,layer.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    for(const f of fish){
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(center,2*f.x/w-1,1-2*f.y/h);
      gl.uniform2f(scale,f.length/750/w,-f.length/750/h);
      for(const [loc,value] of [[yaw,f.yaw],[pitch,f.pitch],[beat,f.beat],[bend,f.bend],[tint,f.tint]])gl.uniform1f(loc,value);
      gl.drawArrays(gl.TRIANGLES,0,body);
      gl.drawArrays(gl.TRIANGLES,body,vertices.length/5-body);
    }
  };
}
