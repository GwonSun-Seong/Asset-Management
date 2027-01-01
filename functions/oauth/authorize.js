import {
    getSupabaseConfig,
    isAllowedRedirectUri,
    sealPayload,
    sha256Base64Url,
    generateRandomUrlSafe,
    jsonResponse
} from '../_lib/mcpAuth.js';

export async function onRequestGet({ request, env }) {
    const reqUrl = new URL(request.url);
    const { url: supabaseUrl, anonKey, oauthSecret } = getSupabaseConfig(env);

    if (!supabaseUrl || !anonKey || !oauthSecret) {
        return jsonResponse({ error: 'server_error', error_description: 'Server OAuth configuration is incomplete' }, 500);
    }

    const responseType = reqUrl.searchParams.get('response_type');
    const clientId = String(reqUrl.searchParams.get('client_id') || '').trim();
    const redirectUri = String(reqUrl.searchParams.get('redirect_uri') || '').trim();
    const state = String(reqUrl.searchParams.get('state') || '');
    const codeChallenge = String(reqUrl.searchParams.get('code_challenge') || '').trim();
    const codeChallengeMethod = String(reqUrl.searchParams.get('code_challenge_method') || '').trim();

    if (responseType !== 'code') {
        return jsonResponse({ error: 'unsupported_response_type', error_description: 'Only response_type=code is supported' }, 400);
    }
    if (!clientId || clientId.length > 128) {
        return jsonResponse({ error: 'invalid_request', error_description: 'Missing or invalid client_id' }, 400);
    }
    if (!isAllowedRedirectUri(redirectUri, reqUrl, env)) {
        return jsonResponse({ error: 'invalid_request', error_description: 'redirect_uri is not allowed' }, 400);
    }
    // Mandatory PKCE S256
    if (!codeChallenge || codeChallengeMethod !== 'S256') {
        return jsonResponse({ error: 'invalid_request', error_description: 'PKCE S256 (code_challenge & code_challenge_method=S256) is required' }, 400);
    }

    // Generate separate PKCE pair for Supabase Google OAuth
    const sbVerifier = generateRandomUrlSafe(32);
    const sbChallenge = await sha256Base64Url(sbVerifier);

    const txToken = await sealPayload({
        client_id: clientId,
        redirect_uri: redirectUri,
        state,
        code_challenge: codeChallenge,
        sb_verifier: sbVerifier,
        exp: Date.now() + 10 * 60 * 1000 // 10 min TTL
    }, oauthSecret);

    const callbackUrl = `${reqUrl.origin}/oauth/callback`;
    const sbAuthUrl = new URL(`${supabaseUrl}/auth/v1/authorize`);
    sbAuthUrl.searchParams.set('provider', 'google');
    sbAuthUrl.searchParams.set('redirect_to', callbackUrl);
    sbAuthUrl.searchParams.set('code_challenge', sbChallenge);
    sbAuthUrl.searchParams.set('code_challenge_method', 's256');
    sbAuthUrl.searchParams.set('access_type', 'offline');

    const isSecure = reqUrl.protocol === 'https:';
    const cookieStr = [
        `mcp_oauth_tx=${txToken}`,
        'Path=/oauth',
        'HttpOnly',
        'SameSite=Lax',
        'Max-Age=600',
        isSecure ? 'Secure' : ''
    ].filter(Boolean).join('; ');

    return new Response(null, {
        status: 302,
        headers: {
            Location: sbAuthUrl.toString(),
            'Set-Cookie': cookieStr,
            'Cache-Control': 'no-store'
        }
    });
}
