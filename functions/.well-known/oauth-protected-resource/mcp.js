import { jsonResponse } from '../../_lib/mcpAuth.js';

export async function onRequestOptions() {
    return new Response(null, {
        status: 204,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        }
    });
}

export async function onRequestGet({ request }) {
    const origin = new URL(request.url).origin;
    return jsonResponse({
        resource: `${origin}/mcp`,
        authorization_servers: [origin],
        bearer_methods_supported: ['header'],
        scopes_supported: ['read:portfolio']
    }, 200, {
        'Access-Control-Allow-Origin': '*'
    });
}
