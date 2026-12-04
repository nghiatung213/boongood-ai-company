import { CHARACTER_META } from '../3d/characters/CharacterMeta.js';
import { compressImageForChat } from '../utils/imageCompressor.js';
import { getActiveFounderProfile } from '../services/configStore.js';

function escapeHtml(raw) {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Safely renders lightweight markdown (**bold**, *italic*, `code`, newlines) for chat bubbles.
 */
function formatMessageHtml(text) {
  let html = escapeHtml(text);
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
  html = html.replace(/(^|\s)_([^_\n]+)_/g, '$1<em>$2</em>');
  html = html.replace(/\n/g, '<br />');
  return html;
}

const TARGET_FOLDER_OPTIONS = [
  { value: '02_Prototypes_Drafts', label: '02_Prototypes_Drafts (Thiết kế & Bản nháp)' },
  { value: '01_Market_Research', label: '01_Market_Research (Thị trường & Pháp lý)' },
  { value: '03_Data_Calculations', label: '03_Data_Calculations (Số liệu & Tài chính)' },
];

/**
 * Adaptive Chatbot-First Chat Drawer:
 * - Landscape (smartphone/iPad/desktop): Slides in from the RIGHT edge (~38–42% width) while
 *   the 3D camera keeps the character framed on the left side.
 * - Portrait (smartphone): Smooth Bottom Sheet (~56% height, expandable to 78%).
 *
 * Supports:
 * - PASSIVE (Chatbot) <-> AUTONOMOUS (Agent) toggle via PATCH /api/agents/:id/mode
 * - Text + compressed Product/Design Photo upload to POST /api/chat + Google Search toggle
 * - 0-Token "Lưu vào Google Drive" button under every assistant reply
 * - Autonomous Task Dispatch (POST /api/tasks) & CEO Approve/Reject Review UI
 */
export class ChatDrawer {
  constructor(
    container,
    {
      apiClient,
      onClose,
      onModeChange,
      onThinkingChange,
      onAssistantReply,
      onSavedToDrive,
      onDispatchAutonomousTask,
      onReviewTask,
      onToast,
    }
  ) {
    this.container = container;
    this.api = apiClient;
    this.callbacks = {
      onClose,
      onModeChange,
      onThinkingChange,
      onAssistantReply,
      onSavedToDrive,
      onDispatchAutonomousTask,
      onReviewTask,
      onToast,
    };

    this.open = false;
    this.expandedPortrait = false;
    this.agentId = null;
    this.agentInfo = null; // { mode, current_state, current_task_summary }
    this.messages = [];
    this.pendingTask = null;
    this.loadingHistory = false;
    this.sending = false;
    this.dispatchingTask = false;
    this.useSearch = false;
    this.pendingImage = null; // { blob, fileName, mimeType, previewUrl, sizeBytes }
    this.savingMsgIds = new Set();
    this.showTaskForm = false;
  }

  async openForAgent(agentId, { agentInfo = null, pendingTask = null } = {}) {
    this.agentId = agentId;
    this.agentInfo = agentInfo || {
      id: agentId,
      mode: 'PASSIVE',
      current_state: 'IDLE',
      current_task_summary: '',
    };
    this.pendingTask = pendingTask;
    this.open = true;
    this.pendingImage = null;
    this.showTaskForm = false;

    this.container.classList.remove('hidden');
    this.container.classList.add('open');

    this.loadingHistory = true;
    this.render();

    try {
      const res = await this.api.getChatHistory(agentId, 'default', 24);
      if (this.agentId === agentId) {
        this.messages = Array.isArray(res?.messages) ? res.messages : [];
      }
    } catch {
      if (this.agentId === agentId) {
        this.messages = [];
      }
    } finally {
      if (this.agentId === agentId) {
        this.loadingHistory = false;
        this.render();
        this._scrollToBottom();
      }
    }
  }

  updateAgentRuntime(agentInfo, pendingTask = undefined) {
    if (!agentInfo || agentInfo.id !== this.agentId) return;
    this.agentInfo = { ...this.agentInfo, ...agentInfo };
    if (pendingTask !== undefined) {
      this.pendingTask = pendingTask;
    }
    if (this.open) {
      this.render();
    }
  }

  close() {
    this.open = false;
    this.expandedPortrait = false;
    this.pendingImage = null;
    this.container.classList.remove('open', 'expanded');
    this.container.classList.add('hidden');
    this.callbacks.onClose?.();
  }

  _scrollToBottom() {
    const list = this.container.querySelector('#chat-messages-list');
    if (list) {
      list.scrollTop = list.scrollHeight;
    }
  }

  _defaultFolderForAgent(agentId) {
    if (agentId === 'ross') return '01_Market_Research';
    if (agentId === 'chandler') return '03_Data_Calculations';
    return '02_Prototypes_Drafts';
  }

  render() {
    if (!this.agentId) return;
    const meta = CHARACTER_META[this.agentId];
    const mode = this.agentInfo?.mode || 'PASSIVE';
    const state = this.agentInfo?.current_state || 'IDLE';
    const isAutonomous = mode === 'AUTONOMOUS';
    const isLive = this.api.isLiveMode();

    this.container.classList.toggle('expanded', this.expandedPortrait);
    this.container.style.setProperty('--chat-accent', meta.accentColor);

    const stateLabel =
      state === 'WAITING_APPROVAL'
        ? '🟡 Chờ sếp duyệt'
        : state === 'WORKING'
          ? '⚡ Đang xử lý'
          : isLive
            ? '🟢 Sẵn sàng'
            : '✨ Demo Mode';

    this.container.innerHTML = `
      <div class="chat-sheet-handle-wrap">
        <button id="chat-handle-btn" class="chat-sheet-handle" type="button" aria-label="Mở rộng hoặc thu gọn khung chat"></button>
      </div>

      <header class="chat-header">
        <div class="chat-agent-id">
          <div class="chat-avatar" style="background:${meta.accentColor}">${meta.name[0]}</div>
          <div class="chat-agent-meta">
            <div class="chat-agent-name-row">
              <h2>${meta.fullName}</h2>
              <span class="chat-status-chip ${state === 'WAITING_APPROVAL' ? 'approval' : ''}">${stateLabel}</span>
            </div>
            <p class="chat-agent-role">${meta.role}</p>
          </div>
        </div>
        <button id="chat-close-btn" class="icon-close-btn" type="button" aria-label="Đóng khung trò chuyện">✕</button>
      </header>

      <div class="chat-mode-bar">
        <div class="mode-segmented" role="group" aria-label="Chế độ nhân vật">
          <button id="mode-passive-btn" class="mode-seg-btn ${!isAutonomous ? 'active' : ''}" type="button">
            💬 Bị động (Chatbot)
          </button>
          <button id="mode-autonomous-btn" class="mode-seg-btn ${isAutonomous ? 'active' : ''}" type="button">
            ⚡ Chủ động (Agent)
          </button>
        </div>
        ${
          isAutonomous && !this.pendingTask
            ? `<button id="btn-toggle-task-form" class="task-trigger-btn ${this.showTaskForm ? 'active' : ''}" type="button">
                 ${this.showTaskForm ? 'Ẩn giao việc' : '🚀 Giao việc'}
               </button>`
            : ''
        }
      </div>

      ${this._renderPendingApprovalCard()}
      ${isAutonomous && this.showTaskForm && !this.pendingTask ? this._renderAutonomousDispatchCard(meta) : ''}

      <div id="chat-messages-list" class="chat-messages">
        ${this._renderMessages(meta)}
      </div>

      <form id="chat-composer-form" class="chat-composer">
        ${
          this.pendingImage
            ? `
              <div class="composer-image-preview">
                <img src="${this.pendingImage.previewUrl}" alt="Ảnh sản phẩm đính kèm" />
                <div class="preview-meta">
                  <span>${escapeHtml(this.pendingImage.fileName)}</span>
                  <small>${Math.max(1, Math.round(this.pendingImage.sizeBytes / 1024))} KB · Sẵn sàng gửi</small>
                </div>
                <button id="btn-remove-image" class="icon-close-btn small" type="button" aria-label="Bỏ ảnh">✕</button>
              </div>
            `
            : ''
        }
        <div class="composer-tools-row">
          <label class="composer-tool-chip" title="Đính kèm hoặc chụp ảnh sản phẩm / thiết kế">
            <input id="chat-image-input" type="file" accept="image/*" class="sr-only" />
            <span>📷 Ảnh mẫu</span>
          </label>
          <button id="btn-search-toggle" class="composer-tool-chip ${this.useSearch ? 'active' : ''}" type="button" title="Bật Google Search khi cần tra cứu số liệu thực tế">
            🔎 Tìm Google ${this.useSearch ? 'BẬT' : ''}
          </button>
          <span class="composer-token-hint">${isLive ? 'Gemini Live' : 'Demo 0-Token'}</span>
        </div>
        <div class="composer-input-row">
          <textarea
            id="chat-text-input"
            class="composer-textarea"
            rows="1"
            placeholder="Nhắn cho ${meta.name} hoặc gửi ảnh..."
            ${this.sending ? 'disabled' : ''}
          ></textarea>
          <button id="chat-send-btn" class="composer-send-btn" type="submit" ${this.sending ? 'disabled' : ''}>
            ${this.sending ? '...' : 'Gửi'}
          </button>
        </div>
      </form>
    `;

    this._bindEvents();
  }

  _renderPendingApprovalCard() {
    const task = this.pendingTask;
    if (!task || task.status !== 'WAITING_APPROVAL') return '';

    const defaultFolder = this._defaultFolderForAgent(this.agentId);
    return `
      <div class="approval-card">
        <div class="approval-card-head">
          <span class="approval-pill">📋 Quầy trình ký CEO · Chờ duyệt</span>
          ${
            task.drive_file_url
              ? `<a class="approval-drive-link" href="${escapeHtml(task.drive_file_url)}" target="_blank" rel="noopener noreferrer">Mở bản nháp Drive ↗</a>`
              : ''
          }
        </div>
        <p class="approval-goal"><strong>Mục tiêu:</strong> ${escapeHtml(task.goal)}</p>
        ${task.result_summary ? `<p class="approval-summary">${escapeHtml(task.result_summary)}</p>` : ''}
        <div class="approval-controls">
          <select id="approval-folder-select" class="approval-select" aria-label="Thư mục lưu chính thức">
            ${TARGET_FOLDER_OPTIONS.map(
              (o) => `<option value="${o.value}" ${o.value === defaultFolder ? 'selected' : ''}>${o.label}</option>`
            ).join('')}
          </select>
          <input id="approval-feedback-input" class="approval-input" type="text" placeholder="Góp ý ngắn cho nhân viên (tùy chọn)..." />
          <div class="approval-actions">
            <button id="btn-task-approve" class="btn-approve" type="button">✅ Duyệt & Lưu chính thức</button>
            <button id="btn-task-reject" class="btn-reject" type="button">✏️ Yêu cầu sửa</button>
          </div>
        </div>
      </div>
    `;
  }

  _renderAutonomousDispatchCard(meta) {
    return `
      <div class="dispatch-card">
        <p class="dispatch-title">⚡ Giao tác vụ tự chủ cho ${meta.name} (tối đa 3 bước)</p>
        <input id="dispatch-goal-input" class="approval-input" type="text" placeholder="VD: Nghiên cứu 3 mẫu hộp bánh thủ công và viết bản nháp..." />
        <input id="dispatch-ctx-input" class="approval-input" type="text" placeholder="Ghi chú thêm (ngân sách, đối tượng khách...)" />
        <button id="btn-dispatch-submit" class="btn-approve" type="button" ${this.dispatchingTask ? 'disabled' : ''}>
          ${this.dispatchingTask ? '⏳ Đang về bàn thực hiện...' : '🚀 Giao việc ngay'}
        </button>
      </div>
    `;
  }

  _renderMessages(meta) {
    if (this.loadingHistory) {
      return `<div class="chat-empty">Đang tải hội thoại với ${meta.name}...</div>`;
    }

    if (!this.messages || this.messages.length === 0) {
      const founder = getActiveFounderProfile();
      const greet = founder?.chat_greeting_prefix || 'Chào sếp Bông!';
      const addr = founder?.address_as || 'sếp Bông';
      return `
        <div class="chat-empty">
          <div class="chat-empty-avatar" style="background:${meta.accentColor}">${meta.name[0]}</div>
          <strong>${escapeHtml(greet)} Em là ${meta.fullName}</strong>
          <p>${escapeHtml(addr)} có thể nhắn hỏi việc, gửi ảnh sản phẩm/bao bì để em góp ý trực tiếp, hoặc bấm lưu câu trả lời hay thẳng lên Google Drive với 0 token AI.</p>
        </div>
      `;
    }

    const items = this.messages.map((msg, idx) => {
      const isUser = msg.role === 'user';
      const msgKey = msg.id || `msg-${idx}`;
      const isSaving = this.savingMsgIds.has(msgKey);
      const sources = Array.isArray(msg.search_sources) ? msg.search_sources : [];

      return `
        <div class="chat-msg ${isUser ? 'user' : 'assistant'}">
          ${msg.localPreviewUrl ? `<img class="chat-msg-thumb" src="${msg.localPreviewUrl}" alt="Ảnh đính kèm" />` : ''}
          ${msg.has_image && !msg.localPreviewUrl ? `<div class="chat-msg-badge">📷 Kèm ảnh sản phẩm</div>` : ''}
          <div class="chat-msg-body">${formatMessageHtml(msg.content)}</div>
          ${
            sources.length > 0
              ? `
                <div class="chat-sources">
                  ${sources
                    .map(
                      (s) =>
                        `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">🔗 ${escapeHtml(s.title || s.url)}</a>`
                    )
                    .join('')}
                </div>
              `
              : ''
          }
          ${
            !isUser
              ? `
                <div class="chat-msg-footer">
                  ${
                    msg.drive_file_url
                      ? `<a class="drive-saved-link" href="${escapeHtml(msg.drive_file_url)}" target="_blank" rel="noopener noreferrer">✅ Đã lưu · Mở Google Drive ↗</a>`
                      : `<button class="btn-save-drive" data-save-idx="${idx}" type="button" ${isSaving ? 'disabled' : ''}>
                           ${isSaving ? '⏳ Đang lưu...' : '📁 Lưu vào Google Drive'}
                         </button>`
                  }
                  <span class="msg-token-tag">${Number(msg.tokens_used || 0)} tok</span>
                </div>
              `
              : ''
          }
        </div>
      `;
    });

    if (this.sending) {
      items.push(`
        <div class="chat-msg assistant thinking-bubble">
          <div class="chat-msg-body">💭 ${meta.name} đang suy nghĩ và soạn góp ý cho sếp Bông...</div>
        </div>
      `);
    }

    return items.join('');
  }

  _bindEvents() {
    this.container.querySelector('#chat-close-btn')?.addEventListener('click', () => {
      this.close();
    });

    this.container.querySelector('#chat-handle-btn')?.addEventListener('click', () => {
      this.expandedPortrait = !this.expandedPortrait;
      this.container.classList.toggle('expanded', this.expandedPortrait);
    });

    this.container.querySelector('#mode-passive-btn')?.addEventListener('click', () => {
      this._handleSwitchMode('PASSIVE');
    });
    this.container.querySelector('#mode-autonomous-btn')?.addEventListener('click', () => {
      this._handleSwitchMode('AUTONOMOUS');
    });

    this.container.querySelector('#btn-toggle-task-form')?.addEventListener('click', () => {
      this.showTaskForm = !this.showTaskForm;
      this.render();
    });

    this.container.querySelector('#btn-dispatch-submit')?.addEventListener('click', async () => {
      const goalEl = this.container.querySelector('#dispatch-goal-input');
      const ctxEl = this.container.querySelector('#dispatch-ctx-input');
      const goal = goalEl?.value?.trim();
      if (!goal) {
        this.callbacks.onToast?.('Sếp nhập ngắn gọn mục tiêu công việc nhé!');
        return;
      }
      this.dispatchingTask = true;
      this.render();
      try {
        await this.callbacks.onDispatchAutonomousTask?.(this.agentId, goal, ctxEl?.value?.trim() || '');
        this.showTaskForm = false;
      } catch (err) {
        this.callbacks.onToast?.(`⚠️ ${err.message}`);
      } finally {
        this.dispatchingTask = false;
        this.render();
      }
    });

    this.container.querySelector('#btn-task-approve')?.addEventListener('click', () => {
      this._handleReview('approve');
    });
    this.container.querySelector('#btn-task-reject')?.addEventListener('click', () => {
      this._handleReview('reject');
    });

    // Save-to-Drive buttons (0 AI token!)
    this.container.querySelectorAll('[data-save-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-save-idx'));
        this._handleSaveToDrive(idx);
      });
    });

    // Image attachment with client-side compression
    this.container.querySelector('#chat-image-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        this.pendingImage = await compressImageForChat(file);
        this.render();
      } catch (err) {
        this.callbacks.onToast?.(`⚠️ ${err.message}`);
      }
    });

    this.container.querySelector('#btn-remove-image')?.addEventListener('click', () => {
      this.pendingImage = null;
      this.render();
    });

    this.container.querySelector('#btn-search-toggle')?.addEventListener('click', () => {
      this.useSearch = !this.useSearch;
      this.render();
    });

    const textarea = this.container.querySelector('#chat-text-input');
    textarea?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.container.querySelector('#chat-composer-form')?.requestSubmit();
      }
    });

    this.container.querySelector('#chat-composer-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this._handleSendMessage();
    });
  }

  async _handleSwitchMode(nextMode) {
    if (!this.agentId || this.agentInfo?.mode === nextMode) return;
    try {
      const updated = await this.api.updateAgentMode(this.agentId, nextMode);
      this.agentInfo = { ...this.agentInfo, ...updated };
      this.callbacks.onModeChange?.(this.agentId, nextMode);
      this.callbacks.onToast?.(
        nextMode === 'AUTONOMOUS'
          ? `⚡ Đã bật chế độ Chủ động (Agent) cho ${CHARACTER_META[this.agentId].name}`
          : `💬 Đã chuyển ${CHARACTER_META[this.agentId].name} về Bị động (Chatbot)`
      );
      this.render();
    } catch (err) {
      this.callbacks.onToast?.(`⚠️ Không đổi được chế độ: ${err.message}`);
    }
  }

  async _handleSendMessage() {
    if (this.sending || !this.agentId) return;
    const input = this.container.querySelector('#chat-text-input');
    const rawText = input?.value?.trim() || '';
    const message = rawText || (this.pendingImage ? 'Nhận xét giúp sếp ảnh mẫu sản phẩm/thiết kế này nhé!' : '');
    if (!message) return;

    const attachedImage = this.pendingImage;
    const useSearch = this.useSearch;

    // Optimistically show user message
    this.messages.push({
      id: `local-${Date.now()}`,
      agent_id: this.agentId,
      role: 'user',
      content: message,
      has_image: Boolean(attachedImage),
      localPreviewUrl: attachedImage?.previewUrl || null,
      used_search: useSearch,
    });

    this.pendingImage = null;
    this.sending = true;
    this.render();
    this._scrollToBottom();

    // Put 3D character into adorable `thinking` face while awaiting AI reply!
    this.callbacks.onThinkingChange?.(this.agentId, true);

    try {
      const res = await this.api.sendChat({
        agentId: this.agentId,
        message,
        sessionId: 'default',
        useSearch,
        compressedImage: attachedImage,
      });

      this.messages.push({
        id: res.assistant_message_id || `reply-${Date.now()}`,
        agent_id: this.agentId,
        role: 'assistant',
        content: res.reply,
        used_search: res.used_search,
        search_sources: res.search_sources || [],
        tokens_used: res.tokens_used || 0,
        model_used: res.model_used || '',
      });

      this.callbacks.onThinkingChange?.(this.agentId, false);
      this.callbacks.onAssistantReply?.(this.agentId, res.reply);
    } catch (err) {
      this.callbacks.onThinkingChange?.(this.agentId, false);
      this.messages.push({
        id: `err-${Date.now()}`,
        agent_id: this.agentId,
        role: 'assistant',
        content: `⚠️ Chưa kết nối được Backend (${err.message}). Sếp kiểm tra URL trong ⚙️ Cài đặt hoặc chuyển về Demo Mode để dùng ngay nhé!`,
        tokens_used: 0,
      });
    } finally {
      this.sending = false;
      this.render();
      this._scrollToBottom();
    }
  }

  async _handleSaveToDrive(idx) {
    const msg = this.messages[idx];
    if (!msg || !this.agentId) return;
    const msgKey = msg.id || `msg-${idx}`;
    if (this.savingMsgIds.has(msgKey)) return;

    this.savingMsgIds.add(msgKey);
    this.render();

    try {
      const meta = CHARACTER_META[this.agentId];
      const res = await this.api.saveToDrive({
        saveType: 'doc',
        messageId: msg.id,
        agentId: this.agentId,
        title: `[${meta.fullName}] Góp ý BoonGood`,
        content: msg.content,
        summary: msg.content.slice(0, 120),
      });
      msg.drive_file_url = res.file_url || res.sheet_url || '#';
      this.callbacks.onSavedToDrive?.(this.agentId, res);
      this.callbacks.onToast?.('📁 Đã lưu Google Drive thành công (0 token AI)!');
    } catch (err) {
      this.callbacks.onToast?.(`⚠️ Lỗi lưu Drive: ${err.message}`);
    } finally {
      this.savingMsgIds.delete(msgKey);
      this.render();
      this._scrollToBottom();
    }
  }

  async _handleReview(decision) {
    if (!this.pendingTask) return;
    const folder = this.container.querySelector('#approval-folder-select')?.value || this._defaultFolderForAgent(this.agentId);
    const feedback = this.container.querySelector('#approval-feedback-input')?.value?.trim() || '';

    try {
      await this.callbacks.onReviewTask?.(this.pendingTask.id, {
        agentId: this.agentId,
        decision,
        targetFolder: decision === 'approve' ? folder : null,
        ceoFeedback: feedback,
      });
      this.pendingTask = null;
      this.render();
    } catch (err) {
      this.callbacks.onToast?.(`⚠️ Lỗi duyệt task: ${err.message}`);
    }
  }
}
