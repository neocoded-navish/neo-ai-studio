(() => {
  const appShell = document.getElementById('appShell');
  const sidebar = document.getElementById('sidebar');
  const sidebarToggleBtn = document.getElementById('sidebarToggleBtn');
  const newChatBtn = document.getElementById('newChatBtn');
  const clearHistoryBtn = document.getElementById('clearHistoryBtn');
  const historyList = document.getElementById('historyList');

  const useRefToggle = document.getElementById('useRefToggle');
  const refCardBody = document.getElementById('refCardBody');
  const templateThumb = document.getElementById('templateThumb');
  const refTitle = document.getElementById('refTitle');
  const viewRefBtn = document.getElementById('viewRefBtn');
  const templateInput = document.getElementById('templateInput');
  const removeTemplateBtn = document.getElementById('removeTemplateBtn');
  const templateStatus = document.getElementById('templateStatus');

  const statusDot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  const settingsBtn = document.getElementById('settingsBtn');

  const chatTitle = document.getElementById('chatTitle');
  const engineBadge = document.getElementById('engineBadge');
  const togglePreviewBtn = document.getElementById('togglePreviewBtn');
  const chatMessages = document.getElementById('chatMessages');

  const fileList = document.getElementById('fileList');
  const fileInput = document.getElementById('fileInput');
  const modeBtns = Array.from(document.querySelectorAll('.mode-pill'));
  const fmtBtns = Array.from(document.querySelectorAll('.fmt-btn'));
  const promptInput = document.getElementById('promptInput');
  const genStatus = document.getElementById('genStatus');
  const sendBtn = document.getElementById('sendBtn');

  const previewMeta = document.getElementById('previewMeta');
  const invoiceStyleSelect = document.getElementById('invoiceStyleSelect');
  const fitZoomBtn = document.getElementById('fitZoomBtn');
  const exportFormat = document.getElementById('exportFormat');
  const downloadBtn = document.getElementById('downloadBtn');
  const copyImgBtn = document.getElementById('copyImgBtn');
  const printBtn = document.getElementById('printBtn');
  const previewStage = document.getElementById('previewStage');
  const previewCanvas = document.getElementById('previewCanvas');

  const refModal = document.getElementById('refModal');
  const refModalClose = document.getElementById('refModalClose');
  const refModalImg = document.getElementById('refModalImg');

  const settingsModal = document.getElementById('settingsModal');
  const settingsClose = document.getElementById('settingsClose');
  const keyStatusBox = document.getElementById('keyStatusBox');
  const groqKeyInput = document.getElementById('groqKeyInput');
  const pollinationsKeyInput = document.getElementById('pollinationsKeyInput');
  const saveSettingsBtn = document.getElementById('saveSettingsBtn');

  const STORAGE_KEY = 'neo_chats_v2';
  let chats = loadChats();
  let activeChatId = chats[0]?.id || null;
  let currentMode = 'auto';
  let attachedFiles = [];
  let hasTemplate = false;
  let templateUrl = '/invoice-template.jpg';
  let referenceStyle = null;
  let isSending = false;
  let fitMode = true;

  const STARTERS = [
    {
      title: 'Kinetix Invoice (Rich Formatting)',
      desc: 'Create a formatted invoice using the attached Kinetix template as reference.',
      mode: 'invoice',
      prompt: 'Create an invoice for **Rohan Verma**, Address: 18 Park Street, Kolkata - 700016, Phone: +91 98300 11223. Items: 3x **Custom PCB** ₹600, 2x *Servo Motor Kit* ₹950. Delivery ₹150, Discount ₹50. Payment Mode: Prepaid. Order Note: **Priority dispatch** — *handle fragile boards carefully*. Make the order note italic.',
    },
    {
      title: 'Quick Business Invoice',
      desc: 'Generate a complete multi-item invoice with tax and customer details.',
      mode: 'invoice',
      prompt: 'Make an invoice for Acme Robotics, Bill to Meera Nair, 42 MG Road Bengaluru, meera@acme.in. Items: 4x LiDAR Sensor ₹3,200, 2x Jetson Carrier Board ₹5,500. 18% GST, Status: PAID, Payment Mode: Bank Transfer.',
    },
    {
      title: 'Product Poster',
      desc: 'Design a bold promotional poster for a hardware kit or product.',
      mode: 'poster',
      prompt: 'Design a **bold** product poster for **Kinetix Rover X1**. Price: ₹4,999, Offer: **20% Launch Discount**. Features: **4WD All-Terrain**, *ESP32 Wi-Fi + BLE*, Modular Sensor Bay. CTA: Order at @kinetix_robotics',
    },
    {
      title: 'USD Invoice with GST/Tax',
      desc: 'Create an international USD invoice with tax, discount, and formatted notes.',
      mode: 'invoice',
      prompt: 'Create an invoice for **Elena Vance**, Address: 740 Howard St, San Francisco, CA, Phone: +1 415 890 3321, Currency: USD. Items: 2x **Autonomous Chassis** $450, 4x *LIDAR Array* $180. 8% tax, Discount $60, Status: PAID, Payment Mode: Wire Transfer. Order Note: **Export cleared** — *deliver before Friday*.',
    },
  ];

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function loadChats() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveChats() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(chats.slice(0, 25)));
    } catch (_) {}
  }

  function getActiveChat() {
    return chats.find((c) => c.id === activeChatId) || null;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderInlineRich(text) {
    let s = escapeHtml(text || '');
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<u>$1</u>');
    s = s.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
    s = s.replace(/(^|[\s(\["'])_([^_\s][^_]*)_(?=[\s.,!?;:)\]"']|$)/g, '$1<em>$2</em>');
    return s;
  }

  function renderMarkdown(text) {
    const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    const out = [];
    let inList = null;

    const closeList = () => {
      if (inList) {
        out.push(`</${inList}>`);
        inList = null;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      if (!line.trim()) {
        closeList();
        continue;
      }
      const ulMatch = line.match(/^\s*[-*•]\s+(.+)$/);
      if (ulMatch) {
        if (inList !== 'ul') { closeList(); out.push('<ul>'); inList = 'ul'; }
        out.push(`<li>${renderInlineRich(ulMatch[1])}</li>`);
        continue;
      }
      const olMatch = line.match(/^\s*\d+\.\s+(.+)$/);
      if (olMatch) {
        if (inList !== 'ol') { closeList(); out.push('<ol>'); inList = 'ol'; }
        out.push(`<li>${renderInlineRich(olMatch[1])}</li>`);
        continue;
      }
      closeList();
      if (line.startsWith('### ')) {
        out.push(`<p><strong>${renderInlineRich(line.slice(4))}</strong></p>`);
      } else if (line.startsWith('## ')) {
        out.push(`<p><strong>${renderInlineRich(line.slice(3))}</strong></p>`);
      } else if (line.startsWith('> ')) {
        out.push(`<blockquote>${renderInlineRich(line.slice(2))}</blockquote>`);
      } else {
        out.push(`<p>${renderInlineRich(line)}</p>`);
      }
    }
    closeList();
    return `<div class="rich-text">${out.join('')}</div>`;
  }

  function fieldClass(doc, key) {
    const fmt = doc && doc.formatting;
    if (!fmt) return '';
    const classes = [];
    if (Array.isArray(fmt.boldFields) && fmt.boldFields.includes(key)) classes.push('fmt-bold');
    if (Array.isArray(fmt.italicFields) && fmt.italicFields.includes(key)) classes.push('fmt-italic');
    if (Array.isArray(fmt.underlineFields) && fmt.underlineFields.includes(key)) classes.push('fmt-underline');
    return classes.join(' ');
  }

  function fmtMoney(n, currency) {
    const num = Number(n) || 0;
    const cur = (currency || 'INR').toUpperCase();
    const symbol = { INR: '₹', USD: '$', EUR: '€', GBP: '£' }[cur] || (cur + ' ');
    const locale = cur === 'INR' ? 'en-IN' : 'en-US';
    const formatted = Math.abs(num).toLocaleString(locale, { maximumFractionDigits: 2 });
    return (num < 0 ? '-' : '') + symbol + formatted;
  }

  function setStatus(msg, isError = false) {
    genStatus.textContent = msg;
    genStatus.className = 'composer-hint' + (isError ? ' error' : '');
  }

  function setMode(mode) {
    currentMode = mode;
    modeBtns.forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  }

  modeBtns.forEach((btn) => btn.addEventListener('click', () => setMode(btn.dataset.mode)));

  // Formatting buttons & Ctrl+B/I/U shortcuts in composer
  function applyInlineFormat(type) {
    const start = promptInput.selectionStart;
    const end = promptInput.selectionEnd;
    const val = promptInput.value;
    const selected = val.slice(start, end) || (type === 'bullet' ? 'Item' : 'text');
    let replacement = selected;
    if (type === 'bold') replacement = `**${selected}**`;
    else if (type === 'italic') replacement = `*${selected}*`;
    else if (type === 'underline') replacement = `__${selected}__`;
    else if (type === 'bullet') replacement = `\n- ${selected}`;

    promptInput.value = val.slice(0, start) + replacement + val.slice(end);
    promptInput.focus();
    const cursor = start + replacement.length;
    promptInput.setSelectionRange(cursor, cursor);
    autoResizeInput();
  }

  fmtBtns.forEach((btn) => {
    btn.addEventListener('click', () => applyInlineFormat(btn.dataset.fmt));
  });

  function autoResizeInput() {
    promptInput.style.height = 'auto';
    promptInput.style.height = Math.min(180, Math.max(44, promptInput.scrollHeight)) + 'px';
  }
  promptInput.addEventListener('input', autoResizeInput);

  promptInput.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') { e.preventDefault(); applyInlineFormat('bold'); return; }
      if (k === 'i') { e.preventDefault(); applyInlineFormat('italic'); return; }
      if (k === 'u') { e.preventDefault(); applyInlineFormat('underline'); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  fileInput.addEventListener('change', (e) => {
    const files = Array.from(e.target.files || []);
    attachedFiles = attachedFiles.concat(files).slice(0, 5);
    renderFileList();
    fileInput.value = '';
  });

  function renderFileList() {
    fileList.innerHTML = '';
    attachedFiles.forEach((f, idx) => {
      const chip = document.createElement('div');
      chip.className = 'file-chip';
      chip.innerHTML = `<span>${escapeHtml(f.name)}</span><button type="button" aria-label="Remove">×</button>`;
      chip.querySelector('button').addEventListener('click', () => {
        attachedFiles.splice(idx, 1);
        renderFileList();
      });
      fileList.appendChild(chip);
    });
  }

  function renderHistory() {
    if (!chats.length) {
      historyList.innerHTML = '<div class="history-empty">No conversations yet.</div>';
      return;
    }
    historyList.innerHTML = '';
    chats.forEach((chat) => {
      const el = document.createElement('div');
      el.className = 'history-item' + (chat.id === activeChatId ? ' active' : '');
      const d = new Date(chat.ts);
      const time = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const badge = chat.lastMode || 'chat';
      el.innerHTML = `
        <div class="hi-top">
          <span class="hi-mode ${escapeHtml(badge)}">${escapeHtml(badge)}</span>
          <span class="hi-time">${escapeHtml(time)}</span>
        </div>
        <div class="hi-title">${escapeHtml(chat.title || 'New Chat')}</div>
      `;
      el.addEventListener('click', () => {
        activeChatId = chat.id;
        renderHistory();
        renderActiveChat();
        sidebar.classList.remove('open');
      });
      historyList.appendChild(el);
    });
  }

  function createNewChat() {
    const id = uid();
    const chat = {
      id,
      title: 'New Studio Chat',
      ts: Date.now(),
      lastMode: 'chat',
      messages: [],
      currentResult: null,
      posterImageDataUrl: null,
    };
    chats.unshift(chat);
    activeChatId = id;
    saveChats();
    renderHistory();
    renderActiveChat();
    promptInput.focus();
  }

  newChatBtn.addEventListener('click', createNewChat);

  clearHistoryBtn.addEventListener('click', () => {
    chats = [];
    activeChatId = null;
    saveChats();
    renderHistory();
    renderActiveChat();
  });

  sidebarToggleBtn.addEventListener('click', () => sidebar.classList.toggle('open'));

  togglePreviewBtn.addEventListener('click', () => {
    const hidden = appShell.classList.toggle('preview-hidden');
    togglePreviewBtn.textContent = hidden ? 'Show Preview' : 'Hide Preview';
  });

  function renderActiveChat() {
    const chat = getActiveChat();
    if (!chat) {
      chatTitle.textContent = 'New Studio Chat';
      renderWelcome();
      renderEmptyPreview();
      return;
    }
    chatTitle.textContent = chat.title || 'Studio Chat';

    if (!chat.messages.length) {
      renderWelcome();
    } else {
      chatMessages.innerHTML = '';
      chat.messages.forEach((m) => appendMessageNode(m, false));
      chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    if (chat.currentResult) {
      renderPreview(chat.currentResult, chat.posterImageDataUrl || chat.aiImageDataUrl);
    } else {
      renderEmptyPreview();
    }
  }

  function renderWelcome() {
    chatMessages.innerHTML = `
      <div class="chat-welcome">
        <div class="welcome-badge">✦ Kinetix Reference Loaded · Rich Formatting Active</div>
        <h2>What would you like to create?</h2>
        <p>Chat naturally with <strong>NEO</strong>. Use <strong>**bold**</strong>, <em>*italics*</em>, <u>__underline__</u>, or formatting instructions like <em>“make the order note italic”</em>. Your attached template is used strictly as a design reference.</p>
        <div class="starter-grid">
          ${STARTERS.map((s, idx) => `
            <button type="button" class="starter-card" data-starter="${idx}">
              <strong>${escapeHtml(s.title)}</strong>
              <span>${escapeHtml(s.desc)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
    chatMessages.querySelectorAll('.starter-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = STARTERS[Number(btn.dataset.starter)];
        if (!s) return;
        setMode(s.mode);
        promptInput.value = s.prompt;
        autoResizeInput();
        sendMessage();
      });
    });
  }

  function appendMessageNode(msg, scroll = true) {
    const welcome = chatMessages.querySelector('.chat-welcome');
    if (welcome) welcome.remove();

    const row = document.createElement('div');
    row.className = `msg-row ${msg.role}`;

    if (msg.role === 'assistant') {
      const av = document.createElement('div');
      av.className = 'msg-avatar';
      av.textContent = 'N';
      row.appendChild(av);
    }

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';

    if (Array.isArray(msg.attachments) && msg.attachments.length) {
      const attWrap = document.createElement('div');
      attWrap.className = 'msg-attachments';
      msg.attachments.forEach((name) => {
        const chip = document.createElement('span');
        chip.className = 'msg-attach-chip';
        chip.textContent = '📎 ' + name;
        attWrap.appendChild(chip);
      });
      bubble.appendChild(attWrap);
    }

    const body = document.createElement('div');
    body.innerHTML = renderMarkdown(msg.content);
    bubble.appendChild(body);

    if (msg.result) {
      const doc = msg.result.document || {};
      const pill = document.createElement('div');
      pill.className = 'artifact-pill';
      const title = msg.result.mode === 'invoice'
        ? `Invoice ${doc.invoiceNumber || ''} — ${(doc.billTo?.name || 'Customer').replace(/[*_]/g, '')}`
        : `Poster — ${(doc.productName || doc.headline || 'Design').replace(/[*_]/g, '')}`;
      const sub = msg.result.mode === 'invoice'
        ? `Total: ${fmtMoney(doc.total, doc.currency)} · ${doc.status || 'PREPAID'}`
        : `Theme: ${(doc.theme || 'modern').toUpperCase()}`;
      pill.innerHTML = `
        <div>
          <div class="artifact-pill-title">${escapeHtml(title)}</div>
          <div class="artifact-pill-sub">${escapeHtml(sub)}</div>
        </div>
        <div class="artifact-pill-actions">
          <button type="button" class="artifact-pill-btn ghost" data-act="pdf">⬇ PDF</button>
          <span class="artifact-pill-btn">Preview ↗</span>
        </div>
      `;
      pill.addEventListener('click', (ev) => {
        const isPdfBtn = ev.target && ev.target.dataset && ev.target.dataset.act === 'pdf';
        appShell.classList.remove('preview-hidden');
        togglePreviewBtn.textContent = 'Hide Preview';
        const chat = getActiveChat();
        if (chat) {
          chat.currentResult = msg.result;
          renderPreview(msg.result, chat.posterImageDataUrl || chat.aiImageDataUrl);
          if (isPdfBtn) exportDocument('pdf');
        }
      });
      bubble.appendChild(pill);
    }

    row.appendChild(bubble);
    chatMessages.appendChild(row);
    if (scroll) chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function showTypingIndicator() {
    const welcome = chatMessages.querySelector('.chat-welcome');
    if (welcome) welcome.remove();
    const row = document.createElement('div');
    row.className = 'msg-row assistant';
    row.id = 'typingIndicator';
    row.innerHTML = `
      <div class="msg-avatar">N</div>
      <div class="msg-bubble"><div class="typing-dots"><span></span><span></span><span></span></div></div>
    `;
    chatMessages.appendChild(row);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function hideTypingIndicator() {
    const el = document.getElementById('typingIndicator');
    if (el) el.remove();
  }

  async function sendMessage() {
    if (isSending) return;
    const prompt = promptInput.value.trim();
    if (!prompt && !attachedFiles.length) {
      setStatus('Type a message or attach a file first.', true);
      promptInput.focus();
      return;
    }

    if (!getActiveChat()) createNewChat();
    const chat = getActiveChat();

    const fileNames = attachedFiles.map((f) => f.name);
    const attachedImageData = await readFirstAttachedImage();

    const userMsg = {
      role: 'user',
      content: prompt || 'Please process the attached file(s).',
      attachments: fileNames,
    };
    chat.messages.push(userMsg);
    if (chat.messages.length === 1 && prompt) {
      chat.title = prompt.replace(/[*_`]/g, '').slice(0, 44);
      chatTitle.textContent = chat.title;
    }
    appendMessageNode(userMsg);

    promptInput.value = '';
    autoResizeInput();
    isSending = true;
    sendBtn.disabled = true;
    setStatus('NEO is thinking…');
    showTypingIndicator();

    try {
      const fd = new FormData();
      fd.append('prompt', prompt);
      fd.append('mode', currentMode);
      fd.append('useTemplateReference', useRefToggle.checked ? 'true' : 'false');
      fd.append('history', JSON.stringify(chat.messages.slice(-7, -1).map((m) => ({ role: m.role, content: m.content }))));
      if (chat.currentResult) {
        fd.append('currentDocument', JSON.stringify(chat.currentResult));
      }
      attachedFiles.forEach((f) => fd.append('attachments', f, f.name));

      const res = await fetch('/api/chat', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Request failed.');

      attachedFiles = [];
      renderFileList();
      hideTypingIndicator();

      const engineLabel = data.provider === 'groq'
        ? `Groq (${data.model})`
        : data.provider === 'pollinations'
          ? `Pollinations (${data.model})`
          : data.provider === 'pollinations-free'
            ? 'Pollinations Free'
            : 'NEO Smart Engine';
      engineBadge.textContent = `Powered by ${engineLabel}`;

      if (data.result) {
        chat.currentResult = data.result;
        chat.lastMode = data.result.mode || 'invoice';
        if (attachedImageData && data.result.mode === 'poster') {
          chat.posterImageDataUrl = attachedImageData;
        }
        renderPreview(data.result, chat.posterImageDataUrl);
      }
      const assistantMsg = {
        role: 'assistant',
        content: data.reply,
        result: data.result || null,
      };
      chat.messages.push(assistantMsg);
      appendMessageNode(assistantMsg);
      setStatus('Ready — Ctrl+B/I/U for formatting · follow-up edits supported.');

      chat.ts = Date.now();
      saveChats();
      renderHistory();
    } catch (err) {
      hideTypingIndicator();
      const errMsg = { role: 'assistant', content: `Sorry, something went wrong: **${err.message}**` };
      chat.messages.push(errMsg);
      appendMessageNode(errMsg);
      setStatus(err.message, true);
    } finally {
      isSending = false;
      sendBtn.disabled = false;
    }
  }

  sendBtn.addEventListener('click', sendMessage);

  async function readFirstAttachedImage() {
    const img = attachedFiles.find((f) => f.type && f.type.startsWith('image/'));
    if (!img) return null;
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(img);
    });
  }

  // ====== Document Renderers & Preview Fit ======
  function applyPreviewFit() {
    const docNode = document.getElementById('docRoot');
    if (!docNode || !fitMode) {
      previewCanvas.style.transform = '';
      previewCanvas.style.marginBottom = '';
      return;
    }
    const avail = Math.max(280, previewStage.clientWidth - 44);
    const naturalW = 820;
    if (avail < naturalW) {
      const scale = avail / naturalW;
      previewCanvas.style.transform = `scale(${scale.toFixed(4)})`;
      const h = docNode.offsetHeight || 1000;
      previewCanvas.style.marginBottom = `-${Math.round(h * (1 - scale))}px`;
    } else {
      previewCanvas.style.transform = '';
      previewCanvas.style.marginBottom = '';
    }
  }

  window.addEventListener('resize', applyPreviewFit);

  fitZoomBtn.classList.add('active');
  fitZoomBtn.addEventListener('click', () => {
    fitMode = !fitMode;
    fitZoomBtn.classList.toggle('active', fitMode);
    fitZoomBtn.textContent = fitMode ? 'Fit' : '100%';
    applyPreviewFit();
  });

  function renderEmptyPreview() {
    downloadBtn.disabled = true;
    copyImgBtn.disabled = true;
    printBtn.disabled = true;
    invoiceStyleSelect.hidden = false;
    previewMeta.textContent = 'Ready';
    previewCanvas.style.transform = '';
    previewCanvas.style.marginBottom = '';
    previewCanvas.innerHTML = `
      <div class="empty-preview">
        <div class="empty-icon">✦</div>
        <h3>Document & Design Canvas</h3>
        <p>Ask NEO in the chat to create an <strong>invoice</strong> or <strong>product poster</strong>. Your Kinetix template is loaded as a visual reference.</p>
      </div>
    `;
  }

  function renderPreview(result, imageDataUrl) {
    if (!result) return renderEmptyPreview();
    downloadBtn.disabled = false;
    copyImgBtn.disabled = false;
    printBtn.disabled = false;
    const doc = result.document || {};

    if (result.mode === 'poster') {
      invoiceStyleSelect.hidden = true;
      previewMeta.textContent = `Poster · ${(doc.theme || 'modern').toUpperCase()}`;
      previewCanvas.innerHTML = buildPosterHTML(doc, imageDataUrl);
      requestAnimationFrame(applyPreviewFit);
      return;
    }

    invoiceStyleSelect.hidden = false;
    const styleChoice = invoiceStyleSelect.value;
    const useRef = useRefToggle.checked && styleChoice === 'reference';
    previewMeta.textContent = `Invoice · ${String(doc.invoiceNumber || 'Draft').replace(/^\[|\]$/g, '')}`;
    previewCanvas.innerHTML = useRef ? buildKinetixInvoiceHTML(doc) : buildClassicInvoiceHTML(doc);
    requestAnimationFrame(applyPreviewFit);
  }

  invoiceStyleSelect.addEventListener('change', () => {
    const chat = getActiveChat();
    if (chat && chat.currentResult && chat.currentResult.mode === 'invoice') {
      renderPreview(chat.currentResult, chat.posterImageDataUrl);
    }
  });

  useRefToggle.addEventListener('change', () => {
    const chat = getActiveChat();
    if (chat && chat.currentResult && chat.currentResult.mode === 'invoice') {
      renderPreview(chat.currentResult, chat.posterImageDataUrl);
    }
  });

  function buildKinetixInvoiceHTML(doc) {
    const ref = referenceStyle || {};
    const primary = ref.primaryColor || '#0d1e2d';
    const accent = (doc.formatting && doc.formatting.accentColor) || ref.accentColor || '#c5e063';
    const cardTint = ref.cardTint || '#eef2f6';
    const currency = doc.currency || 'INR';
    const items = Array.isArray(doc.items) ? doc.items : [];
    const subtotal = items.reduce((s, it) => s + (Number(it.amount) || 0), 0);
    const discount = Number(doc.discount) || 0;
    const shipping = Number(doc.shipping) || 0;
    const taxPercent = Number(doc.taxPercent) || 0;
    const taxAmount = subtotal * (taxPercent / 100);
    const total = subtotal - discount + taxAmount + shipping;

    const bt = doc.billTo || {};
    const addrParts = [bt.addressLine1 || bt.address, bt.addressLine2].map((s) => String(s || '').trim()).filter(Boolean);
    const custAddress = [...new Set(addrParts)].join(', ');
    const phoneParts = [bt.phone1 || bt.phone, bt.phone2].map((s) => String(s || '').trim()).filter(Boolean);
    const custPhone = [...new Set(phoneParts)].join(', ');
    const invNo = String(doc.invoiceNumber || 'KX-001').replace(/^\[|\]$/g, '');
    const brandShort = doc.brandShort || ref.brandShort || 'KX';
    const isKinetix = (doc.companyName || '').toLowerCase().includes('kinetix') || brandShort === 'KX';

    const logoSvg = isKinetix
      ? `<svg width="108" height="47" viewBox="0 0 198 86" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="KX">
           <path d="M36 0H60L48 30L90 0H124L78 38L88 52L71 69L56 52L26 85H2L20 34H9L36 0Z" fill="#FFFFFF"/>
           <polygon points="118,17 128,28 111,41 102,29" fill="${escapeHtml(accent)}"/>
           <path d="M162 0H196L144 44L174 85H143L124 61L99 85H66L162 0Z" fill="#FFFFFF"/>
         </svg>`
      : `<div class="kx-monogram">${escapeHtml(brandShort)}</div>`;

    const rowsHtml = items.map((it, idx) => {
      const qty = Number(it.quantity) > 0 ? Number(it.quantity) : 1;
      const unit = Number(it.unitPrice) || 0;
      const amt = it.amount != null ? Number(it.amount) : qty * unit;
      return `
      <tr>
        <td>${idx + 1}</td>
        <td class="${fieldClass(doc, 'itemDescription')}">${renderInlineRich(it.description || '')}</td>
        <td>${qty}</td>
        <td>${fmtMoney(unit, currency)}</td>
        <td>${fmtMoney(amt, currency)}</td>
      </tr>
    `;
    }).join('');

    const styleVars = `style="--kx-navy:${escapeHtml(primary)};--kx-lime:${escapeHtml(accent)};--kx-tint:${escapeHtml(cardTint)};"`;

    return `
      <div class="doc kinetix-doc" id="docRoot" ${styleVars}>
        <div class="kx-header">
          <div class="kx-brand-box">
            <div class="kx-logo-row">${logoSvg}</div>
            <div class="kx-brand-title ${fieldClass(doc, 'companyName')}">${renderInlineRich(doc.companyName || 'KINETIX')}</div>
            ${doc.companyTagline ? `<div class="kx-brand-tag">${escapeHtml(doc.companyTagline)}</div>` : ''}
          </div>
          <div class="kx-meta-col">
            <div>
              <div class="kx-invoice-heading">INVOICE</div>
              <table class="kx-meta-table">
                <tr><td>Dated:</td><td>${escapeHtml(doc.invoiceDate || '')}</td></tr>
                <tr><td>Invoice No:</td><td class="${fieldClass(doc, 'invoiceNumber')}">[${escapeHtml(invNo)}]</td></tr>
                <tr><td>Status:</td><td><span class="kx-status-pill ${fieldClass(doc, 'status')}">${escapeHtml(doc.status || 'PREPAID')}</span></td></tr>
              </table>
            </div>
            <div class="kx-meta-rule"></div>
          </div>
        </div>

        <div class="kx-parties">
          <div class="kx-party-card">
            <div class="kx-party-role">By:</div>
            <div class="kx-party-name ${fieldClass(doc, 'companyName')}">${renderInlineRich(doc.companyName || 'Kinetix')}</div>
            ${doc.companyAddress ? `<div class="kx-party-line"><span class="kx-k">Address:</span> ${renderInlineRich(doc.companyAddress).replace(/\n/g, '<br>')}</div>` : ''}
            ${doc.companyInstagram ? `<div class="kx-party-line"><span class="kx-k">Instagram:</span> ${escapeHtml(doc.companyInstagram)}</div>` : ''}
            ${doc.companyEmail ? `<div class="kx-party-line"><span class="kx-k">Email:</span> ${escapeHtml(doc.companyEmail)}</div>` : ''}
            ${doc.companyPhone ? `<div class="kx-party-line"><span class="kx-k">Phone:</span> ${escapeHtml(doc.companyPhone)}</div>` : ''}
          </div>
          <div class="kx-party-card to-card">
            <div class="kx-party-role">To:</div>
            <div class="kx-party-name ${fieldClass(doc, 'customerName')}">${renderInlineRich(bt.name || 'Customer')}</div>
            ${custAddress ? `<div class="kx-party-line"><span class="kx-k">Address:</span> ${renderInlineRich(custAddress)}</div>` : ''}
            ${bt.email ? `<div class="kx-party-line"><span class="kx-k">Email:</span> ${escapeHtml(bt.email)}</div>` : ''}
            ${custPhone ? `<div class="kx-party-line"><span class="kx-k">Phone:</span> ${escapeHtml(custPhone)}</div>` : ''}
          </div>
        </div>

        <table class="kx-table">
          <thead>
            <tr>
              <th>Sno</th>
              <th>Item</th>
              <th>Quantity</th>
              <th>Rate/unit</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="5" style="text-align:center;color:#667;">No items listed</td></tr>'}
          </tbody>
        </table>

        <div class="kx-summary-box">
          <div class="kx-note-cell">
            <div class="kx-note-label">Order Note:</div>
            <div class="kx-note-body ${fieldClass(doc, 'notes')}">${doc.notes ? renderMarkdown(doc.notes) : '<p>Order confirmed.</p>'}</div>
            ${doc.noteLine2 ? `<div class="kx-note-sub ${fieldClass(doc, 'noteLine2')}">${renderInlineRich(doc.noteLine2)}</div>` : ''}
          </div>
          <div>
            <table class="kx-totals-table">
              <tr class="pay-row">
                <td>Payment Mode</td>
                <td class="${fieldClass(doc, 'paymentMode')}">${renderInlineRich(doc.paymentMode || 'Prepaid')}</td>
              </tr>
              <tr><td>Subtotal</td><td>${fmtMoney(subtotal, currency)}</td></tr>
              ${shipping > 0 ? `<tr><td>Delivery Charge</td><td>${fmtMoney(shipping, currency)}</td></tr>` : ''}
              ${taxPercent > 0 ? `<tr><td>Tax (${taxPercent}%)</td><td>${fmtMoney(taxAmount, currency)}</td></tr>` : ''}
              ${discount > 0 ? `<tr><td>Discount</td><td>${fmtMoney(-discount, currency)}</td></tr>` : ''}
              <tr class="total-row">
                <td>Total (${escapeHtml(currency)})</td>
                <td class="${fieldClass(doc, 'total')}">${fmtMoney(total, currency)}</td>
              </tr>
            </table>
          </div>
        </div>

        <div class="kx-footer">
          <div class="kx-footer-bar">
            <span>${escapeHtml(doc.companyInstagram || doc.companyEmail || '')}</span>
            <span class="kx-footer-center">${escapeHtml((doc.companyName || 'KINETIX').toUpperCase())} • ${escapeHtml(brandShort)}</span>
            <span>${escapeHtml(doc.companyPhone || '')}</span>
          </div>
          <div class="kx-footer-sub">
            <span>${escapeHtml(doc.companyName || 'Kinetix')}</span>
            <span>Page 1 of 1</span>
          </div>
        </div>
      </div>
    `;
  }

  function buildClassicInvoiceHTML(doc) {
    const currency = doc.currency || 'INR';
    const items = Array.isArray(doc.items) ? doc.items : [];
    const subtotal = items.reduce((s, it) => s + (Number(it.amount) || 0), 0);
    const taxPercent = Number(doc.taxPercent) || 0;
    const discount = Number(doc.discount) || 0;
    const shipping = Number(doc.shipping) || 0;
    const taxAmount = subtotal * (taxPercent / 100);
    const total = subtotal - discount + taxAmount + shipping;

    const bt = doc.billTo || {};
    const companyContact = [doc.companyAddress, doc.companyEmail, doc.companyPhone].filter(Boolean).join('\n');
    const billToDetails = [bt.address || [bt.addressLine1, bt.addressLine2].filter(Boolean).join(', '), bt.email, bt.phone || [bt.phone1, bt.phone2].filter(Boolean).join(', ')].filter(Boolean).join('\n');

    const rows = items.map((it) => `
      <tr>
        <td class="${fieldClass(doc, 'itemDescription')}">${renderInlineRich(it.description || '')}</td>
        <td>${Number(it.quantity) || 1}</td>
        <td>${fmtMoney(it.unitPrice, currency)}</td>
        <td>${fmtMoney(it.amount, currency)}</td>
      </tr>
    `).join('');

    return `
      <div class="doc invoice-doc" id="docRoot">
        <div class="inv-top">
          <div class="inv-brand">
            <div class="inv-logo">${escapeHtml((doc.companyName || 'N').charAt(0).toUpperCase())}</div>
            <div>
              <div class="inv-company-name ${fieldClass(doc, 'companyName')}">${renderInlineRich(doc.companyName || 'NEO')}</div>
              ${doc.companyTagline ? `<div class="inv-company-tag">${escapeHtml(doc.companyTagline)}</div>` : ''}
              <div class="inv-company-contact">${escapeHtml(companyContact)}</div>
            </div>
          </div>
          <div class="inv-title-block">
            <div class="inv-title">INVOICE</div>
            <div class="inv-meta">
              <table>
                <tr><td>Invoice #</td><td class="${fieldClass(doc, 'invoiceNumber')}">${escapeHtml(doc.invoiceNumber || '')}</td></tr>
                <tr><td>Date</td><td>${escapeHtml(doc.invoiceDate || '')}</td></tr>
                <tr><td>Status</td><td class="${fieldClass(doc, 'status')}">${escapeHtml(doc.status || '')}</td></tr>
              </table>
            </div>
          </div>
        </div>

        <div class="inv-parties">
          <div class="inv-party-label">Bill To</div>
          <div class="inv-party-name ${fieldClass(doc, 'customerName')}">${renderInlineRich(bt.name || '')}</div>
          <div class="inv-party-details">${renderInlineRich(billToDetails)}</div>
        </div>

        <table class="inv-table">
          <thead>
            <tr><th>Description</th><th>Qty</th><th>Unit Price</th><th>Amount</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>

        <div class="inv-summary">
          <div class="inv-notes">
            ${doc.notes ? `<div class="inv-notes-label">Order Note</div><div class="inv-notes-text ${fieldClass(doc, 'notes')}">${renderMarkdown(doc.notes)}</div>` : ''}
            ${doc.paymentMode ? `<div class="inv-notes-label" style="margin-top:14px;">Payment Mode</div><div class="inv-notes-text ${fieldClass(doc, 'paymentMode')}">${renderInlineRich(doc.paymentMode)}</div>` : ''}
          </div>
          <div class="inv-totals">
            <table>
              <tr><td>Subtotal</td><td>${fmtMoney(subtotal, currency)}</td></tr>
              ${discount > 0 ? `<tr><td>Discount</td><td>- ${fmtMoney(discount, currency)}</td></tr>` : ''}
              ${taxPercent > 0 ? `<tr><td>Tax (${taxPercent}%)</td><td>${fmtMoney(taxAmount, currency)}</td></tr>` : ''}
              ${shipping > 0 ? `<tr><td>Delivery</td><td>${fmtMoney(shipping, currency)}</td></tr>` : ''}
              <tr class="total-row"><td>Total</td><td class="${fieldClass(doc, 'total')}">${fmtMoney(total, currency)}</td></tr>
            </table>
          </div>
        </div>

        <div class="inv-footer">
          <div><strong>${escapeHtml(doc.companyName || 'NEO')}</strong></div>
          <div>Generated with NEO</div>
        </div>
      </div>
    `;
  }

  function buildPosterHTML(doc, visualUrl) {
    const theme = ['modern', 'bold', 'minimal', 'luxury'].includes((doc.theme || '').toLowerCase())
      ? doc.theme.toLowerCase()
      : 'modern';
    const features = Array.isArray(doc.features) ? doc.features.filter(Boolean).slice(0, 6) : [];
    const featureHTML = features.map((f, i) => `
      <div class="poster-feature">
        <span class="poster-feature-num">0${i + 1}</span>
        <div class="poster-feature-text">${renderInlineRich(f)}</div>
      </div>
    `).join('');

    const visual = visualUrl
      ? `<div class="poster-product-visual"><img src="${visualUrl}" alt="Product" /></div>`
      : `<div class="poster-product-visual"><div class="poster-product-placeholder">${escapeHtml((doc.productName || doc.brandName || 'NEO').slice(0, 6).toUpperCase())}</div></div>`;

    return `
      <div class="doc poster-doc theme-${theme}" id="docRoot">
        <div class="poster-bg"></div>
        <div class="poster-content">
          <div class="poster-top">
            <div class="poster-brand">
              <div class="poster-brand-mark">${escapeHtml((doc.brandName || 'N').charAt(0).toUpperCase())}</div>
              <div class="poster-brand-name">${escapeHtml(doc.brandName || 'NEO')}</div>
            </div>
            <div class="poster-tag">Featured</div>
          </div>

          <div class="poster-hero">
            <div class="poster-eyebrow">${renderInlineRich(doc.productName || doc.brandName || 'NEO')}</div>
            <h1 class="poster-headline">${renderInlineRich(doc.headline || doc.productName || 'Product Spotlight')}</h1>
            <p class="poster-sub">${renderInlineRich(doc.subheadline || doc.description || '')}</p>
          </div>

          ${visual}
          ${features.length ? `<div class="poster-features">${featureHTML}</div>` : ''}

          <div class="poster-bottom">
            <div>
              ${doc.price ? `<div class="poster-price-label">Price</div><div class="poster-price">${escapeHtml(doc.price)}</div>` : ''}
              ${doc.offer ? `<div class="poster-offer">${renderInlineRich(doc.offer)}</div>` : ''}
            </div>
            <div class="poster-cta-block">
              ${doc.cta ? `<div class="poster-cta">${renderInlineRich(doc.cta)}</div>` : ''}
              <div class="poster-contact">${escapeHtml(doc.contact || '')}${doc.website ? ' · ' + escapeHtml(doc.website) : ''}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ====== Multi-Format Export (PDF / PNG / JPG / WebP / HTML / SVG / CSV / JSON / Clipboard) ======
  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function collectDocStylesText() {
    const chunks = [];
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        for (const rule of Array.from(sheet.cssRules || [])) {
          chunks.push(rule.cssText);
        }
      } catch (_) {}
    }
    return chunks.join('\n');
  }

  function csvCell(val) {
    let s = String(val == null ? '' : val);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function buildCsvExport(chat) {
    const res = chat && chat.currentResult;
    if (!res || !res.document) return null;
    const doc = res.document;
    if (res.mode === 'invoice') {
      const rows = [
        ['Invoice Number', doc.invoiceNumber || ''],
        ['Date', doc.invoiceDate || ''],
        ['Status', doc.status || ''],
        ['From', doc.companyName || ''],
        ['Bill To', doc.billTo?.name || ''],
        ['Currency', doc.currency || 'INR'],
        [],
        ['Sno', 'Item Description', 'Quantity', 'Unit Price', 'Amount'],
      ];
      (doc.items || []).forEach((it, idx) => {
        rows.push([idx + 1, it.description || '', it.quantity || 1, it.unitPrice || 0, it.amount || 0]);
      });
      rows.push([], ['Subtotal', '', '', '', doc.subtotal || 0]);
      if (doc.shipping) rows.push(['Delivery Charge', '', '', '', doc.shipping]);
      if (doc.taxPercent) rows.push([`Tax (${doc.taxPercent}%)`, '', '', '', Math.round((doc.subtotal || 0) * (doc.taxPercent / 100) * 100) / 100]);
      if (doc.discount) rows.push(['Discount', '', '', '', -Math.abs(doc.discount)]);
      rows.push(['Total', '', '', '', doc.total || 0]);
      return rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
    }
    return [
      ['Field', 'Value'],
      ['Product', doc.productName || ''],
      ['Headline', doc.headline || ''],
      ['Price', doc.price || ''],
      ['Offer', doc.offer || ''],
      ['Features', (doc.features || []).join('; ')],
      ['CTA', doc.cta || ''],
    ].map((r) => r.map(csvCell).join(',')).join('\r\n');
  }

  async function renderDocToCanvas() {
    const node = document.getElementById('docRoot');
    if (!node) throw new Error('Nothing to export.');
    const prevTransform = previewCanvas.style.transform;
    const prevMargin = previewCanvas.style.marginBottom;
    previewCanvas.style.transform = '';
    previewCanvas.style.marginBottom = '';
    try {
      return await html2canvas(node, {
        scale: 2.5,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      });
    } finally {
      previewCanvas.style.transform = prevTransform;
      previewCanvas.style.marginBottom = prevMargin;
    }
  }

  async function exportDocument(forcedFormat) {
    const node = document.getElementById('docRoot');
    if (!node) return;
    const format = forcedFormat || exportFormat.value;
    const chat = getActiveChat();
    const baseName = ((chat?.title || 'neo-document').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48)) || 'neo-document';

    downloadBtn.disabled = true;
    downloadBtn.textContent = 'Exporting…';
    setStatus(`Exporting ${format.toUpperCase()}…`);

    try {
      if (format === 'json') {
        const payload = chat?.currentResult || {};
        triggerBlobDownload(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `${baseName}.json`);
      } else if (format === 'csv') {
        const csv = buildCsvExport(chat);
        if (!csv) throw new Error('CSV export is available for invoices and posters.');
        triggerBlobDownload(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }), `${baseName}.csv`);
      } else if (format === 'html') {
        const css = collectDocStylesText();
        const htmlDoc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(baseName)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,600&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet">
<style>
body { margin: 0; padding: 24px; background: #f3f5f6; display: flex; justify-content: center; font-family: 'Inter', Arial, sans-serif; }
${css}
</style>
</head>
<body>
${node.outerHTML}
</body>
</html>`;
        triggerBlobDownload(new Blob([htmlDoc], { type: 'text/html;charset=utf-8' }), `${baseName}.html`);
      } else if (format === 'svg') {
        const css = collectDocStylesText();
        const w = node.offsetWidth || 820;
        const h = node.offsetHeight || 1020;
        const serializedNode = new XMLSerializer().serializeToString(node);
        const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <foreignObject width="100%" height="100%">
    <div xmlns="http://www.w3.org/1999/xhtml">
      <style><![CDATA[${css}]]></style>
      ${serializedNode}
    </div>
  </foreignObject>
</svg>`;
        triggerBlobDownload(new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' }), `${baseName}.svg`);
      } else {
        const canvas = await renderDocToCanvas();
        if (format === 'png') {
          canvas.toBlob((blob) => triggerBlobDownload(blob, `${baseName}.png`), 'image/png');
        } else if (format === 'webp') {
          canvas.toBlob((blob) => triggerBlobDownload(blob, `${baseName}.webp`), 'image/webp', 0.94);
        } else if (format === 'jpg') {
          const jpg = document.createElement('canvas');
          jpg.width = canvas.width;
          jpg.height = canvas.height;
          const ctx = jpg.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, jpg.width, jpg.height);
          ctx.drawImage(canvas, 0, 0);
          jpg.toBlob((blob) => triggerBlobDownload(blob, `${baseName}.jpg`), 'image/jpeg', 0.95);
        } else {
          const { jsPDF } = window.jspdf;
          const imgData = canvas.toDataURL('image/jpeg', 0.96);
          const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
          const pageW = pdf.internal.pageSize.getWidth();
          const pageH = pdf.internal.pageSize.getHeight();
          const margin = 6;
          let w = pageW - margin * 2;
          let h = (canvas.height * w) / canvas.width;
          if (h > pageH - margin * 2) {
            h = pageH - margin * 2;
            w = (canvas.width * h) / canvas.height;
          }
          pdf.addImage(imgData, 'JPEG', (pageW - w) / 2, margin, w, h);
          pdf.save(`${baseName}.pdf`);
        }
      }
      setStatus(`Downloaded ${format.toUpperCase()}.`);
    } catch (err) {
      setStatus('Export failed: ' + err.message, true);
    } finally {
      downloadBtn.disabled = false;
      downloadBtn.textContent = '⬇ Download';
    }
  }

  downloadBtn.addEventListener('click', () => exportDocument());

  copyImgBtn.addEventListener('click', async () => {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      setStatus('Clipboard image copy is not supported in this browser.', true);
      return;
    }
    copyImgBtn.disabled = true;
    copyImgBtn.textContent = 'Copying…';
    try {
      const canvas = await renderDocToCanvas();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      copyImgBtn.textContent = 'Copied!';
      setStatus('Copied HD PNG to clipboard.');
      setTimeout(() => { copyImgBtn.textContent = 'Copy'; }, 1600);
    } catch (err) {
      copyImgBtn.textContent = 'Copy';
      setStatus('Copy failed: ' + err.message, true);
    } finally {
      copyImgBtn.disabled = false;
    }
  });

  printBtn.addEventListener('click', () => {
    window.print();
  });

  // ====== Reference Template & Health ======
  async function loadTemplateStatus() {
    try {
      const res = await fetch('/api/template');
      const data = await res.json();
      hasTemplate = Boolean(data.exists);
      referenceStyle = data.style || null;
      templateUrl = data.url || '/invoice-template.jpg';
      updateRefUI();
    } catch (_) {
      hasTemplate = false;
      updateRefUI();
    }
  }

  function updateRefUI() {
    templateThumb.hidden = !hasTemplate;
    viewRefBtn.hidden = !hasTemplate;
    removeTemplateBtn.hidden = !hasTemplate;
    refCardBody.classList.toggle('no-img', !hasTemplate);
    if (hasTemplate) {
      const bust = templateUrl + '?t=' + Date.now();
      templateThumb.src = bust;
      refModalImg.src = bust;
      refTitle.textContent = `${referenceStyle?.companyName || 'KINETIX'} Format`;
    } else {
      refTitle.textContent = 'No Reference Attached';
    }
  }

  templateInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    templateStatus.textContent = 'Analyzing reference…';
    try {
      const fd = new FormData();
      fd.append('template', file, file.name);
      const res = await fetch('/api/template', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Upload failed.');
      hasTemplate = true;
      referenceStyle = data.style;
      updateRefUI();
      templateStatus.textContent = 'Reference updated.';
      const chat = getActiveChat();
      if (chat && chat.currentResult && chat.currentResult.mode === 'invoice') {
        renderPreview(chat.currentResult, chat.posterImageDataUrl);
      }
    } catch (err) {
      templateStatus.textContent = err.message;
    } finally {
      e.target.value = '';
    }
  });

  removeTemplateBtn.addEventListener('click', async () => {
    await fetch('/api/template', { method: 'DELETE' }).catch(() => {});
    hasTemplate = false;
    referenceStyle = null;
    updateRefUI();
    templateStatus.textContent = 'Reference removed.';
  });

  viewRefBtn.addEventListener('click', () => { refModal.hidden = false; });
  refModalClose.addEventListener('click', () => { refModal.hidden = true; });
  refModal.addEventListener('click', (e) => { if (e.target === refModal) refModal.hidden = true; });

  async function checkHealth() {
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      referenceStyle = data.referenceStyle || referenceStyle;
      updateHealthUI(data);
    } catch {
      statusDot.className = 'status-dot err';
      statusText.textContent = 'Server offline';
    }
  }

  function updateHealthUI(data) {
    const groqOk = data.groqState === 'ok' || (data.groqConfigured && data.groqState === 'untested');
    const pollOk = data.pollinationsState === 'ok' || (data.pollinationsConfigured && data.pollinationsState === 'untested');
    if (groqOk) {
      statusDot.className = 'status-dot ok';
      statusText.textContent = 'Groq + Smart Engine Ready';
    } else if (pollOk) {
      statusDot.className = 'status-dot ok';
      statusText.textContent = 'Pollinations + Smart Engine';
    } else {
      statusDot.className = 'status-dot warn';
      statusText.textContent = 'Smart Engine Active (Keys need refresh)';
    }

    keyStatusBox.innerHTML = `
      <div><strong>Groq Key:</strong> ${data.groqConfigured ? escapeHtml(data.groqState) : 'not set'}</div>
      <div><strong>Pollinations Key:</strong> ${data.pollinationsConfigured ? escapeHtml(data.pollinationsState) : 'not set'}</div>
      <div style="margin-top:6px;color:#8fa09b;">NEO automatically falls back to its built-in Smart Document Engine whenever an external API key is expired or out of balance.</div>
    `;
  }

  settingsBtn.addEventListener('click', async () => {
    settingsModal.hidden = false;
    await checkHealth();
  });
  settingsClose.addEventListener('click', () => { settingsModal.hidden = true; });
  settingsModal.addEventListener('click', (e) => { if (e.target === settingsModal) settingsModal.hidden = true; });

  saveSettingsBtn.addEventListener('click', async () => {
    saveSettingsBtn.disabled = true;
    saveSettingsBtn.textContent = 'Testing…';
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groqKey: groqKeyInput.value.trim(),
          pollinationsKey: pollinationsKeyInput.value.trim(),
        }),
      });
      const data = await res.json();
      updateHealthUI(data);
      groqKeyInput.value = '';
      pollinationsKeyInput.value = '';
    } finally {
      saveSettingsBtn.disabled = false;
      saveSettingsBtn.textContent = 'Save & Test Keys';
    }
  });

  // Init
  renderHistory();
  renderActiveChat();
  checkHealth();
  loadTemplateStatus();
})();
