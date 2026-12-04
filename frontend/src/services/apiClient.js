import { DemoFallbackEngine } from './demoFallback.js';
import { getActiveFounderProfile, isBackendConfigured, loadRuntimeConfig } from './configStore.js';

/**
 * Backend Stage 2 REST API Client with automatic Demo Mode fallback.
 * Matches all endpoints & Pydantic schemas in backend/app/main.py & schemas.py.
 */
export class ApiClient {
  constructor() {
    this.demo = new DemoFallbackEngine();
    this.config = loadRuntimeConfig();
    this.backendReachable = null; // null = unknown, true = live, false = fallback
  }

  reloadConfig() {
    this.config = loadRuntimeConfig();
    this.backendReachable = null;
  }

  isLiveMode() {
    return isBackendConfigured(this.config);
  }

  _buildHeaders(extra = {}) {
    const headers = { ...extra };
    if (this.config.apiKey) {
      headers['X-API-Key'] = this.config.apiKey;
    }
    return headers;
  }

  async _fetchJson(path, options = {}) {
    const url = `${this.config.apiBaseUrl}${path}`;
    const res = await fetch(url, {
      ...options,
      headers: this._buildHeaders(options.headers || {}),
    });

    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { detail: text };
    }

    if (!res.ok) {
      const msg =
        (typeof data?.detail === 'string' && data.detail) ||
        (Array.isArray(data?.detail) && data.detail.map((e) => e.msg).join('; ')) ||
        `HTTP ${res.status}`;
      throw new Error(msg);
    }
    this.backendReachable = true;
    return data;
  }

  async checkHealth() {
    if (!this.isLiveMode()) {
      return { ok: true, mode: 'demo', service: 'local-demo-0-token' };
    }
    try {
      const res = await this._fetchJson('/health', { method: 'GET' });
      return { ...res, mode: 'live' };
    } catch (err) {
      this.backendReachable = false;
      return { ok: false, mode: 'error', error: err.message };
    }
  }

  async listAgents() {
    if (!this.isLiveMode()) {
      return this.demo.listAgents();
    }
    try {
      return await this._fetchJson('/api/agents', { method: 'GET' });
    } catch {
      this.backendReachable = false;
      return this.demo.listAgents();
    }
  }

  async updateAgentMode(agentId, mode) {
    if (!this.isLiveMode()) {
      return this.demo.updateAgentMode(agentId, mode);
    }
    return this._fetchJson(`/api/agents/${encodeURIComponent(agentId)}/mode`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    });
  }

  async getChatHistory(agentId, sessionId = 'default', limit = 20) {
    if (!this.isLiveMode()) {
      return this.demo.getChatHistory(agentId);
    }
    const qs = new URLSearchParams({
      agent_id: agentId,
      session_id: sessionId,
      limit: String(limit),
    });
    return this._fetchJson(`/api/chat/history?${qs.toString()}`, { method: 'GET' });
  }

  /**
   * Sends chat message to POST /api/chat (uses multipart/form-data when an image is attached,
   * or clean JSON otherwise).
   */
  async sendChat({ agentId, message, sessionId = 'default', useSearch = false, compressedImage = null }) {
    const founder = getActiveFounderProfile();
    if (!this.isLiveMode()) {
      return this.demo.sendChat({
        agentId,
        message,
        useSearch,
        hasImage: Boolean(compressedImage),
        founderProfile: founder,
      });
    }

    const prefix = founder?.backend_context_prefix || '';
    const outgoingMessage = prefix ? `${prefix}${message}` : message;

    if (compressedImage?.blob) {
      const form = new FormData();
      form.append('agent_id', agentId);
      form.append('message', outgoingMessage);
      form.append('session_id', sessionId);
      form.append('use_search', useSearch ? 'true' : 'false');
      form.append('image', compressedImage.blob, compressedImage.fileName || 'photo.jpg');
      return this._fetchJson('/api/chat', {
        method: 'POST',
        body: form,
      });
    }

    return this._fetchJson('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent_id: agentId,
        message: outgoingMessage,
        session_id: sessionId,
        use_search: Boolean(useSearch),
      }),
    });
  }

  /**
   * 0-token manual Save-to-Drive button -> POST /api/chat/save-to-drive.
   */
  async saveToDrive({ saveType = 'doc', messageId = null, agentId = null, title = null, content = null, summary = null }) {
    if (!this.isLiveMode()) {
      return this.demo.saveToDrive({ saveType, messageId, agentId, title, content });
    }
    const body = {
      save_type: saveType,
      agent_id: agentId,
      title,
      summary: summary || 'Lưu thủ công từ Boongood 3D Office (0 AI token).',
    };
    if (messageId && !String(messageId).startsWith('demo-')) {
      body.message_id = messageId;
    } else if (content) {
      body.content = content;
    }
    return this._fetchJson('/api/chat/save-to-drive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  async listTasks({ agentId = null, status = null, limit = 20 } = {}) {
    if (!this.isLiveMode()) {
      return this.demo.listTasks({ agentId, status });
    }
    const qs = new URLSearchParams({ limit: String(limit) });
    if (agentId) qs.set('agent_id', agentId);
    if (status) qs.set('status', status);
    try {
      return await this._fetchJson(`/api/tasks?${qs.toString()}`, { method: 'GET' });
    } catch {
      return [];
    }
  }

  async createAutonomousTask({ agentId, goal, context = '' }) {
    if (!this.isLiveMode()) {
      return this.demo.createAutonomousTask({ agentId, goal, context });
    }
    return this._fetchJson('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent_id: agentId,
        goal,
        context: context || null,
      }),
    });
  }

  async reviewTask(taskId, { decision, targetFolder = null, ceoFeedback = '' }) {
    if (!this.isLiveMode()) {
      return this.demo.reviewTask(taskId, { decision, targetFolder, ceoFeedback });
    }
    return this._fetchJson(`/api/tasks/${encodeURIComponent(taskId)}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        target_folder: targetFolder,
        ceo_feedback: ceoFeedback || null,
      }),
    });
  }
}
