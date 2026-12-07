/* HOKAGI — admin dashboard: products, sections, discount bar, settings */
const LS_PRODUCTS = 'hokagi:products:v2';
const LS_SETTINGS = 'hokagi:settings:v2';
const LS_PASS = 'hokagi:admin:pass:v2';
const SS_AUTH = 'hokagi:admin:auth';
const DEFAULT_PASS = '332727';
const MAX_HERO = 7;
const DEFAULT_IMAGE = 'assets/ig/10-640.jpg';

const $ = (id) => document.getElementById(id);

let products = [];
let settings = { announcement: {}, sections: [] };
let editingId = null;
let pendingImage = null;
let toastTimer = 0;

const esc = (value) =>
  String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

function toast(message, isError) {
  const el = $('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.toggle('err', !!isError);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

const getPass = () => localStorage.getItem(LS_PASS) || DEFAULT_PASS;

async function fetchJson(path) {
  try {
    const res = await fetch(path, { cache: 'no-store' });
    if (!res.ok) throw new Error('bad status');
    return await res.json();
  } catch (_) {
    return null;
  }
}

/* ---------- data ---------- */
async function loadAll() {
  let savedProducts = null;
  let savedSettings = null;
  try {
    savedProducts = JSON.parse(localStorage.getItem(LS_PRODUCTS) || 'null');
  } catch (_) {}
  try {
    savedSettings = JSON.parse(localStorage.getItem(LS_SETTINGS) || 'null');
  } catch (_) {}

  const fileProducts = await fetchJson('data/products.json');
  const fileSite = (await fetchJson('data/site.json')) || {};

  products = Array.isArray(savedProducts) ? savedProducts : Array.isArray(fileProducts) ? fileProducts : [];

  settings = {
    ...fileSite,
    ...(savedSettings || {}),
    announcement: { ...(fileSite.announcement || {}), ...((savedSettings || {}).announcement || {}) },
    sections:
      savedSettings && Array.isArray(savedSettings.sections) && savedSettings.sections.length
        ? savedSettings.sections
        : fileSite.sections || [],
    hero: { ...(fileSite.hero || {}), ...((savedSettings || {}).hero || {}) },
    cube: { ...(fileSite.cube || {}), ...((savedSettings || {}).cube || {}) }
  };

  fillSettings();
  fillAnnouncement();
  renderSections();
  render();
}

function persistProducts() {
  try {
    localStorage.setItem(LS_PRODUCTS, JSON.stringify(products));
    updateStats();
    return true;
  } catch (_) {
    toast('مساحة التخزين اتملّت — استخدم صور أصغر أو صدّر المنتجات.', true);
    return false;
  }
}

function persistSettings() {
  try {
    localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
    return true;
  } catch (_) {
    toast('مش قادر أحفظ الإعدادات على هذا المتصفح', true);
    return false;
  }
}

/* ---------- render ---------- */
function render() {
  const rows = $('rows');
  if (!rows) return;

  if (!products.length) {
    rows.innerHTML = '<p class="cards-empty" style="border:0;margin:0;">مفيش منتجات. اضغط «+ منتج جديد» للبدء.</p>';
    updateStats();
    renderPicks();
    return;
  }

  rows.innerHTML = products
    .map((p, i) => {
      const discount = Math.max(0, Math.min(90, Number(p.discount) || 0));
      const price = Number(p.price) || 0;
      const final = Math.round(price * (1 - discount / 100));
      return `
      <div class="row ${p.visible === false ? 'is-hidden' : ''}" data-id="${esc(p.id)}">
        <div class="row-thumb"><img src="${esc(p.image || DEFAULT_IMAGE)}" alt="" loading="lazy" /></div>
        <div class="row-main">
          <b>${esc(p.name || 'بدون اسم')}</b>
          <span>${esc(sectionLabel(p.section))}${p.badge ? ' · ' + esc(p.badge) : ''}${(p.sizes || []).length ? ' · ' + esc((p.sizes || []).join(' / ')) : ''}</span>
        </div>
        <div class="row-price">
          ${price ? esc(String(final)) + ' ج.م' : '—'}
          ${discount > 0 ? `<i class="mini-flag">-${discount}%</i>` : ''}
        </div>
        <div class="row-status"><span class="dot-status"></span>${p.visible === false ? 'مخفي' : 'ظاهر'}</div>
        <div class="row-actions">
          <button type="button" data-act="up" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" data-act="down" ${i === products.length - 1 ? 'disabled' : ''}>↓</button>
          <button type="button" data-act="edit">تعديل</button>
          <button type="button" data-act="toggle">${p.visible === false ? 'إظهار' : 'إخفاء'}</button>
          <button type="button" data-act="delete" class="danger">حذف</button>
        </div>
      </div>`;
    })
    .join('');

  updateStats();
  renderPicks();
}

function sectionLabel(id) {
  const found = (settings.sections || []).find((s) => s.id === id);
  return found ? found.name : id || '—';
}

function updateStats() {
  const visible = products.filter((p) => p.visible !== false).length;
  const discounts = products.filter((p) => (Number(p.discount) || 0) > 0).length;
  let bytes = 0;
  try {
    bytes = new Blob([JSON.stringify(products) + JSON.stringify(settings)]).size;
  } catch (_) {}

  if ($('statTotal')) $('statTotal').textContent = products.length;
  if ($('statVisible')) $('statVisible').textContent = visible;
  if ($('statDiscounts')) $('statDiscounts').textContent = discounts;
  if ($('statStorage')) $('statStorage').textContent = (bytes / 1024).toFixed(1) + ' KB';
}

function renderSections() {
  const box = $('sectionRows');
  if (!box) return;

  box.innerHTML = (settings.sections || [])
    .map((section, i) => `
      <div class="srow" data-sid="${esc(section.id)}" data-index="${i}">
        <div class="srow-id">
          <b>${esc(section.id)}</b>
          ${section.type === 'discounts' ? '<i>تلقائي</i>' : ''}
        </div>
        <input class="s-name" value="${esc(section.name || '')}" maxlength="24" aria-label="اسم القسم" />
        <input class="s-note" value="${esc(section.note || '')}" maxlength="90" placeholder="سطر تعريفي صغير" aria-label="وصف القسم" />
        <label class="s-vis">
          <input type="checkbox" class="s-visible" ${section.visible === false ? '' : 'checked'} />
          <span>ظاهر</span>
        </label>
        <div class="s-move">
          <button type="button" data-act="sup" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" data-act="sdown" ${i === (settings.sections || []).length - 1 ? 'disabled' : ''}>↓</button>
        </div>
      </div>`)
    .join('');

  fillSectionSelect();
}

function fillSectionSelect() {
  const select = $('fSection');
  if (!select) return;
  const options = (settings.sections || []).filter((s) => s.type !== 'discounts');
  select.innerHTML = options.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
}

/* ---------- 3D picks (hero ring + cube faces) ---------- */
function heroConfig() {
  const conf = settings.hero || {};
  return {
    enabled: conf.enabled !== false,
    productIds: Array.isArray(conf.productIds) ? conf.productIds.map(String) : []
  };
}

function cubeConfigIds() {
  const conf = settings.cube || {};
  return Array.isArray(conf.productIds) ? conf.productIds.map((v) => (v == null ? '' : String(v))) : [];
}

function renderPicks() {
  const heroBox = $('heroPickList');
  const cubeBox = $('cubePickList');
  if (!heroBox || !cubeBox) return;

  const chosen = heroConfig().productIds;
  heroBox.innerHTML = products.length
    ? products
        .map(
          (p) => `
        <label class="pick-row${p.visible === false ? ' is-off' : ''}">
          <input type="checkbox" data-hero="${esc(p.id)}" ${chosen.includes(String(p.id)) ? 'checked' : ''} />
          <img src="${esc(p.image || DEFAULT_IMAGE)}" alt="" loading="lazy" />
          <span class="pick-name"><b>${esc(p.name || 'بدون اسم')}</b><em>${esc(sectionLabel(p.section))}${p.visible === false ? ' · مخفي' : ''}</em></span>
        </label>`
        )
        .join('')
    : '<p class="pick-empty">ضيف منتجات الأول عشان تختار منها.</p>';

  const cube = cubeConfigIds();
  cubeBox.innerHTML = [0, 1, 2, 3]
    .map(
      (i) => `
      <label class="cube-pick">وجه ${i + 1}
        <select data-cube="${i}">
          <option value="">تلقائي</option>
          ${products
            .map(
              (p) =>
                `<option value="${esc(p.id)}" ${cube[i] === String(p.id) ? 'selected' : ''}>${esc(p.name || 'بدون اسم')}${p.visible === false ? ' (مخفي)' : ''}</option>`
            )
            .join('')}
        </select>
      </label>`
    )
    .join('');

  updateHeroCount();
}

function updateHeroCount() {
  if ($('heroPickCount')) $('heroPickCount').textContent = heroConfig().productIds.length + '/' + MAX_HERO;
}

function initPicks() {
  const heroBox = $('heroPickList');
  const cubeBox = $('cubePickList');
  if (!heroBox || !cubeBox) return;

  heroBox.addEventListener('change', (e) => {
    const input = e.target.closest('input[data-hero]');
    if (!input) return;

    const checked = Array.from(heroBox.querySelectorAll('input[data-hero]:checked')).map((el) => el.dataset.hero);
    if (checked.length > MAX_HERO) {
      input.checked = false;
      toast('الهيرو بياخد ' + MAX_HERO + ' منتجات كحد أقصى — شيل واحد الأول', true);
      return;
    }

    settings.hero = { enabled: true, productIds: checked };
    if (persistSettings()) {
      updateHeroCount();
      toast(checked.length ? 'تم تحديث منتجات الهيرو' : 'الهيرو هيعرض أول ' + MAX_HERO + ' منتجات تلقائيًا');
    }
  });

  cubeBox.addEventListener('change', (e) => {
    const select = e.target.closest('select[data-cube]');
    if (!select) return;

    const ids = [0, 1, 2, 3].map((i) => {
      const el = cubeBox.querySelector(`select[data-cube="${i}"]`);
      return el ? el.value : '';
    });
    settings.cube = { productIds: ids };
    if (persistSettings()) toast('تم تحديث أوجه المكعب');
  });
}

/* ---------- editor ---------- */
function setPreview(src) {
  const img = $('fPreview');
  if (src) {
    img.src = src;
    img.hidden = false;
  } else {
    img.hidden = true;
    img.removeAttribute('src');
  }
}

function openEditor(product) {
  editingId = product ? product.id : null;
  pendingImage = null;
  fillSectionSelect();

  $('editorTitle').textContent = product ? 'تعديل المنتج' : 'منتج جديد';
  $('fName').value = product ? product.name || '' : '';
  $('fSection').value = product ? product.section || $('fSection').value : $('fSection').value;
  $('fBadge').value = product ? product.badge || '' : '';
  $('fPrice').value = product ? product.price || '' : '';
  $('fDiscount').value = product ? product.discount || 0 : 0;
  $('fSizes').value = product ? (product.sizes || []).join(', ') : '';
  $('fColors').value = product
    ? (product.colors || []).map((c) => `${c.name}:${c.hex || '#888888'}`).join('\n')
    : '';
  $('fDesc').value = product ? product.desc || '' : '';
  $('fImage').value = product ? product.image || '' : '';
  $('fVisible').checked = product ? product.visible !== false : true;
  $('fFile').value = '';
  setPreview(product ? product.image : '');

  $('editor').showModal();
  setTimeout(() => $('fName').focus(), 60);
}

function closeEditor() {
  $('editor').close();
  editingId = null;
  pendingImage = null;
}

function downscale(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = 900;
      let { width, height } = img;
      const scale = Math.min(1, max / Math.max(width, height));
      width = Math.round(width * scale);
      height = Math.round(height * scale);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image load failed'));
    };
    img.src = url;
  });
}

function parseColors(value) {
  return String(value || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.lastIndexOf(':');
      if (idx < 0) return { name: line, hex: '#888888' };
      return { name: line.slice(0, idx).trim(), hex: line.slice(idx + 1).trim() || '#888888' };
    })
    .filter((c) => c.name);
}

/* ---------- settings forms ---------- */
function fillSettings() {
  $('sWhatsapp').value = settings.whatsapp || '01035631334';
  $('sPhone1').value = settings.phone1 || '01091173492';
  $('sPhone2').value = settings.phone2 || '01035631334';
  $('sInstagram').value = settings.instagram || 'https://www.instagram.com/hokagi.brand';
  $('sTiktok').value = settings.tiktok || 'https://www.tiktok.com/@hokagi_store';
}

function fillAnnouncement() {
  const conf = settings.announcement || {};
  $('aEnabled').checked = !!conf.enabled;
  $('aText').value = conf.text || '';
  $('aLink').value = conf.link || '';
}

function initSettings() {
  $('settingsForm').addEventListener('submit', (e) => {
    e.preventDefault();
    settings = {
      ...settings,
      whatsapp: $('sWhatsapp').value.trim(),
      phone1: $('sPhone1').value.trim(),
      phone2: $('sPhone2').value.trim(),
      instagram: $('sInstagram').value.trim(),
      tiktok: $('sTiktok').value.trim()
    };
    if (persistSettings()) toast('تم حفظ بيانات المتجر');
  });

  $('announceForm').addEventListener('submit', (e) => {
    e.preventDefault();
    settings.announcement = {
      enabled: $('aEnabled').checked,
      text: $('aText').value.trim(),
      link: $('aLink').value.trim() || '#collection'
    };
    if (persistSettings()) toast(settings.announcement.enabled ? 'تم تشغيل بار الخصم' : 'تم إيقاف بار الخصم');
  });

  $('aEnabled').addEventListener('change', () => {
    settings.announcement = {
      enabled: $('aEnabled').checked,
      text: $('aText').value.trim(),
      link: $('aLink').value.trim() || '#collection'
    };
    persistSettings();
    toast($('aEnabled').checked ? 'البار شغال' : 'البار مقفول');
  });

  $('passForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const value = $('newPass').value;
    if (value.length < 6) {
      toast('كلمة المرور لازم تكون 6 أحرف على الأقل', true);
      return;
    }
    localStorage.setItem(LS_PASS, value);
    $('newPass').value = '';
    toast('تم تغيير كلمة المرور');
  });
}

/* ---------- sections panel ---------- */
function initSections() {
  const box = $('sectionRows');
  if (!box) return;

  const commit = () => {
    persistSettings();
    render();
    toast('تم تحديث الأقسام');
  };

  box.addEventListener('change', (e) => {
    const row = e.target.closest('.srow');
    if (!row) return;
    const index = Number(row.dataset.index);
    const section = settings.sections[index];
    if (!section) return;

    if (e.target.classList.contains('s-name')) section.name = e.target.value.trim() || section.name;
    if (e.target.classList.contains('s-note')) section.note = e.target.value.trim();
    if (e.target.classList.contains('s-visible')) section.visible = e.target.checked;

    persistSettings();
    render();
    fillSectionSelect();
  });

  box.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const row = btn.closest('.srow');
    const index = Number(row.dataset.index);
    const act = btn.dataset.act;
    const target = index + (act === 'sup' ? -1 : 1);
    if (target < 0 || target >= settings.sections.length) return;

    const tmp = settings.sections[index];
    settings.sections[index] = settings.sections[target];
    settings.sections[target] = tmp;

    persistSettings();
    renderSections();
    render();
  });
}

/* ---------- product actions ---------- */
function initRows() {
  $('rows').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;

    const row = btn.closest('.row');
    const id = row && row.dataset.id;
    const index = products.findIndex((p) => String(p.id) === id);
    if (index < 0) return;

    const act = btn.dataset.act;

    if (act === 'edit') return openEditor(products[index]);

    if (act === 'toggle') {
      products[index].visible = products[index].visible === false;
      persistProducts();
      render();
      return;
    }

    if (act === 'delete') {
      if (!confirm(`حذف «${products[index].name || 'المنتج'}»؟`)) return;
      products.splice(index, 1);
      persistProducts();
      render();
      toast('تم حذف المنتج');
      return;
    }

    if (act === 'up' || act === 'down') {
      const target = index + (act === 'up' ? -1 : 1);
      if (target < 0 || target >= products.length) return;
      const tmp = products[index];
      products[index] = products[target];
      products[target] = tmp;
      persistProducts();
      render();
    }
  });

  $('addBtn').addEventListener('click', () => openEditor(null));
  $('closeEditor').addEventListener('click', closeEditor);
  $('cancelEditor').addEventListener('click', closeEditor);

  $('editor').addEventListener('click', (e) => {
    if (e.target === $('editor')) closeEditor();
  });

  $('fImage').addEventListener('input', (e) => {
    if (pendingImage) return;
    setPreview(e.target.value.trim());
  });

  $('fFile').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('الملف لازم يكون صورة', true);
      return;
    }
    try {
      pendingImage = await downscale(file);
      setPreview(pendingImage);
      toast('تم تجهيز الصورة');
    } catch (_) {
      toast('مش قادر أقرأ الصورة دي', true);
    }
  });

  $('productForm').addEventListener('submit', (e) => {
    e.preventDefault();

    const name = $('fName').value.trim();
    if (!name) {
      toast('اكتب اسم المنتج الأول', true);
      return;
    }

    const data = {
      name,
      section: $('fSection').value || 'summer',
      badge: $('fBadge').value.trim(),
      price: Number($('fPrice').value) || 0,
      discount: Math.max(0, Math.min(90, Number($('fDiscount').value) || 0)),
      sizes: $('fSizes').value.split(',').map((s) => s.trim()).filter(Boolean),
      colors: parseColors($('fColors').value),
      desc: $('fDesc').value.trim(),
      image: pendingImage || $('fImage').value.trim() || DEFAULT_IMAGE,
      visible: $('fVisible').checked
    };

    if (editingId) {
      const index = products.findIndex((p) => String(p.id) === String(editingId));
      if (index >= 0) products[index] = { ...products[index], ...data };
    } else {
      products.unshift({ id: 'p' + Date.now().toString(36), ...data });
    }

    if (persistProducts()) {
      render();
      closeEditor();
      toast(editingId ? 'تم تعديل المنتج' : 'تمت إضافة المنتج');
    }
  });
}

/* ---------- import / export / reset ---------- */
function download(name, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function initTools() {
  $('exportBtn').addEventListener('click', () => {
    download('products.json', products);
    toast('تم تصدير المنتجات — حط الملف في مجلد data/');
  });

  $('exportSiteBtn').addEventListener('click', () => {
    download('site.json', settings);
    toast('تم تصدير الإعدادات — حط الملف في مجلد data/');
  });

  $('importInput').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());

      if (Array.isArray(parsed)) {
        const cleaned = parsed
          .filter((item) => item && typeof item === 'object' && String(item.name || '').trim())
          .map((item, index) => ({
            id: item.id || 'p' + Date.now().toString(36) + index,
            name: String(item.name).trim(),
            section: String(item.section || 'summer'),
            badge: String(item.badge || ''),
            price: Number(item.price) || 0,
            discount: Math.max(0, Math.min(90, Number(item.discount) || 0)),
            sizes: Array.isArray(item.sizes) ? item.sizes.map(String) : [],
            colors: Array.isArray(item.colors) ? item.colors : [],
            desc: String(item.desc || ''),
            image: String(item.image || DEFAULT_IMAGE),
            visible: item.visible !== false
          }));

        if (!cleaned.length) throw new Error('empty');
        products = cleaned;
        persistProducts();
        render();
        toast(`تم استيراد ${cleaned.length} منتج`);
      } else if (parsed && typeof parsed === 'object') {
        settings = { ...settings, ...parsed };
        persistSettings();
        fillSettings();
        fillAnnouncement();
        renderSections();
        render();
        toast('تم استيراد إعدادات الموقع');
      } else {
        throw new Error('bad');
      }
    } catch (_) {
      toast('ملف غير صالح — لازم products.json أو site.json', true);
    }
    e.target.value = '';
  });

  $('resetBtn').addEventListener('click', async () => {
    if (!confirm('استعادة المنتجات والإعدادات الافتراضية؟ التعديلات المحفوظة هتتمسح.')) return;
    localStorage.removeItem(LS_PRODUCTS);
    localStorage.removeItem(LS_SETTINGS);

    const fileProducts = await fetchJson('data/products.json');
    const fileSite = (await fetchJson('data/site.json')) || {};
    products = Array.isArray(fileProducts) ? fileProducts : [];
    settings = {
      ...fileSite,
      announcement: fileSite.announcement || {},
      sections: fileSite.sections || []
    };

    fillSettings();
    fillAnnouncement();
    renderSections();
    render();
    toast('تم استعادة الافتراضي');
  });
}

/* ---------- auth ---------- */
function showApp() {
  $('login').hidden = true;
  $('admin').hidden = false;
  loadAll();
}

function initLogin() {
  $('loginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const value = $('pass').value.trim();
    if (value === getPass()) {
      sessionStorage.setItem(SS_AUTH, '1');
      $('loginError').textContent = '';
      $('pass').value = '';
      showApp();
    } else {
      $('loginError').textContent = 'كلمة المرور غلط، جرّب تاني.';
      $('pass').select();
    }
  });

  $('logoutBtn').addEventListener('click', () => {
    sessionStorage.removeItem(SS_AUTH);
    location.reload();
  });
}

/* ---------- boot ---------- */
initLogin();
initSettings();
initSections();
initRows();
initTools();
initPicks();

if (sessionStorage.getItem(SS_AUTH) === '1') {
  showApp();
}
