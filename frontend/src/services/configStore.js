import foundersData from '../data/founders.json';

const CONFIG_STORAGE_KEY = 'boongood_runtime_config_v1';
const FOUNDER_STORAGE_KEY = 'boongood_active_founder_v1';

export function getFounderProfiles() {
  return foundersData.founders || [];
}

export function getActiveFounderId() {
  try {
    const saved = localStorage.getItem(FOUNDER_STORAGE_KEY);
    if (saved && getFounderProfiles().some((f) => f.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return foundersData.default_founder_id || 'gloria';
}

export function setActiveFounderId(founderId) {
  const valid = getFounderProfiles().find((f) => f.id === founderId);
  const nextId = valid ? valid.id : foundersData.default_founder_id || 'gloria';
  try {
    localStorage.setItem(FOUNDER_STORAGE_KEY, nextId);
  } catch {
    // Ignore storage errors
  }
  return nextId;
}

export function getActiveFounderProfile() {
  const id = getActiveFounderId();
  return getFounderProfiles().find((f) => f.id === id) || getFounderProfiles()[0];
}

function readEnvDefaults() {
  return {
    apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, ''),
    apiKey: (import.meta.env.VITE_BACKEND_API_KEY || '').trim(),
    supabaseUrl: (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, ''),
    supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim(),
  };
}

export function loadRuntimeConfig() {
  const defaults = readEnvDefaults();
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return defaults;
    const saved = JSON.parse(raw);
    return {
      apiBaseUrl: (saved.apiBaseUrl ?? defaults.apiBaseUrl).trim().replace(/\/+$/, ''),
      apiKey: (saved.apiKey ?? defaults.apiKey).trim(),
      supabaseUrl: (saved.supabaseUrl ?? defaults.supabaseUrl).trim().replace(/\/+$/, ''),
      supabaseAnonKey: (saved.supabaseAnonKey ?? defaults.supabaseAnonKey).trim(),
    };
  } catch {
    return defaults;
  }
}

export function saveRuntimeConfig(next) {
  const cleaned = {
    apiBaseUrl: (next.apiBaseUrl || '').trim().replace(/\/+$/, ''),
    apiKey: (next.apiKey || '').trim(),
    supabaseUrl: (next.supabaseUrl || '').trim().replace(/\/+$/, ''),
    supabaseAnonKey: (next.supabaseAnonKey || '').trim(),
  };
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // Ignore storage quota errors
  }
  return cleaned;
}

export function resetRuntimeConfig() {
  try {
    localStorage.removeItem(CONFIG_STORAGE_KEY);
  } catch {
    // Ignore
  }
  return readEnvDefaults();
}

export function isBackendConfigured(cfg = loadRuntimeConfig()) {
  return Boolean(cfg.apiBaseUrl);
}

export function isSupabaseConfigured(cfg = loadRuntimeConfig()) {
  return Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
}
