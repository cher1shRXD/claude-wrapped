'use strict';
const $=id=>document.getElementById(id),cv=$('cv'),g=cv.getContext('2d');
let rows=null,S=null,project='',friend=null,deck=[],at=0,raf=0,blob=null,job=0,owned=false;
const mobile=/iPhone|iPad|Android/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform));
if(!mobile)$('share').textContent='이 카드 저장하기';
let tt;const toast=s=>{$('toast').textContent=s;clearTimeout(tt);tt=setTimeout(()=>$('toast').textContent='',3500)};
const src=new URL('collect.js',location.href.split('#')[0].split('?')[0]).href;
const CMD={mac:`curl -fsSL ${src} | node -`,win:`curl.exe -fsSL ${src} | node -`,linux:`curl -fsSL ${src} | node -`};
// Node 없이 도구별로 원본 기록만 복사하는 명령. 프롬프트 통계만 나오고 토큰·모델 같은 건 빠진다.
const SQL=`select json_object('tool','cursor','timestamp',json_extract(value,'$.createdAt'),'display',json_extract(value,'$.text')) from cursorDiskKV where key like 'bubbleId:%' and json_valid(value) and json_extract(value,'$.type')=1`;
const COP=`select json_object('tool','copilot','timestamp',json_extract(value,'$.timestamp'),'display',json_extract(value,'$.message.text')) from json_each(readfile('{}'),'$.requests')`;
const unix=(clip,app)=>({
  claude:`cat ~/.claude/history.jsonl | ${clip}`,
  codex:`{ cat ~/.codex/history.jsonl; find ~/.codex/sessions -name '*.jsonl' -exec grep -hE '"type":"(session_meta|UserMessage)"' {} +; } 2>/dev/null | ${clip}`,
  cursor:`sqlite3 -readonly "${app}/Cursor/User/globalStorage/state.vscdb" "${SQL}" | ${clip}`,
  agy:`{ cat ~/.gemini/antigravity-cli/history.jsonl; find ~/.gemini/antigravity ~/.gemini/antigravity-ide -name transcript.jsonl -exec grep -h '"USER_INPUT"' {} +; } 2>/dev/null | ${clip}`,
  gemini:`find ~/.gemini/tmp -name logs.json -exec cat {} + | ${clip}`,
  copilot:`find "${app}/Code/User" -path '*hatSessions/*.json' -exec sqlite3 :memory: "${COP}" \\; 2>/dev/null | ${clip}`});
const ONLY={mac:unix('pbcopy','$HOME/Library/Application Support'),linux:unix('xclip -sel clip','$HOME/.config'),win:{
  claude:'Get-Content "$HOME\\.claude\\history.jsonl" -Encoding utf8 | Set-Clipboard',
  codex:`& { Get-Content "$HOME\\.codex\\history.jsonl" -Encoding utf8; Get-ChildItem "$HOME\\.codex\\sessions" -Recurse -Filter *.jsonl | Select-String '"type":"(session_meta|UserMessage)"' | ForEach-Object Line } | Set-Clipboard`,
  agy:`& { Get-Content "$HOME\\.gemini\\antigravity-cli\\history.jsonl" -Encoding utf8; Get-ChildItem "$HOME\\.gemini\\antigravity*" -Recurse -Filter transcript.jsonl | Where-Object FullName -notmatch 'antigravity-(cli|backup)' | Select-String '"USER_INPUT"' | ForEach-Object Line } | Set-Clipboard`,
  gemini:'Get-ChildItem "$HOME\\.gemini\\tmp" -Recurse -Filter logs.json | ForEach-Object { Get-Content $_.FullName -Encoding utf8 } | Set-Clipboard'}};
const WHY={codex:'압축된 예전 대화는 빠져요.',agy:'IDE의 예전 대화는 읽을 수 없는 형식이라 빠져요.',copilot:'최신 VS Code의 .jsonl 대화는 빠져요.'};
let sys='mac',one='claude';
function only(k){one=k;const c=ONLY[sys][k];$('only').textContent=c||'Windows에는 기본으로 없는 프로그램이 필요해서, 이 도구는 위의 Node.js 명령어로만 모을 수 있어요.';$('copy1').hidden=!c;$('copy1').textContent='복사';
  $('why').textContent=(c&&WHY[k]?WHY[k]+' ':'')+'하나 붙여넣은 다음 다른 도구 것도 붙여넣으면 합쳐져요. 토큰, 모델, 코드 카드는 Node.js 명령어로만 나와요.';
  [...$('tools').children].forEach((b,i)=>b.setAttribute('aria-pressed',TOOLS[i][0]===k))}
$('tools').replaceChildren(...TOOLS.map(t=>{const b=document.createElement('button');b.textContent=t[1];b.onclick=()=>only(t[0]);return b}));
function os(k){sys=k;$('cmd').textContent=CMD[k];only(one);$('key').textContent=k==='mac'?'⌘V':'Ctrl+V';document.querySelectorAll('[data-os]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.os===k))}
os(/Win/.test(navigator.platform)?'win':/Linux/.test(navigator.platform)&&!mobile?'linux':'mac');
document.querySelectorAll('[data-os]').forEach(b=>b.onclick=()=>os(b.dataset.os));
async function copy(s){try{await navigator.clipboard.writeText(s);return true}catch{return false}}
$('copy1').onclick=async()=>{$('copy1').textContent=await copy($('only').textContent)?'복사됨':'직접 복사'};
$('copy').onclick=async()=>{$('copy').textContent=await copy($('cmd').textContent)?'복사됨':'직접 복사해 주세요'};

function load(text){
  const fresh=parseHistory(text),before=owned&&rows?rows:[],nm=owned&&S?S.nm:'',next=merge(before,fresh),r=fresh.length?analyze(next,before.length?S.y:undefined):null;
  if(!r){if(before.length)return toast('AI 기록이 아닌 것 같아요.');$('err').textContent='AI 기록을 못 찾았어요. 위 명령어를 먼저 실행했는지 확인해 주세요.';return}
  rows=next;$('err').textContent='';S=r.stats;S.nm=nm;project=r.project;owned=true;years(r.years);open();
  if(before.length){const p=a=>a.filter(x=>x.k!=='w').length;toast(`${nf(p(next)-p(before))}번을 더했어요.`)}
}
function years(ys){
  $('years').hidden=ys.length<2;
  $('years').replaceChildren(...ys.map(y=>{const b=document.createElement('button');b.textContent=y+'년';b.setAttribute('aria-pressed',y===S.y);
    b.onclick=()=>{const r=analyze(rows,y),nm=S.nm;S=r.stats;S.nm=nm;project=r.project;years(ys);open()};return b}));
}
// 결과 화면에서 붙여넣으면 기존 기록에 합친다.
const canAdd=()=>!$('home').hidden||(owned&&rows);
addEventListener('paste',e=>{if(!canAdd()||e.target.tagName==='INPUT')return;const f=e.clipboardData.files[0],t=e.clipboardData.getData('text');if(f)f.text().then(load);else if(t)load(t)});
$('file').onchange=e=>{const f=e.target.files[0];if(f)f.text().then(load);e.target.value=''};
addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('drag')});
addEventListener('dragleave',()=>document.body.classList.remove('drag'));
addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('drag');const f=e.dataTransfer.files[0];if(f&&canAdd())f.text().then(load)});
$('demo').onclick=$('mdemo').onclick=()=>{const r=analyze(demo());S=r.stats;rows=null;project=r.project;owned=false;open(true)};

// #w= 친구에게 보내는 링크, #me= 내 폰으로 넘기는 QR
const link=(k='w')=>location.href.split('#')[0]+`#${k}=`+encode(S);
function qr(){
  try{const q=qrcode(0,'L');q.addData(link(owned?'me':'w'));q.make();const n=q.getModuleCount(),c=$('qr'),x=c.getContext('2d'),z=4;c.width=c.height=(n+8)*z;x.fillStyle='#fff';x.fillRect(0,0,c.width,c.width);x.fillStyle='#000';
    for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))x.fillRect((j+4)*z,(i+4)*z,z,z);$('qrbox').hidden=false}catch{$('qrbox').hidden=true}
}
// 캔버스는 웹폰트를 자동으로 불러오지 않으므로 쓰일 글자를 미리 요청한다.
async function fonts(){
  const seen=new Set('0123456789,%~');const fake={measureText:s=>{for(const c of s)seen.add(c);return{width:0}}};
  const px=new Proxy(fake,{get:(t,k)=>t[k]||(()=>{}),set:()=>true});
  deck.forEach(c=>{c.draw(px,0);c.draw(px,1)});
  const s=[...seen].join('');
  await Promise.race([Promise.all(["400 40px 'Black Han Sans'","700 40px 'IBM Plex Sans KR'"].map(f=>document.fonts.load(f,s))).catch(()=>{}),new Promise(r=>setTimeout(r,6000))]);
}
async function build(){deck=cards(S,{project:owned&&$('reveal').checked?project:'',friend:owned?friend:null});at=Math.min(at,deck.length-1);
  $('bars').replaceChildren(...deck.map(()=>document.createElement('i')));await fonts()}
async function open(sample=false){
  at=0;$('home').hidden=true;$('show').hidden=false;document.body.classList.add('on');scrollTo(0,0);
  $('sample').hidden=!sample;$('own').hidden=!owned;$('mine').hidden=owned;$('nick').value=S.nm;$('revealbox').hidden=!project;sheet(false);
  await build();qr();go(0);guide(true);
}
function paint(x,c,t){x.fillStyle=c.bg;x.fillRect(0,0,1080,1920);x.save();c.draw(x,t);x.restore()}
const render=c=>new Promise(r=>{const k=document.createElement('canvas');k.width=1080;k.height=1920;paint(k.getContext('2d'),c,1);k.toBlob(r,'image/png')});
// 첫 카드에 5초 머물면 넘기는 법을 알려 준다. 한 번이라도 넘겼으면 다시 안 나온다.
let guideT,guided=false;
function guide(on){clearTimeout(guideT);$('guide').hidden=true;if(on&&!guided)guideT=setTimeout(()=>{if(at===0&&!guided&&!$('show').hidden)$('guide').hidden=false},5000)}
function go(i,anim=true){
  if(i<0||i>=deck.length)return;if(i>0){guided=true;guide(false)}at=i;cancelAnimationFrame(raf);const c=deck[i],id=++job;
  cv.setAttribute('aria-label',c.alt);
  const st=document.documentElement.style;st.setProperty('--bg',c.bg);st.setProperty('--fg',c.bg===C.ink?C.paper:C.ink);document.querySelector('meta[name=theme-color]').content=c.bg;[...$('bars').children].forEach((b,k)=>b.classList.toggle('on',k<=i));
  // 공유창은 클릭 직후에만 열리므로 이미지를 미리 만들어 둔다.
  blob=null;render(c).then(b=>{if(id===job)blob=b});
  if(!anim||matchMedia('(prefers-reduced-motion:reduce)').matches)return paint(g,c,1);
  let t0=null;const step=n=>{t0??=n;const t=Math.min(1,(n-t0)/1100);paint(g,c,t);if(t<1)raf=requestAnimationFrame(step)};raf=requestAnimationFrame(step);
}
function sheet(on){$('more').classList.toggle('open',on);$('scrim').hidden=!on;$('open').setAttribute('aria-expanded',on)}
$('open').onclick=()=>sheet(true);$('scrim').onclick=()=>sheet(false);
{const st=document.querySelector('.stage');let x0=null,dx=0,swiped=false;
  st.addEventListener('touchstart',e=>{x0=e.touches.length===1?e.touches[0].clientX:null;dx=0;swiped=false;st.classList.add('drag')},{passive:true});
  st.addEventListener('touchmove',e=>{if(x0===null)return;dx=e.touches[0].clientX-x0;if(Math.abs(dx)>10)swiped=true;cv.style.transform=`translateX(${dx*.4}px)`},{passive:true});
  const end=()=>{st.classList.remove('drag');cv.style.transform='';if(x0!==null&&Math.abs(dx)>45)go(at+(dx<0?1:-1));x0=null};
  st.addEventListener('touchend',end);st.addEventListener('touchcancel',()=>{dx=0;end()});
  st.addEventListener('click',e=>{if(swiped){e.stopPropagation();swiped=false}},true)}
$('prev').onclick=()=>go(at-1);$('next').onclick=()=>go(at+1);
addEventListener('keydown',e=>{if($('show').hidden||e.target.tagName==='INPUT')return;if(e.key==='ArrowRight')go(at+1);if(e.key==='ArrowLeft')go(at-1)});

const name=i=>`ttalkkak-${S.y}-${i+1}.png`;
function save(b,n){const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3e4)}
function hold(b){const im=$('holdimg');if(im.src)URL.revokeObjectURL(im.src);im.src=URL.createObjectURL(b);$('hold').showModal()}
$('close').onclick=()=>$('hold').close();
$('share').onclick=async()=>{
  const b=blob||await render(deck[at]),f=new File([b],name(at),{type:'image/png'});
  if(mobile){
    if(navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')return}}
    return hold(b); // 인스타·카톡 인앱 브라우저
  }
  save(b,name(at));toast('저장했어요. 폰에서 올리려면 QR을 찍으세요.');
};
$('all').onclick=async()=>{
  const fs=[];for(let i=0;i<deck.length;i++)fs.push(new File([await render(deck[i])],name(i),{type:'image/png'}));
  if(mobile&&navigator.canShare?.({files:fs})){try{await navigator.share({files:fs});return}catch(e){if(e.name==='AbortError')return;toast('한 장씩 공유해 주세요.');return}}
  if(mobile){toast('이 브라우저에서는 한 장씩 저장해 주세요.');return}
  for(const[i,f]of fs.entries()){save(f,name(i));await new Promise(r=>setTimeout(r,250))}
  toast(`${fs.length}장 저장했어요.`);
};
$('link').onclick=async()=>{const ok=await copy(link());sheet(false);toast(ok?'링크 복사 완료. 친구가 만들면 대결 카드가 생겨요.':'복사가 막혀 있어요. 다른 브라우저에서 열어 주세요.')};
let timer;$('nick').oninput=e=>{S.nm=e.target.value.trim().slice(0,12);clearTimeout(timer);timer=setTimeout(async()=>{await build();qr();go(at,false)},250)};
$('reveal').onchange=async()=>{await build();const i=deck.findIndex(c=>c.alt.startsWith('프로젝트'));go(i<0?at:i,false)};
$('send').onclick=async()=>{
  const url=location.href.split('#')[0]+(friend?'#w='+encode(friend):'');
  if(navigator.share){try{await navigator.share({title:'딸깍결산',url});return}catch(e){if(e.name==='AbortError')return}}
  $('send').textContent=await copy(url)?'복사됨. 나에게 보내세요':'주소창의 링크를 복사해 주세요';
};
$('mine').onclick=()=>{if(friend)document.querySelectorAll('.invite').forEach(p=>{p.textContent=`${friend.nm||'친구'} 님이 기다리는 중. 만들면 대결 카드가 나와요.`;p.hidden=false});document.querySelector('meta[name=theme-color]').content=C.tomato;
  guide(false);$('show').hidden=true;$('home').hidden=false;document.body.classList.remove('on');scrollTo(0,0)};

function fromHash(){const m=location.hash.match(/^#(w|me)=([\w-]+)$/);if(!m)return;const d=decode(m[2]);if(!d){$('err').textContent='링크가 깨졌어요. 다시 받아 주세요.';return}S=d;owned=m[1]==='me';friend=owned?null:d;rows=null;project='';$('years').hidden=true;open()}
addEventListener('hashchange',fromHash);fromHash();
