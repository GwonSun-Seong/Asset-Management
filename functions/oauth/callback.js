import {
    getSupabaseConfig,
    isAllowedRedirectUri,
    parseCookies,
    unsealPayload,
    sealPayload,
    jsonResponse
} from '../_lib/mcpAuth.js';

export async function onRequestGet({ request, env }) {
    const reqUrl = new URL(request.url);
    const { url: supabaseUrl, anonKey, oauthSecret } = getSupabaseConfig(env);

    const cookies = parseCookies(request.headers.get('Cookie'));
    const txToken = cookies.mcp_oauth_tx;

    const clearCookie = [
        'mcp_oauth_tx=',
        'Path=/oauth',
        'HttpOnly',
        'SameSite=Lax',
        'Max-Age=0',
        reqUrl.protocol === 'https:' ? 'Secure' : ''
    ].filter(Boolean).join('; ');

    const tx = await unsealPayload(txToken, oauthSecret);
    if (!tx || !isAllowedRedirectUri(tx.redirect_uri, reqUrl, env)) {
        return jsonResponse({ error: 'invalid_request', error_description: 'OAuth session expired or invalid. Please retry connecting.' }, 400, {
            'Set-Cookie': clearCookie
        });
    }

    const sbError = reqUrl.searchParams.get('error');
    const sbCode = reqUrl.searchParams.get('code');

    if (sbError || !sbCode) {
        const errRedirect = new URL(tx.redirect_uri);
        errRedirect.searchParams.set('error', sbError || 'access_denied');
        if (tx.state) errRedirect.searchParams.set('state', tx.state);
        return new Response(null, {
            status: 302,
            headers: { Location: errRedirect.toString(), 'Set-Cookie': clearCookie, 'Cache-Control': 'no-store' }
        });
    }

    // Exchange Supabase PKCE code for user's own Supabase JWT (using ANON_KEY only)
    const tokenRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=pkce`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            apikey: anonKey
        },
        body: JSON.stringify({
            auth_code: sbCode,
            code_verifier: tx.sb_verifier
        })
    });

    if (!tokenRes.ok) {
        const errRedirect = new URL(tx.redirect_uri);
        errRedirect.searchParams.set('error', 'server_error');
        errRedirect.searchParams.set('error_description', 'Failed to complete Supabase authentication');
        if (tx.state) errRedirect.searchParams.set('state', tx.state);
        return new Response(null, {
            status: 302,
            headers: { Location: errRedirect.toString(), 'Set-Cookie': clearCookie, 'Cache-Control': 'no-store' }
        });
    }

    const sbData = await tokenRes.json();
    if (!sbData?.access_token) {
        return jsonResponse({ error: 'server_error', error_description: 'Missing access token from auth provider' }, 500, {
            'Set-Cookie': clearCookie
        });
    }

    // Seal short-lived (60s) authorization code bound to client_id, redirect_uri, and PKCE code_challenge
    const mcpAuthCode = await sealPayload({
        access_token: sbData.access_token,
        refresh_token: sbData.refresh_token || '',
        expires_in: Number(sbData.expires_in) || 3600,
        client_id: tx.client_id,
        redirect_uri: tx.redirect_uri,
        code_challenge: tx.code_challenge,
        exp: Date.now() + 60 * 1000 // 60 seconds TTL
    }, oauthSecret);

    const dest = new URL(tx.redirect_uri);
    dest.searchParams.set('code', mcpAuthCode);
    if (tx.state) dest.searchParams.set('state', tx.state);

    return new Response(null, {
        status: 302,
        headers: {
            Location: dest.toString(),
            'Set-Cookie': clearCookie,
            'Cache-Control': 'no-store'
        }
    });
}
