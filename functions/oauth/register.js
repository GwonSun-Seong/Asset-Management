import { isAllowedRedirectUri, jsonResponse, generateRandomUrlSafe } from '../_lib/mcpAuth.js';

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

export async function onRequestPost({ request, env }) {
    const requestUrl = new URL(request.url);
    let body = {};
    try {
        body = await request.json();
    } catch {
        return jsonResponse({ error: 'invalid_client_metadata', error_description: 'Invalid JSON body' }, 400);
    }

    const redirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
    if (redirectUris.length === 0) {
        return jsonResponse({ error: 'invalid_redirect_uri', error_description: 'At least one redirect_uri is required' }, 400);
    }

    for (const uri of redirectUris) {
        if (!isAllowedRedirectUri(uri, requestUrl, env)) {
            return jsonResponse({ error: 'invalid_redirect_uri', error_description: 'Redirect URI host is not in allowlist' }, 400);
        }
    }

    const clientId = `mcp_${generateRandomUrlSafe(18)}`;
    const nowSec = Math.floor(Date.now() / 1000);

    return jsonResponse({
        client_id: clientId,
        client_id_issued_at: nowSec,
        client_name: String(body.client_name || 'MCP OAuth Client').slice(0, 100),
        redirect_uris: redirectUris,
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none'
    }, 201, {
        'Access-Control-Allow-Origin': '*'
    });
}
