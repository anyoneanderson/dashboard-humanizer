// playwright-loader.mjs
// Shared zero-pollution Playwright resolver and SSRF URL validator.
// Uses Node.js standard modules only.

import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function loadPlaywright() {
  const home = homedir();
  const xdgCache = process.env.XDG_CACHE_HOME || join(home, '.cache');
  const envPaths = (process.env.NODE_PATH || '')
    .split(delimiter)
    .map((p) => p.trim())
    .filter(Boolean);

  const skillModules = [];
  if (process.env.HUMANIZER_PLAYWRIGHT_NO_FALLBACK !== '1') {
    const skillsDir = join(home, '.agents/skills');
    if (existsSync(skillsDir)) {
      try {
        for (const entry of readdirSync(skillsDir)) {
          skillModules.push(
            join(skillsDir, entry, 'pipeline/node_modules'),
            join(skillsDir, entry, 'node_modules'),
          );
        }
      } catch {}
    }
  }

  const searchBases = [
    process.cwd(),
    ...envPaths,
    ...(process.env.HUMANIZER_PLAYWRIGHT_NO_FALLBACK === '1'
      ? []
      : [
          join(home, 'Library/Caches/humanizer-playwright/node_modules'),
          join(home, 'Library/Caches/humanizer-playwright'),
          join(xdgCache, 'humanizer-playwright/node_modules'),
          join(xdgCache, 'humanizer-playwright'),
          ...skillModules,
        ]),
  ];

  const usable = (mod) => {
    const pw = mod?.chromium ? mod : mod?.default?.chromium ? mod.default : null;
    if (!pw) return null;
    try {
      if (typeof pw.chromium.executablePath === 'function') {
        const exe = pw.chromium.executablePath();
        if (exe && !existsSync(exe)) return null;
      }
    } catch {}
    return pw;
  };

  for (const pkg of ['playwright', 'playwright-core']) {
    if (process.env.HUMANIZER_PLAYWRIGHT_NO_FALLBACK !== '1') {
      try {
        const pw = usable(await import(pkg));
        if (pw) return pw;
      } catch { /* try explicit search paths */ }
    }

    for (const base of searchBases) {
      if (!base || !existsSync(base)) continue;
      try {
        const req = createRequire(join(resolve(base), '__noop__.js'));
        const resolved = req.resolve(pkg);
        const pw = usable(await import(pathToFileURL(resolved).href));
        if (pw) return pw;
      } catch { /* next candidate */ }

      const directPkg = join(resolve(base), pkg, 'index.mjs');
      if (existsSync(directPkg)) {
        try {
          const pw = usable(await import(pathToFileURL(directPkg).href));
          if (pw) return pw;
        } catch { /* next candidate */ }
      }
    }
  }
  return null;
}

const METADATA_HOSTS = new Set([
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
  'instance-data.ec2.internal',
  'metadata.azure.com',
  'metadata.packet.net',
  'metadata.tencentyun.com',
]);

function unsafeUrlError(reason) {
  const err = new Error(reason);
  err.code = 'UNSAFE_URL';
  return err;
}

function checkIpv4Octets(a, b, c, d, allowPrivate) {
  if ([a, b, c, d].some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    throw unsafeUrlError('Invalid IPv4 address.');
  }
  // 127.0.0.0/8 loopback is allowed for local dev servers.
  if (a === 127) return;
  if (a === 0) throw unsafeUrlError('0.0.0.0/8 is not allowed.');
  if (a === 169 && b === 254) throw unsafeUrlError('Link-local / cloud metadata range 169.254.0.0/16 is blocked.');
  if (a === 100 && b >= 64 && b <= 127) {
    throw unsafeUrlError('Shared / metadata carrier range 100.64.0.0/10 (including 100.100.100.200) is blocked.');
  }
  if (a >= 224) throw unsafeUrlError('Multicast / reserved IPv4 range is blocked.');
  if (!allowPrivate) {
    if (a === 10) throw unsafeUrlError('Private network 10.0.0.0/8 is blocked without --allow-private.');
    if (a === 172 && b >= 16 && b <= 31) throw unsafeUrlError('Private network 172.16.0.0/12 is blocked without --allow-private.');
    if (a === 192 && b === 168) throw unsafeUrlError('Private network 192.168.0.0/16 is blocked without --allow-private.');
  }
}

export function validateSafeHttpUrl(rawUrl, { allowPrivate = false } = {}) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw unsafeUrlError('URL is required.');
  }
  const trimmed = rawUrl.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw unsafeUrlError(`Invalid URL: ${trimmed}`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw unsafeUrlError(`Unsupported URL scheme "${parsed.protocol}" (only http: and https: are allowed).`);
  }
  if (parsed.username || parsed.password) {
    throw unsafeUrlError('URLs with embedded credentials are blocked.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host) throw unsafeUrlError('URL hostname is empty.');

  if (METADATA_HOSTS.has(host) || host.endsWith('.metadata.google.internal') || host.endsWith('.ec2.internal')) {
    throw unsafeUrlError(`Cloud metadata host "${host}" is blocked.`);
  }

  if (host === 'localhost' || host.endsWith('.localhost')) {
    return parsed.href;
  }

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    checkIpv4Octets(+ipv4[1], +ipv4[2], +ipv4[3], +ipv4[4], allowPrivate);
    return parsed.href;
  }

  // IPv6 checks
  if (host.includes(':')) {
    if (host === '::1') return parsed.href;
    if (host === '::' || host === '0:0:0:0:0:0:0:0') {
      throw unsafeUrlError('Unspecified IPv6 address :: is blocked.');
    }
    const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(host);
    if (mappedHex) {
      const hi = parseInt(mappedHex[1], 16);
      const lo = parseInt(mappedHex[2], 16);
      checkIpv4Octets((hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff, allowPrivate);
      return parsed.href;
    }
    const mappedDot = /^::ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/i.exec(host);
    if (mappedDot) {
      checkIpv4Octets(+mappedDot[1], +mappedDot[2], +mappedDot[3], +mappedDot[4], allowPrivate);
      return parsed.href;
    }
    if (/^(fe[89ab][0-9a-f]*:|f[cd][0-9a-f]{2}:|ff[0-9a-f]{2}:)/i.test(host)) {
      throw unsafeUrlError(`Link-local, unique-local or multicast IPv6 host "${host}" is blocked.`);
    }
  }

  return parsed.href;
}
