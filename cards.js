'use strict';
const C={tomato:'#ff4b2b',ink:'#17120f',paper:'#fff6ec',lemon:'#ffe03a',blue:'#3f7bff',pink:'#ffb0d0',mint:'#8fe3c0'};
const DISP="'Black Han Sans'",BODY="'IBM Plex Sans KR'";
const big=n=>n>=1e8?(n/1e8).toFixed(n<1e9?1:0).replace('.0','')+'억':n>=1e4?nf(n/1e4)+'만':nf(n);
const span=s=>s>=3600?`${Math.floor(s/3600)}시간 ${Math.round(s%3600/60)}분`:`${Math.max(1,Math.round(s/60))}분`;
const nf=n=>Math.round(n).toLocaleString('ko-KR');
const hourName=h=>(h<5?'새벽 ':h<12?'오전 ':h<18?'오후 ':h<22?'저녁 ':'밤 ')+(h%12||12)+'시';
const dateName=(S,i)=>{const d=new Date(Date.UTC(S.y,0,1+i));return `${d.getUTCMonth()+1}월 ${d.getUTCDate()}일`};
const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>1-(1-clamp(x))**3;
function T(g,s,x,y,size,o={}){
  const{w=920,color=C.ink,align='left',font=DISP,weight=font===DISP?400:700}=o;
  g.font=`${weight} ${size}px ${font}, 'Apple SD Gothic Neo', sans-serif`;
  const m=g.measureText(s).width;if(m>w){size*=w/m;g.font=`${weight} ${size}px ${font}, 'Apple SD Gothic Neo', sans-serif`}
  g.fillStyle=color;g.textAlign=align;g.textBaseline='alphabetic';g.fillText(s,x,y);return size;
}
const B=(g,s,x,y,size=44,o={})=>T(g,s,x,y,size,{font:BODY,...o});
// 마스코트: 터미널 커서 블록
function cursor(g,x,y,w,kind,t=1,col=C.ink,eye=C.paper){
  const h=w*1.5;g.save();g.translate(x,y+h*(1-ease(t*1.5)));g.fillStyle=col;g.fillRect(-w/2,-h,w,h);
  const ey=-h*.66,e=w*.13;g.fillStyle=eye;g.strokeStyle=eye;g.lineWidth=w*.045;
  for(const sx of[-1,1]){const ex=sx*w*.2;
    if(kind==='night'){g.fillRect(ex-e,ey,e*2,e*.45);g.globalAlpha=.4;g.fillRect(ex-e,ey+e*.9,e*2,e*.3);g.globalAlpha=1}
    else if(kind==='no'){g.save();g.translate(ex,ey);g.rotate(sx*-.45);g.fillRect(-e,-e*.3,e*2,e*.6);g.restore()}
    else if(kind==='short')g.fillRect(ex-e,ey-e*.2,e*2,e*.55);
    else{g.fillRect(ex-e*.7,ey-e,e*1.4,e*2)}
  }
  g.beginPath();
  if(kind==='no'||kind==='night'){g.moveTo(-w*.13,-h*.42);g.lineTo(w*.13,-h*.42)}else g.arc(0,-h*.47,w*.13,.15,Math.PI-.15);
  g.stroke();
  const acc=C.lemon,r=(a,b,c,d,f=acc)=>{g.fillStyle=f;g.fillRect(a*w,b*w,c*w,d*w)};
  if(kind==='boss'){g.fillStyle=acc;g.beginPath();[[-.4,-1.46],[-.5,-1.95],[-.2,-1.7],[0,-2.05],[.2,-1.7],[.5,-1.95],[.4,-1.46]].forEach(p=>g.lineTo(p[0]*w,p[1]*w));g.fill()}
  if(kind==='night'){g.fillStyle=acc;g.beginPath();g.arc(.72*w,-1.65*w,.2*w,0,7);g.fill();g.fillStyle=kindBg;g.beginPath();g.arc(.81*w,-1.71*w,.17*w,0,7);g.fill()}
  if(kind==='morning'){r(.5,-.62,.34,.4,C.paper);g.strokeStyle=C.paper;g.lineWidth=w*.06;g.strokeRect(.84*w,-.54*w,.13*w,.2*w);r(.58,-.86,.05,.16,C.paper);r(.7,-.9,.05,.2,C.paper)}
  if(kind==='many')[[-.95,-.34,.42,.34,C.lemon],[-.88,-.64,.3,.3,C.paper],[.54,-.3,.36,.3,C.paper],[.6,-.66,.42,.36,C.lemon],[.64,-.94,.26,.28,C.blue]].forEach(a=>r(...a));
  if(kind==='long'){r(.36,-.8,.5,.66,C.paper);for(let i=0;i<5;i++)r(.43,-.72+i*.11,i===4?.2:.36,.035,C.ink)}
  if(kind==='cram'){r(-.52,-1.36,1.04,.14,C.tomato);r(.5,-1.36,.32,.1,C.tomato);r(.5,-1.2,.22,.09,C.tomato)}
  if(kind==='steady'){r(-.15,-.42,.3,.3);g.strokeStyle=C.ink;g.lineWidth=w*.05;g.beginPath();g.moveTo(-.08*w,-.27*w);g.lineTo(-.01*w,-.2*w);g.lineTo(.1*w,-.35*w);g.stroke()}
  if(kind==='short'){r(-.62,-1.54,1.24,.13);r(-.38,-1.8,.76,.28)}
  g.restore();
}
let kindBg=C.blue;
const who=S=>S.nm||'나';
function foot(g,S,color=C.ink){
  const host=/^(localhost|127\.|\[|$)/.test(location.hostname)?'':location.host;
  T(g,'딸깍결산 '+S.y,80,1800,40,{color,w:430});if(host)B(g,host,1000,1800,34,{color,align:'right',w:460});
}
// 인스타 UI에 가리지 않도록 위 200px, 아래 100px은 비워 둔다.
function cards(S,o={}){
  const ty=typeOf(S),L=[],ai=aiName(S),used=usedTools(S),han=/[가-힣]$/.test(ai)&&(ai.charCodeAt(ai.length-1)-44032)%28>0,W=S.w,
    say=s=>s.replace(/\{\}([가는]?)/,(_,j)=>ai+(han?{가:'이',는:'은'}[j]||j:j));
  const acts=W.c.reduce((a,b)=>a+b,0);
  const bars=(g,t,rows,y0,gap,o={})=>{const m=Math.max(...rows.map(r=>r[1]),1);rows.forEach(([l,n,txt],k)=>{const y=y0+k*gap,c=o.color||C.ink;
    T(g,l,80,y,o.size||64,{w:600,color:c});B(g,txt||nf(n)+'번',1000,y,48,{align:'right',color:c,w:300});g.fillStyle=k||!o.top?c:o.top;g.fillRect(80,y+22,Math.max(8,920*n/m*ease(t*1.8-k/5)),26)})};
  const add=(bg,alt,draw)=>L.push({bg,alt,draw});
  add(C.tomato,`${S.y}년 ${ai}한테 ${nf(S.n)}번 말했다`,(g,t)=>{
    T(g,S.nm?S.nm+'의 '+S.y:S.y+'년',80,300,96);
    T(g,ai+'한테',80,440,150);T(g,'말 건 횟수',80,600,150);
    T(g,nf(S.n*ease(t)),70,960,380,{w:940,color:C.paper});
    B(g,`일한 날만 치면 하루에 ${nf(S.n/S.ad)}번씩`,80,1070,52);
    cursor(g,780,1920-330+200,300,'',t);
    B(g,`${dateName(S,S.f)}~${dateName(S,S.l)} 기록`,80,1700,36);
  });
  if(used.length>1)add(C.ink,`제일 자주 찾은 AI 도구는 ${used[0].name}`,(g,t)=>{
    B(g,'제일 자주 찾은 AI 도구',84,270,60,{color:C.paper});T(g,used[0].name,76,470,210,{color:C.lemon});
    B(g,'어떤 앱에 말을 걸었는지로 셌다',84,552,42,{color:C.paper});
    // 최소 높이를 보장하고 남는 높이를 지분대로 나눈다.
    const min=used.length>4?135:150,free=1130-min*used.length,col=[C.tomato,C.blue,C.mint,C.pink,C.lemon,C.paper];let y=600;
    used.forEach((u,k)=>{const h=min+free*u.n/S.n,w=1080*ease(t*1.6-k/6),pct=u.n/S.n*100;
      g.fillStyle=col[u.i];g.fillRect(0,y,w,h+1);
      if(w>900){T(g,u.name,80,y+min*.68,80,{w:480});T(g,pct<1?'1% 미만':Math.round(pct)+'%',1000,y+min*.68,80,{align:'right',w:380});if(h>230)B(g,nf(u.n)+'번',84,y+170,46)}
      y+=h});
    foot(g,S,C.paper);
  });
  if(W.m.length)add(C.lemon,`제일 많이 대답한 모델 ${W.m[0][0]}`,(g,t)=>{
    B(g,used.length>1?'앱 말고 AI 모델로 세면 1위는':'제일 많이 대답한 AI 모델',84,290,60);T(g,W.m[0][0],76,560,250,{w:930,color:C.tomato});
    B(g,`${nf(W.m[0][1])}번 대답했다`,84,660,56);
    if(used.length>1){B(g,'앱이 달라도 같은 모델이면',84,790,42,{w:640});B(g,'한데 합쳐서 셌다',84,848,42,{w:640})}
    cursor(g,850,960,170,'steady',t);
    bars(g,t,W.m,1090,155,{top:C.tomato,size:70});B(g,`전체 ${nf(S.n)}번 중 모델 이름이 남은 ${nf(W.mn)}번 기준`,84,S.tl[0]?1672:1712,34);
    if(S.tl[0])B(g,'클로드 코드는 보통 최근 30일치만 남아서 적게 잡혀요',84,1720,34);foot(g,S);
  });
  add(C.blue,`가장 많이 말한 시간은 ${hourName(peak(S))}`,(g,t)=>{
    const p=peak(S),m=S.h[p],cx=540,cy=1090;
    T(g,'제일 시끄러웠던 시간',80,290,84,{color:C.paper});T(g,hourName(p),76,510,220,{color:C.lemon});
    for(let i=0;i<24;i++){const a=i/24*Math.PI*2-Math.PI/2,r=190+(S.h[i]/m)*250*ease(t*1.6-i/40);
      g.fillStyle=i===p?C.lemon:C.paper;g.beginPath();g.arc(cx,cy,r,a-.112,a+.112);g.arc(cx,cy,175,a+.112,a-.112,true);g.fill()}
    for(const[i,s]of[[0,'0시'],[6,'6'],[12,'12'],[18,'18']]){const a=i/24*Math.PI*2-Math.PI/2;B(g,s,cx+Math.cos(a)*128,cy+Math.sin(a)*128+14,40,{align:'center',color:C.paper})}
    B(g,p<5?'잠은 내년에 자면 된다':p<10?say('출근하자마자 {}부터 깨웠다'):p<12?'오전 집중력을 전부 여기에 썼다':p<14?'점심은 먹고 한 거 맞지?':p<18?'졸릴 시간에 일을 시켰다':p<22?'퇴근 후가 진짜 시작이었다':say('하루의 끝에 {}가 있었다'),80,1680,50,{color:C.paper});foot(g,S,C.paper);
  });
  add(C.mint,`${S.ad}일 출석, 최장 ${S.st}일 연속`,(g,t)=>{
    T(g,'출석부',80,330,150);B(g,`${S.y}년 중 ${S.ad}일 나왔음`,84,410,50);
    const off=(new Date(Date.UTC(S.y,0,1)).getUTCDay()+6)%7,cols=18,cell=51.2;
    S.d.forEach((v,i)=>{const x=80+(i%cols)*cell,y=480+Math.floor(i/cols)*cell;if(i/S.d.length>t*1.3)return;
      g.globalAlpha=v?1:i>S.l?.06:.13;g.fillStyle=i===S.bi?C.tomato:C.ink;const z=v?20+v*6.5:44;g.fillRect(x+(cell-z)/2,y+(cell-z)/2,z,z);g.globalAlpha=1});
    g.fillStyle=C.tomato;g.fillRect(84,1598,36,36);B(g,`${dateName(S,S.bi)}, 하루에 ${nf(S.bn)}번 말함`,140,1634,48,{w:860});
    B(g,`최장 ${S.st}일 연속 출석`,84,1710,48);foot(g,S);
  });
  add(C.pink,'요일별 기록',(g,t)=>{
    const D=['일','월','화','수','목','금','토'],m=Math.max(...S.wd),i=S.wd.indexOf(m),we=Math.round((S.wd[0]+S.wd[6])/S.n*100);
    T(g,'제일 열심인 날',80,290,84);T(g,D[i]+'요일',76,520,230,{color:C.tomato});
    [1,2,3,4,5,6,0].forEach((d,k)=>{const x=80+k*134,h=Math.max(10,720*S.wd[d]/m*ease(t*1.6-k/14));g.fillStyle=d===i?C.tomato:C.ink;g.fillRect(x,1440-h,116,h);T(g,D[d],x+58,1530,70,{align:'center',color:d===i?C.tomato:C.ink})});
    B(g,we>=25?`주말 비율 ${we}%, 쉬는 법을 잊었다`:we>=10?`주말 비율 ${we}%, 가끔은 못 참았다`:`주말 비율 ${we}%, 쉴 땐 쉬는 사람`,84,1670,50);foot(g,S);
  });
  if(S.ph.length)add(C.lemon,`입버릇 1위 ${PHRASES[S.ph[0][0]][0]}`,(g,t)=>{
    const[i,n]=S.ph[0],p=PHRASES[i];
    B(g,'올해의 입버릇',84,290,60);T(g,p[0],70,700,460,{w:940,color:C.tomato});
    T(g,`${nf(n*ease(t))}번`,80,860,130);B(g,say(p[2]),84,940,48);
    S.ph.slice(1).forEach(([j,m],k)=>{const y=1120+k*150,w=Math.max(8,920*m/n*ease(t*1.8-k/5));
      T(g,PHRASES[j][0],80,y,64,{w:600});B(g,nf(m)+'번',1000,y,48,{align:'right'});g.fillStyle=C.ink;g.fillRect(80,y+22,w,26)});
    foot(g,S);
  });
  add(C.paper,`총 ${nf(S.c)}자를 쳤다`,(g,t)=>{
    T(g,'손가락이',80,330,150);T(g,'고생했다',80,490,150);
    T(g,nf(S.c*ease(t))+'자',76,770,260,{w:930,color:C.tomato});B(g,`200자 원고지로 ${nf(Math.ceil(S.c/200))}장`,84,860,52);
    const pages=Math.min(60,Math.ceil(S.c/2000));for(let k=0;k<pages*ease(t);k++){g.fillStyle=k%2?C.pink:C.ink;g.fillRect(590+((k*37)%23)-11,1560-k*10,400,9)}
    B(g,'제일 긴 말',84,1100,44);T(g,nf(S.lg)+'자',80,1210,100,{w:480});
    B(g,'다섯 글자 이하',84,1360,44);T(g,nf(S.s)+'번',80,1470,100,{w:480});
    B(g,'원고지 10장마다 종이 한 겹',590,1625,32,{w:400});foot(g,S);
  });
  if(acts)add(C.tomato,`AI가 ${nf(acts)}번 움직였다`,(g,t)=>{
    T(g,'그래서 AI가',80,310,120);T(g,'움직인 횟수',80,450,120);T(g,nf(acts*ease(t)),70,790,340,{w:940,color:C.paper});
    B(g,`말 한 번에 평균 ${nf(acts/S.n)}번씩 일했다`,84,880,50);
    bars(g,t,[['명령 실행',W.c[0]],['파일 수정',W.c[1]],['읽고 찾기',W.c[2]],['웹·브라우저',W.c[3]]].filter(r=>r[1]).sort((a,b)=>b[1]-a[1]),1070,155,{top:C.paper});
    B(g,'도구에 기록이 남은 만큼만 셌어요',84,1712,34);foot(g,S);
  });
  if(W.ln[0]>99)add(C.mint,`코드 ${nf(W.ln[0])}줄 추가`,(g,t)=>{
    T(g,'AI가 쓴 코드',80,310,120);T(g,'+'+nf(W.ln[0]*ease(t)),70,620,300,{w:940});B(g,'줄 추가',84,700,50);
    T(g,'-'+nf(W.ln[1]*ease(t)),76,900,170,{w:800,color:C.tomato});B(g,`줄 삭제. 쓴 것의 ${nf(W.ln[1]/W.ln[0]*100)}%는 지웠다`,84,975,50);
    if(W.x.length)bars(g,t,W.x.map(([i,n])=>[LANGS[i][0],n,nf(n)+'줄']),1160,150,{top:C.tomato});
    foot(g,S);
  });
  if(W.tk[0]>1e4)add(C.ink,`토큰 ${big(W.tk[0])}개`,(g,t)=>{
    B(g,'올해 태운 토큰',84,290,60,{color:C.paper});T(g,big(W.tk[0]*ease(t)),70,620,400,{w:940,color:C.lemon});
    B(g,`그중 AI가 새로 쓴 건 ${big(W.tk[1])}`,84,720,50,{color:C.paper});
    // 한 칸 = 1%. 읽은 양에 비해 쓴 양이 얼마나 적은지 보여준다.
    const p=Math.max(1,Math.round(W.tk[1]/W.tk[0]*100));for(let i=0;i<100;i++){if(i/100>t*1.4)break;g.fillStyle=i<p?C.tomato:C.paper;g.fillRect(80+(i%10)*92,810+Math.floor(i/10)*78,80,66)}
    g.fillStyle=C.tomato;g.fillRect(84,1626,34,34);B(g,W.tk[1]/W.tk[0]<.01?'새로 쓴 양(1% 미만)':'새로 쓴 양',136,1660,40,{color:C.paper});g.fillStyle=C.paper;g.fillRect(590,1626,34,34);B(g,'읽고 또 읽은 양',642,1660,40,{color:C.paper});foot(g,S,C.paper);
  });
  if(W.stop)add(C.tomato,`${W.stop}번 멈췄다`,(g,t)=>{
    T(g,'멈춰!',70,620,430,{w:940,color:C.paper});T(g,nf(W.stop*ease(t))+'번',80,810,150);B(g,'하던 일을 중간에 끊었다',84,890,50);
    const R=[];if(W.long>59)R.push(['혼자 제일 오래 일한 시간',span(W.long)]);if(W.cm)R.push(['AI가 대신 한 커밋',nf(W.cm)+'번']);
    R.forEach(([a,b],i)=>{B(g,a,84,1130+i*250,50,{w:620});T(g,b,80,1250+i*250,110,{w:600})});
    cursor(g,850,1690,250,'no',t);foot(g,S);
  });
  if(S.p)add(C.pink,`프로젝트 ${S.p}개`,(g,t)=>{
    T(g,'벌인 일',80,330,150);T(g,nf(S.p*ease(t))+'개',70,700,380,{w:940,color:C.blue});
    const k=Math.min(S.p,60),cols=k>30?12:k>12?8:4,z=920/cols;
    for(let i=0;i<k;i++){if(i/k>t*1.4)break;const x=80+(i%cols)*z,y=800+Math.floor(i/cols)*z*(cols===4?.75:1);g.fillStyle=i?[C.ink,C.blue,C.paper,C.mint][i%4]:C.tomato;const q=z*(cols===4?.62:.82);g.fillRect(x,y+z*.1,q,q*.78);g.fillRect(x,y,q*.45,z*.14)}
    B(g,'그중 최애는',84,1500,50);T(g,o.project||'비밀 프로젝트',80,1610,110,{color:C.tomato});B(g,`전체 대화의 ${S.ps}%를 가져갔다`,84,1690,48);foot(g,S);
  });
  add(C.blue,`유형: ${ty.t.join(' ')}`,(g,t)=>{
    kindBg=C.blue;B(g,(S.nm?S.nm+'의':'나의')+' 딸깍 유형',84,290,60,{color:C.paper});
    T(g,ty.t[0],76,500,210,{color:C.lemon});T(g,ty.t[1],76,720,210,{color:C.lemon});B(g,say(ty.s),84,820,50,{color:C.paper});
    cursor(g,540,1690,460,ty.k,t);g.fillStyle=C.blue;g.fillRect(0,1690,1080,230);g.fillStyle=C.paper;g.fillRect(80,1690,920,8);foot(g,S,C.paper);
  });
  add(C.tomato,`${S.y} 결산`,(g,t)=>{
    T(g,who(S)+'의',80,290,110);T(g,S.y+' 딸깍결산',80,430,130);
    const R=[['말 건 횟수',nf(S.n)+'번'],['제일 바쁜 시간',hourName(peak(S))],used.length>1?['최애 AI 도구',used[0].name]:['최장 연속',S.st+'일'],['프로젝트',S.p+'개']];if(S.ph.length)R.splice(2,0,['입버릇',PHRASES[S.ph[0][0]][0]]);
    g.fillStyle=C.paper;g.fillRect(0,510,1080,R.length*150+50);
    R.forEach(([a,b],i)=>{const y=640+i*150;if(t*1.5<i/8)return;B(g,a,80,y,48,{w:380});T(g,b,1000,y+6,96,{align:'right',w:530,color:C.tomato})});
    T(g,ty.t.join(' '),80,1490,120,{w:640,color:C.lemon});B(g,'너는 무슨 유형이야?',84,1590,52,{w:620});
    cursor(g,860,1690,170,'',t);foot(g,S);
  });
  if(o.friend){const F=o.friend;add(C.lemon,`친구와 시간대 일치율 ${similarity(S,F)}%`,(g,t)=>{
    const a=S.nm||'나',b=F.nm||'친구',sim=similarity(S,F);
    T(g,a,80,310,120,{w:370,color:C.tomato});T(g,'vs',540,305,70,{align:'center'});T(g,b,1000,310,120,{w:370,align:'right',color:'#1f56d8'});
    const rows=[['말 건 횟수',S.n,F.n,nf],['최장 연속',S.st,F.st,v=>v+'일'],['하루 최다',S.bn,F.bn,v=>nf(v)+'번'],['프로젝트',S.p,F.p,v=>v+'개']];
    rows.forEach(([l,x,y,f],i)=>{const Y=470+i*210,w=920*(x+y?x/(x+y):.5);B(g,l,540,Y,42,{align:'center'});T(g,f(x),80,Y,70,{w:320});T(g,f(y),1000,Y,70,{w:320,align:'right'});
      g.fillStyle='#1f56d8';g.fillRect(80,Y+28,920,56);g.fillStyle=C.tomato;g.fillRect(80,Y+28,460+(w-460)*ease(t*1.5-i/8),56)});
    B(g,'코딩하는 시간대가',84,1370,56);T(g,sim+'% 똑같음',76,1560,200);
    B(g,sim>80?'같은 시간에 같이 고통받는 사이':sim>50?'가끔 같이 깨어 있는 사이':'둘이 합치면 24시간 운영 가능',84,1660,48);foot(g,S);
  })}
  return L;
}
