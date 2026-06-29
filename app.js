// ============================================
// تطبيق POS بسيط - vanilla JS
// ============================================

const STORAGE_KEYS = {
  products: 'pos_products',
  invoice: 'pos_invoice'
};

// ---------- تخزين المنتجات ----------
function getProducts() {
  return JSON.parse(localStorage.getItem(STORAGE_KEYS.products) || '[]');
}

function saveProducts(products) {
  localStorage.setItem(STORAGE_KEYS.products, JSON.stringify(products));
}

function findProduct(barcode) {
  return getProducts().find(p => p.barcode === barcode);
}

// ---------- إدارة الفاتورة ----------
function getInvoice() {
  return JSON.parse(localStorage.getItem(STORAGE_KEYS.invoice) || '[]');
}

function saveInvoice(invoice) {
  localStorage.setItem(STORAGE_KEYS.invoice, JSON.stringify(invoice));
}

function addToInvoice(barcode) {
  const product = findProduct(barcode);
  if (!product) {
    flashMessage(`⚠️ باركود غير موجود: ${barcode}`, 'error');
    return false;
  }

  const invoice = getInvoice();
  const existing = invoice.find(i => i.barcode === barcode);

  if (existing) {
    existing.qty += 1;
    existing.total = existing.qty * existing.price;
  } else {
    invoice.push({
      barcode: product.barcode,
      name: product.name,
      price: product.price,
      qty: 1,
      total: product.price
    });
  }

  saveInvoice(invoice);
  renderInvoice();
  return true;
}

function removeFromInvoice(barcode) {
  const invoice = getInvoice().filter(i => i.barcode !== barcode);
  saveInvoice(invoice);
  renderInvoice();
}

function clearInvoice() {
  if (!confirm('هل تريد تفريغ الفاتورة؟')) return;
  saveInvoice([]);
  renderInvoice();
}

function checkout() {
  const invoice = getInvoice();
  if (invoice.length === 0) {
    alert('الفاتورة فارغة!');
    return;
  }

  const total = invoice.reduce((s, i) => s + i.total, 0);
  const items = invoice.reduce((s, i) => s + i.qty, 0);

  // تحديث المخزون
  const products = getProducts();
  invoice.forEach(item => {
    const p = products.find(p => p.barcode === item.barcode);
    if (p && typeof p.stock === 'number') {
      p.stock = Math.max(0, (p.stock || 0) - item.qty);
    }
  });
  saveProducts(products);

  alert(`✅ تم البيع بنجاح!\nعدد الأصناف: ${items}\nالإجمالي: ${total.toFixed(2)} ر.س`);

  saveInvoice([]);
  renderInvoice();
  renderInventory();
}

function renderInvoice() {
  const tbody = document.querySelector('#invoice-table tbody');
  const invoice = getInvoice();
  tbody.innerHTML = '';

  let total = 0;
  invoice.forEach(item => {
    total += item.total;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${item.name}</td>
      <td>${item.price.toFixed(2)}</td>
      <td>${item.qty}</td>
      <td>${item.total.toFixed(2)}</td>
      <td><button class="delete-btn" data-code="${item.barcode}">✕</button></td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById('grand-total').textContent = total.toFixed(2);
  document.getElementById('item-count').textContent = invoice.length;

  tbody.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', () => removeFromInvoice(btn.dataset.code));
  });
}

// ---------- إضافة منتج ----------
function addProduct(e) {
  e.preventDefault();

  const product = {
    barcode: document.getElementById('new-barcode').value.trim(),
    name: document.getElementById('new-name').value.trim(),
    price: parseFloat(document.getElementById('new-price').value),
    stock: parseInt(document.getElementById('new-stock').value) || 0
  };

  if (!product.barcode || !product.name || isNaN(product.price)) {
    showAddMsg('الرجاء تعبئة كل الحقول', 'error');
    return;
  }

  const products = getProducts();
  if (findProduct(product.barcode)) {
    showAddMsg('هذا الباركود مسجل من قبل', 'error');
    return;
  }

  products.push(product);
  saveProducts(products);

  showAddMsg(`✅ تم حفظ "${product.name}"`, 'success');
  e.target.reset();
  document.getElementById('new-stock').value = 0;
  renderInventory();
}

function showAddMsg(text, type) {
  const el = document.getElementById('add-msg');
  el.textContent = text;
  el.className = `msg ${type}`;
  setTimeout(() => el.className = 'msg', 3000);
}

// ---------- المخزون ----------
function renderInventory() {
  const tbody = document.querySelector('#inventory-table tbody');
  const search = document.getElementById('search').value.toLowerCase();
  const products = getProducts().filter(p =>
    p.name.toLowerCase().includes(search) || p.barcode.includes(search)
  );

  tbody.innerHTML = '';
  products.forEach(p => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${p.barcode}</td>
      <td>${p.name}</td>
      <td>${p.price.toFixed(2)}</td>
      <td>${p.stock ?? '∞'}</td>
      <td><button class="delete-btn" data-code="${p.barcode}">🗑</button></td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!confirm('حذف هذا المنتج؟')) return;
      saveProducts(getProducts().filter(p => p.barcode !== btn.dataset.code));
      renderInventory();
    });
  });
}

// ---------- الاستعلام عن السعر ----------
function lookupProduct(barcode) {
  const box = document.getElementById('lookup-result');
  const product = findProduct(barcode);

  if (!product) {
    box.innerHTML = `<div class="not-found">❌ باركود غير موجود: ${barcode}</div>`;
    return;
  }

  box.innerHTML = `
    <div class="name">${product.name}</div>
    <div class="price">${product.price.toFixed(2)} ر.س</div>
    ${product.stock != null ? `<div style="color:#6b7280;margin-top:.5rem">المخزون: ${product.stock}</div>` : ''}
  `;
}

// ---------- ماسح الباركود ----------
let scanners = { sell: null, add: null, lookup: null };

function startScanner(elementId, onScan) {
  const el = document.getElementById(elementId);
  if (!el) return;

  // تنظيف أي ماسح سابق
  el.innerHTML = '';

  const scanner = new Html5Qrcode(elementId);
  scanners[elementId] = scanner;

  scanner.start(
    { facingMode: 'environment' },
    { fps: 10, qrbox: { width: 250, height: 150 } },
    (decodedText) => {
      onScan(decodedText);
    },
    () => { /* نتجاهل أخطاء الإطار */ }
  ).catch(err => {
    el.innerHTML = `<p style="color:#dc2626;padding:1rem">⚠️ تعذر فتح الكاميرا: ${err}</p>
      <p style="color:#6b7280;padding:.5rem">تأكد من السماح للموقع بالوصول للكاميرا</p>`;
  });
}

function stopScanner(key) {
  const scanner = scanners[key];
  if (scanner && scanner.isScanning) {
    scanner.stop().then(() => scanner.clear()).catch(() => {});
  }
  scanners[key] = null;
}

// ---------- التبويبات ----------
function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      // إيقاف أي ماسح مفتوح
      stopScanner('reader-sell');
      stopScanner('reader-add');
      stopScanner('reader-lookup');
      document.getElementById('start-sell').disabled = false;
      document.getElementById('stop-sell').disabled = true;
      document.getElementById('start-lookup').disabled = false;
      document.getElementById('stop-lookup').disabled = true;

      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.add('active');

      if (btn.dataset.tab === 'inventory') renderInventory();
    });
  });
}

// ---------- رسائل سريعة ----------
function flashMessage(text, type) {
  const existing = document.querySelector('.flash');
  if (existing) existing.remove();

  const div = document.createElement('div');
  div.className = `flash msg ${type}`;
  div.textContent = text;
  div.style.cssText = 'position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:9999;';
  document.body.appendChild(div);
  setTimeout(() => div.remove(), 2500);
}

// ---------- تهيئة ----------
document.addEventListener('DOMContentLoaded', () => {
  // التبويبات
  setupTabs();

  // الفاتورة
  renderInvoice();
  document.getElementById('clear-invoice').addEventListener('click', clearInvoice);
  document.getElementById('checkout').addEventListener('click', checkout);

  // إضافة منتج
  document.getElementById('add-form').addEventListener('submit', addProduct);
  document.getElementById('scan-for-add').addEventListener('click', () => {
    startScanner('reader-add', (text) => {
      document.getElementById('new-barcode').value = text;
      stopScanner('reader-add');
    });
  });

  // ماسح البيع
  document.getElementById('start-sell').addEventListener('click', () => {
    document.getElementById('start-sell').disabled = true;
    document.getElementById('stop-sell').disabled = false;
    startScanner('reader-sell', (text) => addToInvoice(text));
  });
  document.getElementById('stop-sell').addEventListener('click', () => {
    document.getElementById('start-sell').disabled = false;
    document.getElementById('stop-sell').disabled = true;
    stopScanner('reader-sell');
  });

  // ماسح الاستعلام
  document.getElementById('start-lookup').addEventListener('click', () => {
    document.getElementById('start-lookup').disabled = true;
    document.getElementById('stop-lookup').disabled = false;
    startScanner('reader-lookup', (text) => lookupProduct(text));
  });
  document.getElementById('stop-lookup').addEventListener('click', () => {
    document.getElementById('start-lookup').disabled = false;
    document.getElementById('stop-lookup').disabled = true;
    stopScanner('reader-lookup');
  });

  // البحث في المخزون
  document.getElementById('search').addEventListener('input', renderInventory);

  // اختصار: إدخال باركود يدوي في الفاتورة
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.key === 'Enter' && document.querySelector('#sell.active')) {
      // المستخدم يمكنه استخدام قارئ باركود USB - يكتب الباركود ويضغط Enter
      // (هذا اختياري - قراء الباركود USB يرسلون الباركود بسرعة متبوعاً بـ Enter)
    }
  });
});