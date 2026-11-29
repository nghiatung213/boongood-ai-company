const CONFIG_STORAGE_KEY = 'boongood_runtime_config_v1';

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
