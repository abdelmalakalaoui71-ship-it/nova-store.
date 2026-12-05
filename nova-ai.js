/* NOVA AI — connected to the real NOVA STORE catalog and cart.
   No API key is used here: this is a local catalog-aware shopping assistant. */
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
      <div class="nova-ai-note" id="nova-ai-note">Suggestions are based on the NOVA STORE catalog.</div>
    </section>
    <button class="nova-ai-launch" id="nova-ai-open" aria-expanded="false" aria-controls="nova-ai-panel">
      <span class="nova-ai-orb">✦</span><span>NOVA AI</span>
    </button>`;
  document.body.appendChild(root);

  const $ = id => document.getElementById(id);
  const panel = $('nova-ai-panel'), feed = $('nova-ai-feed'), input = $('nova-ai-input');
  let products = [];
  let greeted = false;

  // Read the storefront's actual active language. The header button shows the
  // language you can switch TO, not necessarily the language currently active.
  const language = () => {
    const pageLang = (document.documentElement.lang || '').toLowerCase();
    if (pageLang.startsWith('ar')) return 'ar';
    if (pageLang.startsWith('fr')) return 'fr';
    return 'en';
  };
  const t = (ar, fr, en) => language() === 'ar' ? ar : language() === 'fr' ? fr : en;

  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function addMessage(text, who='bot', extraHTML='') {
    const el = document.createElement('div');
    el.className = 'nova-ai-msg ' + who;
    el.textContent = text;
    feed.appendChild(el);
    if (extraHTML) {
      const extra = document.createElement('div');
      extra.innerHTML = extraHTML;
      feed.appendChild(extra);
    }
    feed.scrollTop = feed.scrollHeight;
  }

  function suggestions() {
    const wrap = document.createElement('div');
    wrap.className = 'nova-ai-suggestions';
    [
      [t('اقترح لي منتجات','Suggère-moi des articles','Recommend products'), 'recommend'],
      [t('أبحث عن جاكيت','Je cherche une veste','I need a jacket'), 'jacket'],
      [t('منتجات أقل من 300 DH','Articles à moins de 300 DH','Products under 300 DH'), 'under 300']
    ].forEach(([label, value]) => {
      const b = document.createElement('button');
      b.className = 'nova-ai-suggestion';
      b.textContent = label;
      b.addEventListener('click', () => handle(value, label));
      wrap.appendChild(b);
    });
    feed.appendChild(wrap);
  }

  function cartAdd(product) {
    try {
      if (typeof Store === 'undefined' || typeof Store.getCart !== 'function' || typeof Store.saveCart !== 'function') return false;
      const cart = Store.getCart();
      const color = (product.colors && product.colors[0]) || 'black';
      const size = (product.sizes && product.sizes[0]) || 'M';
      const existing = cart.find(item => item.sku === product.sku && item.color === color && item.size === size);
      if (existing) existing.qty += 1;
      else cart.push({sku: product.sku, color, size, qty: 1});
      Store.saveCart(cart);
      const count = document.getElementById('count');
      if (count) count.textContent = cart.reduce((sum, item) => sum + item.qty, 0);
      return true;
    } catch (e) {
      return false;
    }
  }

  function productCards(list) {
    return list.slice(0, 4).map(p => {
      const sku = escapeHTML(p.sku);
      const name = escapeHTML(p.name);
      const price = Number(p.price) || 0;
      const href = '#/product/' + encodeURIComponent(p.sku);
      return `<div class="nova-ai-product">
        <div><strong>${name}</strong><small>${price} DH · ${sku}</small></div>
        <a href="${href}">${t('التفاصيل','Détails','Details')}</a>
        <button type="button" class="nova-ai-suggestion" data-nova-add="${sku}">${t('أضف للسلة','Ajouter','Add')}</button>
      </div>`;
    }).join('');
  }

  function normalize(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function findMatches(query) {
    const q = normalize(query);
    let list = products.slice();
    const priceMatch = q.match(/(?:under|below|less than|moins de|inferieur a|أقل من|تحت)\s*(\d{2,4})/) ||
                       q.match(/(\d{2,4})\s*(?:dh|درهم)/);
    let maxPrice = priceMatch ? Number(priceMatch[1]) : null;
    if (/jacket|vest|veste|جاكيت|سترة/.test(q)) list = list.filter(p => p.cat === 'jackets');
    else if (/pant|trouser|pantalon|سروال|بنطلون/.test(q)) list = list.filter(p => p.cat === 'pants');
    else if (/set|ensemble|طقم/.test(q)) list = list.filter(p => p.cat === 'sets');
    else if (/shirt|top|haut|قمصان|قميص/.test(q)) list = list.filter(p => p.cat === 'tops');
    if (maxPrice !== null) list = list.filter(p => Number(p.price) <= maxPrice);
    if (/cheap|cheapest|moins cher|الأرخص|رخيص/.test(q)) list.sort((a,b) => Number(a.price)-Number(b.price));
    else list.sort((a,b) => Number(a.price)-Number(b.price));
    return list.slice(0, 4);
  }

  function handle(raw, shownText) {
    const query = String(raw || '').trim();
    if (!query) return;
    addMessage(shownText || query, 'user');
    const q = normalize(query);
    let reply = '', matches = [];

    if (/^(hi|hello|bonjour|salut|مرحبا|السلام|اهلا)/.test(q)) {
      reply = t('أهلاً بك في NOVA STORE! أخبرني بنوع الملابس أو ميزانيتك وسأقترح لك منتجات من المتجر.',
                'Bienvenue chez NOVA STORE ! Indiquez le type de vêtement ou votre budget.',
                'Welcome to NOVA STORE! Tell me what kind of clothing you want or your budget.');
    } else if (/delivery|livraison|توصيل|الشحن/.test(q)) {
      reply = t('التوصيل متوفر لجميع مدن المغرب حسب سياسة المتجر، والدفع عند الاستلام.',
                'La livraison est disponible dans les villes du Maroc, avec paiement à la livraison.',
                'Delivery is available across Moroccan cities, with cash on delivery.');
    } else if (/size|taille|مقاس|قياس/.test(q)) {
      reply = t('المقاسات المتوفرة تختلف حسب المنتج. افتح صفحة المنتج لرؤية المقاسات والألوان المتاحة.',
                'Les tailles disponibles dépendent de l’article. Ouvrez sa fiche pour voir les tailles et couleurs.',
                'Available sizes depend on the product. Open its page to see the available sizes and colors.');
    } else if (/compare|قارن|مقارنة/.test(q)) {
      const found = products.filter(p => q.includes(normalize(p.sku)) || q.includes(normalize(p.name)));
      matches = found.slice(0, 4);
      reply = matches.length
        ? t('هذه المنتجات التي وجدتها للمقارنة. راجع السعر والخيارات أدناه.',
            'Voici les articles trouvés pour la comparaison. Consultez leurs prix et options ci-dessous.',
            'Here are the products I found to compare. Check their prices and options below.')
        : t('اكتب رمزي المنتجين مثل NV001 وNV003 لأقارن بينهما.',
            'Saisissez les références des deux articles, par exemple NV001 et NV003.',
            'Enter the two product codes, such as NV001 and NV003.');
    } else {
      matches = findMatches(q);
      if (matches.length) {
        reply = t('وجدت هذه المنتجات في كتالوج NOVA STORE حسب طلبك:',
                  'J’ai trouvé ces articles dans le catalogue NOVA STORE :',
                  'I found these items in the NOVA STORE catalog:');
      } else {
        reply = t('لم أجد منتجاً يطابق طلبك. جرّب: جاكيت، سروال، طقم، أو اكتب ميزانيتك مثل 300 DH.',
                  'Aucun article correspondant. Essayez : veste, pantalon, ensemble, ou indiquez votre budget, par exemple 300 DH.',
                  'I couldn’t find a matching item. Try: jacket, pants, set, or enter your budget, such as 300 DH.');
      }
    }
    addMessage(reply, 'bot', matches.length ? productCards(matches) : '');
  }

  async function loadCatalog() {
    try {
      // Store is a top-level lexical binding in app.js (not window.Store).
      if (typeof Store !== 'undefined' && typeof Store.getProducts === 'function') {
        const data = await Store.getProducts();
        products = Array.isArray(data) ? data : [];
      }
    } catch (error) {
      products = [];
    }
  }

  function syncLanguage() {
    $('nova-ai-status').textContent = t('مساعدك الشخصي للتسوق','Votre assistant shopping personnel','Your personal shopping assistant');
    $('nova-ai-note').textContent = t('الاقتراحات مبنية على منتجات وأسعار NOVA STORE.','Suggestions basées sur les produits et prix de NOVA STORE.','Suggestions use NOVA STORE products and prices.');
    input.placeholder = t('اسألني عن منتج...','Posez une question sur un article...','Ask me about a product...');
    if (greeted) {
      feed.innerHTML = '';
      welcome();
    }
  }

  function welcome() {
    addMessage(t('مرحباً بك! ✨ أنا NOVA AI. أستطيع مساعدتك في العثور على الملابس المناسبة حسب النوع والميزانية.',
                 'Bienvenue ! ✨ Je suis NOVA AI. Je peux vous aider à trouver des vêtements selon le type et le budget.',
                 'Welcome! ✨ I’m NOVA AI. I can help you find clothing by type and budget.'));
    suggestions();
    greeted = true;
  }

  function openPanel() {
    panel.hidden = false;
    $('nova-ai-open').setAttribute('aria-expanded', 'true');
    syncLanguage();
    if (!greeted) welcome();
    loadCatalog();
    setTimeout(() => input.focus(), 40);
  }
  function closePanel() {
    panel.hidden = true;
    $('nova-ai-open').setAttribute('aria-expanded', 'false');
    $('nova-ai-open').focus();
  }

  $('nova-ai-open').addEventListener('click', openPanel);
  $('nova-ai-close').addEventListener('click', closePanel);
  $('nova-ai-send').addEventListener('click', () => {
    handle(input.value);
    input.value = '';
    input.focus();
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('nova-ai-send').click();
    }
  });
  feed.addEventListener('click', e => {
    const btn = e.target.closest('[data-nova-add]');
    if (!btn) return;
    const p = products.find(item => String(item.sku) === btn.dataset.novaAdd);
    if (!p) return;
    if (cartAdd(p)) {
      btn.textContent = t('تمت الإضافة ✓','Ajouté ✓','Added ✓');
      btn.disabled = true;
    } else {
      addMessage(t('تعذرت الإضافة للسلة. افتح صفحة المنتج واختر المقاس واللون.','Ajout impossible. Ouvrez la fiche produit et choisissez la taille et la couleur.','Could not add it. Open the product page and choose a size and color.'));
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panel.hidden) closePanel();
  });

  // The storefront changes documentElement.lang when the visitor switches language.
  // Observe it so an already-open assistant updates immediately.
  new MutationObserver(() => {
    if (!panel.hidden) syncLanguage();
  }).observe(document.documentElement, {attributes:true, attributeFilter:['lang']});

  loadCatalog();
  syncLanguage();
})();
