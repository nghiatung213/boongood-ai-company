import { CHARACTER_META, CHARACTER_ORDER } from '../3d/characters/CharacterMeta.js';

/**
 * In-memory Demo Mode Engine when VITE_API_BASE_URL is not configured yet.
 * Lets sếp Bông test the complete Chat, Image critique, Google Search citations,
 * 0-token Save-to-Drive, Mode switch (PASSIVE <-> AUTONOMOUS), and CEO Approval flow
 * with authentic Friends personalities and zero errors.
 */
export class DemoFallbackEngine {
  constructor() {
    this.agents = new Map();
    this.histories = new Map();
    this.tasks = [];

    for (const id of CHARACTER_ORDER) {
      const m = CHARACTER_META[id];
      this.agents.set(id, {
        id,
        display_name: m.fullName,
        role: m.role,
        mode: 'PASSIVE',
        current_state: 'IDLE',
        current_task_summary: '',
        updated_at: new Date().toISOString(),
      });
      this.histories.set(id, []);
    }
  }

  listAgents() {
    return CHARACTER_ORDER.map((id) => ({ ...this.agents.get(id) }));
  }

  updateAgentMode(agentId, mode) {
    const a = this.agents.get(agentId);
    if (!a) throw new Error(`Không tìm thấy nhân vật ${agentId}`);
    a.mode = mode === 'AUTONOMOUS' ? 'AUTONOMOUS' : 'PASSIVE';
    a.updated_at = new Date().toISOString();
    return { ...a };
  }

  getChatHistory(agentId) {
    const msgs = this.histories.get(agentId) || [];
    return {
      agent_id: agentId,
      session_id: 'default',
      count: msgs.length,
      total_tokens_used: 0,
      messages: msgs.map((m) => ({ ...m })),
    };
  }

  async sendChat({ agentId, message, useSearch = false, hasImage = false, founderProfile = null }) {
    // Natural short pause so the 3D character visibly shows the adorable `thinking` face!
    await new Promise((r) => setTimeout(r, 850));

    const agent = this.agents.get(agentId) || this.agents.get('rachel');
    const now = new Date().toISOString();
    const userMsgId = `demo-user-${Date.now()}`;
    const asstMsgId = `demo-asst-${Date.now() + 1}`;

    const reply = this._composePersonaReply(agentId, message, { hasImage, useSearch, founderProfile });
    const searchSources = useSearch
      ? [
          { title: 'Xu hướng bao bì thủ công & quà tặng 2026 (Demo)', url: 'https://boongood.demo/trend-2026' },
          { title: 'Báo cáo hành vi khách hàng F&B Việt Nam (Demo)', url: 'https://boongood.demo/fb-insight' },
        ]
      : [];

    const hist = this.histories.get(agentId) || [];
    hist.push({
      id: userMsgId,
      agent_id: agentId,
      role: 'user',
      content: message,
      has_image: hasImage,
      used_search: useSearch,
      created_at: now,
    });
    hist.push({
      id: asstMsgId,
      agent_id: agentId,
      role: 'assistant',
      content: reply,
      has_image: false,
      used_search: useSearch,
      search_sources: searchSources,
      tokens_used: 0,
      model_used: 'demo-local-0-token',
      created_at: now,
    });
    this.histories.set(agentId, hist);

    return {
      agent_id: agentId,
      agent_name: agent.display_name,
      session_id: 'default',
      user_message_id: userMsgId,
      assistant_message_id: asstMsgId,
      reply,
      has_image: hasImage,
      used_search: useSearch,
      search_sources: searchSources,
      tokens_used: 0,
      model_used: 'demo-local-0-token',
      is_demo: true,
    };
  }

  async saveToDrive({ saveType = 'doc', messageId, agentId, title }) {
    await new Promise((r) => setTimeout(r, 380));
    const slug = (title || `boongood_${agentId || 'note'}`).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
    const demoUrl = `https://docs.google.com/document/d/demo-${slug}/edit`;

    if (messageId && agentId) {
      const hist = this.histories.get(agentId) || [];
      const found = hist.find((m) => m.id === messageId);
      if (found) found.drive_file_url = demoUrl;
    }

    return {
      ok: true,
      save_type: saveType,
      tokens_used: 0,
      message_id: messageId || null,
      task_id: `DEMO-TASK-${Date.now().toString().slice(-4)}`,
      file_id: `demo-file-${Date.now()}`,
      file_url: demoUrl,
      is_demo: true,
    };
  }

  listTasks({ agentId = null, status = null } = {}) {
    return this.tasks
      .filter((t) => (!agentId || t.agent_id === agentId) && (!status || t.status === status))
      .map((t) => ({ ...t }));
  }

  async createAutonomousTask({ agentId, goal, context }) {
    const a = this.agents.get(agentId);
    if (!a) throw new Error('Không tìm thấy nhân vật.');
    if (a.mode !== 'AUTONOMOUS') {
      throw new Error(`Hãy bật công tắc "Chủ động (Agent)" cho ${a.display_name} trước khi giao task nhé!`);
    }

    a.current_state = 'WORKING';
    a.current_task_summary = goal.slice(0, 100);

    const taskId = `demo-task-${Date.now()}`;
    const task = {
      id: taskId,
      bridge_task_id: `DEMO-${agentId.toUpperCase()}-${Date.now().toString().slice(-4)}`,
      agent_id: agentId,
      goal,
      status: 'WAITING_APPROVAL',
      result_summary: this._composeTaskSummary(agentId, goal, context),
      drive_file_id: `demo-drive-${Date.now()}`,
      drive_file_url: `https://docs.google.com/document/d/demo-draft-${agentId}/edit`,
      target_folder: null,
      ceo_feedback: '',
      reasoning_steps: 2,
      tokens_used: 0,
      model_used: 'demo-local-0-token',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_demo: true,
    };

    // Simulate short autonomous execution before presenting draft at CEO counter
    await new Promise((r) => setTimeout(r, 900));
    a.current_state = 'WAITING_APPROVAL';
    a.current_task_summary = `Chờ duyệt: ${goal.slice(0, 80)}`;
    this.tasks.unshift(task);
    return { ...task };
  }

  async reviewTask(taskId, { decision, targetFolder, ceoFeedback }) {
    await new Promise((r) => setTimeout(r, 320));
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error('Không tìm thấy bản nháp cần duyệt.');
    task.status = decision === 'approve' ? 'APPROVED' : 'REVISION_REQUESTED';
    task.target_folder = targetFolder || task.target_folder;
    task.ceo_feedback = ceoFeedback || '';
    task.updated_at = new Date().toISOString();

    const a = this.agents.get(task.agent_id);
    if (a) {
      a.current_state = 'IDLE';
      a.current_task_summary = '';
    }

    return {
      ok: true,
      task: { ...task },
      agent_state: 'IDLE',
      tokens_used: 0,
      is_demo: true,
    };
  }

  _composePersonaReply(agentId, message, { hasImage, useSearch, founderProfile = null }) {
    const addr = founderProfile?.address_as || 'sếp Bông';
    const imgNote = hasImage
      ? `\n\n📸 *Đã xem ảnh ${addr} gửi (chế độ Demo):* Tông màu ấm và chủ thể rất sáng mắt! Gợi ý tăng khoảng thở viền thêm ~15% và dùng ánh sáng xiên nhẹ góc 45° để chất liệu nổi khối cao cấp hơn.`
      : '';
    const searchNote = useSearch
      ? '\n\n🔎 *Đã bật tra cứu (Demo):* Khi nối Backend thật trong ⚙️ Cài đặt, em sẽ trích nguồn Google Search trực tiếp tại đây.'
      : '';

    const snippets = {
      rachel: `Oh, I love this vibe ${addr} ơi! Với yêu cầu "${message.slice(0, 80)}", em đề xuất giữ bảng màu kem ấm + điểm nhấn terracotta đặc trưng BoonGood:\n• **Điểm sáng:** Thẩm mỹ gần gũi, dễ tạo thiện cảm ngay 2 giây đầu.\n• **Chỉnh nhanh:** Đồng bộ font tiêu đề và thêm ruy-băng mảnh tạo cảm giác quà tặng boutique.${imgNote}${searchNote}`,
      monica: `I KNOW! Em đã tách yêu cầu "${message.slice(0, 80)}" thành checklist 3 bước gọn sạch chuẩn Monica-clean cho ${addr}:\n1. **Bước 1 (Ưu tiên cao):** Chốt tiêu chuẩn QC đầu vào & mẫu đối chứng.\n2. **Bước 2:** Đóng gói thử 5 hộp và kiểm tra chống sốc giao hàng.\n3. **Bước 3:** Ghi sổ ` + '`Tasks_Log`' + ` để theo dõi tỷ lệ lỗi = 0%.${imgNote}${searchNote}`,
      chandler: `Could this brief BE any clearer, ${addr}? Về "${message.slice(0, 80)}", em tạm phác nhanh 2 hướng:\n• **Góc tài chính:** Giữ biên lợi nhuận gộp tối thiểu 52–58% sau chi phí bao bì & sàn.\n• **Góc Copy bán hàng:** *"Mở hộp BoonGood — vị ngon thủ công làm ngày dài dịu lại tức thì."*${imgNote}${searchNote}`,
      ross: `Thật ra mà nói, về "${message.slice(0, 80)}" có 2 khía cạnh rất đáng phân tích có hệ thống:\n• **Dữ kiện thị trường:** Phân khúc quà tặng thủ công đang ưu tiên bao bì kể chuyện & minh bạch thành phần.\n• **Lưu ý nhãn mác:** Nhớ kiểm tra đủ NSX/HSD, hướng dẫn bảo quản và thông tin cơ sở trên tem phụ nhé ${addr}!${imgNote}${searchNote}`,
      joey: `Hey ${addr}, How you doin'? Ý tưởng "${message.slice(0, 80)}" này quay clip là dính mắt liền!\n• **Cảnh 1 (Hook 3s):** Quay cận tiếng mở hộp giòn tan + gương mặt bất ngờ.\n• **Cảnh 2 (10s):** Bẻ đôi sản phẩm slow-motion dưới ánh nắng ấm.\n• **Cảnh 3 (CTA):** "Đặt hộp BoonGood ngay link dưới để tự thưởng chiều nay!"${imgNote}${searchNote}`,
      phoebe: `Ôi năng lượng của ý tưởng "${message.slice(0, 80)}" dễ thương xỉu luôn ${addr} ơi!\n• **Plan A (An toàn, làm ngay):** Đính kèm tấm thiệp viết tay ngắn + mã QR playlist nhạc chill khi mở hộp.\n• **Plan B (Phá cách):** Tặng kèm 1 thẻ "Lời nhắn vũ trụ ngẫu nhiên" để khách chụp story khoe bạn bè!${imgNote}${searchNote}`,
    };

    return (snippets[agentId] || snippets.rachel) + '\n\n_(Đang chạy **Demo Mode 0-token** — mở ⚙️ Cài đặt để nối Backend thật khi sẵn sàng)_';
  }

  _composeTaskSummary(agentId, goal, context) {
    const ctxLine = context ? ` (Ghi chú: ${context})` : '';
    return `[Bản nháp Demo] ${CHARACTER_META[agentId]?.fullName || agentId} đã hoàn tất bản nháp cho mục tiêu "${goal}"${ctxLine} sau 2 bước phân tích và đặt sẵn trong 00_Inbox_Drafts chờ sếp Bông duyệt.`;
  }
}
