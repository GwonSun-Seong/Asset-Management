export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Max-Age': '86400'
      }
    });
  }

  const targetPath = url.pathname.replace(/^\/toss-api/, '') || '/';
  if (!targetPath.startsWith('/') || targetPath.startsWith('//')) {
    return new Response(JSON.stringify({ error: 'Invalid request path' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  const proxyBaseUrl = context.env.TOSS_PROXY_URL || 'https://openapi.tossinvest.com';
  const targetUrl = `${proxyBaseUrl.replace(/\/$/, '')}${targetPath}${url.search}`;

  // 알림 라우팅 처리
  if (targetPath === '/api/push-notice' && request.method === 'POST') {
    try {
      const gcpServerUrl = context.env.TOSS_PROXY_URL;
      const supabaseUrl = context.env.SUPABASE_URL;
      const supabaseKey = context.env.SUPABASE_KEY;

      if (!gcpServerUrl || !supabaseUrl || !supabaseKey) {
        return new Response(JSON.stringify({ error: 'Upstream configuration unavailable' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }

      const authHeader = request.headers.get('authorization') || '';
      if (!authHeader.toLowerCase().startsWith('bearer ')) {
        return new Response(JSON.stringify({ error: 'Session required' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }

      const userCheckRes = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, {
        method: 'GET',
        headers: {
          apikey: supabaseKey,
          Authorization: authHeader
        }
      });

      if (!userCheckRes.ok) {
        return new Response(JSON.stringify({ error: 'Invalid session' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }

      const authUser = await userCheckRes.json();
      const originalBody = await request.json();

      if (originalBody?.target !== 'admin') {
        const profileRes = await fetch(
          `${supabaseUrl.replace(/\/$/, '')}/rest/v1/user_profiles?select=is_admin&id=eq.${encodeURIComponent(authUser.id)}`,
          {
            method: 'GET',
            headers: {
              apikey: supabaseKey,
              Authorization: authHeader,
              Accept: 'application/json'
            }
          }
        );
        const profiles = profileRes.ok ? await profileRes.json() : [];
        if (!Array.isArray(profiles) || !profiles[0]?.is_admin) {
          return new Response(JSON.stringify({ error: 'Not permitted' }), {
            status: 403,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
          });
        }
      }

      const safeBody = {
        target: originalBody?.target,
        title: typeof originalBody?.title === 'string' ? originalBody.title.slice(0, 120) : undefined,
        content: typeof originalBody?.content === 'string' ? originalBody.content.slice(0, 500) : '',
        supabaseUrl,
        supabaseKey,
        securityKey: context.env.SECURITY_KEY,
        vapidPublicKey: context.env.VAPID_PUBLIC_KEY,
        vapidPrivateKey: context.env.VAPID_PRIVATE_KEY
      };

      const baseUrl = gcpServerUrl.replace(/\/$/, '').replace(/:\d+$/, '');
      const pushResponse = await fetch(`${baseUrl}:3000/api/push-notice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(safeBody)
      });

      const pushResult = await pushResponse.text();
      return new Response(pushResult, {
        status: pushResponse.status,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: 'Push notice dispatch failed' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
  }

  const headers = new Headers();
  const allowedHeaders = ['content-type', 'authorization', 'accept', 'accept-encoding', 'user-agent'];
  for (const [key, value] of request.headers.entries()) {
    const lowerKey = key.toLowerCase();
    if (allowedHeaders.includes(lowerKey)) {
      headers.set(key, value);
    }
  }

  const fetchOptions = {
    method: request.method,
    headers: headers,
    redirect: 'follow'
  };

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    fetchOptions.body = await request.clone().arrayBuffer();
  }

  try {
    const response = await fetch(targetUrl, fetchOptions);
    const newResponse = new Response(response.body, response);
    newResponse.headers.delete('www-authenticate');
    newResponse.headers.set('Access-Control-Allow-Origin', '*');
    newResponse.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    newResponse.headers.set('Access-Control-Allow-Headers', '*');
    return newResponse;
  } catch (error) {
    return new Response(JSON.stringify({ error: 'Upstream proxy request failed' }), {
      status: 502,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }
}
