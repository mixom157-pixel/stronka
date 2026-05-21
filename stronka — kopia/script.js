// ─── STATE ────────────────────────────────────────────────────
const storeState = {
  products: [],
  cart: [],
  favorites: [],
  compare: [],
  filters: { q:'', cat:'', price:'', tag:'all' },
};

// ─── SEED PRODUCTS ────────────────────────────────────────────
storeState.products = [
  {
    id: 'reta_001',
    title: 'Reta',
    price: 100,
    inventory: 10,
    category: 'redukcja',
    featured: true,
    isNew: true,
    description: 'Reta — premium produkt wykonany z dbałością o szczegóły. Ograniczona dostępność.',
    image: 'reta.png',
    status: 'featured',
  },
  {
    id: 'bpc157_001',
    title: 'BPC-157',
    price: 130,
    inventory: 10,
    category: 'regeneracja',
    featured: true,
    isNew: false,
    description: 'BPC-157 (Body Protection Compound) — peptyd o silnym działaniu regeneracyjnym na stawy, ścięgna i mięśnie. Wspiera gojenie tkanek miękkich i redukuje stany zapalne. Czystość 99%.',
    image: '',
    status: 'featured',
  },
  {
    id: 'mt2_001',
    title: 'Melanotan-2',
    price: 110,
    inventory: 10,
    category: 'skincare',
    featured: false,
    isNew: true,
    description: 'Melanotan-2 — analog hormonu MSH stymulujący melanogenezę. Popularny w protokołach opalania i poprawy libido. Czystość 99%.',
    image: '',
    status: 'new',
  },
  {
    id: 'ghkcu_001',
    title: 'GHK-Cu',
    price: 120,
    inventory: 10,
    category: 'skincare',
    featured: false,
    isNew: true,
    description: 'GHK-Cu (peptyd miedziowy) — stymuluje syntezę kolagenu, przyspiesza regenerację skóry i gojenie tkanek. Czystość 99%.',
    image: '',
    status: 'new',
  },
];

// ─── BOOT ─────────────────────────────────────────────────────
(function init(){
  try { storeState.cart = JSON.parse(localStorage.getItem('s_cart')||'[]'); } catch(e){}
  try { storeState.favorites = JSON.parse(localStorage.getItem('s_favs')||'[]'); } catch(e){}
  syncBadges();
  renderGrid();
  updateCmpBar();
})();

// ─── PERSISTENCE ──────────────────────────────────────────────
function saveCart(){ localStorage.setItem('s_cart', JSON.stringify(storeState.cart)); syncBadges(); renderCartDrawer(); }
function saveFavs(){ localStorage.setItem('s_favs', JSON.stringify(storeState.favorites)); syncBadges(); }

function syncBadges(){
  const cn = storeState.cart.reduce((s,i)=>s+i.qty,0);
  const fn = storeState.favorites.length;
  const cb = document.getElementById('cart-badge');
  const fb = document.getElementById('fav-badge');
  cb.textContent = cn; cb.classList.toggle('on', cn>0);
  fb.textContent = fn; fb.classList.toggle('on', fn>0);
}

// ─── VIEW ROUTING ─────────────────────────────────────────────
function showView(id){
  ['main-view','wl-view','opinie-view','faq-view','onas-view','polityka-view','kalk-view'].forEach(v=>document.getElementById(v).style.display='none');
  document.getElementById(id).style.display='block';
  window.scrollTo(0,0);
}
function goHome(){ showView('main-view'); }
function showWL(){ showView('wl-view'); renderWL(); }
function showOpinie(){ showView('opinie-view'); }
function showFaq(){ showView('faq-view'); }
function showOnas(){ showView('onas-view'); }
function showPolityka(){ showView('polityka-view'); window.scrollTo(0,0); }
function showKalk(){ showView('kalk-view'); }

// ─── KALKULATOR ──────────────────────────────────────────────
const kS = { syr:0.3, vial:5, water:1, dose:50 };

function kSelectSyr(val, btn){
  document.querySelectorAll('.kalk-syr-card').forEach(b=>b.classList.remove('sel'));
  btn.classList.add('sel');
  kS.syr = val;
  kCalc();
}
function kSelectOpt(type, val, btn){
  const group = btn.closest('.kalk-opt-group');
  group.querySelectorAll('.kalk-opt-btn').forEach(b=>b.classList.remove('sel'));
  btn.classList.add('sel');
  const inp = group.querySelector('.kalk-opt-other-inp');
  if(val==='other'){
    inp.style.display='block'; inp.focus();
    kS[type] = parseFloat(inp.value)||null;
  } else {
    if(inp) inp.style.display='none';
    kS[type]=val;
  }
  kCalc();
}
function kOtherChange(type,inp){ kS[type]=parseFloat(inp.value)||null; kCalc(); }

function kCalc(){
  const {syr,vial,water,dose} = kS;
  const sentence = document.getElementById('kalk-ruler-sentence');
  const fill     = document.getElementById('kalk-ruler-fill');
  const ticks    = document.getElementById('kalk-ruler-ticks');
  const lbls     = document.getElementById('kalk-ruler-lbls');
  const alertEl  = document.getElementById('kalk-ruler-alert');

  if(!vial||!water||!dose){
    sentence.innerHTML='<span class="kalk-ruler-empty-msg">Wybierz opcje powyżej, aby zobaczyć wynik</span>';
    fill.style.width='0%'; ticks.innerHTML=''; lbls.innerHTML=''; alertEl.innerHTML='';
    return;
  }

  const maxUnits = syr*100;
  const conc     = (vial*1000)/water;
  const units    = parseFloat(((dose/conc)*100).toFixed(2));
  const doses    = Math.floor((vial*1000)/dose);
  const pct      = Math.min(units/maxUnits*100, 100);
  const over     = units>maxUnits;

  sentence.innerHTML = `Aby podać dawkę <strong>${dose} mcg</strong>, naciągnij strzykawkę do jednostki <span class="krs-hi">${fmtNum(units)}</span> &nbsp;·&nbsp; z flakoniku ${vial} mg wyjdzie <strong>${doses} dawek</strong>`;
  fill.style.width = pct+'%';

  const step = maxUnits<=30?5:maxUnits<=50?5:10;
  let ticksHtml='', lblsHtml='';
  for(let n=0; n<=maxUnits; n+=1){
    const p = (n/maxUnits*100).toFixed(4);
    const isMajor = n%step===0;
    ticksHtml += `<div class="krt${isMajor?' major':''}" style="left:${p}%;height:${isMajor?'55%':'30%'};bottom:0"></div>`;
  }
  for(let n=0; n<=maxUnits; n+=step){
    const p = (n/maxUnits*100).toFixed(4);
    const isHi = Math.abs(n - Math.round(units)) <= step*0.6;
    lblsHtml += `<span class="krl${isHi?' hi':''}" style="left:${p}%">${n}</span>`;
  }
  ticks.innerHTML = ticksHtml;
  lbls.innerHTML  = lblsHtml;

  alertEl.innerHTML = over
    ? `<div class="kresult-alert warn"><span class="kresult-alert-ico">⚠️</span><span>Wynik (${fmtNum(units)} jedn.) przekracza pojemność strzykawki ${syr}ml. Użyj większej strzykawki lub dodaj więcej wody.</span></div>`
    : `<div class="kresult-alert info"><span class="kresult-alert-ico">💡</span><span>Stężenie: <strong>${fmtNum(conc)} mcg/ml</strong>. Przechowuj peptyd w lodówce (2–8°C) do 30 dni od rekonstytucji.</span></div>`;
}

function fmtNum(n,dec=2){
  const r=parseFloat(n.toFixed(dec));
  return r%1===0 ? Math.round(r).toLocaleString('pl-PL') : r.toLocaleString('pl-PL',{minimumFractionDigits:0,maximumFractionDigits:dec});
}

document.addEventListener('DOMContentLoaded',()=>{ if(document.getElementById('kalk-ruler-fill')) kCalc(); });

function toggleFaq(item){
  const isOpen = item.classList.contains('open');
  document.querySelectorAll('.faq-item').forEach(i=>i.classList.remove('open'));
  if(!isOpen) item.classList.add('open');
}

function goShop(){
  showView('main-view');
  setTimeout(()=>document.getElementById('shop').scrollIntoView({behavior:'smooth'}),60);
}

function setNav(el){
  document.querySelectorAll('.nav-links a').forEach(a=>a.classList.remove('active'));
  el.classList.add('active');
}

// ─── SCROLL ───────────────────────────────────────────────────
let _rafScroll = false;
window.addEventListener('scroll', () => {
  if (_rafScroll) return;
  _rafScroll = true;
  requestAnimationFrame(() => {
    document.getElementById('nav').classList.toggle('scrolled', scrollY > 40);
    _rafScroll = false;
  });
}, { passive: true });

// ─── PRODUCT GRID ─────────────────────────────────────────────
const SKEL_COUNT = 8;

function renderGrid(){
  const g = document.getElementById('prod-grid');
  const {products, filters} = storeState;
  g.innerHTML='';

  if(products.length===0){
    const msg = document.createElement('div');
    msg.className='empty';
    msg.style.gridColumn='1/-1';
    msg.style.marginBottom='32px';
    msg.innerHTML=`
      <div class="empty-ico"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg></div>
      <h3 class="empty-title">Produkty pojawią się tutaj.</h3>
      <p class="empty-text">Właściciel sklepu przygotowuje katalog. Wróć wkrótce po produkty premium.</p>`;
    g.appendChild(msg);

    for(let i=0;i<SKEL_COUNT;i++){
      const sk = document.createElement('div');
      sk.className='skel-card';
      sk.style.animationDelay=`${i*.06}s`;
      sk.innerHTML=`
        <div class="skel-img">
          <div class="skel-img-inner">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
            Brak zdjęcia
          </div>
        </div>
        <div class="skel-body">
          <div class="skel-line short"></div>
          <div class="skel-line"></div>
          <div class="skel-line" style="width:75%"></div>
          <div class="skel-foot">
            <div class="skel-price"></div>
            <div class="skel-btn"></div>
          </div>
        </div>`;
      g.appendChild(sk);
    }
    return;
  }

  let list = products.filter(p=>{
    const q = filters.q.toLowerCase();
    if(q && !p.title.toLowerCase().includes(q) && !(p.category||'').toLowerCase().includes(q)) return false;
    if(filters.cat && p.category!==filters.cat) return false;
    if(filters.tag==='featured' && !p.featured) return false;
    if(filters.tag==='new' && !p.isNew) return false;
    if(filters.price && !priceMatch(p.price,filters.price)) return false;
    return true;
  });

  if(list.length===0){
    g.innerHTML=`<div class="empty"><div class="empty-ico"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg></div><h3 class="empty-title">Brak wyników.</h3><p class="empty-text">Spróbuj innych słów kluczowych lub filtrów.</p></div>`;
    return;
  }

  list.forEach((p,i)=>{
    const fav = storeState.favorites.includes(p.id);
    const inCmp = storeState.compare.includes(p.id);
    const d = document.createElement('div');
    d.className='pcard';
    d.style.animationDelay=`${i*.05}s`;
    d.innerHTML=`
      ${p.featured?'<div class="pcard-badge">Featured</div>':''}
      <div class="pcard-img" onclick="openModal('${p.id}')">
        ${p.image?`<img src="${p.image}" alt="${esc(p.title)}" loading="lazy">`
          :`<div class="pcard-no-img"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg><span>Brak zdjęcia</span></div>`}
        <button class="pcard-cmp-btn ${inCmp?'on':''}" data-cmp-id="${p.id}" onclick="event.stopPropagation();toggleCompare('${p.id}',this)" title="Porównaj">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
        </button>
        <button class="pcard-fav ${fav?'on':''}" onclick="event.stopPropagation();toggleFav('${p.id}',this)" title="Ulubione">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="${fav?'#f43f5e':'none'}" stroke="${fav?'#f43f5e':'currentColor'}" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </button>
      </div>
      <div class="pcard-info" onclick="openModal('${p.id}')">
        <div class="pcard-cat">${p.category||'Ogólne'}</div>
        <div class="pcard-title">${esc(p.title)}</div>
        <div class="pcard-foot">
          <span class="pcard-price">${Number(p.price).toFixed(2)} zł</span>
          <button class="pcard-add" onclick="event.stopPropagation();addToCart('${p.id}')">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Dodaj
          </button>
        </div>
      </div>`;
    g.appendChild(d);
  });
}

function priceMatch(price,f){
  if(f==='0-50') return price<50;
  if(f==='50-100') return price>=50&&price<100;
  if(f==='100-250') return price>=100&&price<250;
  if(f==='250+') return price>=250;
  return true;
}

// ─── WISHLIST ─────────────────────────────────────────────────
function renderWL(){
  const g = document.getElementById('wl-grid');
  const favs = storeState.products.filter(p=>storeState.favorites.includes(p.id));
  g.innerHTML='';
  if(!favs.length){
    g.innerHTML=`<div class="empty"><div class="empty-ico">💜</div><h3 class="empty-title">Brak zapisanych produktów.</h3><p class="empty-text">Przeglądaj sklep i kliknij ikonę serca, aby zapisać ulubione produkty tutaj.</p></div>`;
    return;
  }
  favs.forEach(p=>{
    const d=document.createElement('div');
    d.className='pcard';
    d.innerHTML=`
      <div class="pcard-img" onclick="openModal('${p.id}')">
        ${p.image?`<img src="${p.image}" alt="${esc(p.title)}">`:`<div class="pcard-no-img"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg><span>Brak zdjęcia</span></div>`}
        <button class="pcard-fav on" onclick="event.stopPropagation();toggleFav('${p.id}',this)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="#f43f5e" stroke="#f43f5e" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </button>
      </div>
      <div class="pcard-info" onclick="openModal('${p.id}')">
        <div class="pcard-cat">${p.category||'Ogólne'}</div>
        <div class="pcard-title">${esc(p.title)}</div>
        <div class="pcard-foot">
          <span class="pcard-price">${Number(p.price).toFixed(2)} zł</span>
          <button class="pcard-add" onclick="event.stopPropagation();addToCart('${p.id}')">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Dodaj
          </button>
        </div>
      </div>`;
    g.appendChild(d);
  });
}

// ─── FAVORITES ────────────────────────────────────────────────
function toggleFav(id, btn){
  const idx = storeState.favorites.indexOf(id);
  if(idx===-1){
    storeState.favorites.push(id);
    if(btn){ btn.classList.add('on'); btn.innerHTML=`<svg width="14" height="14" viewBox="0 0 24 24" fill="#f43f5e" stroke="#f43f5e" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`; }
    const p=storeState.products.find(x=>x.id===id);
    if(p) notify(`${p.title} dodano do ulubionych`,'fav');
  } else {
    storeState.favorites.splice(idx,1);
    if(btn){ btn.classList.remove('on'); btn.innerHTML=`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`; }
    notify('Usunięto z ulubionych','inf');
    if(document.getElementById('wl-view').style.display==='block') renderWL();
  }
  saveFavs();
}

// ─── CART ─────────────────────────────────────────────────────
function addToCart(id){
  const p=storeState.products.find(x=>x.id===id);
  if(!p) return;
  const ex=storeState.cart.find(i=>i.id===id);
  if(ex) ex.qty++; else storeState.cart.push({id,qty:1});
  saveCart();
  notify(`${p.title} dodano do koszyka`,'ok');
}

function removeFromCart(id){
  storeState.cart=storeState.cart.filter(i=>i.id!==id);
  saveCart();
}

function changeQty(id,d){
  const item=storeState.cart.find(i=>i.id===id);
  if(!item) return;
  item.qty=Math.max(0,item.qty+d);
  if(item.qty===0) removeFromCart(id); else saveCart();
}

function renderCartDrawer(){
  const body=document.getElementById('drw-body');
  const items=storeState.cart;
  if(!items.length){
    body.innerHTML=`<div class="drw-empty"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg><p>Twój koszyk jest pusty.</p><button class="btn btn-s btn-sm" onclick="closeCart();goShop()">Przeglądaj Produkty</button></div>`;
    setSummary(0); return;
  }
  body.innerHTML='';
  let sub=0;
  items.forEach(item=>{
    const p=storeState.products.find(x=>x.id===item.id);
    if(!p) return;
    const line=p.price*item.qty; sub+=line;
    const el=document.createElement('div');
    el.className='cart-item';
    el.innerHTML=`
      <div class="ci-img">${p.image?`<img src="${p.image}" alt="${esc(p.title)}">`:'📦'}</div>
      <div class="ci-info">
        <div class="ci-name">${esc(p.title)}</div>
        <div class="ci-price">${line.toFixed(2)} zł</div>
        <div class="ci-qty">
          <button class="cq-btn" onclick="changeQty('${p.id}',-1)">−</button>
          <span class="cq-n">${item.qty}</span>
          <button class="cq-btn" onclick="changeQty('${p.id}',1)">+</button>
        </div>
      </div>
      <button class="ci-rm" onclick="removeFromCart('${p.id}')">✕</button>`;
    body.appendChild(el);
  });
  setSummary(sub);
}

const FREE_SHIP_THRESHOLD=200;

function setSummary(sub){
  const free=sub>=FREE_SHIP_THRESHOLD;
  const ship=free?0:(sub>0?9.99:0), tax=sub*.08;
  document.getElementById('s-sub').textContent=`${sub.toFixed(2)} zł`;
  document.getElementById('s-ship').textContent=free?'Gratis':`${ship.toFixed(2)} zł`;
  document.getElementById('s-tax').textContent=`${tax.toFixed(2)} zł`;
  document.getElementById('s-total').textContent=`${(sub+ship+tax).toFixed(2)} zł`;
  updateShipProgress(sub);
}

function updateShipProgress(sub){
  const prog=document.getElementById('ship-prog');
  const fill=document.getElementById('ship-prog-fill');
  const msg=document.getElementById('ship-prog-msg');
  if(!prog||!fill||!msg) return;
  if(sub<=0){prog.classList.remove('vis');return;}
  prog.classList.add('vis');
  const pct=Math.min(sub/FREE_SHIP_THRESHOLD,1);
  fill.style.transform=`scaleX(${pct.toFixed(4)})`;
  if(pct>=1){
    fill.classList.add('done');
    msg.classList.add('done');
    msg.textContent='Masz darmową dostawę!';
  } else {
    fill.classList.remove('done');
    msg.classList.remove('done');
    const left=(FREE_SHIP_THRESHOLD-sub).toFixed(2).replace('.',',');
    msg.textContent=`Dodaj ${left} zł do darmowej dostawy`;
  }
}

function openCart(){
  renderCartDrawer();
  document.getElementById('drw').classList.add('on');
  document.getElementById('drw-bg').classList.add('on');
}
function closeCart(){
  document.getElementById('drw').classList.remove('on');
  document.getElementById('drw-bg').classList.remove('on');
}

// ─── PRODUCT MODAL ────────────────────────────────────────────
function openModal(id){
  const p=storeState.products.find(x=>x.id===id);
  if(!p) return;
  const fav=storeState.favorites.includes(id);
  const inStock=(p.inventory||0)>0;

  document.getElementById('gal-main').innerHTML=p.image
    ?`<img src="${p.image}" alt="${esc(p.title)}">`
    :`<div class="gal-main-ph"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg><span>Brak zdjęcia</span></div>`;

  document.getElementById('minfo').innerHTML=`
    <button class="mclose" onclick="closeModal()">✕</button>
    <div class="m-cat">${p.category||'Ogólne'}</div>
    <h2 class="m-title">${esc(p.title)}</h2>
    <div class="m-price-row">
      <span class="m-price">${Number(p.price).toFixed(2)} zł</span>
      <span class="stock ${inStock?'in-stock':'out-stock'}">${inStock?'Dostępny':'Niedostępny'}</span>
    </div>
    <div class="m-desc">${p.description?esc(p.description):'Brak opisu.'}</div>
    <div class="m-actions">
      <button class="btn btn-s" id="modal-fav-btn" onclick="toggleFav('${id}',null);updateModalFav('${id}')">
        ${fav?'❤️ Zapisano':'🤍 Zapisz'}
      </button>
      <button class="btn btn-p" onclick="addToCart('${id}')">Dodaj do koszyka</button>
    </div>
    <button class="btn btn-g m-buynow" onclick="buyNow('${id}')">Kup Teraz →</button>`;

  document.getElementById('modal-bg').classList.add('on');
}

function updateModalFav(id){
  const btn=document.getElementById('modal-fav-btn');
  if(btn) btn.textContent=storeState.favorites.includes(id)?'❤️ Zapisano':'🤍 Zapisz';
}

function closeModal(){ document.getElementById('modal-bg').classList.remove('on'); }

function buyNow(id){ addToCart(id); closeModal(); openCart(); }

document.getElementById('modal-bg').addEventListener('click',function(e){ if(e.target===this) closeModal(); });

// ─── FILTERS ──────────────────────────────────────────────────
function doFilter(){
  storeState.filters.q=document.getElementById('s-input').value;
  storeState.filters.cat=document.getElementById('f-cat').value;
  storeState.filters.price=document.getElementById('f-price').value;
  if(document.getElementById('main-view').style.display!=='none') renderGrid();
}

function setFilter(tag,el){
  storeState.filters.tag=tag;
  document.querySelectorAll('.chip').forEach(c=>c.classList.remove('on'));
  if(el) el.classList.add('on');
  doFilter();
}

function focusSearch(){
  goShop();
  setTimeout(()=>{ const i=document.getElementById('s-input'); i.focus(); i.scrollIntoView({block:'center',behavior:'smooth'}); },120);
}

// ─── NOTIFICATIONS ────────────────────────────────────────────
const _nIcons={
  ok:`<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`,
  fav:`<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  err:`<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  inf:`<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
};
function notify(msg, type='inf'){
  const el=document.createElement('div');
  el.className=`notif ${type}`;
  el.innerHTML=`<div class="notif-icon">${_nIcons[type]||_nIcons.inf}</div><span>${msg}</span>`;
  document.getElementById('notifs').appendChild(el);
  const dismiss=()=>{
    el.classList.add('out');
    el.addEventListener('animationend',()=>el.remove(),{once:true});
    setTimeout(()=>el.remove(),350);
  };
  setTimeout(dismiss,3000);
}

// ─── COOKIES ──────────────────────────────────────────────────
(function initCookies(){
  if(localStorage.getItem('cookie_consent')) document.getElementById('cookie-bar').classList.add('hidden');
})();
function acceptCookies(){
  localStorage.setItem('cookie_consent','accepted');
  hideCookieBar();
}
function rejectCookies(){
  localStorage.setItem('cookie_consent','rejected');
  hideCookieBar();
}
function hideCookieBar(){
  const bar=document.getElementById('cookie-bar');
  bar.style.transition='all .4s var(--ease)';
  bar.style.opacity='0';
  bar.style.transform='translateX(-50%) translateY(20px)';
  setTimeout(()=>bar.classList.add('hidden'),400);
}

// ─── BANER ────────────────────────────────────────────────────
function closeBaner(){
  const b=document.getElementById('baner');
  b.classList.add('baner-hidden');
  document.getElementById('nav').style.top='0';
  document.documentElement.style.setProperty('--baner','0px');
}

// ─── UTILS ────────────────────────────────────────────────────
function esc(s){ const d=document.createElement('div'); d.textContent=s; return d.innerHTML; }

// ─── COMPARE ──────────────────────────────────────────────────
function toggleCompare(id, btn) {
  const idx = storeState.compare.indexOf(id);
  if (idx !== -1) {
    storeState.compare.splice(idx, 1);
  } else {
    if (storeState.compare.length >= 3) { notify('Możesz porównać maksymalnie 3 produkty', 'err'); return; }
    storeState.compare.push(id);
  }
  document.querySelectorAll('[data-cmp-id]').forEach(b => {
    b.classList.toggle('on', storeState.compare.includes(b.dataset.cmpId));
  });
  updateCmpBar();
}

function updateCmpBar() {
  const n = storeState.compare.length;
  document.getElementById('cmp-count').textContent = n;
  const openBtn = document.getElementById('cmp-open-btn');
  const canOpen = n >= 2;
  openBtn.style.opacity = canOpen ? '1' : '0.5';
  openBtn.style.pointerEvents = canOpen ? 'all' : 'none';
  [0,1,2].forEach(i => {
    const slot = document.getElementById('cmp-slot-' + i);
    const id = storeState.compare[i];
    const p = id ? storeState.products.find(x => x.id === id) : null;
    slot.classList.toggle('filled', !!p);
    if (p) {
      slot.innerHTML = `<div class="cmp-slot-inner">${p.image ? `<img src="${p.image}" alt="">` : '<span style="font-size:22px">📦</span>'}</div><div class="cmp-bar-slot-rm" onclick="event.stopPropagation();toggleCompare('${p.id}')">✕</div>`;
    } else {
      slot.innerHTML = `<div class="cmp-slot-inner"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity:.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></div>`;
    }
  });
  document.getElementById('cmp-bar').classList.toggle('on', n > 0);
}

function clearCompare() {
  storeState.compare = [];
  document.querySelectorAll('[data-cmp-id]').forEach(b => b.classList.remove('on'));
  updateCmpBar();
}

function openComparison() {
  if (storeState.compare.length < 2) { notify('Wybierz co najmniej 2 produkty', 'err'); return; }
  renderComparison();
  document.getElementById('cmp-modal-bg').classList.add('on');
}

function closeComparison() {
  document.getElementById('cmp-modal-bg').classList.remove('on');
}

function renderComparison() {
  const prods = storeState.compare.map(id => storeState.products.find(p => p.id === id)).filter(Boolean);
  const cols = [...prods];
  while (cols.length < 3) cols.push(null);
  const td = (p, fn) => p ? `<td>${fn(p)}</td>` : `<td class="cmp-empty-td">—</td>`;

  let h = `<div style="overflow-x:auto"><table class="cmp-table"><thead><tr><th></th>`;
  cols.forEach(p => {
    h += p
      ? `<td><div class="cmp-col-head"><div class="cmp-col-img">${p.image ? `<img src="${esc(p.image)}" alt="">` : '📦'}</div><div class="cmp-col-name">${esc(p.title)}</div><div class="cmp-col-cat">${p.category || 'Ogólne'}</div></div></td>`
      : `<td></td>`;
  });
  h += `</tr></thead><tbody>`;

  h += `<tr><th>Cena</th>` + cols.map(p => td(p, x => `<span class="cmp-price-cell">${Number(x.price).toFixed(2)} zł</span>`)).join('') + `</tr>`;
  h += `<tr><th>Kategoria</th>` + cols.map(p => td(p, x => x.category || 'Ogólne')).join('') + `</tr>`;
  h += `<tr><th>Dostępność</th>` + cols.map(p => td(p, x => {
    const ok = (x.inventory || 0) > 0;
    return `<span class="cmp-stock-badge ${ok?'cmp-in':'cmp-out'}">${ok?'Dostępny':'Niedostępny'}</span>`;
  })).join('') + `</tr>`;
  h += `<tr><th>Opis</th>` + cols.map(p => td(p, x => `<div class="cmp-desc-cell">${esc(x.description || 'Brak opisu.')}</div>`)).join('') + `</tr>`;
  h += `<tr><th>Akcja</th>` + cols.map(p => p
    ? `<td><button class="btn btn-p btn-sm" onclick="addToCart('${p.id}');closeComparison()">Dodaj do koszyka</button></td>`
    : `<td></td>`).join('') + `</tr>`;

  h += `</tbody></table></div>`;
  document.getElementById('cmp-table-wrap').innerHTML = h;
}

document.getElementById('cmp-modal-bg').addEventListener('click', function(e) {
  if (e.target === this) closeComparison();
});

// ─── KEYBOARD ─────────────────────────────────────────────────
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){ closeModal(); closeCart(); closeComparison(); }
});
