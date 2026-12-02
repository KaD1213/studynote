'use strict';
const examples=[
['D = 0 のとき','重解'],['「p ⇒ q」の対偶','「qでない ⇒ pでない」'],['A ∪ B の補集合','Ā ∩ B̄'],['n(A ∪ B)','n(A) + n(B) − n(A ∩ B)'],['D < 0 のとき','実数解をもたない'],['cos30°','√3 / 2'],['p ⇒ q が真のとき、pはqの何条件？','十分条件'],['cos(180° − θ)','−cosθ'],['事象Aの余事象の確率','1 − P(A)'],['外心','3辺の垂直二等分線の交点'],['A ∩ B の補集合','Ā ∪ B̄'],['p ⇒ q が真のとき、qはpの何条件？','必要条件'],['(a − b)³','a³ − 3a²b + 3ab² − b³'],['n個からr個を選ぶ組合せ','n! / {r!(n − r)!}'],['tanθ（直角三角形）','高さ / 底辺'],['tanθをsinとcosで表す','sinθ / cosθ'],['Bが起こったときのAの条件付き確率','P(A ∩ B) / P(B)'],['sin30°','1 / 2'],['重心が中線を分ける比（頂点側：辺側）','2 : 1'],['a³ + b³ の因数分解','(a + b)(a² − ab + b²)'],['正弦定理（外接円の半径R）','a/sinA = b/sinB = c/sinC = 2R'],['x² + (a + b)x + ab','(x + a)(x + b)'],['(a + b + c)²','a² + b² + c² + 2ab + 2bc + 2ca'],['余弦定理：cosA','(b² + c² − a²) / 2bc'],['y = f(x) をx方向にp、y方向にqだけ平行移動','y − q = f(x − p)'],['異なるn個を円形に並べる円順列','(n − 1)!'],['y = a(x − p)² + q の頂点','(p, q)'],['三角形の面積（2辺b, cとその間の角A）','½ bc sinA'],['y = f(x) をx軸に関して対称移動','y = −f(x)'],['sin²θ + cos²θ','1'],['sinθ（直角三角形）','高さ / 斜辺'],['標準偏差','√分散'],['√(a²)','|a|'],['相関係数','共分散 / (xの標準偏差 × yの標準偏差)'],['a³ − b³ の因数分解','(a − b)(a² + ab + b²)'],['sin(90° − θ)','cosθ'],['ベクトルAB（位置ベクトルa, b）','b − a'],['分散','偏差の2乗の平均値']
];
const LEGACY='aka-sheet-math-v1', KEY='aka-sheet-math-notes-v1', DEFAULT='math';
const APPEARANCE_KEY='aka-sheet-math-appearance';
const SHEET_COLOR_KEY='aka-sheet-math-sheet-color';
const states={none:{sign:'○',label:'未判定'},known:{sign:'✓',label:'覚えた'},review:{sign:'!',label:'要復習'}};
const by=id=>document.getElementById(id);
const rows=by('rows'), sheet=by('sheet'), stage=by('stage'), scroller=by('scroll'), editor=by('editor'), form=by('form');
const sheetBoard=by('sheetBoard'), sheetHandle=by('sheetHandle');
const noteDialog=by('notesDialog'), noteEditor=by('noteEditor'), transferDialog=by('transferDialog'), deleteDialog=by('deleteDialog');
const selectedCards=new Set();
let mode='study', editing=null, noteEditing=null, transfer=null, pendingDelete=null;
let canStore=true, active=null, drag=null, toastTimer, scrollTimer, motion=null, animatedTop=null;
const initialCards=()=>examples.map(([q,a],i)=>({id:'m'+i,q,a,status:'none'}));
const freshNote=(id,name,cards=[])=>({id,name,cards,sheet:cards.length ? .58 : 0,sheetRow:cards.length?null:0,visible:true,scroll:0});
const validCards=cards=>Array.isArray(cards)&&cards.every(c=>c&&typeof c.q==='string'&&typeof c.a==='string'&&typeof c.id==='string');
const systemAppearance=matchMedia('(prefers-color-scheme: dark)');
const settingsDialog=by('settingsDialog');
const appearanceOptions=by('appearanceOptions');
const colorOptions=by('sheetColorOptions');
const sheetColors=[...colorOptions.querySelectorAll('input')];
let appearance=document.documentElement.dataset.appearance??'system';
let sheetColor='red';
try{
  const savedColor=localStorage.getItem(SHEET_COLOR_KEY);
  if(sheetColors.some(option=>option.value===savedColor))sheetColor=savedColor;
}catch(e){}
document.documentElement.dataset.sheetColor=sheetColor;

function applyAppearance(){
  const dark=appearance==='dark'||(appearance==='system'&&systemAppearance.matches);
  const root=document.documentElement;
  root.dataset.appearance=appearance;
  root.dataset.theme=dark?'dark':'light';
  by('themeColor').content=dark?'#101014':'#f2f2f7';
}
systemAppearance.addEventListener?.('change',applyAppearance);
by('openSettings').addEventListener('click',()=>{
  for(const option of appearanceOptions.querySelectorAll('input'))option.checked=option.value===appearance;
  for(const option of sheetColors)option.checked=option.value===sheetColor;
  settingsDialog.showModal();
});
by('closeSettings').addEventListener('click',()=>settingsDialog.close());
appearanceOptions.addEventListener('change',e=>{
  appearance=e.target.value;
  applyAppearance();
  try{localStorage.setItem(APPEARANCE_KEY,appearance);}
  catch(e){by('warning').hidden=false;}
});
colorOptions.addEventListener('change',e=>{
  sheetColor=e.target.value;
  document.documentElement.dataset.sheetColor=sheetColor;
  try{localStorage.setItem(SHEET_COLOR_KEY,sheetColor);}
  catch(error){by('warning').hidden=false;}
});
function cleanNote(note){
  return {id:note.id,name:note.name,cards:note.cards.map(c=>({...c,status:Object.hasOwn(states,c.status)?c.status:'none'})),
    sheet:Number.isFinite(note.sheet)?clamp(note.sheet,0,.96):0,
    sheetRow:Number.isInteger(note.sheetRow)?clamp(note.sheetRow,0,note.cards.length):null,
    visible:note.visible!==false,scroll:Number.isFinite(note.scroll)?Math.max(0,note.scroll):0};
}
function load(){
  const fallback=()=>({active:DEFAULT,notes:[freshNote(DEFAULT,'数学',initialCards())]});
  try {
    const raw=localStorage.getItem(KEY);
    if(raw){
      const saved=JSON.parse(raw);
      if(Array.isArray(saved.notes)&&saved.notes.length&&saved.notes.every(n=>n&&typeof n.id==='string'&&typeof n.name==='string'&&validCards(n.cards))){
        return {active:saved.notes.some(n=>n.id===saved.active)?saved.active:saved.notes[0].id,notes:saved.notes.map(cleanNote)};
      }
    }
    const old=localStorage.getItem(LEGACY);
    if(old){
      const prior=JSON.parse(old);
      if(prior&&validCards(prior.cards))return {active:DEFAULT,notes:[cleanNote({...prior,id:DEFAULT,name:'数学'})]};
    }
  } catch(e){if(!(e instanceof SyntaxError))canStore=false;}
  return fallback();
}
function save(){
  try{localStorage.setItem(KEY,JSON.stringify(collection));}
  catch(e){canStore=false;}
  if(!canStore)by('warning').hidden=false;
}
function clamp(n,lo,hi){return Math.min(hi,Math.max(lo,n));}
const collection=load();
let data=collection.notes.find(n=>n.id===collection.active);
if(!canStore)by('warning').hidden=false;
function elem(tag,cls,txt){const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;}
function svgIcon(name){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'), use=document.createElementNS(ns,'use');
  svg.setAttribute('class','icon');
  svg.setAttribute('aria-hidden','true');
  use.setAttribute('href','#icon-'+name);
  svg.append(use);
  return svg;
}
function newId(){return globalThis.crypto?.randomUUID?.()??(Date.now()+'-'+Math.random());}
function refreshStats(){
  const known=data.cards.filter(x=>x.status==='known').length,review=data.cards.filter(x=>x.status==='review').length,total=data.cards.length;
  const pct=total?Math.round(100*known/total):0;
  by('progress').style.width=pct+'%';by('progress').parentElement.setAttribute('aria-valuenow',pct);
  by('counts').replaceChildren(...[['known',known],['review',review],['none',total-known-review]].map(([type,n])=>{
    const el=elem('span','count');const icon=elem('span','status-icon '+type,states[type].sign);icon.setAttribute('aria-hidden','true');el.append(icon,document.createTextNode(states[type].label+' '+n));return el;
  }));
}
function makeRow(card){
  if(mode==='select'){
    const row=elem('button','row selectable');
    row.type='button';row.dataset.id=card.id;
    row.setAttribute('role','checkbox');
    row.setAttribute('aria-label',card.q+'。答え：'+card.a);
    row.setAttribute('aria-checked',String(selectedCards.has(card.id)));
    const answer=elem('span','answer'), check=elem('span','check-circle');
    check.append(svgIcon('check'));
    answer.append(check,elem('span','answer-text',card.a));
    const prompt=elem('span','prompt');
    prompt.append(elem('span','prompt-text',card.q));
    row.append(answer,prompt);
    row.addEventListener('click',()=>{
      if(selectedCards.has(card.id))selectedCards.delete(card.id);
      else selectedCards.add(card.id);
      row.setAttribute('aria-checked',String(selectedCards.has(card.id)));
      refreshSelection();
    });
    return row;
  }
  const row=elem('article','row'+(active===card.id?' selected':''));row.dataset.id=card.id;
  const left=elem('div','answer'),right=elem('div','prompt'), text=elem('span','answer-text'),badge=elem('button','mark '+card.status);
  badge.type='button';badge.setAttribute('aria-label','学習状態：'+states[card.status].label+'。変更する');badge.title='押すたびに ✓ → ! → 未判定';
  const icon=elem('b','',states[card.status].sign);icon.setAttribute('aria-hidden','true');badge.append(icon);text.append(elem('span','',card.a));
  right.append(elem('span','prompt-text',card.q));
  left.append(badge,text);
  if(mode==='edit'){
    const edit=elem('button','icon-button edit-row');
    edit.type='button';edit.setAttribute('aria-label','カードを編集：'+card.q);
    edit.append(svgIcon('edit'));edit.addEventListener('click',()=>openEditor(card));right.append(edit);
  }
  row.append(left,right);
  badge.addEventListener('click',()=>{
    card.status=card.status==='none'?'known':card.status==='known'?'review':'none';
    selectRow(row,card);badge.className='mark '+card.status;icon.textContent=states[card.status].sign;badge.setAttribute('aria-label','学習状態：'+states[card.status].label+'。変更する');save();refreshStats();
  });
  const pick=()=>{selectRow(row,card);if(mode==='edit')openEditor(card);};
  text.addEventListener('click',pick);
  right.querySelector('.prompt-text').addEventListener('click',pick);
  return row;
}
function selectRow(row,card){rows.querySelector('.selected')?.classList.remove('selected');active=card.id;row.classList.add('selected');}
function refreshSelection(){
  const n=selectedCards.size;
  by('selectedCount').textContent=n+'件を選択';
  by('selectAll').textContent=n===data.cards.length?'すべて解除':'すべて選択';
  for(const id of ['batchMove','batchCopy','batchDelete'])by(id).disabled=n===0;
}
function render(restoreScroll=false){
  clearTimeout(scrollTimer);
  stopMotion();
  const selecting=mode==='select';
  by('shell').dataset.mode=mode;
  by('normalActions').hidden=selecting;
  by('openNotes').hidden=selecting;
  by('selectionNav').hidden=!selecting;
  by('selectionBar').hidden=!selecting;
  by('counts').hidden=selecting;
  by('editMode').setAttribute('aria-pressed',String(mode==='edit'));
  by('editMode').textContent=mode==='edit'?'編集完了':'編集';
  by('selectMode').disabled=data.cards.length===0;
  if(data.cards.length===0)rows.replaceChildren(elem('p','empty','右上の ＋ からカードを追加できます。'));
  else rows.replaceChildren(...data.cards.map(makeRow));
  if(restoreScroll)scroller.scrollTop=data.scroll;
  by('activeNote').textContent=data.name;
  by('openNotes').setAttribute('aria-label','ノートを切り替える：'+data.name);
  refreshStats();
  if(selecting)refreshSelection();
  data.scroll=scroller.scrollTop;
  paintSheet();
}
const MIN_GRAB=46,TAP_SLOP=9;
const MAGNET_RANGE=22, MAGNET_HOLD=7;
function stageHeight(){return stage.getBoundingClientRect().height;}
function boundaries(){
  const origin=sheetBoard.getBoundingClientRect().top;
  const list=Array.from(rows.querySelectorAll('.row'), row=>row.getBoundingClientRect());
  return list.length?[list[0].top-origin,...list.map(rect=>rect.bottom-origin)]:[];
}
function nearestBoundary(ys,top){
  let best=0,distance=Infinity;
  for(let i=0;i<ys.length;i++){
    const diff=Math.abs(top-ys[i]);
    if(diff<distance){best=i;distance=diff;}
  }
  return best;
}
function magneticTop(ys,top){
  const target=ys[nearestBoundary(ys,top)];
  const delta=top-target, distance=Math.abs(delta);
  if(distance>=MAGNET_RANGE)return top;
  if(distance<=MAGNET_HOLD)return target;
  // Ease back to the pointer as it leaves the boundary's capture range.
  const t=(distance-MAGNET_HOLD)/(MAGNET_RANGE-MAGNET_HOLD);
  return target+delta*t*t*(3-2*t);
}
function paintSheet(){
  const isStudy=mode==='study'&&data.cards.length>0;
  const show=data.visible&&isStudy;
  sheet.hidden=!show;
  if(isStudy){
    const ys=boundaries();
    // Convert the old viewport-relative position once, at the saved scroll offset.
    data.sheetRow=clamp(data.sheetRow??nearestBoundary(ys,data.sheet*stageHeight()+scroller.scrollTop),0,data.cards.length);
    showTop(ys[data.sheetRow]);
    updateSheetLabel();
  }
  by('toggle').setAttribute('aria-checked',String(show));
  by('toggle').disabled=mode!=='study'||data.cards.length===0;
}
function updateSheetLabel(){
  sheet.setAttribute('aria-valuenow',Math.round(data.sheetRow*100/data.cards.length));
  sheet.setAttribute('aria-valuetext',data.sheetRow+' / '+data.cards.length+' 行');
  by('sheetHint').textContent=data.sheetRow===data.cards.length?'最後の行です':'タップで1行めくる';
}
function showTop(top){sheet.style.top=Math.max(0,top)+'px';}
function stopMotion(){
  if(motion)cancelAnimationFrame(motion.raf);
  motion=null;animatedTop=null;sheet.removeAttribute('data-moving');
}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
// A critically damped spring: quick pickup, soft landing, no overshoot into the next row.
function spring(t){
  const w=7.6, end=1-(1+w)*Math.exp(-w), x=w*t;
  return (1-(1+x)*Math.exp(-x))/end;
}
function animateTo(top,finalScroll,fromTop){
  stopMotion();
  const initialScroll=scroller.scrollTop;
  if(reducedMotion.matches||(Math.abs(fromTop-top)<.5&&Math.abs(initialScroll-finalScroll)<.5)){
    scroller.scrollTop=finalScroll;showTop(top);return;
  }
  const started=performance.now(),duration=clamp(205+Math.abs(fromTop-top)*.24,205,300);
  const ticket={raf:0};motion=ticket;sheet.setAttribute('data-moving','true');animatedTop=fromTop;showTop(fromTop);
  function frame(now){
    if(motion!==ticket)return;
    const t=clamp((now-started)/duration,0,1), eased=spring(t);
    animatedTop=fromTop+(top-fromTop)*eased;
    if(Math.abs(initialScroll-finalScroll)>.5)scroller.scrollTop=initialScroll+(finalScroll-initialScroll)*eased;
    showTop(animatedTop);
    if(t<1)ticket.raf=requestAnimationFrame(frame);
    else{stopMotion();data.scroll=scroller.scrollTop;paintSheet();save();}
  }
  ticket.raf=requestAnimationFrame(frame);
}
function setSheetAt(index,top,from,finalScroll=scroller.scrollTop){
  data.sheetRow=index;
  data.scroll=finalScroll;
  updateSheetLabel();
  animateTo(top,finalScroll,from);
  save();
}
function turnSheet(step){
  if(sheet.hidden||drag)return;
  const h=stageHeight(),ys=boundaries(),scroll=scroller.scrollTop;
  const from=animatedTop??ys[data.sheetRow];
  const next=clamp(data.sheetRow+step,0,ys.length-1);
  const comfortable=Math.min(h*.73,Math.max(0,h-MIN_GRAB));
  const viewTop=ys[next]-scroll;
  const shift=viewTop>comfortable?viewTop-comfortable:Math.min(viewTop,0);
  const targetScroll=Math.round(clamp(scroll+shift,0,Math.max(0,scroller.scrollHeight-scroller.clientHeight)));
  setSheetAt(next,ys[next],from,targetScroll);
}
function message(text,label,action){
  const toast=by('toast'), button=by('toastAction');
  clearTimeout(toastTimer);
  toast.hidden=false;
  by('message').textContent=text;
  button.hidden=!action;
  button.textContent=label??'';
  const dismiss=()=>{
    clearTimeout(toastTimer);
    toast.hidden=true;
    button.onclick=null;
  };
  button.onclick=action?()=>{dismiss();action();}:null;
  toastTimer=setTimeout(dismiss,label==='取り消す'?12000:action?6500:2600);
}
sheet.addEventListener('pointerdown',e=>{
  if(drag||!e.isPrimary||e.button!==0)return;
  const ys=boundaries(), top=animatedTop??ys[data.sheetRow];
  const movable=e.pointerType==='mouse'||sheetHandle.contains(e.target);
  stopMotion();animatedTop=top;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,top,ys,scroll:scroller.scrollTop,movable,moved:false};
  sheet.setPointerCapture(e.pointerId);
  if(movable)e.preventDefault();
});
sheet.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(dx,dy)>TAP_SLOP)drag.moved=true;
  if(!drag.moved||!drag.movable)return;
  const top=clamp(drag.top+dy+scroller.scrollTop-drag.scroll,0,drag.ys.at(-1));
  animatedTop=magneticTop(drag.ys,top);
  sheet.toggleAttribute('data-snapped',drag.ys.includes(animatedTop));
  showTop(animatedTop);
});
function release(e,allowTap){
  if(!drag||drag.id!==e.pointerId)return;
  const start=drag,from=animatedTop;drag=null;
  sheet.removeAttribute('data-snapped');
  const dx=e.clientX-start.x,dy=e.clientY-start.y;
  if(allowTap&&!start.moved&&Math.hypot(dx,dy)<=TAP_SLOP){turnSheet(1);return;}
  if(start.movable){
    const top=allowTap?start.top+dy+scroller.scrollTop-start.scroll:from;
    const index=nearestBoundary(start.ys,top);
    setSheetAt(index,start.ys[index],from);
  }else{
    stopMotion();paintSheet();
  }
}
sheet.addEventListener('pointerup',e=>release(e,true));
sheet.addEventListener('pointercancel',e=>release(e,false));
sheet.addEventListener('lostpointercapture',e=>release(e,false));
sheet.addEventListener('keydown',e=>{
  const steps={ArrowDown:1,ArrowUp:-1,PageDown:5,PageUp:-5,Enter:1,' ':1};
  if(!Object.hasOwn(steps,e.key))return;e.preventDefault();turnSheet(steps[e.key]);
});
function interruptSheetMotion(){
  if(!motion)return;
  stopMotion();
  paintSheet();
  data.scroll=scroller.scrollTop;
  save();
}
scroller.addEventListener('pointerdown',interruptSheetMotion,{passive:true});
scroller.addEventListener('wheel',interruptSheetMotion,{passive:true});
scroller.addEventListener('scroll',()=>{
  if(motion)return;
  clearTimeout(scrollTimer);
  scrollTimer=setTimeout(()=>{
    if(motion)return;
    data.scroll=scroller.scrollTop;
    save();
  },110);
},{passive:true});
if(typeof ResizeObserver==='function'){
  const observer=new ResizeObserver(()=>{if(!motion&&!drag&&!sheet.hidden)paintSheet();});
  observer.observe(stage);
  observer.observe(rows);
}
by('toggle').addEventListener('click',()=>{
  stopMotion();data.visible=!data.visible;paintSheet();save();
});
by('editMode').addEventListener('click',()=>{
  mode=mode==='edit'?'study':'edit';
  render();
});
by('selectMode').addEventListener('click',()=>{
  mode='select';
  render();
  by('selectAll').focus();
});
function finishSelecting(){
  selectedCards.clear();
  mode='study';
  render();
  by(data.cards.length?'selectMode':'add').focus();
}
by('doneSelecting').addEventListener('click',finishSelecting);
by('selectAll').addEventListener('click',()=>{
  const check=selectedCards.size!==data.cards.length;
  selectedCards.clear();
  if(check)for(const card of data.cards)selectedCards.add(card.id);
  for(const row of rows.children)row.setAttribute('aria-checked',String(check));
  refreshSelection();
});
function openEditor(card){
  editing=card?.id??null;by('editorTitle').textContent=card?'カードを編集':'カードを追加';
  by('editorError').hidden=true;
  by('question').value=card?.q??'';by('answer').value=card?.a??'';by('remove').hidden=!card;editor.showModal();
  by('question').focus();
}
by('add').addEventListener('click',()=>openEditor(null));
by('cancel').addEventListener('click',()=>editor.close());
by('remove').addEventListener('click',()=>openDelete(new Set([editing])));
form.addEventListener('submit',e=>{
  e.preventDefault();
  if(!editor.open)return;
  const q=by('question').value.trim(),a=by('answer').value.trim();
  if(!q||!a){
    by('editorError').textContent='問題と答えを入力してください。';
    by('editorError').hidden=false;
    by(q?'answer':'question').focus();
    return;
  }
  const card=data.cards.find(c=>c.id===editing);
  if(card){card.q=q;card.a=a;active=card.id;}
  else{active=newId();data.cards.unshift({id:active,q,a,status:'none'});scroller.scrollTop=0;}
  editor.close();render();save();
  message(card?'保存しました':'追加しました');
});
form.addEventListener('input',()=>{by('editorError').hidden=true;});

function openDelete(ids){
  if(!ids.size)return;
  pendingDelete={note:data,ids:new Set(ids)};
  by('deleteTitle').textContent=ids.size+'件のカードを削除しますか？';
  by('deleteDetail').textContent='「'+data.name+'」から削除します。';
  deleteDialog.showModal();
}
by('batchDelete').addEventListener('click',()=>openDelete(selectedCards));
by('cancelDelete').addEventListener('click',()=>deleteDialog.close());
deleteDialog.addEventListener('close',()=>{if(!deleteDialog.open)pendingDelete=null;});
by('confirmDelete').addEventListener('click',()=>{
  if(!deleteDialog.open||!pendingDelete)return;
  const {note,ids}=pendingDelete;
  const before=note.cards;
  deleteDialog.close();
  if(editor.open)editor.close();
  note.cards=before.filter(card=>!ids.has(card.id));
  if(ids.has(active))active=null;
  if(mode==='select')finishSelecting();else render();
  save();
  message((before.length-note.cards.length)+'件を削除しました','取り消す',()=>{
    // Restore relative to the cards that followed each deleted card.
    let next=note.cards.length;
    for(let i=before.length-1;i>=0;i--){
      const card=before[i];
      if(ids.has(card.id))note.cards.splice(next,0,card);
      else{
        const index=note.cards.indexOf(card);
        if(index!==-1)next=index;
      }
    }
    if(data===note)render();
    save();
    message('削除を取り消しました');
  });
});

const transferLabels={move:'移動',copy:'コピー'};
function noteButton(note){
  const pick=elem('button','note-pick');
  pick.type='button';
  pick.append(svgIcon('note'),elem('strong','',note.name),elem('small','',note.cards.length+'件'));
  return pick;
}
function renderDestinations(){
  const destinations=collection.notes.filter(note=>note!==transfer.source);
  by('transferDetail').textContent=destinations.length
    ? transfer.ids.size+'件のカードの行き先を選択'
    : '行き先になるノートを作成してください。';
  by('destinations').replaceChildren(...destinations.map(note=>{
    const row=elem('div','note-row');
    const pick=noteButton(note);
    const chosen=note===transfer.destination;
    pick.setAttribute('aria-pressed',String(chosen));
    if(chosen)pick.append(svgIcon('check'));
    pick.addEventListener('click',()=>{
      transfer.destination=note;
      renderDestinations();
      by('destinations').querySelector('[aria-pressed="true"]').focus();
    });
    row.append(pick);
    return row;
  }));
  by('applyTransfer').disabled=!transfer.destination;
}
function openTransfer(kind){
  if(!selectedCards.size)return;
  transfer={kind,source:data,ids:new Set(selectedCards),destination:null};
  by('transferTitle').textContent='カードを'+transferLabels[kind];
  by('applyTransfer').textContent=transferLabels[kind];
  renderDestinations();
  transferDialog.showModal();
}
by('batchMove').addEventListener('click',()=>openTransfer('move'));
by('batchCopy').addEventListener('click',()=>openTransfer('copy'));
by('cancelTransfer').addEventListener('click',()=>transferDialog.close());
transferDialog.addEventListener('close',()=>{if(!transferDialog.open)transfer=null;});
by('newDestination').addEventListener('click',()=>openNoteEditor(null));
by('applyTransfer').addEventListener('click',()=>{
  if(!transferDialog.open||!transfer?.destination)return;
  const {source,destination,ids,kind}=transfer;
  const cards=source.cards.filter(card=>ids.has(card.id));
  const moving=kind==='move';
  const destinationIds=new Set(destination.cards.map(card=>card.id));
  const inserted=cards.map(card=>{
    let id=card.id;
    if(!moving||destinationIds.has(id)){
      do{id=newId();}while(destinationIds.has(id));
    }
    destinationIds.add(id);
    return {...card,id};
  });
  destination.cards.push(...inserted);
  if(moving)source.cards=source.cards.filter(card=>!ids.has(card.id));
  if(moving&&ids.has(active))active=null;
  transferDialog.close();
  finishSelecting();
  save();
  message(destination.name+'に'+cards.length+'件'+transferLabels[kind]+'しました','開く',()=>switchNote(destination));
});

function renderNotes(){
  by('noteList').replaceChildren(...collection.notes.map(note=>{
    const row=elem('div','note-row'),pick=noteButton(note),rename=elem('button','nav-button');
    pick.setAttribute('aria-current',String(note.id===data.id));
    if(note===data)pick.append(svgIcon('check'));
    pick.addEventListener('click',()=>{noteDialog.close();switchNote(note);});
    rename.type='button';rename.setAttribute('aria-label',note.name+'の名前を変更');
    rename.append(svgIcon('more'));rename.addEventListener('click',()=>openNoteEditor(note));
    row.append(pick,rename);return row;
  }));
}
function switchNote(note){
  if(note===data)return;
  clearTimeout(scrollTimer);stopMotion();
  data.scroll=scroller.scrollTop;
  collection.active=note.id;data=note;active=null;mode='study';
  selectedCards.clear();
  render(true);save();
}
function openNoteEditor(note){
  noteEditing=note??null;by('noteEditorTitle').textContent=note?'ノート名を変更':'新しいノート';
  by('submitNote').textContent=note?'保存':'作成';by('noteHints').hidden=!!note;
  by('noteName').value=note?.name??'';by('noteError').hidden=true;
  noteEditor.showModal();by('noteName').focus();
}
by('openNotes').addEventListener('click',()=>{renderNotes();noteDialog.showModal();});
by('closeNotes').addEventListener('click',()=>noteDialog.close());
by('newNote').addEventListener('click',()=>openNoteEditor(null));
by('cancelNote').addEventListener('click',()=>noteEditor.close());
by('noteName').addEventListener('input',()=>{by('noteError').hidden=true;});
by('noteHints').addEventListener('click',e=>{
  if(e.target.tagName!=='BUTTON')return;
  by('noteName').value=e.target.textContent;
  by('noteError').hidden=true;
});
by('noteForm').addEventListener('submit',e=>{
  e.preventDefault();
  if(!noteEditor.open)return;
  const name=by('noteName').value.trim();
  const error=by('noteError');
  if(!name||collection.notes.some(n=>n!==noteEditing&&n.name===name)){
    error.textContent=name?'同じ名前のノートがあります。':'ノート名を入力してください。';
    error.hidden=false;
    return;
  }
  if(noteEditing){noteEditing.name=name;noteEditor.close();renderNotes();by('activeNote').textContent=data.name;by('openNotes').setAttribute('aria-label','ノートを切り替える：'+data.name);save();return;}
  const note=freshNote(newId(),name);
  collection.notes.push(note);
  noteEditor.close();
  if(transferDialog.open){
    transfer.destination=note;
    renderDestinations();
    by('applyTransfer').focus();
    save();
  }else{
    noteDialog.close();
    switchNote(note);
  }
});
applyAppearance();
render(true);
save();
