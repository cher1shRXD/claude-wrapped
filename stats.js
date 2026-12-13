'use strict';
// [표시 이름, 패턴, 한마디]. 공유 링크에는 원문 대신 이 목록의 번호와 횟수만 담긴다. 순서를 바꾸면 옛 링크가 깨지므로 뒤에만 추가할 것.
const TOOLS=[['claude','클로드','Claude Code'],['codex','코덱스','Codex'],['cursor','커서','Cursor'],['agy','안티그래비티','Antigravity'],['gemini','제미나이','Gemini CLI'],['copilot','코파일럿','Copilot']];
// 문구 속 {}는 도구가 하나면 그 이름, 여럿이면 'AI'로 바뀐다. 조사는 cards.js의 say가 맞춘다.
const PHRASES=[
 ['해줘',/해\s?줘|해\s?주세요/,'부탁은 공손했고, 양은 안 공손했다'],
 ['ㄱㄱ',/ㄱㄱ|^ㄱ$/,'결재가 이렇게 빠른 회사는 없다'],
 ['아니',/아니(?!면)/,'{}가 제일 긴장하는 두 글자'],
 ['다시',/다시/,'될 때까지 하면 된다'],
 ['왜',/왜/,'{}도 그게 궁금했다'],
 ['안돼',/안\s?(?:돼|되|됨|됐|된)/,'안 되는 건 늘 안 된다'],
 ['그냥',/그냥/,'깊은 뜻은 없고 그냥'],
 ['에러',/에러|오류|\berrors?\b/i,'올해도 빨간 글씨와 함께'],
 ['ㅋㅋ',/ㅋㅋ/,'그래도 웃으면서 했다'],
 ['ㅠㅠ',/[ㅠㅜ]/,'모니터 앞에서 조금 울었다'],
 ['고마워',/고마워|고맙|감사|땡큐|\bthanks?\b|\bthx\b/i,'로봇 반란 때 살아남을 사람'],
 ['제발',/제발|\bplease\b|\bpls\b/i,'간절하면 통한다고 믿는 편'],
 ['빨리',/빨리|얼른/,'한국인 인증 완료'],
 ['(삐-)',/시발|씨발|ㅅㅂ|ㅆㅂ|병신|ㅂㅅ|존나|ㅈㄴ|\bwtf\b|\bfuck/i,'{}는 다 기억하고 있다'],
 ['fix',/\bfix\b|고쳐/i,'고치고 또 고쳤다'],
 ['좋아',/좋아|좋네|굿|완벽|\bgreat\b|\bnice\b/i,'칭찬은 AI도 춤추게 한다'],
];
const dayIdx=(y,m,d)=>Math.round((Date.UTC(y,m,d)-Date.UTC(y,0,1))/864e5);
const yearLen=y=>Math.round((Date.UTC(y+1,0,1)-Date.UTC(y,0,1))/864e5);

// 줄 단위 JSON이 기본. Gemini CLI의 logs.json처럼 여러 줄짜리 배열을 이어 붙인 것도 받는다.
function* records(text){
  text=text.replace(/^[\[\]]{2,}$/gm,l=>l.replace(/\](?=\[)/g,']\n')); // 파일 경계의 "]["
  for(const part of text.split(/^(?=\[\s*$)/m)){
    if(/^\[\s*\n/.test(part)){const end=part.search(/^\]/m);try{yield*JSON.parse(part.slice(0,end+1))}catch{}yield*jsonLines(part.slice(end+1))}
    else yield*jsonLines(part);
  }
}
function* jsonLines(text){for(const l of text.split('\n')){if(!l.trim())continue;try{const o=JSON.parse(l);if(Array.isArray(o))yield*o;else if(o&&typeof o==='object')yield o}catch{}}}
const toMs=v=>typeof v==='number'?v:Date.parse(v);
const isTool=t=>TOOLS.some(x=>x[0]===t);
// 수집 스크립트 출력과 각 도구의 원본 기록을 모두 {tool,display,timestamp,project}로 맞춘다.
function parseHistory(text){
  const rows=[],ids=new Set(),late=[];let cwd='',skip=false;
  const add=(tool,display,ts,project)=>{ts=toMs(ts);if(typeof display==='string'&&ts>0)rows.push({tool,display,timestamp:ts,project:String(project||'')})};
  for(const o of records(text)){
    const p=o.payload;
    if(o.k==='w'){if(isTool(o.tool)&&Number.isFinite(o.timestamp))rows.push(o)}
    else if(p&&o.type==='session_meta'){cwd=p.cwd||'';skip=p.source==='exec'||p.thread_source==='subagent'||!!p.source?.subagent;ids.add(p.id)}
    else if(p){
      if(skip||p.item?.type!=='UserMessage')continue;
      let t=(p.item.content||[]).map(c=>c.text||'').join(' ');const m=[...t.matchAll(/^## My request(?: for Codex)?:/gm)].pop();if(m)t=t.slice(m.index+m[0].length);
      if(!/^\s*<[a-z][\w-]*[ >]/.test(t))add('codex',t.trim(),o.timestamp,cwd);
    }
    else if(typeof o.text==='string'&&Number.isFinite(o.ts))late.push(o);
    else if(o.type==='USER_INPUT')add('agy',(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/.exec(o.content)||[0,o.content])[1],o.created_at);
    else if(typeof o.message==='string'&&o.sessionId){if(o.type==='user')add('gemini',o.message,o.timestamp)}
    else if(typeof o.display==='string'&&o.type!=='slash_command')add(isTool(o.tool)?o.tool:o.workspace?'agy':'claude',o.display,o.timestamp,o.project||o.workspace);
  }
  for(const o of late)if(!ids.has(o.session_id))add('codex',o.text,o.ts*1000);
  return rows;
}
// 도구별로 나눠 붙여넣어도 합쳐지게. 같은 기록을 두 번 붙이면 나중 것만 남는다.
function merge(a,b){
  const m=new Map();
  for(const r of[...a,...b])m.set(r.k==='w'?`w|${r.tool}|${r.timestamp}`:`${r.tool}|${Math.floor(r.timestamp/1000)}|${r.display}`,r);
  return [...m.values()];
}
const LANGS=[['TypeScript','ts','tsx','mts','cts'],['JavaScript','js','jsx','mjs','cjs'],['Python','py'],['Kotlin','kt','kts'],['Java','java'],['Swift','swift'],['Dart','dart'],['Go','go'],['Rust','rs'],['C/C++','c','h','cc','cpp','hpp','ino'],['C#','cs'],['Ruby','rb'],['PHP','php'],['Vue','vue'],['Svelte','svelte'],['HTML','html','htm'],['CSS','css','scss','sass','less'],['SQL','sql'],['Shell','sh','zsh','bash'],['Markdown','md','mdx']];
const cap=s=>s[0].toUpperCase()+s.slice(1);
// 알려진 공개 모델 이름만 통과시킨다. 사내 배포 이름 같은 건 카드에 올라가지 않는다.
function modelName(raw){
  const s=String(raw).toLowerCase().replace(/^.*\//,'');let m;
  if(m=/claude-(opus|sonnet|haiku|fable|mythos)-(\d+)(?:[-.](\d{1,2}))?(?!\d)/.exec(s))return`${cap(m[1])} ${m[2]}${m[3]?'.'+m[3]:''}`;
  if(m=/claude-(\d)(?:[-.](\d))?-(opus|sonnet|haiku)/.exec(s))return`${cap(m[3])} ${m[1]}${m[2]?'.'+m[2]:''}`;
  if(m=/^gpt-(\d+(?:\.\d+)?o?)(?:-(mini|nano|codex|pro|sol|terra|luna))?/.exec(s))return`GPT-${m[1]}${m[2]?' '+cap(m[2]):''}`;
  if(m=/^gemini-(\d+(?:\.\d+)?)-(pro|flash)/.exec(s))return`Gemini ${m[1]} ${cap(m[2])}`;
  if(m=/^grok-(?:code|(\d+(?:\.\d+)?))/.exec(s))return m[1]?`Grok ${m[1]}`:'Grok Code';
  if(m=/^composer-(\d+(?:\.\d+)?)/.exec(s))return`Composer ${m[1]}`;
  if(m=/^(o\d)(?:-|$)/.exec(s))return m[1];
  return null;
}
const MODEL=/^[A-Za-z][\w. -]{0,23}$/;
function sumWork(ws){
  const W={c:[0,0,0,0,0],tk:[0,0],ln:[0,0],stop:0,cm:0,long:0,m:[],x:[]},m=new Map(),x=LANGS.map(()=>0),n=v=>Number.isFinite(v)&&v>0?Math.round(v):0;
  for(const w of ws){
    W.c.forEach((_,i)=>W.c[i]+=n(w.c?.[i]));for(const i of[0,1]){W.tk[i]+=n(w.tk?.[i]);W.ln[i]+=n(w.ln?.[i])}
    W.stop+=n(w.stop);W.cm+=n(w.commit);W.long=Math.max(W.long,n(w.long));
    for(const[k,v]of Object.entries(w.m||{})){const q=modelName(k);if(q)m.set(q,(m.get(q)||0)+n(v))}
    for(const[k,v]of Object.entries(w.x||{})){const i=LANGS.findIndex(l=>l.indexOf(k)>0);if(i>=0)x[i]+=n(v)}
  }
  W.mn=[...m.values()].reduce((a,b)=>a+b,0);
  W.m=[...m].sort((a,b)=>b[1]-a[1]).slice(0,4);W.x=x.map((v,i)=>[i,v]).filter(v=>v[1]).sort((a,b)=>b[1]-a[1]).slice(0,4);
  return W;
}
const yearOf=r=>new Date(r.timestamp).getFullYear();
const PASTE=1500; // 이보다 길면 손으로 친 게 아니라 붙여넣은 로그로 본다
function analyze(all,year){
  const ws=all.filter(r=>r.k==='w');let rows=all.filter(r=>r.k!=='w');
  // 슬래시 명령은 "한 말"이 아니므로 제외. /Users/... 같은 경로는 유지.
  rows=rows.filter(r=>r.display.trim()&&!/^\/[a-z][\w:-]*(\s|$)/.test(r.display));
  if(!rows.length)return null;
  const years=[...new Set(rows.map(yearOf))].filter(y=>y>=2024&&y<=2100).sort();
  if(!years.length)return null;
  const y=years.includes(year)?year:years.at(-1);
  rows=rows.filter(r=>yearOf(r)===y);
  const tl=TOOLS.map(t=>rows.filter(r=>r.tool===t[0]).length);
  const h=Array(24).fill(0),wd=Array(7).fill(0),days=Array(yearLen(y)).fill(0),ph=PHRASES.map(()=>0),proj=new Map();
  let c=0,s=0,lg=0;
  for(const r of rows){
    const t=new Date(r.timestamp),txt=r.display.replace(/\[(Pasted text|Image)[^\]]*\]/g,'').trim(),len=[...txt].length;
    h[t.getHours()]++;wd[t.getDay()]++;days[dayIdx(y,t.getMonth(),t.getDate())]++;
    if(r.project)proj.set(r.project,(proj.get(r.project)||0)+1);
    if(len>PASTE)continue;
    c+=len;if(len&&len<=5)s++;lg=Math.max(lg,len);
    PHRASES.forEach((p,i)=>{if(p[1].test(txt))ph[i]++});
  }
  let run=0,st=0;for(const d of days){run=d?run+1:0;st=Math.max(st,run)}
  const max=Math.max(...days),top=[...proj].sort((a,b)=>b[1]-a[1])[0];
  const sorted=[...days].sort((a,b)=>b-a);
  return {years,stats:{y,tl,wd,w:sumWork(ws.filter(r=>yearOf(r)===y)),n:rows.length,nm:'',h,c,s,lg,p:proj.size,ps:top?Math.round(top[1]/rows.length*100):0,
    ad:days.filter(Boolean).length,st,bi:days.indexOf(max),bn:max,
    f:days.findIndex(Boolean),l:days.findLastIndex(Boolean),
    t10:Math.round(sorted.slice(0,10).reduce((a,b)=>a+b)/rows.length*100),
    ph:ph.map((n,i)=>[i,n]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).slice(0,5),
    d:days.map(v=>v?Math.max(1,Math.ceil(v/max*4)):0)},
    project:top?top[0].split(/[\\/]/).filter(Boolean).pop():''};
}
// 링크: 숫자 + 닉네임만
const A='abcdefghijklmnopqrstuvwxy';
function encode(S){
  let d='';for(let i=0;i<S.d.length;i+=2)d+=A[S.d[i]*5+(S.d[i+1]||0)];
  d=d.replace(/a{3,}/g,m=>'Z'+m.length+'.');
  const b=new TextEncoder().encode(JSON.stringify([1,S.y,S.n,S.nm,S.h,S.c,S.s,S.lg,S.p,S.ps,S.ad,S.st,S.bi,S.bn,S.f,S.l,S.t10,S.ph,d,S.tl,S.wd,[S.w.c,S.w.tk,S.w.ln,S.w.stop,S.w.cm,S.w.long,S.w.mn,S.w.m,S.w.x]]));
  return btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function decode(s){
  try{
    if(s.length>4000)return null;
    const a=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));
    if(a[0]!==1)return null;
    const N=(v,max=1e9)=>{if(!Number.isInteger(v)||v<0||v>max)throw 0;return v};
    const y=N(a[1],2100);if(y<2024)return null;
    const D=yearLen(y),raw=String(a[18]).replace(/Z(\d{1,3})\./g,(_,n)=>'a'.repeat(+n)),d=[];
    for(const ch of raw){const v=A.indexOf(ch);if(v<0)return null;d.push(Math.floor(v/5),v%5)}
    if(d.length<D||d.length>D+1||a[4].length!==24)return null;
    const L=(v,k)=>{if(!Array.isArray(v)||v.length!==k)throw 0;return v.map(x=>N(x,1e15))},q=a[21];
    const w={c:L(q[0],5),tk:L(q[1],2),ln:L(q[2],2),stop:N(q[3]),cm:N(q[4]),long:N(q[5]),mn:N(q[6]),m:q[7].slice(0,4).map(([k,n])=>{if(!MODEL.test(k))throw 0;return[k,N(n)]}),x:q[8].slice(0,4).map(([i,n])=>[N(i,LANGS.length-1),N(n)])};
    const S={y,w,wd:L(a[20],7),n:N(a[2]),nm:String(a[3]).slice(0,12),h:a[4].map(v=>N(v)),c:N(a[5]),s:N(a[6]),lg:N(a[7]),p:N(a[8]),ps:N(a[9],100),ad:N(a[10],366),st:N(a[11],366),bi:N(a[12],D-1),bn:N(a[13]),f:N(a[14],D-1),l:N(a[15],D-1),t10:N(a[16],100),
      ph:a[17].slice(0,5).map(([i,n])=>[N(i,PHRASES.length-1),N(n)]),d:d.slice(0,D),tl:TOOLS.map((_,i)=>N(a[19][i]))};
    return S.n?S:null;
  }catch{return null}
}
const peak=S=>S.h.indexOf(Math.max(...S.h));
const share=(S,hs)=>hs.reduce((a,i)=>a+S.h[i],0)/S.n;
const phN=(S,i)=>(S.ph.find(x=>x[0]===i)||[0,0])[1];
// 각 성향을 "이 정도면 확실하다" 기준값으로 나눠 가장 튀는 것을 고른다.
const TYPES=[
 {k:'night',t:['새벽','배포단'],s:'해 뜨기 전에 push하는 사람',v:S=>share(S,[22,23,0,1,2,3,4])/.3},
 {k:'morning',t:['아침형','개발자'],s:'남들 커피 내릴 때 이미 diff 보는 사람',v:S=>share(S,[5,6,7,8,9])/.3},
 {k:'boss',t:['해줘','대마왕'],s:'말끝마다 해줘, 그런데 진짜 다 됨',v:S=>phN(S,0)/S.n/.3},
 {k:'no',t:['아니','그게 아니라'],s:'원하는 게 아주 정확한 사람',v:S=>(phN(S,2)+phN(S,3))/S.n/.14},
 {k:'short',t:['다섯 글자','지휘관'],s:'말은 짧게, 일은 많이',v:S=>S.s/S.n/.15},
 {k:'long',t:['프롬프트','소설가'],s:'지시가 아니라 기획서를 쓰는 사람',v:S=>S.c/S.n/130},
 {k:'many',t:['프로젝트','수집가'],s:'시작은 했다. 끝은 묻지 말자',v:S=>Math.min(S.p/18,2)},
 {k:'cram',t:['벼락치기','장인'],s:'안 할 땐 안 하고, 할 땐 무섭게 한다',v:S=>S.ad>10?S.t10/60:0},
 {k:'steady',t:['매일매일','개근왕'],s:'{}보다 출석률이 좋은 사람',v:S=>S.ad/160},
];
const usedTools=S=>TOOLS.map((t,i)=>({name:t[1],n:S.tl[i],i})).filter(t=>t.n).sort((a,b)=>b.n-a.n);
const aiName=S=>{const u=usedTools(S);return u.length===1?u[0].name:'AI'};
const typeOf=S=>TYPES.reduce((a,b)=>b.v(S)>a.v(S)?b:a);
function similarity(a,b){let x=0,p=0,q=0;for(let i=0;i<24;i++){x+=a.h[i]*b.h[i];p+=a.h[i]**2;q+=b.h[i]**2}return Math.round(x/Math.sqrt(p*q)*100)}
function demo(){
  const y=new Date().getFullYear(),rows=[];let s=7;const r=()=>(s=s*16807%2147483647)/2147483647;
  const say=['이거 왜 안돼','ㄱㄱ','아니 그거 말고','로그인 페이지 만들어줘 아니다 모달로 해줘','다시 해줘','에러 나는데 고쳐줘','테스트 추가해줘','그냥 처음부터 다시','좋아 커밋해줘','ㅋㅋㅋ 왜 이래','제발 돼라'];
  const end=Math.max(60,dayIdx(y,new Date().getMonth(),new Date().getDate()));
  for(let d=0;d<end;d++)if(r()<.45)for(let k=2+r()*r()*40|0;k--;)rows.push({display:say[r()*say.length|0],timestamp:new Date(y,0,1+d,[22,23,0,1,2,14,15,16,21,23,0,11][r()*12|0],r()*60|0).getTime(),project:'/demo/side-project-'+(r()*r()*9|0),tool:TOOLS[r()*r()*4|0][0]});
  for(let d=0;d<end;d+=3)rows.push({k:'w',tool:TOOLS[d%4][0],timestamp:new Date(y,0,1+d,12).getTime(),c:[r()*90|0,r()*40|0,r()*70|0,r()*9|0,r()*9|0],tk:[r()*9e6|0,r()*6e4|0],ln:[r()*900|0,r()*300|0],stop:r()*3|0,commit:r()*3|0,long:r()*2600|0,m:{'claude-sonnet-4-5':r()*9|0,'gpt-5.5':r()*6|0,'gemini-2.5-pro':r()*3|0},x:{ts:r()*500|0,py:r()*300|0,css:r()*90|0}});
  return rows;
}
if(typeof module!=='undefined')module.exports={merge,modelName,LANGS,TOOLS,usedTools,parseHistory,analyze,encode,decode,typeOf,similarity,demo,PHRASES,TYPES,peak};
