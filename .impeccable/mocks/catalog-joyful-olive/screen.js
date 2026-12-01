const categories=['Книги','Фильмы','Сериалы','Спектакли','Музыкальные альбомы','Выставки и музеи','Концерты','Подкасты','Лекции'];
const entries=[
 ['Сто лет одиночества','Габриэль Гарсиа Маркес',0,9,'7 декабря 2026 г.'],
 ['Патерсон','Джим Джармуш',1,8,'8 декабря 2026 г.'],
 ['Твин Пикс','Дэвид Линч',2,9,'9 декабря 2026 г.'],
 ['Чайка','Театр',3,8,'11 декабря 2026 г.'],
 ['Abbey Road','The Beatles',4,10,'10 декабря 2026 г.'],
 ['Искусство быть собой','Выставка',5,7,'12 декабря 2026 г.'],
 ['Вечер джаза','Живая музыка',6,9,'14 декабря 2026 г.'],
 ['Сначала роди','Подкаст',7,8,'15 декабря 2026 г.'],
 ['Как смотреть на искусство','Лекция',8,9,'16 декабря 2025 г.'],
];
let category=-1, section='done';
const grid=document.querySelector('#grid'); const dialog=document.querySelector('#detail');
function cover(index){return `background-position:${index%3*50}% ${Math.floor(index/3)*50}%`}
function render(){const q=document.querySelector('#search').value.toLocaleLowerCase('ru');const year=document.querySelector('#year').value;const filtered=entries.map((e,i)=>({e,i})).filter(({e})=>(category<0||e[2]===category)&&(!q||e[0].toLocaleLowerCase('ru').includes(q))&&(!year||e[4].includes(year)));
 document.querySelector('#result').textContent=`${filtered.length} ${section==='done'?'впечатлений':'планов'}`;
 document.querySelector('#empty').hidden=!!filtered.length;
 grid.innerHTML=filtered.map(({e,i})=>`<article class="card ${section==='done'&&e[3]===10?'favorite':''}"><div class="cover" style="${cover(e[2])}" role="img" aria-label="Иллюстрация: ${categories[e[2]]}"></div>${section==='done'&&e[3]===10?'<span class="sticker" aria-hidden="true">❤️</span>':''}<div class="caption"><div><h2><button data-entry="${i}">${e[0]}</button></h2><p>${e[1]} · ${categories[e[2]]}</p><p>${section==='planned'?'План на ':''}${e[4]}</p></div>${section==='done'?`<strong class="score">${e[3]}<span>/ 10</span></strong>`:''}</div></article>`).join('');
}
document.querySelector('#categories').innerHTML=['Все',...categories].map((c,i)=>`<button data-category="${i-1}" aria-pressed="${i===0}">${c}</button>`).join('');
document.addEventListener('click',event=>{const b=event.target.closest('button');if(!b)return;if(b.dataset.category!==undefined){category=Number(b.dataset.category);document.querySelectorAll('[data-category]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));render()}if(b.dataset.section){section=b.dataset.section;document.querySelectorAll('[data-section]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));render()}if(b.dataset.entry!==undefined){const e=entries[Number(b.dataset.entry)];document.querySelector('#detail-title').textContent=e[0];document.querySelector('#detail-cover').style.cssText=cover(e[2]);document.querySelector('#detail-meta').textContent=`${e[1]} · ${categories[e[2]]}`;document.querySelector('#detail-note').textContent='Так иллюстрация смотрится в деталях записи. Это демонстрационная примерка.';dialog.showModal()}});
document.querySelector('#search').addEventListener('input',render);document.querySelector('#year').addEventListener('change',render);
for(const id of ['close','detail-ok'])document.getElementById(id).onclick=()=>dialog.close();
document.querySelector('#add').onclick=()=>{document.querySelector('#detail-title').textContent='Примерка обложек';document.querySelector('#detail-cover').style.cssText=cover(4);document.querySelector('#detail-meta').textContent='Добавление записей доступно в основном приложении.';document.querySelector('#detail-note').textContent='Здесь можно переключать категории, искать и открывать демонстрационные записи.';dialog.showModal()};
render();
