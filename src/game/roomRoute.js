// Match the relay's 18-character identifier before requesting the upgrade.
export function roomCodeForInput(raw) {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 18) || 'BRIDGE-1';
}

export function roomSocketUrl(location, code) {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${location.host}/ws?room=${encodeURIComponent(code)}`;
}
