/* NOVA STORE — app.js (storefront + shared data layer, vanilla JS) */
const CONFIG = {
  WHATSAPP: '212698800351',        // <- change: country code + number, no "+"
  // Paste from Supabase > Project Settings > API (the "anon public" key is safe to publish
  // because Row Level Security only lets visitors INSERT orders, never read them).
  // Leave empty to run in local demo mode (orders stay in the browser).
  SUPABASE_URL: 'https://nixsiyxvxkptxnfkhyxk.supabase.co',
  SUPABASE_KEY: 'sb_publishable_NrTwQw7E0Imvm2TjjEBMkA_xD5OE_39',
  ADMIN_PASSWORD: 'nova2026'       // local demo mode only; ignored once Supabase is set
};

/* ---------- Demo data (fictional). Images are generated placeholders; set p.image to use real ones ---------- */
const SEED = [  // n = number of photos: images/<SKU>-1.jpg ... images/<SKU>-n.jpg
  {sku:'NV001',name:'NOVA Henley Long Sleeve',price:119,cat:'tops',colors:['black','white','grey','brown','burgundy','olive'],sizes:['S','M','L','XL'],n:5},
  {sku:'NV002',name:'NOVA Zip Hoodie Set',price:349,cat:'sets',colors:['black','navy'],sizes:['S','M','L','XL'],n:2},
  {sku:'NV006',name:'NOVA Oversize Leather Jacket',price:499,cat:'jackets',colors:['olive','brown'],sizes:['M','L','XL'],n:2},
  {sku:'NV008',name:'NOVA Suede Collar Jacket',price:449,cat:'jackets',colors:['black','brown'],sizes:['M','L','XL']},
  {sku:'NV003',name:'NOVA Wide Pants Zip Hem',price:199,cat:'pants',colors:['black','grey','burgundy','navy'],sizes:['S','M','L','XL']},
  {sku:'NV004',name:'NOVA Clasp Wide Pants',price:229,cat:'pants',colors:['black','grey'],sizes:['S','M','L','XL']},
  {sku:'NV005',name:'NOVA Button Wide Pants',price:229,cat:'pants',colors:['black','grey'],sizes:['S','M','L','XL']},
  {sku:'NV007',name:'NOVA Funnel Neck Leather Jacket',price:549,cat:'jackets',colors:['beige'],sizes:['M','L','XL']},
  {sku:'NV009',name:'NOVA Washed Denim Jacket',price:399,cat:'jackets',colors:['black'],sizes:['M','L','XL']},
  {sku:'NV010',name:'NOVA Wool Zip Jacket',price:429,cat:'jackets',colors:['brown','grey','navy','black'],sizes:['M','L','XL']}
];
const SEED_V = 2; // bump this whenever SEED changes so browsers drop their old cached list
const COLORS = {black:['#1a1a1a','أسود','Noir'],white:['#f4f4f2','أبيض','Blanc'],grey:['#9a9a9a','رمادي','Gris'],navy:['#1f2a44','كحلي','Bleu nuit'],brown:['#5a3a2a','بني','Marron'],burgundy:['#6b1f2a','عنابي','Bordeaux'],olive:['#4a5a2f','زيتي','Olive'],beige:['#b9a98a','بيج','Beige']};
const CATS = {tops:['قمصان','Hauts'],sets:['أطقم','Ensembles'],pants:['سراويل','Pantalons'],jackets:['جاكيتات','Vestes']};
const STATUSES = ['New','Confirmed','Shipped','Completed','Cancelled'];

/* ---------- Store: the ONLY place that touches localStorage.
   To move to Supabase/Firebase later, rewrite these async methods and nothing else. ---------- */
const Store = {
  _g(k, d){ try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
  _s(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { alert('Storage full: use smaller images.'); } },
  async getProducts(){
    let p = this._g('nova_products');
    if (!p || this._g('nova_seed_v') !== SEED_V) { p = SEED; this._s('nova_products', p); this._s('nova_seed_v', SEED_V); this._s('nova_cart', []); }
    return p;
  },
  async saveProducts(p){ this._s('nova_products', p); },
  _h(tok){ // new-style "sb_publishable_" keys are not JWTs, so they go in apikey only
    const h = {apikey:CONFIG.SUPABASE_KEY, 'Content-Type':'application/json'};
    const bearer = tok || (CONFIG.SUPABASE_KEY.startsWith('eyJ') ? CONFIG.SUPABASE_KEY : '');
    if (bearer) h.Authorization = 'Bearer ' + bearer; return h;
  },
  async addOrder(o){ // customers: goes straight to the database, no WhatsApp step
    if (CONFIG.SUPABASE_URL) {
      const r = await fetch(CONFIG.SUPABASE_URL + '/rest/v1/orders', {method:'POST', headers:{...this._h(), Prefer:'return=minimal'},
        body:JSON.stringify({id:o.id, customer:o.customer, items:o.items, total:o.total, status:o.status})});
      if (!r.ok) throw new Error('order failed ' + r.status);
      return;
    }
    const a = this._g('nova_orders', []); a.unshift(o); this._s('nova_orders', a);
  },
  async getOrders(){ // admin only: needs the logged-in token
    if (CONFIG.SUPABASE_URL) {
      const r = await fetch(CONFIG.SUPABASE_URL + '/rest/v1/orders?order=created_at.desc', {headers:this._h(sessionStorage.getItem('nova_tok'))});
      if (!r.ok) throw new Error('read failed ' + r.status);
      return (await r.json()).map(o => ({...o, date:o.created_at}));
    }
    return this._g('nova_orders', []);
  },
  async setStatus(id, status){
    if (CONFIG.SUPABASE_URL) {
      const r = await fetch(CONFIG.SUPABASE_URL + '/rest/v1/orders?id=eq.' + encodeURIComponent(id), {method:'PATCH', headers:this._h(sessionStorage.getItem('nova_tok')), body:JSON.stringify({status})});
      if (!r.ok) throw new Error('update failed ' + r.status);
      return;
    }
    const a = this._g('nova_orders', []); const o = a.find(x => x.id === id); if (o) o.status = status; this._s('nova_orders', a);
  },
  async login(email, password){ // admin login through Supabase Auth
    const r = await fetch(CONFIG.SUPABASE_URL + '/auth/v1/token?grant_type=password', {method:'POST', headers:this._h(), body:JSON.stringify({email, password})});
    if (!r.ok) return false;
    sessionStorage.setItem('nova_tok', (await r.json()).access_token); return true;
  },
  getCart(){ return this._g('nova_cart', []); },
  saveCart(c){ this._s('nova_cart', c); }
};

/* ---------- Helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ph = p => { // placeholder product image (inline SVG)
  const c = COLORS[p.colors?.[0]]?.[0] || '#999';
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><rect width="400" height="500" fill="#ecece8"/><circle cx="200" cy="230" r="110" fill="${c}"/><text x="200" y="440" font-family="sans-serif" font-size="22" text-anchor="middle" fill="#7A7A7A">${esc(p.name)}</text></svg>`);
};
// Product photos: images/<SKU>-<n>.jpg; falls back to a generated placeholder if a file is missing.
const img = (p, i = 1) => (i === 1 && p.image) ? p.image : 'images/' + p.sku + '-' + i + '.jpg';
function imgFail(el) { el.onerror = null; el.src = el.dataset.fb; }

/* ======================= STOREFRONT ======================= */
if ($('#app')) {
  let lang = localStorage.getItem('nova_lang') || 'ar';
  let P = [], sel = {}, lastOrder = null, lastKey = null, F = {q:'', cat:'', max:600};
  const ai = () => lang === 'ar' ? 0 : 1;
  // Translations: key: [Arabic, French]
  const T = {
    shop:['المتجر','Boutique'],about:['من نحن','À propos'],contact:['تواصل معنا','Contact'],faq:['الأسئلة الشائعة','FAQ'],
    cart:['السلة','Panier'],checkout:['إتمام الطلب','Commande'],shopNow:['تسوق الآن','Acheter'],
    heroSub:['اكتشف أسلوبك مع NOVA. ملابس شبابية بتصاميم عصرية تجمع بين الراحة والأناقة.','Découvrez votre style avec NOVA : des vêtements jeunes aux designs modernes, entre confort et élégance.'],
    featured:['الأكثر طلباً','Sélection'],search:['ابحث عن منتج…','Rechercher…'],allCats:['كل الفئات','Toutes les catégories'],
    maxPrice:['أقصى سعر','Prix max'],add:['أضف إلى السلة','Ajouter au panier'],color:['اللون','Couleur'],size:['المقاس','Taille'],
    qty:['الكمية','Quantité'],total:['المجموع','Total'],empty:['السلة فارغة. ابدأ بالتسوق.','Panier vide. Commencez vos achats.'],
    none:['لا توجد منتجات مطابقة.','Aucun produit trouvé.'],remove:['حذف','Supprimer'],added:['تمت الإضافة ✓','Ajouté ✓'],
    name:['الاسم الكامل','Nom complet'],phone:['رقم الهاتف','Téléphone'],city:['المدينة','Ville'],address:['العنوان','Adresse'],
    product:['المنتجات','Produits'],place:['تأكيد الطلب','Confirmer la commande'],required:['املأ جميع الحقول.','Remplissez tous les champs.'],
    sent:['تم استلام طلبك ✓ سنتصل بك قريباً لتأكيد التوصيل.','Commande reçue ✓ Nous vous appellerons pour confirmer la livraison.'],fail:['تعذر إرسال الطلب. تحقق من الاتصال وحاول مجدداً.','Échec de l’envoi. Vérifiez votre connexion et réessayez.'],thanks:['تم تسجيل طلبك!','Commande enregistrée !'],waBtn:['أكّد الطلب عبر WhatsApp','Confirmer via WhatsApp'],
    delivery:['التوصيل متوفر لجميع مدن المغرب. يتم تأكيد الطلب عبر الهاتف أو WhatsApp، والدفع عند الاستلام.','Livraison dans toutes les villes du Maroc. Commande confirmée par téléphone ou WhatsApp, paiement à la livraison.'],
    aboutEn:['NOVA STORE is a Moroccan streetwear brand created for those who express themselves through fashion. Our mission is to make modern style accessible to everyone.','NOVA STORE est une marque marocaine de streetwear pour ceux qui s’expriment par la mode. Notre mission : rendre le style moderne accessible à tous.'],
    demo:['جميع المنتجات والأسعار والمخزون افتراضية ومخصصة للتدريب.','Produits, prix et stock fictifs, à des fins de formation.'],
    send:['إرسال عبر WhatsApp','Envoyer via WhatsApp'],msg:['رسالتك','Votre message'],
    q1:['كيف أطلب؟','Comment commander ?'],a1:['أضف المنتجات إلى السلة، املأ نموذج الطلب، ثم أكّد عبر WhatsApp.','Ajoutez au panier, remplissez le formulaire, puis confirmez via WhatsApp.'],
    q2:['كيف أدفع؟','Comment payer ?'],a2:['الدفع عند الاستلام.','Paiement à la livraison.'],
    q3:['هل التوصيل لمدينتي؟','Livrez-vous ma ville ?'],a3:['نعم، لجميع مدن المغرب.','Oui, dans toutes les villes du Maroc.'],
    q4:['كيف أختار المقاس؟','Quelle taille choisir ?'],a4:['قصّاتنا واسعة (Oversize). اختر مقاسك المعتاد أو مقاساً أصغر لمظهر أقل اتساعاً.','Nos coupes sont oversize : prenez votre taille habituelle, ou une taille en dessous pour moins d’ampleur.']
  };
  const t = k => T[k][ai()];
  const cname = c => COLORS[c]?.[ai() + 1] || c;
  const money = n => n + ' DH';

  const cart = () => Store.getCart();
  const lineTotal = l => (P.find(p => p.sku === l.sku)?.price || 0) * l.qty;
  const cartTotal = () => cart().reduce((s, l) => s + lineTotal(l), 0);

  const card = p => `<a class="card" href="#/product/${p.sku}"><img loading="lazy" src="${img(p)}" data-sku="${p.sku}" data-fb="${ph(p)}" onerror="imgFail(this)" alt="${esc(p.name)}"><h3>${esc(p.name)}</h3><p>${money(p.price)}</p></a>`;
  const gridHtml = () => {
    const l = P.filter(p => p.name.toLowerCase().includes(F.q.toLowerCase()) && (!F.cat || p.cat === F.cat) && p.price <= F.max);
    return l.length ? l.map(card).join('') : `<p>${t('none')}</p>`;
  };

  /* ---- Views: each returns [title, html] ---- */
  const V = {
    home: () => [ 'NOVA STORE — Wear Your Identity', `
      <div class="hero"><div class="in"><div class="word" aria-hidden="true">NOVA</div>
      <h1>Discover Your Style</h1><p>${t('heroSub')}</p><a class="btn" href="#/shop">${t('shopNow')}</a></div></div>
      <section><h2>${t('featured')}</h2><div class="grid">${P.slice(0, 4).map(card).join('')}</div></section>`],
    shop: () => [ t('shop') + ' — NOVA STORE', `<section><h2>${t('shop')}</h2>
      <div class="filters"><input id="q" type="search" placeholder="${t('search')}" value="${esc(F.q)}" aria-label="${t('search')}">
      <select id="cat" aria-label="${t('allCats')}"><option value="">${t('allCats')}</option>${Object.keys(CATS).map(c => `<option value="${c}" ${F.cat === c ? 'selected' : ''}>${CATS[c][ai()]}</option>`).join('')}</select>
      <label class="muted">${t('maxPrice')}: <b id="mv">${F.max}</b> DH<input id="max" type="range" min="50" max="600" step="10" value="${F.max}"></label></div>
      <div class="grid" id="grid">${gridHtml()}</div></section>`],
    product: id => {
      const p = P.find(x => x.sku === id); if (!p) return V.shop();
      if (sel.sku !== id) sel = {sku:id, color:p.colors[0], size:p.sizes.length === 1 ? p.sizes[0] : '', qty:1};
      return [ p.name + ' — NOVA STORE', `<section class="pd"><div><img id="mainimg" class="pimg" src="${img(p, sel.i || 1)}" data-fb="${ph(p)}" onerror="imgFail(this)" alt="${esc(p.name)}">${(p.n || 1) > 1 ? '<div class="opts">' + [...Array(p.n)].map((_, k) => `<button class="opt" data-act="thumb" data-v="${k + 1}" aria-label="${k + 1}" aria-pressed="${(sel.i || 1) === k + 1}"><img class="th" loading="lazy" src="${img(p, k + 1)}" alt=""></button>`).join('') + '</div>' : ''}</div>
      <div><h1>${esc(p.name)}</h1><p class="stat">${money(p.price)}</p><p class="muted">SKU: ${esc(p.sku)}</p>
      <h2 style="font-size:1rem;margin-top:1rem">${t('color')}</h2><div class="opts">${p.colors.map(c => `<button class="opt" data-act="color" data-v="${c}" aria-pressed="${sel.color === c}"><span class="dot" style="background:${COLORS[c]?.[0]}"></span>${cname(c)}</button>`).join('')}</div>
      <h2 style="font-size:1rem">${t('size')}</h2><div class="opts">${p.sizes.map(s => `<button class="opt" data-act="size" data-v="${s}" aria-pressed="${sel.size === s}">${s}</button>`).join('')}</div>
      <p class="qty">${t('qty')}: <button data-act="sq" data-v="-1" aria-label="-">−</button> <b>${sel.qty}</b> <button data-act="sq" data-v="1" aria-label="+">+</button></p><br>
      <button class="btn" data-act="add">${t('add')}</button> <span id="msg" class="muted" role="status"></span>
      <p class="muted" style="margin-top:1rem">${t('delivery')}</p></div></section>`];
    },
    cart: () => { const c = cart(); return [ t('cart') + ' — NOVA STORE', `<section><h2>${t('cart')}</h2>` + (c.length ? c.map((l, i) => { const p = P.find(x => x.sku === l.sku); if (!p) return '';
      return `<div class="line"><img src="${img(p)}" data-sku="${p.sku}" data-fb="${ph(p)}" onerror="imgFail(this)" alt="${esc(p.name)}"><div class="grow"><b>${esc(p.name)}</b><br><span class="muted">${cname(l.color)} / ${esc(l.size)}</span><br>${money(p.price)}</div>
      <div class="qty"><button data-act="cq" data-i="${i}" data-v="-1" aria-label="-">−</button> ${l.qty} <button data-act="cq" data-i="${i}" data-v="1" aria-label="+">+</button></div>
      <button class="opt" data-act="rm" data-i="${i}">${t('remove')}</button></div>`; }).join('') +
      `<p class="stat" style="margin:1rem 0">${t('total')}: ${money(cartTotal())}</p><a class="btn" href="#/checkout">${t('checkout')}</a>` : `<p>${t('empty')}</p>`) + `</section>`]; },
    checkout: () => {
      if (lastOrder) { const o = lastOrder; return [ t('checkout'), `<section class="box" style="max-width:560px;margin:2rem auto"><h2>${t('thanks')}</h2><p>#${o.id} — ${money(o.total)}</p><p>${t('sent')}</p><br><a class="btn" href="#/shop">${t('shop')}</a></section>`]; }
      const c = cart(); if (!c.length) return V.cart();
      return [ t('checkout') + ' — NOVA STORE', `<section style="max-width:560px"><h2>${t('checkout')}</h2>
      <form id="co" novalidate>
      <div><label for="n">${t('name')}</label><input id="n" autocomplete="name" required></div>
      <div><label for="ph">${t('phone')}</label><input id="ph" type="tel" autocomplete="tel" required></div>
      <div><label for="ct">${t('city')}</label><input id="ct" required></div>
      <div><label for="ad">${t('address')}</label><textarea id="ad" rows="2" required></textarea></div>
      <div class="box"><b>${t('product')}</b>${c.map(l => { const p = P.find(x => x.sku === l.sku); return `<p>${esc(p?.name)} — ${cname(l.color)} / ${esc(l.size)} × ${l.qty}</p>`; }).join('')}<p class="stat">${t('total')}: ${money(cartTotal())}</p></div>
      <p class="err" id="err" role="alert"></p><button class="btn">${t('place')}</button></form></section>`]; },
    about: () => [ t('about') + ' — NOVA STORE', `<section style="max-width:700px"><h2>${t('about')}</h2><p>${T.aboutEn[1] && 'NOVA STORE is a Moroccan streetwear brand created for those who express themselves through fashion. Our mission is to make modern style accessible to everyone.'}</p><br><p class="muted">${t('aboutEn')}</p><br><p>${t('delivery')}</p></section>`],
    contact: () => [ t('contact') + ' — NOVA STORE', `<section style="max-width:560px"><h2>${t('contact')}</h2><p>Tetouan, Morocco · +212 698 800 351</p><br>
      <form id="cf"><label for="m">${t('msg')}</label><textarea id="m" rows="4" required></textarea><button class="btn wa">${t('send')}</button></form></section>`],
    faq: () => [ 'FAQ — NOVA STORE', `<section style="max-width:700px"><h2>${t('faq')}</h2>${[1,2,3,4].map(i => `<details><summary>${t('q'+i)}</summary><p>${t('a'+i)}</p></details>`).join('')}</section>`]
  };

  function waMsg(o) { // well-formatted WhatsApp order message
    return `*NOVA STORE — New order #${o.id}*\n\nName: ${o.customer.name}\nPhone: ${o.customer.phone}\nCity: ${o.customer.city}\nAddress: ${o.customer.address}\n\nItems:\n` +
      o.items.map(i => `• ${i.name} (${i.sku}) — ${i.color} / ${i.size} × ${i.qty} = ${i.price * i.qty} DH`).join('\n') + `\n\n*Total: ${o.total} DH*\nPayment: Cash on delivery`;
  }

  async function render() {
    P = await Store.getProducts();
    const [r, id] = location.hash.replace('#/', '').split('/');
    if (r !== 'checkout') lastOrder = null;
    const [title, html] = (V[r || 'home'] || V.home)(id);
    $('#app').innerHTML = html; document.title = title;
    const d = $('meta[name=description]'); if (d && r === 'about') d.content = T.aboutEn[0] || '';
    $('#count').textContent = cart().reduce((s, l) => s + l.qty, 0);
    document.querySelectorAll('[data-i]').forEach(e => e.textContent = t(e.dataset.i));
    if (lastKey !== location.hash) { window.scrollTo(0, 0); lastKey = location.hash; } // don't jump to top when picking a size
  }

  function setLang(l) {
    lang = l; localStorage.setItem('nova_lang', l);
    document.documentElement.lang = l; document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr'; // flips layout
    $('#lang').textContent = l === 'ar' ? 'FR' : 'AR'; render();
  }

  /* ---- Events (delegated, so re-rendering never breaks them) ---- */
  $('#app').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act, v = b.dataset.v, c = cart();
    if (a === 'thumb') { sel.i = +v; const p = P.find(x => x.sku === sel.sku); $('#mainimg').src = img(p, sel.i); b.parentNode.querySelectorAll('[data-act=thumb]').forEach(t => t.setAttribute('aria-pressed', t === b)); return; }
    if (a === 'color') { sel.color = v; render(); }
    if (a === 'size') { sel.size = v; render(); }
    if (a === 'sq') { sel.qty = Math.max(1, sel.qty + +v); render(); }
    if (a === 'add') {
      if (!sel.size) { $('#msg').textContent = t('size') + ' ?'; return; }
      const ex = c.find(l => l.sku === sel.sku && l.color === sel.color && l.size === sel.size);
      ex ? ex.qty += sel.qty : c.push({sku:sel.sku, color:sel.color, size:sel.size, qty:sel.qty});
      Store.saveCart(c); $('#count').textContent = c.reduce((s, l) => s + l.qty, 0); $('#msg').textContent = t('added');
    }
    if (a === 'cq') { c[b.dataset.i].qty += +v; if (c[b.dataset.i].qty < 1) c.splice(b.dataset.i, 1); Store.saveCart(c); render(); }
    if (a === 'rm') { c.splice(b.dataset.i, 1); Store.saveCart(c); render(); }
  });
  $('#app').addEventListener('input', e => { // live search/filter without losing focus
    if (e.target.id === 'q') F.q = e.target.value;
    if (e.target.id === 'cat') F.cat = e.target.value;
    if (e.target.id === 'max') { F.max = +e.target.value; $('#mv').textContent = F.max; }
    if ($('#grid')) $('#grid').innerHTML = gridHtml();
  });
  $('#app').addEventListener('submit', async e => {
    e.preventDefault();
    if (e.target.id === 'cf') { open(`https://wa.me/${CONFIG.WHATSAPP}?text=${encodeURIComponent($('#m').value)}`, '_blank'); return; }
    if (e.target.id !== 'co') return;
    const v = id => $('#' + id).value.trim(), customer = {name:v('n'), phone:v('ph'), city:v('ct'), address:v('ad')};
    if (Object.values(customer).some(x => !x)) { $('#err').textContent = t('required'); return; }
    const items = cart().map(l => { const p = P.find(x => x.sku === l.sku); return {sku:l.sku, name:p.name, color:l.color, size:l.size, qty:l.qty, price:p.price}; });
    const o = {id:'NV-' + Date.now().toString().slice(-6), date:new Date().toISOString(), customer, items, total:cartTotal(), status:'New'};
    const btn = e.target.querySelector('button'); btn.disabled = true;
    try { await Store.addOrder(o); } catch (err) { $('#err').textContent = t('fail'); btn.disabled = false; return; }
    Store.saveCart([]); lastOrder = o; render();
  });
  $('#lang').addEventListener('click', () => setLang(lang === 'ar' ? 'fr' : 'ar'));
  window.addEventListener('hashchange', render);
  setLang(lang);
}
