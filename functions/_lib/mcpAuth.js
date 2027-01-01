// Shared security & OAuth 2.1 helpers for Cloudflare Pages Functions MCP server
// Uses ONLY Web Crypto API + Supabase ANON KEY + User JWT (never Service Role Key)

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function base64UrlEncode(bytes) {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let binary = '';
    for (let i = 0; i < arr.length; i++) binary += String.fromCharCode(arr[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlDecode(str) {
    const normalized = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 ? '='.repeat(4 - (normalized.length % 4)) : '';
    const binary = atob(normalized + pad);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
}

export function getSupabaseConfig(env) {
    const url = String(env?.SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const anonKey = String(env?.SUPABASE_KEY || env?.SUPABASE_ANON_KEY || '').trim();
    const securityKey = String(env?.SECURITY_KEY || '').trim();
    const oauthSecret = String(env?.MCP_OAUTH_SECRET || (securityKey ? `${securityKey}:mcp-oauth-v1` : '')).trim();
    return { url, anonKey, securityKey, oauthSecret };
}

export function isAllowedRedirectUri(uriStr, requestUrl, env) {
    try {
        const u = new URL(uriStr);
        const isLocalServer = requestUrl.hostname === 'localhost' || requestUrl.hostname === '127.0.0.1';
        if (u.protocol !== 'https:') {
            if (!(isLocalServer && u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'))) {
                return false;
            }
        }
        const host = u.hostname.toLowerCase();
        const trustedExact = new Set([
            'gemini.google.com',
            'claude.ai',
            'chatgpt.com',
            'chat.openai.com',
            requestUrl.hostname.toLowerCase()
        ]);
        if (trustedExact.has(host)) return true;

        const trustedSuffixes = [
            '.google.com',
            '.googleusercontent.com',
            '.googleapis.com',
            '.anthropic.com',
            '.openai.com'
        ];
        if (trustedSuffixes.some(sfx => host.endsWith(sfx))) return true;

        const extra = String(env?.MCP_ALLOWED_REDIRECT_HOSTS || '')
            .split(',')
            .map(s => s.trim().toLowerCase())
            .filter(Boolean);
        if (extra.includes(host)) return true;

        return false;
    } catch {
        return false;
    }
}

async function deriveAesKey(secret) {
    const hash = await crypto.subtle.digest('SHA-256', encoder.encode(secret));
    return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function sealPayload(payloadObj, secret) {
    if (!secret) throw new Error('OAuth sealing secret is not configured');
    const key = await deriveAesKey(secret);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plaintext = encoder.encode(JSON.stringify(payloadObj));
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
    const cipherBytes = new Uint8Array(cipherBuf);
    const combined = new Uint8Array(iv.length + cipherBytes.length);
    combined.set(iv, 0);
    combined.set(cipherBytes, iv.length);
    return base64UrlEncode(combined);
}

export async function unsealPayload(tokenStr, secret) {
    if (!tokenStr || !secret) return null;
    try {
        const combined = base64UrlDecode(tokenStr);
        if (combined.length < 13) return null;
        const iv = combined.slice(0, 12);
        const cipherBytes = combined.slice(12);
        const key = await deriveAesKey(secret);
        const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
        const obj = JSON.parse(decoder.decode(plainBuf));
        if (obj.exp && Date.now() > obj.exp) return null;
        return obj;
    } catch {
        return null;
    }
}

export async function sha256Base64Url(input) {
    const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
    return base64UrlEncode(new Uint8Array(digest));
}

export function timingSafeEqual(a, b) {
    const sa = String(a || '');
    const sb = String(b || '');
    if (sa.length !== sb.length) return false;
    let diff = 0;
    for (let i = 0; i < sa.length; i++) {
        diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
    }
    return diff === 0;
}

export async function verifyPkceS256(verifier, challenge) {
    if (!verifier || !challenge) return false;
    const computed = await sha256Base64Url(verifier);
    return timingSafeEqual(computed, challenge);
}

export function generateRandomUrlSafe(byteLength = 32) {
    const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
    return base64UrlEncode(bytes);
}

export function parseCookies(cookieHeader) {
    const map = {};
    String(cookieHeader || '').split(';').forEach(part => {
        const idx = part.indexOf('=');
        if (idx > 0) {
            const k = part.slice(0, idx).trim();
            const v = part.slice(idx + 1).trim();
            map[k] = v;
        }
    });
    return map;
}

export function jsonResponse(body, status = 200, extraHeaders = {}) {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            ...extraHeaders
        }
    });
}

// Decrypt v2: AES-GCM + zlib(deflate) data encrypted in 'normal' mode (email + SECURITY_KEY)
export async function decryptNormalModeData(ciphertext, email, securityKey) {
    if (typeof ciphertext !== 'string') return ciphertext;
    if (!ciphertext.startsWith('v2:')) {
        try { return JSON.parse(ciphertext); } catch { return null; }
    }
    if (!email || !securityKey) throw new Error('SECURITY_KEY is missing on server');

    const rawBin = atob(ciphertext.slice(3));
    const bytes = new Uint8Array(rawBin.length);
    for (let i = 0; i < rawBin.length; i++) bytes[i] = rawBin.charCodeAt(i);

    const salt = bytes.slice(0, 16);
    const iv = bytes.slice(16, 28);
    const encrypted = bytes.slice(28);

    const password = email + securityKey;
    const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), { name: 'PBKDF2' }, false, ['deriveKey']);
    const aesKey = await crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
        keyMaterial,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
    );

    const decryptedBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, encrypted);

    // pako.deflate produces standard zlib-wrapped deflate stream -> Web Streams DecompressionStream('deflate')
    const ds = new DecompressionStream('deflate');
    const stream = new Blob([decryptedBuf]).stream().pipeThrough(ds);
    const text = await new Response(stream).text();
    return JSON.parse(text);
}
