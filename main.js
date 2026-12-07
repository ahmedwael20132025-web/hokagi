/* HOKAGI — storefront: sections, product modal, WhatsApp orders, search, 3D products */
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const API_BASE = 'https://hokagi-api-cnan53-preview.freebuff.site';
const FALLBACK_IMAGE = 'assets/ig/10-640.jpg';

const state = { products: [], settings: {} };

/* ---------- helpers ---------- */
function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const fmt = (n) => Number(n).toLocaleString('en-US');

function priceOf(product) {
  const base = Number(product.price) || 0;
  const discount = Math.min(90, Math.max(0, Number(product.discount) || 0));
  return { base, discount, final: Math.round(base * (1 - discount / 100)) };
}

function pickConfigured(products, ids, limit) {
  const visible = (products || []).filter((p) => p && p.visible !== false);
  if (!Array.isArray(ids) || !ids.length) return visible.slice(0, limit);
  const map = new Map(visible.map((p) => [String(p.id), p]));
  return ids
    .map((id) => map.get(String(id)))
    .filter(Boolean)
    .slice(0, limit);
}

function digits(value) {
  const raw = String(value || '').replace(/\D/g, '');
  if (!raw) return '201035631334';
  return raw.startsWith('0') ? '20' + raw.slice(1) : raw;
}

function waLink(message) {
  const number = digits(state.settings.whatsapp);
  return 'https://wa.me/' + number + (message ? '?text=' + encodeURIComponent(message) : '');
}

function sectionName(id) {
  const found = (state.settings.sections || []).find((s) => s.id === id);
  return found ? found.name : 'HOKAGI';
}

function toast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2600);
}

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .trim();
}

/* ---------- data ---------- */
async function fetchJson(path) {
  try {
    const res = await fetch(path + '?v=' + Math.floor(Date.now() / 30000), { cache: 'no-store' });
    if (!res.ok) throw new Error('bad status');
    return await res.json();
  } catch (_) {
    return null;
  }
}

async function loadSettings() {
  const file = (await fetchJson('data/site.json')) || {};
  return {
    ...file,
    announcement: file.announcement || {},
    sections: Array.isArray(file.sections) ? file.sections : []
  };
}

async function loadProducts() {
  const data = await fetchJson('data/products.json');
  return Array.isArray(data) ? data : [];
}

/* البيانات المنشورة من لوحة الإدارة (سيرفر المتجر) — لو مفيش، بنرجع لملفات الموقع */
async function loadRemote() {
  try {
    const res = await fetch(API_BASE + '/api/data', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    return data && Array.isArray(data.products) ? data : null;
  } catch (_) {
    return null;
  }
}

/* ---------- chrome ---------- */
function applySettings() {
  const s = state.settings;

  document.querySelectorAll('[data-wa]').forEach((el) => {
    el.setAttribute('href', waLink());
  });

  if (s.instagram) {
    document.querySelectorAll('[data-setting="instagram"]').forEach((el) => el.setAttribute('href', s.instagram));
  }
  ['phone1', 'phone2'].forEach((key) => {
    if (!s[key]) return;
    document.querySelectorAll(`[data-setting="${key}"]`).forEach((el) => {
      el.textContent = s[key];
      if (el.tagName === 'A') el.setAttribute('href', 'tel:' + String(s[key]).replace(/[^\d+]/g, ''));
    });
  });

  const year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
}

function renderAnnouncement() {
  const box = document.getElementById('announce');
  const textEl = document.getElementById('announceText');
  const linkEl = document.getElementById('announceLink');
  const conf = state.settings.announcement || {};
  if (!box || !textEl || !linkEl) return;

  const syncHeight = () => {
    const height = box.hidden ? 0 : box.offsetHeight;
    document.documentElement.style.setProperty('--announce-h', height + 'px');
  };

  if (!conf.enabled || !String(conf.text || '').trim()) {
    box.hidden = true;
    syncHeight();
    return;
  }
  textEl.textContent = conf.text;
  linkEl.setAttribute('href', conf.link || '#collection');
  box.hidden = false;
  syncHeight();
  window.addEventListener('resize', syncHeight);
}

function visibleSections() {
  return (state.settings.sections || []).filter((s) => s && s.visible !== false);
}

function productsFor(section) {
  const products = state.products.filter((p) => p && p.visible !== false);
  if (section.type === 'discounts') return products.filter((p) => priceOf(p).discount > 0);
  return products.filter((p) => p.section === section.id);
}

function renderNav() {
  const nav = document.getElementById('navLinks');
  if (!nav) return;
  const links = visibleSections().map(
    (s) => `<a href="#cat-${escapeHtml(s.id)}">${escapeHtml(s.name)}</a>`
  );
  nav.innerHTML = links.join('') + '<a href="#lookbook">اللوك بوك</a><a href="#about">البراند</a>';
}

function productCard(product, index) {
  const { base, discount, final } = priceOf(product);
  const image = escapeHtml(product.image || FALLBACK_IMAGE);
  const name = escapeHtml(product.name || 'قطعة HOKAGI');
  const badge = product.badge ? `<span class="card-badge">${escapeHtml(product.badge)}</span>` : '';
  const discountTag = discount > 0 ? `<span class="card-discount">-${discount}%</span>` : '';

  const price = base > 0
    ? `<span class="price">${fmt(final)} <small>ج.م</small>${
        discount > 0 ? ` <s>${fmt(base)}</s>` : ''
      }</span>`
    : '<span class="price price-muted">السعر على واتساب</span>';

  return `
    <article class="card" data-open="${escapeHtml(product.id)}" tabindex="0" role="button" aria-label="تفاصيل ${name}">
      <div class="card-media">
        <img src="${image}" alt="${name}" loading="lazy" />
        <span class="tag">${escapeHtml(sectionName(product.section))}</span>
        ${badge}
        ${discountTag}
        <span class="card-index">${String(index + 1).padStart(2, '0')}</span>
        <span class="card-hint">اختار المقاس واللون</span>
      </div>
      <div class="card-body">
        <h3>${name}</h3>
        <div class="card-foot">
          ${price}
          <span class="mini-link">اطلب</span>
        </div>
      </div>
    </article>`;
}

function renderSections() {
  const blocks = document.getElementById('catBlocks');
  const chips = document.getElementById('catChips');
  if (!blocks) return;

  const sections = visibleSections();
  const withProducts = sections.filter((s) => productsFor(s).length > 0);

  if (!withProducts.length) {
    blocks.innerHTML = '<p class="cards-empty">مفيش منتجات متاحة دلوقتي. افتح لوحة الإدارة وأضف أول قطعة.</p>';
    if (chips) chips.innerHTML = '';
    renderNav();
    return;
  }

  if (chips) {
    chips.innerHTML = withProducts
      .map((s) => `<a class="chip" href="#cat-${escapeHtml(s.id)}">${escapeHtml(s.name)}</a>`)
      .join('');
  }

  blocks.innerHTML = withProducts
    .map((section, sIndex) => {
      const items = productsFor(section);
      const isDiscount = section.type === 'discounts';
      return `
        <section class="cat-block${isDiscount ? ' is-discounts' : ''}" id="cat-${escapeHtml(section.id)}">
          <div class="cat-head">
            <div class="cat-title">
              <span class="cat-num">${String(sIndex + 1).padStart(2, '0')}</span>
              <div>
                <h3>${escapeHtml(section.name)}</h3>
                <p>${escapeHtml(section.note || '')}</p>
              </div>
            </div>
            <span class="cat-count">${items.length} ${items.length === 1 ? 'قطعة' : 'قطع'}</span>
          </div>
          <div class="cards">${items.map((p) => productCard(p, items.indexOf(p))).join('')}</div>
        </section>`;
    })
    .join('');

  renderNav();
}

/* ---------- product modal ---------- */
function openProduct(id) {
  const product = state.products.find((p) => String(p.id) === String(id));
  const dialog = document.getElementById('productModal');
  const inner = document.getElementById('pmInner');
  if (!product || !dialog || !inner) return;

  const { base, discount, final } = priceOf(product);
  const sizes = (product.sizes || []).filter(Boolean);
  const colors = (product.colors || []).filter((c) => c && c.name);

  const priceHtml = base > 0
    ? `<div class="pm-price">
         <span class="pm-now">${fmt(final)} <small>ج.م</small></span>
         ${discount > 0 ? `<span class="pm-old">${fmt(base)} ج.م</span><span class="pm-save">خصم ${discount}%</span>` : ''}
       </div>`
    : '<div class="pm-price"><span class="pm-now pm-ask">السعر على واتساب</span></div>';

  inner.innerHTML = `
    <button class="pm-close" type="button" data-pm-close aria-label="إغلاق">✕</button>
    <div class="pm-grid">
      <div class="pm-media">
        <img src="${escapeHtml(product.image || FALLBACK_IMAGE)}" alt="${escapeHtml(product.name || '')}" />
        ${discount > 0 ? `<span class="pm-flag">-${discount}%</span>` : ''}
      </div>
      <div class="pm-info">
        <p class="eyebrow"><span class="dot"></span> ${escapeHtml(sectionName(product.section))}</p>
        <h3>${escapeHtml(product.name || 'قطعة HOKAGI')}</h3>
        ${product.desc ? `<p class="pm-desc">${escapeHtml(product.desc)}</p>` : ''}
        ${priceHtml}

        ${sizes.length ? `
        <div class="pm-field">
          <span class="pm-label">المقاس</span>
          <div class="pm-chips" data-pm-sizes>
            ${sizes.map((s, i) => `<button type="button" class="chip${i === 0 ? ' is-on' : ''}" data-size="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join('')}
          </div>
        </div>` : ''}

        ${colors.length ? `
        <div class="pm-field">
          <span class="pm-label">اللون</span>
          <div class="pm-chips" data-pm-colors>
            ${colors.map((c, i) => `<button type="button" class="chip color-chip${i === 0 ? ' is-on' : ''}" data-color="${escapeHtml(c.name)}"><i style="background:${escapeHtml(c.hex || '#888')}"></i>${escapeHtml(c.name)}</button>`).join('')}
          </div>
        </div>` : ''}

        <button class="btn btn-primary pm-order" type="button" data-pm-order>
          اطلب على واتساب
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16M13 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <p class="pm-note">الأوردر بيتبعت على واتساب ${escapeHtml(state.settings.phone2 || '01035631334')} — المقاس واللون بيتحددوا هنا.</p>
      </div>
    </div>`;

  const pick = (selector, attr) => {
    const buttons = inner.querySelectorAll(selector + ' .chip');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        buttons.forEach((b) => b.classList.remove('is-on'));
        btn.classList.add('is-on');
      });
    });
    return () => {
      const active = inner.querySelector(selector + ' .chip.is-on');
      return active ? active.getAttribute(attr) : '';
    };
  };

  const getSize = sizes.length ? pick('[data-pm-sizes]', 'data-size') : () => '';
  const getColor = colors.length ? pick('[data-pm-colors]', 'data-color') : () => '';

  inner.querySelector('[data-pm-close]').addEventListener('click', () => dialog.close());

  inner.querySelector('[data-pm-order]').addEventListener('click', () => {
    const size = getSize();
    const color = getColor();

    const lines = [
      'مرحبًا HOKAGI 👋',
      'عايز أطلب القطعة دي:',
      '• المنتج: ' + (product.name || ''),
      size ? '• المقاس: ' + size : '',
      color ? '• اللون: ' + color : '',
      base > 0 ? '• السعر: ' + fmt(final) + ' ج.م' + (discount > 0 ? ' (بعد خصم ' + discount + '%)' : '') : ''
    ].filter(Boolean);

    window.open(waLink(lines.join('\n')), '_blank', 'noopener');
    toast('بيتم تحويلك على واتساب…');
  });

  dialog.showModal();
  document.body.classList.add('modal-open');
}

function initProductModal() {
  const dialog = document.getElementById('productModal');
  if (!dialog) return;

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => document.body.classList.remove('modal-open'));

  const open = (target) => {
    const card = target.closest('[data-open]');
    if (!card) return;
    openProduct(card.getAttribute('data-open'));
  };

  document.addEventListener('click', (e) => open(e.target));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('card')) {
      openProduct(e.target.getAttribute('data-open'));
    }
  });
}

/* ---------- search ---------- */
function initSearch() {
  const panel = document.getElementById('searchPanel');
  const input = document.getElementById('searchInput');
  const results = document.getElementById('searchResults');
  const openBtn = document.getElementById('searchOpen');
  const closeBtn = document.getElementById('searchClose');
  if (!panel || !input || !results) return;

  const index = () =>
    state.products
      .filter((p) => p && p.visible !== false)
      .map((p) => ({
        product: p,
        haystack: normalize(
          [
            p.name,
            p.desc,
            sectionName(p.section),
            (p.sizes || []).join(' '),
            (p.colors || []).map((c) => c.name).join(' '),
            p.badge
          ].join(' ')
        )
      }));

  const close = () => {
    panel.hidden = true;
    document.body.classList.remove('search-open');
  };

  const render = (query) => {
    const q = normalize(query);
    if (!q) {
      results.innerHTML = '<p class="sr-empty">اكتب اسم القطعة أو القسم… مثلًا «هودي» أو «شتوي» أو «L».</p>';
      return;
    }
    const hits = index().filter((item) => item.haystack.includes(q)).slice(0, 12);
    if (!hits.length) {
      results.innerHTML = '<p class="sr-empty">مفيش نتايج للبحث دا. جرّب كلمة تانية.</p>';
      return;
    }
    results.innerHTML = hits
      .map(({ product }) => {
        const { base, discount, final } = priceOf(product);
        return `
          <button class="sr-item" type="button" data-sr="${escapeHtml(product.id)}">
            <img src="${escapeHtml(product.image || FALLBACK_IMAGE)}" alt="" loading="lazy" />
            <span class="sr-main">
              <b>${escapeHtml(product.name)}</b>
              <em>${escapeHtml(sectionName(product.section))}</em>
            </span>
            <span class="sr-price">${base > 0 ? fmt(final) + ' ج.م' : 'واتساب'}${
              discount > 0 ? '<i>خصم ' + discount + '%</i>' : ''
            }</span>
          </button>`;
      })
      .join('');
  };

  const open = () => {
    panel.hidden = false;
    document.body.classList.add('search-open');
    setTimeout(() => input.focus(), 40);
    render(input.value);
  };

  if (openBtn) openBtn.addEventListener('click', open);
  if (closeBtn) closeBtn.addEventListener('click', close);
  input.addEventListener('input', (e) => render(e.target.value));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) close();
  });
  results.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sr]');
    if (!btn) return;
    close();
    openProduct(btn.getAttribute('data-sr'));
  });
}

/* ---------- hero 3D: products in a rotating ring ---------- */
async function initHeroScene(featuredInput) {
  const el = document.getElementById('scene');
  if (!el) return;

  const featured = (featuredInput || []).filter(Boolean).slice(0, 7);
  if (!featured.length) return;

  let THREE;
  try {
    THREE = await import('./vendor/three.module.js');
  } catch (err) {
    console.warn('3D library unavailable', err);
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    console.warn('WebGL unavailable', err);
    el.remove();
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 0, 9.6);

  function envTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#210a0e');
    grad.addColorStop(0.34, '#5a0d18');
    grad.addColorStop(0.5, '#060609');
    grad.addColorStop(0.72, '#2a0a0c');
    grad.addColorStop(1, '#020203');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    const blobs = [
      [110, 62, '#ff2b3d', 140],
      [372, 84, '#ff6a4a', 120],
      [252, 176, '#a8101f', 110],
      [462, 208, '#ffffff', 70],
      [30, 200, '#ff9a7a', 60]
    ];
    ctx.globalCompositeOperation = 'lighter';
    for (const [bx, by, color, radius] of blobs) {
      const rg = ctx.createRadialGradient(bx, by, 0, bx, by, radius);
      rg.addColorStop(0, color);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(bx, by, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = envTexture();
  scene.environment = pmrem.fromEquirectangular(envMap).texture;
  envMap.dispose();

  const group = new THREE.Group();
  scene.add(group);

  /* card canvas -> texture */
  function drawCard(canvas, image, product) {
    const W = canvas.width;
    const H = canvas.height;
    const ctx = canvas.getContext('2d');
    const r = 26;

    const round = (x, y, w, h, rad) => {
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    };

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    round(0, 0, W, H, r);
    ctx.clip();
    ctx.fillStyle = '#0b0b10';
    ctx.fillRect(0, 0, W, H);

    if (image) {
      const scale = Math.max(W / image.width, H / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      ctx.drawImage(image, (W - w) / 2, (H - h) / 2, w, h);
    } else {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#2a0a10');
      g.addColorStop(1, '#0a0a0f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    const shade = ctx.createLinearGradient(0, H * 0.45, 0, H);
    shade.addColorStop(0, 'rgba(4,4,8,0)');
    shade.addColorStop(1, 'rgba(4,4,8,.88)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);

    const { discount, final } = priceOf(product);
    ctx.fillStyle = '#ff5a67';
    ctx.font = '600 17px "Space Grotesk", sans-serif';
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillText(sectionName(product.section), W - 22, H - 52);

    ctx.fillStyle = '#f3f0e9';
    ctx.font = '700 25px Tajawal, sans-serif';
    const name = String(product.name || '').slice(0, 22);
    ctx.fillText(name, W - 22, H - 20);

    if (discount > 0) {
      ctx.fillStyle = '#ff2b3d';
      round(W - 92, 18, 74, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#0a0a0f';
      ctx.font = '600 17px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('-' + discount + '%', W - 55, 41);
      ctx.textAlign = 'right';
      void final;
    }
    ctx.restore();

    ctx.save();
    round(1.5, 1.5, W - 3, H - 3, r);
    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  const cards = [];
  const geo = new THREE.PlaneGeometry(1.72, 2.3);
  const loader = new THREE.TextureLoader();

  featured.forEach((product, i) => {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 512;
    drawCard(canvas, null, product);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide })
    );

    const total = Math.max(featured.length, 1);
    const angle = (i / total) * Math.PI * 2;
    const radius = 2.55;
    mesh.position.set(Math.sin(angle) * radius, 0.1 + Math.cos(angle * 2) * 0.12, Math.cos(angle) * radius);
    mesh.rotation.y = angle;
    mesh.rotation.x = -0.05;
    mesh.userData = { id: product.id, angle, baseY: mesh.position.y, index: i };
    group.add(mesh);
    cards.push(mesh);

    loader.load(
      product.image || FALLBACK_IMAGE,
      (loaded) => {
        const img = loaded.image;
        if (!img) return;
        drawCard(canvas, img, product);
        texture.needsUpdate = true;
      },
      undefined,
      () => {}
    );
  });

  /* depth rings + dust */
  const ringMatA = new THREE.MeshBasicMaterial({ color: 0xff2b3d, transparent: true, opacity: 0.4 });
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.007, 8, 220), ringMatA);
  ringA.rotation.set(Math.PI / 2.1, 0.2, 0.4);
  group.add(ringA);

  const ringMatB = new THREE.MeshBasicMaterial({ color: 0xff8a5c, transparent: true, opacity: 0.2 });
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(3.9, 0.006, 8, 220), ringMatB);
  ringB.rotation.set(Math.PI / 2.6, -0.4, -0.7);
  group.add(ringB);

  const count = 220;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 2.6 + Math.random() * 3.6;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.7;
    positions[i * 3 + 2] = r * Math.cos(phi);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      color: 0xffd9d5,
      size: 0.026,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  scene.add(dust);

  scene.add(new THREE.AmbientLight(0x504046, 1.2));
  const redLight = new THREE.PointLight(0xff2b3d, 55, 26);
  redLight.position.set(-3.4, -1.2, 3.2);
  scene.add(redLight);
  const emberLight = new THREE.PointLight(0xff6a3d, 55, 26);
  emberLight.position.set(3.2, 2.4, -2.6);
  scene.add(emberLight);

  const target = { x: 0, y: 0 };
  window.addEventListener(
    'pointermove',
    (e) => {
      target.x = e.clientX / window.innerWidth - 0.5;
      target.y = e.clientY / window.innerHeight - 0.5;
    },
    { passive: true }
  );

  function resize() {
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.position.z = w < 760 ? 12.4 : 9.0;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
  }
  resize();
  window.addEventListener('resize', resize);

  let visible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
    }, { threshold: 0 }).observe(el);
  }

  /* click a card to open it */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  renderer.domElement.addEventListener('pointerdown', (e) => {
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(cards, false);
    if (hits.length) openProduct(hits[0].object.userData.id);
  });
  renderer.domElement.style.cursor = 'grab';

  const clock = new THREE.Clock();
  const pointer = { x: 0, y: 0 };
  let raf = 0;

  function frame() {
    raf = requestAnimationFrame(frame);
    if (!visible || document.hidden) return;

    const t = clock.getElapsedTime();
    pointer.x += (target.x - pointer.x) * 0.05;
    pointer.y += (target.y - pointer.y) * 0.05;

    group.rotation.y = t * 0.17;
    group.rotation.x = pointer.y * -0.16;
    group.position.y = Math.sin(t * 0.6) * 0.05;

    cards.forEach((mesh) => {
      mesh.position.y = mesh.userData.baseY + Math.sin(t * 0.9 + mesh.userData.index) * 0.06;
      mesh.rotation.y = -group.rotation.y - mesh.userData.angle * 0.16;
      mesh.rotation.z = Math.sin(t * 0.5 + mesh.userData.index) * 0.03;
    });

    ringA.rotation.z = 0.4 + t * 0.06;
    ringB.rotation.x = Math.PI / 2.6 + t * 0.04;
    dust.rotation.y = t * 0.025;

    camera.position.x = pointer.x * 0.4;
    camera.position.y = pointer.y * -0.28;
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
  }

  if (reduceMotion) {
    renderer.render(scene, camera);
  } else {
    frame();
  }

  window.addEventListener('beforeunload', () => cancelAnimationFrame(raf));
}

/* ---------- draggable 3D cube ---------- */
function applyCubeProducts() {
  const cube = document.getElementById('cube');
  if (!cube) return;

  const sides = ['front', 'back', 'right', 'left'];
  const conf = (state.settings.cube || {}).productIds;
  const ids = Array.isArray(conf) ? conf : [];
  const visible = state.products.filter((p) => p && p.visible !== false);
  const byId = new Map(visible.map((p) => [String(p.id), p]));

  sides.forEach((side, i) => {
    const face = cube.querySelector('.face-' + side);
    if (!face) return;

    const product = (ids[i] && byId.get(String(ids[i]))) || visible[i] || null;
    if (!product) {
      face.removeAttribute('data-open');
      return;
    }

    face.style.backgroundImage = `url('${product.image || FALLBACK_IMAGE}')`;
    face.dataset.open = product.id;
    const name = String(product.name || 'HOKAGI');
    face.innerHTML = `<span>${escapeHtml(name.length > 22 ? name.slice(0, 21) + '…' : name)}</span>`;
  });
}

function initCube() {
  const stage = document.getElementById('cubeStage');
  const cube = document.getElementById('cube');
  if (!stage || !cube) return;

  applyCubeProducts();

  let rotX = -12;
  let rotY = 24;
  let velX = 0;
  let velY = 0;
  let dragging = false;
  let moved = 0;
  let lastX = 0;
  let lastY = 0;

  const apply = () => {
    cube.style.transform = `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
  };

  stage.addEventListener('pointerdown', (e) => {
    dragging = true;
    stage.classList.add('grabbing');
    if (stage.setPointerCapture) {
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    }
    lastX = e.clientX;
    lastY = e.clientY;
    moved = 0;
    velX = 0;
    velY = 0;
  });

  stage.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    rotY += dx * 0.42;
    rotX = Math.max(-74, Math.min(74, rotX - dy * 0.34));
    velY = dx * 0.16;
    velX = -dy * 0.1;
  });

  const endDrag = () => {
    dragging = false;
    stage.classList.remove('grabbing');
  };
  stage.addEventListener('pointerup', (e) => {
    const tapped = moved < 10;
    endDrag();
    if (!tapped) return;
    const face = e.target.closest('.face[data-open]');
    if (face) openProduct(face.dataset.open);
  });
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('pointerleave', () => {
    if (dragging) endDrag();
  });

  apply();
  if (reduceMotion) return;

  function loop() {
    if (!dragging) {
      velY += (0.26 - velY) * 0.02;
      rotY += velY;
      rotX += velX;
      velX *= 0.94;
      rotX += (-12 - rotX) * 0.006;
      rotX = Math.max(-74, Math.min(74, rotX));
      apply();
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

/* ---------- tilt + reveal + nav ---------- */
function initTilt() {
  if (!window.matchMedia('(hover: hover)').matches) return;
  document.querySelectorAll('[data-tilt]').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      card.style.setProperty('--ry', ((px - 0.5) * 12).toFixed(2) + 'deg');
      card.style.setProperty('--rx', (-(py - 0.5) * 12).toFixed(2) + 'deg');
      card.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
      card.style.setProperty('--my', (py * 100).toFixed(1) + '%');
    });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  });
}

function initReveal() {
  const items = document.querySelectorAll(
    '.section-head, .cat-block, .cat-chips, .lookbook-copy, .mosaic, .look-copy, .cube-stage, .about-media, .about-copy, .facts li, .cta-inner'
  );
  if (!('IntersectionObserver' in window) || reduceMotion) return;

  items.forEach((item) => {
    if (!item.classList.contains('js-reveal')) item.classList.add('js-reveal');
    if (!item.classList.contains('is-in')) item._reveal = true;
  });

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08, rootMargin: '0px 0px -6% 0px' }
  );
  items.forEach((item) => io.observe(item));
}

function initChrome() {
  const nav = document.getElementById('nav');
  const onScroll = () => {
    if (!nav) return;
    nav.classList.toggle('scrolled', window.scrollY > 40);
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
}

/* ---------- boot ---------- */
async function loadData() {
  const remote = await loadRemote();
  if (remote) {
    const site = remote.settings || {};
    state.settings = {
      ...site,
      announcement: site.announcement || {},
      sections: Array.isArray(site.sections) ? site.sections : []
    };
    state.products = remote.products;
    return;
  }

  state.settings = await loadSettings();
  state.products = await loadProducts();
}

function renderData() {
  applySettings();
  renderAnnouncement();
  renderSections();
  applyCubeProducts();
}

/* لمّا الزائر يرجع للتاب، بنجيب آخر نسخة منشورة */
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !state.products.length) return;
  const before = JSON.stringify([state.products, state.settings]);
  await loadData();
  if (JSON.stringify([state.products, state.settings]) !== before) renderData();
});

async function boot() {
  await loadData();
  renderData();

  initProductModal();
  initSearch();
  initChrome();
  initCube();
  initHeroScene(pickConfigured(state.products, (state.settings.hero || {}).productIds, 7));
  initTilt();
  initReveal();
}

boot();
