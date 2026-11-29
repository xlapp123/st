export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);

    // 获取全服最新状态（用户表、自定义海龟汤、联机邀请、对局房间）
    if (url.pathname === "/api/state" && request.method === "GET") {
      const raw = await env.SOUP_KV.get("GLOBAL_STATE");
      return new Response(
        raw ||
          JSON.stringify({
            users: [],
            customSoups: [],
            invites: [],
            rooms: {},
          }),
        {
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json; charset=utf-8",
          },
        }
      );
    }

    // 增量合并并保存全服数据（保障注册账号不重复、邀请与房间实时同步）
    if (url.pathname === "/api/sync" && request.method === "POST") {
      try {
        const incoming = await request.json();
        const existingRaw = await env.SOUP_KV.get("GLOBAL_STATE");
        const current = existingRaw
          ? JSON.parse(existingRaw)
          : { users: [], customSoups: [], invites: [], rooms: {} };

        // 合并用户表（按 username 唯一去重，保留最新积分与头像）
        if (Array.isArray(incoming.users)) {
          const userMap = new Map(
            current.users.map((u) => [u.username.toLowerCase(), u])
          );
          for (const u of incoming.users) {
            userMap.set(u.username.toLowerCase(), u);
          }
          current.users = Array.from(userMap.values());
        }

        // 合并海龟汤投稿
        if (Array.isArray(incoming.customSoups)) {
          const soupMap = new Map(
            current.customSoups.map((s) => [String(s.id), s])
          );
          for (const s of incoming.customSoups) {
            soupMap.set(String(s.id), s);
          }
          current.customSoups = Array.from(soupMap.values());
        }

        // 合并联机邀请
        if (Array.isArray(incoming.invites)) {
          const invMap = new Map(current.invites.map((i) => [String(i.id), i]));
          for (const i of incoming.invites) {
            invMap.set(String(i.id), i);
          }
          current.invites = Array.from(invMap.values()).slice(-50);
        }

        // 合并对战房间
        if (incoming.rooms && typeof incoming.rooms === "object") {
          current.rooms = { ...current.rooms, ...incoming.rooms };
        }

        await env.SOUP_KV.put("GLOBAL_STATE", JSON.stringify(current));
        return new Response(JSON.stringify({ ok: true }), {
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json; charset=utf-8",
          },
        });
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, error: err.message }), {
          status: 400,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json; charset=utf-8",
          },
        });
      }
    }

    return new Response("Deep Sea Turtle Soup Free Sync Server Running", {
      headers: { ...corsHeaders, "Content-Type": "text/plain; charset=utf-8" },
    });
  },
};
