import {
    getSupabaseConfig,
    unsealPayload,
    verifyPkceS256,
    timingSafeEqual,
    jsonResponse
} from '../_lib/mcpAuth.js';

export async function onRequestOptions() {
    return new Response(null, {
        status: 204,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        }
    });
}

async function parseTokenBody(request) {
    const ct = (request.headers.get('Content-Type') || '').toLowerCase();
    if (ct.includes('application/json')) {
        return await request.json();
    }
    const text = await request.text();
    const params = new URLSearchParams(text);
    const obj = {};
    for (const [k, v] of params.entries()) obj[k] = v;
    return obj;
}

export async function onRequestPost({ request, env }) {
    const { url: supabaseUrl, anonKey, oauthSecret } = getSupabaseConfig(env);
    if (!supabaseUrl || !anonKey || !oauthSecret) {
        return jsonResponse({ error: 'server_error' }, 500);
    }

    let body = {};
    try {
        body = await parseTokenBody(request);
    } catch {
        return jsonResponse({ error: 'invalid_request' }, 400);
    }

    const grantType = String(body.grant_type || '').trim();

    if (grantType === 'authorization_code') {
        const code = String(body.code || '').trim();
        const redirectUri = String(body.redirect_uri || '').trim();
        const codeVerifier = String(body.code_verifier || '').trim();
        let clientId = String(body.client_id || '').trim();

        // Also support client_secret_basic header for client_id extraction
        if (!clientId) {
            const authHeader = request.headers.get('Authorization') || '';
            if (authHeader.startsWith('Basic ')) {
                try {
                    const decoded = atob(authHeader.slice(6));
                    const idx = decoded.indexOf(':');
                    if (idx > 0) clientId = decoded.slice(0, idx);
                } catch {}
            }
        }

        const payload = await unsealPayload(code, oauthSecret);
        if (!payload) {
            return jsonResponse({ error: 'invalid_grant', error_description: 'Authorization code is invalid or expired' }, 400);
        }

        if (!redirectUri || !timingSafeEqual(redirectUri, payload.redirect_uri)) {
            return jsonResponse({ error: 'invalid_grant', error_description: 'redirect_uri is missing or mismatched' }, 400);
        }
        if (clientId && !timingSafeEqual(clientId, payload.client_id)) {
            return jsonResponse({ error: 'invalid_grant', error_description: 'client_id mismatch' }, 400);
        }

        // Strict PKCE S256 check
        const pkceOk = await verifyPkceS256(codeVerifier, payload.code_challenge);
        if (!pkceOk) {
            return jsonResponse({ error: 'invalid_grant', error_description: 'PKCE code_verifier verification failed' }, 400);
        }

        return jsonResponse({
            access_token: payload.access_token,
            refresh_token: payload.refresh_token,
            token_type: 'Bearer',
            expires_in: payload.expires_in || 3600,
            scope: 'read:portfolio'
        }, 200, { 'Access-Control-Allow-Origin': '*' });
    }

    if (grantType === 'refresh_token') {
        const refreshToken = String(body.refresh_token || '').trim();
        if (!refreshToken) {
            return jsonResponse({ error: 'invalid_request', error_description: 'Missing refresh_token' }, 400);
        }

        const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                apikey: anonKey
            },
            body: JSON.stringify({ refresh_token: refreshToken })
        });

        if (!res.ok) {
            return jsonResponse({ error: 'invalid_grant', error_description: 'Refresh token invalid or expired' }, 400);
        }

        const data = await res.json();
        return jsonResponse({
            access_token: data.access_token,
            refresh_token: data.refresh_token || refreshToken,
            token_type: 'Bearer',
            expires_in: Number(data.expires_in) || 3600,
            scope: 'read:portfolio'
        }, 200, { 'Access-Control-Allow-Origin': '*' });
    }

    return jsonResponse({ error: 'unsupported_grant_type' }, 400);
}
