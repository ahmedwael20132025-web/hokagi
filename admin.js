/* HOKAGI — admin dashboard.
   كل تعديل بيتحفظ كـ commit على المستودع، فالموقع بيتحدّث لكل الزوار.
   الدخول بكلمة سر بيتحقق منها السيرفر (متحفوظة مشفّرة هناك) — مفيش كلمة سر في كود الموقع. */
const API_BASE = 'https://hokagi-api-cnan53-preview.freebuff.site';
const SS_AUTH = 'hokagi:admin:auth';
const SS_PASS = 'hokagi:admin:pass';
const MAX_HERO = 7;
const DEFAULT_IMAGE = 'assets/ig/10-640.jpg';

const $ = (id) => document.getElementById(id);

let products = [];
let settings = { announcement: {}, sections: [] };
let editingId = null;
let pendingImage = null;
let toastTimer = 0;
let password = sessionStorage.getItem(SS_PASS) || '';
let publishChain = Promise.resolve();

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
  toastTimer = setTimeout(() => el.classList.remove('show'), 3600);
}

function setSync(kind, text) {
  const el = $('syncState');
  if (!el) return;
  el.className = 'sync-state ' + kind;
  el.textContent = text;
}

/* ---------- API ---------- */
async function api(path, body) {
  const res = await fetch(API_BASE + path, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  let data = {};
  try {
    data = await res.json();
  } catch (_) {}
  if (!res.ok) {
    const err = new Error((data && data.error) || 'HTTP ' + res.status);
    err.status = res.status;
    throw err;
  }
  return data;
}

function publish(reason) {
  const task = () => runPublish(reason);
  publishChain = publishChain.then(task, task);
  return publishChain;
}

async function runPublish(reason) {
  if (!password) {
    setSync('err', 'مفيش كلمة سر — سجّل دخول من جديد');
    return false;
  }
  setSync('saving', 'بيتم الحفظ…');
  try {
    const out = await api('/api/publish', { password, products, settings });
    setSync('ok', 'اتحفظ وظهر لكل الزوار');
    toast('اتحفظ ✅ التعديل ظاهر لكل الزوار دلوقتي' + (out && out.count != null ? ' · ' + out.count + ' منتج' : ''));
    return true;
  } catch (err) {
    if (err && err.status === 401) {
      setSync('err', 'كلمة المرور بقت غلط — سجّل دخول من جديد');
      toast('كلمة المرور اتغيرت — سجّل دخول من جديد', true);
    } else {
      setSync('err', 'الحفظ فشل — ' + (err.message || 'مشكلة شبكة'));
      toast('الحفظ فشل: ' + (err.message || 'جرّب تاني'), true);
    }
    return false;
  }
}

async function loginApi(value) {
  return api('/api/login', { password: value });
}

/* ---------- data ---------- */
async function fetchJson(path) {
  try {
    const res = await fetch(path + '?v=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('bad status');
    return await res.json();
  } catch (_) {
    return null;
  }
}

async function loadAll() {
  setSync('saving', 'بيتم تحميل البيانات…');

  let remote = null;
  try {
    remote = await api('/api/data');
  } catch (_) {}

  let remoteProducts = remote && Array.isArray(remote.products) ? remote.products : null;
  let remoteSettings = remote && remote.settings && typeof remote.settings === 'object' ? remote.settings : null;

  if (!remoteProducts || !remoteSettings) {
    const [fileProducts, fileSite] = await Promise.all([
      fetchJson('data/products.json'),
      fetchJson('data/site.json')
    ]);
    remoteProducts = remoteProducts || (Array.isArray(fileProducts) ? fileProducts : []);
    remoteSettings = remoteSettings || fileSite || {};
  }

  products = remoteProducts;
  const site = remoteSettings;

  settings = {
    ...site,
    announcement: site.announcement || {},
    sections: Array.isArray(site.sections) ? site.sections : [],
    hero: site.hero || {},
    cube: site.cube || {}
  };

  fillSettings();
  fillAnnouncement();
  renderSections();
  render();
  setSync('ok', 'متزامن · ' + products.length + ' منتج');
}

/* كل تعديل: يحدّث الشاشة ثم ينشر على GitHub */
function save(reason) {
  render();
  updateStats();
  return publish(reason);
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
    updateHeroCount();
    save('الهيرو 3D');
  });

  cubeBox.addEventListener('change', (e) => {
    const select = e.target.closest('select[data-cube]');
    if (!select) return;

    const ids = [0, 1, 2, 3].map((i) => {
      const el = cubeBox.querySelector(`select[data-cube="${i}"]`);
      return el ? el.value : '';
    });
    settings.cube = { productIds: ids };
    save('أوجه المكعب');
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
      const max = 720;
      let { width, height } = img;
      const scale = Math.min(1, max / Math.max(width, height));
      width = Math.round(width * scale);
      height = Math.round(height * scale);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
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
      instagram: $('sInstagram').value.trim()
    };
    save('بيانات المتجر');
  });

  $('announceForm').addEventListener('submit', (e) => {
    e.preventDefault();
    settings.announcement = {
      enabled: $('aEnabled').checked,
      text: $('aText').value.trim(),
      link: $('aLink').value.trim() || '#collection'
    };
    save('بار الخصم');
  });

  $('aEnabled').addEventListener('change', () => {
    settings.announcement = {
      enabled: $('aEnabled').checked,
      text: $('aText').value.trim(),
      link: $('aLink').value.trim() || '#collection'
    };
    save('بار الخصم');
  });
}

/* ---------- sections panel ---------- */
function initSections() {
  const box = $('sectionRows');
  if (!box) return;

  box.addEventListener('change', (e) => {
    const row = e.target.closest('.srow');
    if (!row) return;
    const index = Number(row.dataset.index);
    const section = settings.sections[index];
    if (!section) return;

    if (e.target.classList.contains('s-name')) section.name = e.target.value.trim() || section.name;
    if (e.target.classList.contains('s-note')) section.note = e.target.value.trim();
    if (e.target.classList.contains('s-visible')) section.visible = e.target.checked;

    render();
    fillSectionSelect();
    save('الأقسام');
  });

  box.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const row = btn.closest('.srow');
    const index = Number(row.dataset.index);
    const act = btn.dataset.act;
    if (act !== 'sup' && act !== 'sdown') return;
    const target = index + (act === 'sup' ? -1 : 1);
    if (target < 0 || target >= settings.sections.length) return;

    const tmp = settings.sections[index];
    settings.sections[index] = settings.sections[target];
    settings.sections[target] = tmp;

    renderSections();
    save('ترتيب الأقسام');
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
      save(products[index].visible === false ? 'إخفاء منتج' : 'إظهار منتج');
      return;
    }

    if (act === 'delete') {
      if (!confirm(`حذف «${products[index].name || 'المنتج'}»؟`)) return;
      products.splice(index, 1);
      save('حذف منتج');
      return;
    }

    if (act === 'up' || act === 'down') {
      const target = index + (act === 'up' ? -1 : 1);
      if (target < 0 || target >= products.length) return;
      const tmp = products[index];
      products[index] = products[target];
      products[target] = tmp;
      save('ترتيب المنتجات');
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

    const isEdit = !!editingId;
    if (isEdit) {
      const index = products.findIndex((p) => String(p.id) === String(editingId));
      if (index >= 0) products[index] = { ...products[index], ...data };
    } else {
      products.unshift({ id: 'p' + Date.now().toString(36), ...data });
    }

    closeEditor();
    save(isEdit ? 'تعديل منتج' : 'منتج جديد');
  });
}

/* ---------- import / export ---------- */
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
    toast('تم تصدير نسخة احتياطية من المنتجات');
  });

  $('exportSiteBtn').addEventListener('click', () => {
    download('site.json', settings);
    toast('تم تصدير نسخة احتياطية من الإعدادات');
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
        render();
        save('استيراد منتجات');
        toast(`تم استيراد ${cleaned.length} منتج — جاري النشر`);
      } else if (parsed && typeof parsed === 'object') {
        settings = { ...settings, ...parsed };
        fillSettings();
        fillAnnouncement();
        renderSections();
        render();
        save('استيراد إعدادات');
        toast('تم استيراد الإعدادات — جاري النشر');
      } else {
        throw new Error('bad');
      }
    } catch (_) {
      toast('ملف غير صالح — لازم products.json أو site.json', true);
    }
    e.target.value = '';
  });

  $('reloadBtn').addEventListener('click', async () => {
    if (!confirm('تحميل البيانات الحالية من GitHub؟ التعديلات اللي لسه منشورة هتتمسح من الشاشة.')) return;
    await loadAll();
    toast('تم التحميل من GitHub');
  });
}

/* ---------- auth ---------- */
function showApp() {
  $('login').hidden = true;
  $('admin').hidden = false;
  loadAll();
}

function initLogin() {
  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const value = $('pass').value.trim();
    if (!value) return;

    const btn = $('loginBtn');
    btn.disabled = true;
    btn.textContent = 'بيتم التحقق…';
    try {
      await loginApi(value);
      password = value;
      sessionStorage.setItem(SS_PASS, value);
      sessionStorage.setItem(SS_AUTH, '1');
      $('loginError').textContent = '';
      $('pass').value = '';
      showApp();
    } catch (err) {
      $('loginError').textContent =
        err && err.status === 401 ? 'كلمة المرور غلط، جرّب تاني.' : 'مش قادر أوصل للسيرفر — جرّب تاني.';
      $('pass').select();
    } finally {
      btn.disabled = false;
      btn.textContent = 'دخول';
    }
  });

  $('logoutBtn').addEventListener('click', () => {
    sessionStorage.removeItem(SS_AUTH);
    sessionStorage.removeItem(SS_PASS);
    password = '';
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

$('publishBtn').addEventListener('click', () => publish('نشر يدوي'));

$('passForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const current = $('curPass').value;
  const next = $('newPass').value.trim();
  if (next.length < 4) {
    toast('كلمة المرور الجديدة لازم تكون 4 أحرف على الأقل', true);
    return;
  }
  try {
    await api('/api/password', { current, password: next });
    password = next;
    sessionStorage.setItem(SS_PASS, next);
    $('curPass').value = '';
    $('newPass').value = '';
    toast('تم تغيير كلمة المرور');
    setSync('ok', 'كلمة المرور اتغيرت');
  } catch (err) {
    toast(err && err.status === 401 ? 'كلمة المرور الحالية غلط' : 'مش قادر أغيّر كلمة المرور', true);
  }
});

if (sessionStorage.getItem(SS_AUTH) === '1' && password) {
  showApp();
}
