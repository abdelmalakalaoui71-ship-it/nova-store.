/* NOVA AI — product-aware shopping assistant (no external AI/API key required) */
(() => {
  'use strict';
  if (document.getElementById('nova-ai-root')) return;

  const root = document.createElement('div');
  root.id = 'nova-ai-root';
  root.innerHTML = `
    <section class="nova-ai-panel" id="nova-ai-panel" role="dialog" aria-label="NOVA AI shopping assistant" aria-modal="false" hidden>
      <div class="nova-ai-top">
        <div class="nova-ai-mark">✦</div>
        <div class="nova-ai-brand"><strong>NOVA AI</strong><small id="nova-ai-status">Your personal shopping assistant</small></div>
        <button class="nova-ai-close" id="nova-ai-close" aria-label="Close NOVA AI">×</button>
      </div>
      <div class="nova-ai-feed" id="nova-ai-feed" aria-live="polite"></div>
      <div class="nova-ai-compose">
        <input id="nova-ai-input" type="text" maxlength="240" autocomplete="off" placeholder="Ask me about a product..." aria-label="Message NOVA AI">
        <button class="nova-ai-send" id="nova-ai-send" aria-label="Send message">➤</button>
      </div>
      <div class="nova-ai-note" id="nova-ai-note">Product suggestions are based on the NOVA STORE catalog.</div>
    </section>
    <button class="nova-ai-launch" id="nova-ai-open" aria-expanded="false" aria-controls="nova-ai-panel">
      <span class="nova-ai-orb">✦</span><span>NOVA AI</span>
    </button>`;
  document.body.appendChild(root);

  const $ = id => document.getElementById(id);
  const panel = $('nova-ai-panel'), feed = $('nova-ai-feed'), input = $('nova-ai-input');
  let products = [];
  let lang = localStorage.getItem('nova_lang') || 'ar';
  const isAr = () => lang === 'ar';
  const copy = (ar, fr, en) => isAr() ? ar : (lang === 'fr' ? fr : en);

  function addMessage(text, who='bot', html='') {
    const el = document.createElement('div');
    el.className = 'nova-ai-msg ' + who;
    if (html) el.innerHTML = text + html;
    else el.textContent = text;
    feed.appendChild(el);
    feed.scrollTop = feed.scrollHeight;
  }
  function productCards(list) {
    return list.slice(0,3).map(p => {
      const safeName = String(p.name || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
      return `<div class="nova-ai-product"><div><strong>${safeName}</strong><small>${Number(p.price)||0} DH · ${String(p.sku||'')}</small></div><a href="#/product/${encodeURIComponent(p.sku)}">${copy('عرض','Voir','View')}</a></div>`;
    }).join('');
  }
  function showWelcome() {
    addMessage(copy(
      'مرحباً بك في NOVA STORE! ✨ أنا NOVA AI. أخبرني بما تبحث عنه أو بميزانيتك، وسأساعدك في اختيار المنتج المناسب.',
      'Bienvenue chez NOVA STORE ! ✨ Je suis NOVA AI. Dites-moi ce que vous cherchez ou votre budget.',
      'Welcome to NOVA STORE! ✨ I’m NOVA AI. Tell me what you’re looking for or your budget.'
    ));
    const wrap = document.createElement('div');
    wrap.className = 'nova-ai-suggestions';
    [
      [copy('اقترح لي منتجاً','Suggère un article','Suggest a product'), 'suggest'],
      [copy('أبحث عن جاكيت','Je cherche une veste','I need a jacket'), 'jacket'],
      [copy('أريد شيئاً أقل من 300 DH','Moins de 300 DH','Under 300 DH'), 'budget']
    ].forEach(([label, value]) => {
      const b = document.createElement('button'); b.className='nova-ai-suggestion'; b.textContent=label;
      b.addEventListener('click', () => handle(value, label)); wrap.appendChild(b);
    });
    feed.appendChild(wrap);
  }
  function recommend(query) {
    const q = query.toLowerCase();
    let limit = null;
    const priceMatch = q.match(/(?:under|less than|moins de|أقل من|تحت)\s*(\d{2,4})/i) || q.match(/(\d{2,4})\s*(?:dh|درهم)/i);
    if (priceMatch) limit = Number(priceMatch[1]);
    let list = products.slice();
    if (/jacket|vest|veste|جاكيت|سترة/.test(q)) list = list.filter(p => p.cat === 'jackets');
    else if (/pant|trouser|pantalon|سروال/.test(q)) list = list.filter(p => p.cat === 'pants');
    else if (/set|ensemble|طقم/.test(q)) list = list.filter(p => p.cat === 'sets');
    else if (/shirt|top|haut|قميص/.test(q)) list = list.filter(p => p.cat === 'tops');
    if (limit) list = list.filter(p => Number(p.price) <= limit);
    if (/cheap|cheapest|moins cher|الأرخص/.test(q)) list.sort((a,b)=>a.price-b.price);
    else if (/expensive|premium|غالي|الأعلى/.test(q)) list.sort((a,b)=>b.price-a.price);
    return list.slice(0,3);
  }
  function handle(raw, displayText) {
    const query = String(raw || '').trim();
    if (!query) return;
    addMessage(displayText || query, 'user');
    const q = query.toLowerCase();
    let reply, matches = [];
    if (/hello|hi\b|bonjour|salut|مرحبا|السلام|أهلا/.test(q)) {
      reply = copy('أهلاً بك! هل تبحث عن جاكيت أو سروال أو طقم؟ أخبرني بميزانيتك وسأبحث لك.','Bonjour ! Vous cherchez une veste, un pantalon ou un ensemble ?','Hello! Are you looking for a jacket, pants, or a set? Tell me your budget.');
    } else if (/compare|comparez|قارن|مقارنة/.test(q)) {
      reply = copy('أرسل اسم أو رمزَي المنتجين اللذين تريد مقارنتهما، وسأعرض لك السعر والتفاصيل المتوفرة.','Envoyez les noms ou références des deux articles à comparer.','Send the names or SKUs of the two products you want to compare.');
      const skus = products.filter(p => q.includes(String(p.sku).toLowerCase()));
      if (skus.length) matches = skus;
    } else if (/delivery|livraison|توصيل|الشحن|pay|paiement|الدفع/.test(q)) {
      reply = copy('التوصيل متوفر لجميع مدن المغرب، والدفع عند الاستلام حسب معلومات المتجر.','La livraison est disponible dans les villes du Maroc, avec paiement à la livraison selon les informations du magasin.','Delivery is available across Moroccan cities, with cash on delivery according to the store information.');
    } else if (/size|taille|مقاس|قياس/.test(q)) {
      reply = copy('تختلف المقاسات حسب المنتج. افتح صفحة المنتج للاطلاع على المقاسات المتاحة (S, M, L, XL).','Les tailles disponibles dépendent de l’article. Consultez sa page produit.','Available sizes depend on the item. Open its product page to see the available sizes.');
    } else {
      matches = recommend(q);
      reply = matches.length
        ? copy('وجدت لك هذه الخيارات من كتالوج المتجر. اختر المنتج لمعرفة التفاصيل:','Voici quelques articles du catalogue qui pourraient vous convenir :','Here are a few matching items from the store catalog:')
        : copy('لم أجد تطابقاً واضحاً. جرّب كتابة نوع المنتج مثل جاكيت أو سروال، أو اذكر ميزانيتك.','Je n’ai pas trouvé de correspondance. Essayez « veste », « pantalon » ou indiquez votre budget.','I couldn’t find a clear match. Try a product type such as jacket or pants, or tell me your budget.');
    }
    addMessage(reply, 'bot', matches.length ? productCards(matches) : '');
  }
  function openPanel() {
    panel.hidden = false; $('nova-ai-open').setAttribute('aria-expanded','true');
    if (!feed.dataset.started) { feed.dataset.started='1'; showWelcome(); }
    setTimeout(()=>input.focus(),50);
  }
  function closePanel() { panel.hidden=true; $('nova-ai-open').setAttribute('aria-expanded','false'); $('nova-ai-open').focus(); }

  $('nova-ai-open').addEventListener('click', openPanel);
  $('nova-ai-close').addEventListener('click', closePanel);
  $('nova-ai-send').addEventListener('click', ()=>{ handle(input.value); input.value=''; input.focus(); });
  input.addEventListener('keydown', e=>{ if(e.key==='Enter'){ e.preventDefault(); $('nova-ai-send').click(); }});
  document.addEventListener('keydown', e=>{ if(e.key==='Escape' && !panel.hidden) closePanel(); });
  window.addEventListener('storage', e=>{ if(e.key==='nova_lang'){ lang=localStorage.getItem('nova_lang')||'ar'; } });

  async function loadProducts() {
    try {
      if (window.Store && typeof Store.getProducts === 'function') products = await Store.getProducts();
    } catch (e) { products=[]; }
  }
  loadProducts();
  $('nova-ai-status').textContent = copy('مساعدك الشخصي للتسوق','Votre assistant shopping personnel','Your personal shopping assistant');
  $('nova-ai-note').textContent = copy('الاقتراحات مبنية على منتجات NOVA STORE.','Suggestions basées sur le catalogue NOVA STORE.','Suggestions are based on the NOVA STORE catalog.');
})();
