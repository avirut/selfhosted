export const REGISTRY_KEY = '@paseo:daemon-registry';
export const MANAGED_KEY = '@kroacnet:paseo-managed-hosts';

const serverIdOf = host => host?.offer ? host.offer.serverId : host?.serverId;

function validOffer(host) {
  const offer = host.offer;
  return host.serverId === undefined && offer?.v === 2 &&
    typeof offer.daemonPublicKeyB64 === 'string' &&
    /^[A-Za-z0-9+/]{43}=$/.test(offer.daemonPublicKeyB64) &&
    offer.relay?.useTls === true &&
    /^[A-Za-z0-9.-]+:[0-9]{1,5}$/.test(offer.relay.endpoint);
}

function validDirect(host) {
  return typeof host.useTls === 'boolean' &&
    /^[A-Za-z0-9.-]+:[0-9]{1,5}$/.test(host.endpoint ?? '') &&
    (host.password === undefined ||
      (typeof host.password === 'string' && host.password.length > 0 && host.password.length <= 256));
}

export function validateConfiguration(config) {
  if (config?.version !== 1 || !Array.isArray(config.hosts)) {
    throw new Error('Invalid host configuration');
  }
  const seen = new Set();
  for (const host of config.hosts) {
    const serverId = serverIdOf(host);
    if (!host?.name || typeof host.name !== 'string' || host.name.length > 80 ||
        typeof serverId !== 'string' || !/^srv_[A-Za-z0-9_-]+$/.test(serverId) ||
        !(host.offer ? validOffer(host) : validDirect(host)) ||
        seen.has(serverId)) {
      throw new Error('Invalid or duplicate configured host');
    }
    seen.add(serverId);
  }
  return config;
}

function configuredConnection(host) {
  if (host.offer) {
    return {
      id: `relay:wss:${host.offer.relay.endpoint}`,
      type: 'relay',
      relayEndpoint: host.offer.relay.endpoint,
      useTls: true,
      daemonPublicKeyB64: host.offer.daemonPublicKeyB64,
    };
  }
  return { id: `direct:${host.endpoint}`, type: 'directTcp', endpoint: host.endpoint, useTls: host.useTls };
}

export function reconcileHosts(existing, config, previousManaged = []) {
  validateConfiguration(config);
  if (!Array.isArray(existing) || existing.some(host =>
    !host || typeof host.serverId !== 'string' || !Array.isArray(host.connections)) ||
      !Array.isArray(previousManaged) || previousManaged.some(id => typeof id !== 'string')) {
    throw new Error('Invalid saved host list');
  }
  const currentIds = new Set(config.hosts.map(serverIdOf));
  const retiredIds = new Set(previousManaged.filter(id => !currentIds.has(id)));
  const next = existing.filter(host => !retiredIds.has(host.serverId));
  const now = new Date().toISOString();
  for (const host of config.hosts) {
    const serverId = serverIdOf(host);
    const connection = configuredConnection(host);
    const index = next.findIndex(item => item.serverId === serverId);
    const previous = index < 0 ? null : next[index];
    const kept = (previous?.connections ?? []).filter(item =>
      item.id !== connection.id && (connection.type === 'relay' || item.type !== 'relay'));
    const profile = {
      ...(previous ?? {}),
      ...(host.password ? { password: host.password } : {}),
      serverId,
      label: host.name,
      connections: [connection, ...kept],
      preferredConnectionId: kept.some(item => item.id === previous?.preferredConnectionId)
        ? previous.preferredConnectionId : connection.id,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
    };
    if (index < 0) next.push(profile);
    else next[index] = profile;
  }
  return next;
}

export function applyConfiguration(storage, config) {
  const existing = JSON.parse(storage.getItem(REGISTRY_KEY) ?? '[]');
  const previousManaged = JSON.parse(storage.getItem(MANAGED_KEY) ?? '[]');
  const next = reconcileHosts(existing, config, previousManaged);
  storage.setItem(REGISTRY_KEY, JSON.stringify(next));
  storage.setItem(MANAGED_KEY, JSON.stringify(config.hosts.map(serverIdOf)));
  return next;
}
