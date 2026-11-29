import { createClient } from '@supabase/supabase-js';
import { isSupabaseConfigured, loadRuntimeConfig } from './configStore.js';

/**
 * Optional Supabase Realtime bridge for live 3D synchronization of `public.agents` & `public.tasks`.
 * Lazily connects only when both VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY are configured.
 * Zero network activity and zero errors when left unconfigured.
 */
export class SupabaseRealtimeBridge {
  constructor({ onAgentChange, onTaskChange, onStatusChange } = {}) {
    this.onAgentChange = onAgentChange;
    this.onTaskChange = onTaskChange;
    this.onStatusChange = onStatusChange;

    this.client = null;
    this.channel = null;
    this.status = 'off'; // 'off' | 'connecting' | 'connected' | 'error'
  }

  connect() {
    this.disconnect();
    const cfg = loadRuntimeConfig();
    if (!isSupabaseConfigured(cfg)) {
      this._setStatus('off');
      return false;
    }

    try {
      this._setStatus('connecting');
      this.client = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      this.channel = this.client
        .channel('boongood-3d-office-live')
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'agents' },
          (payload) => {
            if (payload?.new) {
              this.onAgentChange?.(payload.new);
            }
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'tasks' },
          (payload) => {
            if (payload?.new) {
              this.onTaskChange?.(payload.new, payload.eventType);
            }
          }
        )
        .subscribe((state) => {
          if (state === 'SUBSCRIBED') {
            this._setStatus('connected');
          } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') {
            this._setStatus('error');
          }
        });

      return true;
    } catch {
      this._setStatus('error');
      return false;
    }
  }

  disconnect() {
    if (this.channel && this.client) {
      try {
        this.client.removeChannel(this.channel);
      } catch {
        // Ignore cleanup errors
      }
    }
    this.channel = null;
    this.client = null;
    this._setStatus('off');
  }

  _setStatus(next) {
    this.status = next;
    this.onStatusChange?.(next);
  }
}
