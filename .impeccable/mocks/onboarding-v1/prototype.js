const main = document.querySelector('#main');
const dialog = document.querySelector('#entry-dialog');
const form = document.querySelector('#entry-form');
const root = '../../../frontend/public/';
let step = 0;
let kind = 'done';
let score = 0;
let savedEntry = null;
let busy = false;
const categories = [
 {key:'book',name:'Книги',singular:'Книга'}, {key:'film',name:'Фильмы',singular:'Фильм'},
 {key:'series',name:'Сериалы',singular:'Сериал'}, {key:'theatre',name:'Спектакли',singular:'Спектакль'},
 {key:'album',name:'Музыка',singular:'Музыкальный альбом'}, {key:'exhibition',name:'Выставки и музеи',singular:'Выставка / музей'},
 {key:'concert',name:'Концерты',singular:'Концерт'}, {key:'podcast',name:'Подкасты',singular:'Подкаст'},
 {key:'lecture',name:'Лекции',singular:'Лекция'},
];
const selectedCategories = new Set();
const examplePlans = ['Патерсон', 'Идеальные дни', 'Отель «Гранд Будапешт»'];
let randomIndex = -1;
const explanation = () => kind==='done' ? 'Сохраняй то, что уже посмотрела, прочитала или послушала. Ставь оценку, оставляй отзыв и фото.' : 'Собирай то, что хочется попробовать. А если не знаешь, что выбрать, доверь выбор случаю.';
const arrow = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
const check = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>';
const cover = (category) => `${root}category-covers/joyful-v1/${category}.jpg`;
const escapeHtml = value => value.replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function progress() {
 return `<nav class="progress" aria-label="Знакомство с сервисом">${['Коллекция','Категории','Друзья','Начнём'].map((name,index)=>`<button data-step="${index}" ${index===step?'aria-current="step"':''}><span class="step-mark">${index<step?check:index+1}</span>${name}</button>`).join('')}</nav>`;
}
function demo() {
 return `<div class="demo-area"><div class="sample-label">Пример записи</div><article class="example-card"><img class="entry-cover" src="${cover('film')}" alt="Иллюстрация: двое людей с катушкой киноплёнки"><div class="entry-copy"><div class="entry-heading"><h3>Патерсон</h3>${kind==='done'?'<strong class="demo-score">9<span> / 10</span></strong>':''}</div><p>Джим Джармуш · Фильм</p>${kind==='done'?'<p class="example-review">Кино, после которого замечаешь больше в обычном дне.</p>':'<p class="plan-note">На спокойный вечер, когда никуда не нужно спешить.</p>'}</div></article><p class="demo-caption">${kind==='done'?'Твоя оценка. Твои впечатления.':'Сохрани сейчас — вернись, когда захочется.'}</p></div>`;
}
function friendsDemo() {
 return `<div class="demo-area friends-demo"><div class="sample-label">Пример уведомлений</div><img class="friend-art" src="${cover('album')}" alt="Иллюстрация: двое танцуют на пластинке"><article class="notification"><span class="avatar">М</span><div><strong>Маша советует тебе «Патерсон»</strong><p>Можно добавить в свои планы.</p></div></article><article class="notification"><span class="avatar muted-avatar">С</span><div><strong>Саша отметил тебя: «С кем»</strong><p>Добавь общее впечатление со своей оценкой.</p></div></article></div>`;
}
function categoriesStep() {
 return `<div class="category-step"><h1>Что будет в твоей коллекции?</h1><p class="lead">Выбери категории, к которым возвращаешься чаще всего. Они будут под рукой в коллекции и при добавлении записи.</p><div class="category-choices" role="group" aria-label="Часто используемые категории">${categories.map(category=>`<button data-category="${category.key}" aria-pressed="${selectedCategories.has(category.key)}">${category.name}<span class="category-remove" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span></button>`).join('')}</div><div class="category-feedback"><span id="category-count" role="status">Выбрано: ${selectedCategories.size}</span><p id="category-error" role="alert"></p></div><div class="category-later"><strong>Коллекция может меняться вместе с тобой</strong><p>Позже в личном кабинете можно включить другие категории, скрыть ненужные и создать свои — например, «Фестивали» или «Места».</p></div></div>`;
}
function updateTabIndicator() {
 const tabs=main.querySelector('.example-tabs');const active=tabs?.querySelector('[aria-pressed="true"]');
 if(!active)return;
 tabs.style.setProperty('--tab-x',active.offsetLeft+'px');tabs.style.setProperty('--tab-width',active.offsetWidth+'px');
}
function switchKind(nextKind) {
 if(kind===nextKind)return;
 kind=nextKind;
 main.querySelectorAll('[data-kind]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.kind===kind)));
 updateTabIndicator();
 const copy=main.querySelector('.story-copy .explanation');copy.textContent=explanation();
 const area=main.querySelector('.demo-area');area.outerHTML=demo();
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  for(const element of [copy,main.querySelector('.demo-area')])element.animate([{opacity:.25,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:260,easing:'cubic-bezier(.16,1,.3,1)'});
 }
}
window.addEventListener('resize',updateTabIndicator);
document.fonts.ready.then(updateTabIndicator);
function render() {
 if(step===4) return renderCollection();
 const content = step===0 ? `<div class="story-copy"><h1>Всё, что хочется<br>запомнить.</h1><p class="lead">Книги, фильмы, музыка и встречи с искусством — в твоей коллекции.</p><div class="example-tabs" role="group" aria-label="Пример записи"><button data-kind="done" aria-pressed="${kind==='done'}">Впечатления</button><button data-kind="plan" aria-pressed="${kind==='plan'}">Планы</button></div><p class="explanation">${kind==='done'?'Сохраняй то, что уже посмотрела, прочитала или послушала. Ставь оценку, оставляй отзыв и фото.':'Собирай то, что хочется попробовать. А если не знаешь, что выбрать, доверь выбор случаю.'}</p></div>${demo()}` : step===1 ? categoriesStep() : step===2 ? `<div class="story-copy"><h1>Впечатлениями<br>можно делиться.</h1><p class="lead">Находи друзей, смотри их коллекции и советуй друг другу то, что понравилось.</p><p class="explanation">А если ходили или смотрели вместе — отметь друга в «С кем». Он получит предложение добавить запись себе.</p><p class="quiet-note">У каждого будет своя оценка и свой отзыв. Друзей можно найти позже.</p></div>${friendsDemo()}` : `<div class="first-entry"><h1>С чего начнём?</h1><p class="lead">Вспомни что-то недавнее. Или сохрани то, до чего давно хочется добраться.</p><div class="choices"><button class="choice" data-create="done"><img src="${cover('book')}" alt=""><span><strong>Сохранить впечатление</strong><span>Уже прочитано, просмотрено или услышано.</span></span>${arrow}</button><button class="choice" data-create="plan"><img src="${cover('album')}" alt=""><span><strong>Добавить в планы</strong><span>То, что ещё впереди.</span></span>${arrow}</button></div><p class="quiet-note">Достаточно одной записи. Всё остальное — в твоём темпе.</p><aside class="random-intro"><div><strong>А когда планов станет много…</strong><p>В разделе «Планы» нажми «Выбрать за меня». Выбери категорию и жанры — подберём случайную запись из твоих планов.</p></div><button class="secondary" data-random>Посмотреть пример ${arrow}</button><p class="random-result" aria-live="polite" hidden></p></aside></div>`;
 main.innerHTML=`<section class="onboarding">${progress()}<div class="stage ${step===1||step===3?'stage--choice':''}">${content}</div><div class="stage-actions"><button class="text-button" data-back ${step===0?'hidden':''}>Назад</button><span class="step-count">${step+1} из 4</span><div><button class="text-button" data-skip>${step===3?'Пока осмотрюсь':step===1?'Настрою позже':'Пропустить'}</button>${step<3?`<button class="primary" data-next>${step===1?'Сохранить выбор':step===2?'Начать коллекцию':'Дальше'} ${arrow}</button>`:''}</div></div></section>`;
 bind();
 if(step===0)updateTabIndicator();
}
async function go(next) {
 if(busy)return;
 busy=true;
 const oldHeight=main.getBoundingClientRect().height;
 step=next;render();
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const stage=main.querySelector('.stage')||main.querySelector('.collection');
  if(stage)await stage.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:280,easing:'cubic-bezier(.16,1,.3,1)'}).finished;
 }
 busy=false;
 main.querySelector('h1')?.setAttribute('tabindex','-1');main.querySelector('h1')?.focus({preventScroll:true});
 if(oldHeight>innerHeight)window.scrollTo({top:0,behavior:'instant'});
}
function bind() {
 main.querySelectorAll('[data-step]').forEach(button=>button.onclick=()=>go(Number(button.dataset.step)));
 main.querySelectorAll('[data-kind]').forEach(button=>button.onclick=()=>switchKind(button.dataset.kind));
 main.querySelector('[data-next]')?.addEventListener('click',()=>{
  if(step===1&&!selectedCategories.size){main.querySelector('#category-error').textContent='Выбери хотя бы одну категорию или нажми «Настрою позже».';main.querySelector('[data-category]').focus();return}
  go(step+1);
 });
 main.querySelector('[data-back]')?.addEventListener('click',()=>go(step-1));
 main.querySelector('[data-skip]')?.addEventListener('click',()=>go(step===1?2:4));
 main.querySelectorAll('[data-category]').forEach(button=>button.onclick=()=>{
   const key=button.dataset.category;
   if(selectedCategories.has(key))selectedCategories.delete(key);else selectedCategories.add(key);
   button.setAttribute('aria-pressed',String(selectedCategories.has(key)));
   document.querySelector('#category-count').textContent='Выбрано: '+selectedCategories.size;
   document.querySelector('#category-error').textContent='';
 });
 main.querySelector('[data-random]')?.addEventListener('click',async(event)=>{
   const button=event.currentTarget;if(button.disabled)return;
   button.disabled=true;const result=main.querySelector('.random-result');result.hidden=false;result.textContent='Выбираем из трёх примерных планов…';
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches)await new Promise(resolve=>setTimeout(resolve,500));
   const offset=1+Math.floor(Math.random()*2);randomIndex=(randomIndex+offset)%examplePlans.length;
   result.textContent='Например: «'+examplePlans[randomIndex]+'». Это демонстрация — в твоей коллекции появятся только твои записи.';
   button.textContent='Выбрать ещё раз';button.disabled=false;
 });
 main.querySelectorAll('[data-create]').forEach(button=>button.onclick=()=>openForm(button.dataset.create));
}
function openForm(nextKind) {
 kind=nextKind;score=0;form.reset();
 const activeCategories=selectedCategories.size?categories.filter(category=>selectedCategories.has(category.key)):categories;
 document.querySelector('#category').innerHTML=activeCategories.map(category=>`<option value="${category.singular}">${category.name}</option>`).join('');
 document.querySelector('#form-title').textContent=kind==='done'?'Первое впечатление':'Первый план';
 document.querySelector('#form-description').textContent=kind==='done'?'Что тебе запомнилось?':'Что хочется посмотреть, прочитать или послушать?';
 document.querySelector('#score-group').hidden=kind==='plan';
 document.querySelector('#title-error').textContent='';document.querySelector('#score-error').textContent='';
 document.querySelector('#entry-title').removeAttribute('aria-invalid');
 document.querySelector('#ratings').innerHTML=Array.from({length:10},(_,i)=>`<button type="button" aria-pressed="false" aria-label="Оценка ${i+1} из 10" data-score="${i+1}">${i+1}</button>`).join('');
 document.querySelectorAll('[data-score]').forEach(button=>button.onclick=()=>{score=Number(button.dataset.score);document.querySelectorAll('[data-score]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));document.querySelector('#score-error').textContent=''});
 dialog.showModal();document.querySelector('#entry-title').focus();
}
function renderCollection() {
 const title=savedEntry?escapeHtml(savedEntry.title):'';
 main.innerHTML=`<section class="collection"><div class="collection-heading"><div><h1>Моя коллекция</h1><p>То, что осталось со мной. И то, что ещё впереди.</p></div><button class="primary" data-create="done">Добавить впечатление</button></div><div class="collection-tabs"><button data-tab="done" aria-pressed="${kind==='done'}">Впечатления ${savedEntry?.kind==='done'?'1':'0'}</button><button data-tab="plan" aria-pressed="${kind==='plan'}">Планы ${savedEntry?.kind==='plan'?'1':'0'}</button></div>${savedEntry&&savedEntry.kind===kind?`<div class="success-message" role="status">${check} ${kind==='done'?'Первое впечатление в коллекции.':'Первый план сохранён.'}</div><article class="saved-card"><img src="${cover(savedEntry.category==='Книга'?'book':savedEntry.category==='Музыкальный альбом'?'album':'film')}" alt=""><div><h2>${title}</h2><p>${escapeHtml(savedEntry.category)}</p></div>${kind==='done'?`<strong>${savedEntry.score}<small> / 10</small></strong>`:''}</article>`:`<div class="empty-state"><img src="${cover(kind==='plan'?'album':'book')}" alt=""><h2>${kind==='plan'?'Что у тебя в планах?':'Здесь начнётся твоя коллекция'}</h2><p>${kind==='plan'?'Сохрани идею для следующего вечера.':'Добавь книгу, фильм или другое впечатление, которое хочется запомнить.'}</p><button class="primary" data-create="${kind}">${kind==='plan'?'Добавить план':'Добавить впечатление'}</button></div>`}<div class="discovery"><strong>Дальше можно найти своих</strong><p>Друзья и рекомендации ждут в разделах «Люди» и «Мне советуют».</p><button class="text-button" id="replay">Посмотреть знакомство ещё раз ${arrow}</button></div></section>`;
 bind();main.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{kind=b.dataset.tab;renderCollection()});document.querySelector('#replay').onclick=()=>go(0);
}
form.addEventListener('submit',event=>{
 event.preventDefault();const title=document.querySelector('#entry-title').value.trim();
 document.querySelector('#title-error').textContent=title?'':'Напиши название.';
 document.querySelector('#entry-title').setAttribute('aria-invalid',String(!title));
 document.querySelector('#score-error').textContent=kind==='done'&&!score?'Выбери оценку.':'';
 if(!title){document.querySelector('#entry-title').focus();return}if(kind==='done'&&!score){document.querySelector('[data-score]').focus();return}
 savedEntry={title,category:document.querySelector('#category').value,score,kind};dialog.close();go(4);
});
document.querySelector('#close-form').onclick=()=>dialog.close();document.querySelector('#cancel-form').onclick=()=>dialog.close();
dialog.addEventListener('click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close()}});
render();
