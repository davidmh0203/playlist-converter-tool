import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { createClient } from "@supabase/supabase-js";
import { parseGeniePlaylist } from "../../src/lib/parseGeniePlaylist";
import { parseMelonPlaylist } from "../../src/lib/parseMelonPlaylist";

type Bindings = {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  YOUTUBE_API_KEY?: string;
};

const createSupabase = (env: Bindings) =>
  createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

const app = new Hono<{ Bindings: Bindings }>();

const extractGenieTitle = (html: string): string | null => {
  try {
    const patterns = [
      /<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["'][^>]*>/i,
      /<meta[^>]*name=["']title["'][^>]*content=["']([^"']+)["'][^>]*>/i,
      /<title>([^<]+)<\/title>/i,
      /class=["'](?:playlist-name|title|name)[^"']*["'][^>]*>\s*([^<]+)\s*<\/[^>]+>/i,
      /id=["']playlistTitle["'][^>]*>\s*([^<]+)\s*<\/[^>]+>/i,
    ];
    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match?.[1]) {
        const value = match[1]
          .replace(/\s+\|\s*genie\s*$/i, "")
          .replace(/\s+-\s*genie\s*$/i, "")
          .trim();
        if (value) return value;
      }
    }
  } catch {
    // ignore and return null
  }
  return null;
};

const extractMelonTitle = (html: string): string | null => {
  try {
    const patterns = [
      /<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["'][^>]*>/i,
      /<meta[^>]*name=["']title["'][^>]*content=["']([^"']+)["'][^>]*>/i,
      /<title>([^<]+)<\/title>/i,
      /class=["']page_header["'][^>]*>\s*<h2[^>]*>\s*([^<]+)\s*<\/h2>/i,
    ];
    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match?.[1]) {
        const value = match[1].replace(/\s+\|\s*Melon\s*$/i, "").trim();
        if (value) return value;
      }
    }
  } catch {
    // ignore and return null
  }
  return null;
};

app.use("*", cors());
app.use("*", logger());

app.post("/make-server-d14c6ebd/parse-genie", async (c) => {
  const { url } = await c.req.json();

  if (!url || !url.includes("genie.co.kr")) {
    return c.json({ error: "Invalid Genie Music URL" }, 400);
  }

  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
    },
  });

  if (!response.ok) {
    return c.json({ error: "Failed to fetch playlist from Genie Music" }, 400);
  }

  const html = await response.text();
  const songs = parseGeniePlaylist(html);
  const playlistTitle = extractGenieTitle(html);

  if (songs.length === 0) {
    return c.json({ error: "No songs found in the playlist" }, 400);
  }

  return c.json({ songs, totalCount: songs.length, title: playlistTitle });
});

app.post("/make-server-d14c6ebd/parse-melon", async (c) => {
  const { url } = await c.req.json();

  if (!url || !url.includes("melon.com")) {
    return c.json({ error: "Invalid Melon URL" }, 400);
  }

  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
      Referer: "https://www.melon.com/",
    },
  });

  if (!response.ok) {
    return c.json({ error: "Failed to fetch playlist from Melon" }, 400);
  }

  const html = await response.text();
  const songs = parseMelonPlaylist(html);
  const playlistTitle = extractMelonTitle(html);

  if (songs.length === 0) {
    return c.json({ error: "No songs found in the playlist" }, 400);
  }

  return c.json({ songs, totalCount: songs.length, title: playlistTitle });
});

app.post("/make-server-d14c6ebd/search-youtube-public", async (c) => {
  const { query } = await c.req.json();

  if (!query) {
    return c.json({ error: "No search query provided" }, 400);
  }

  const apiKey =
    c.req.header("X-YouTube-API-Key") || c.env.YOUTUBE_API_KEY || undefined;

  if (!apiKey) {
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
      query
    )}`;
    return c.json({
      searchUrl,
      message: "API key not configured, returning search URL instead",
    });
  }

  const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&q=${encodeURIComponent(
    query
  )}&maxResults=1&key=${apiKey}`;
  const response = await fetch(searchUrl);

  if (!response.ok) {
    const errorText = await response.text();
    console.log(`YouTube search API error: ${errorText}`);
    return c.json(
      { error: "YouTube search failed", details: errorText },
      response.status
    );
  }

  const data = await response.json();

  if (!data.items || data.items.length === 0) {
    return c.json({ error: "No YouTube video found for this song" }, 404);
  }

  return c.json({
    videoId: data.items[0].id.videoId,
    title: data.items[0].snippet.title,
  });
});

app.post("/make-server-d14c6ebd/search-youtube", async (c) => {
  const { query, accessToken } = await c.req.json();

  if (!accessToken) {
    return c.json({ error: "No access token provided" }, 401);
  }

  const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&q=${encodeURIComponent(
    query
  )}&maxResults=1`;

  const response = await fetch(searchUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.log(`YouTube search API error: ${errorText}`);
    return c.json(
      { error: "YouTube search failed", details: errorText },
      response.status
    );
  }

  const data = await response.json();

  if (!data.items || data.items.length === 0) {
    return c.json({ error: "No YouTube video found for this song" }, 404);
  }

  return c.json({
    videoId: data.items[0].id.videoId,
    title: data.items[0].snippet.title,
  });
});

app.post("/make-server-d14c6ebd/create-youtube-playlist", async (c) => {
  const { title, description, accessToken } = await c.req.json();

  if (!accessToken) {
    return c.json({ error: "No access token provided" }, 401);
  }

  const response = await fetch(
    "https://www.googleapis.com/youtube/v3/playlists?part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        snippet: {
          title: title || "Converted from Genie Music",
          description: description || "Playlist converted by Genie2YT",
        },
        status: {
          privacyStatus: "private",
        },
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    console.log(`YouTube playlist creation error: ${errorText}`);
    return c.json(
      { error: "Failed to create YouTube playlist", details: errorText },
      response.status
    );
  }

  const data = await response.json();

  return c.json({
    playlistId: data.id,
    title: data.snippet.title,
  });
});

app.post("/make-server-d14c6ebd/add-to-youtube", async (c) => {
  const { playlistId, videoId, accessToken } = await c.req.json();

  if (!accessToken) {
    return c.json({ error: "No access token provided" }, 401);
  }

  const response = await fetch(
    "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        snippet: {
          playlistId,
          resourceId: {
            kind: "youtube#video",
            videoId,
          },
        },
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    console.log(`YouTube add to playlist error: ${errorText}`);
    return c.json(
      { error: "Failed to add video to playlist", details: errorText },
      response.status
    );
  }

  const data = await response.json();
  return c.json({ success: true, itemId: data.id });
});

app.post("/make-server-d14c6ebd/kv/set", async (c) => {
  const { key, value } = await c.req.json();
  if (!key) {
    return c.json({ error: "Key is required" }, 400);
  }

  const supabase = createSupabase(c.env);
  const { error } = await supabase.from("kv_store_d14c6ebd").upsert({ key, value });

  if (error) {
    return c.json({ error: error.message }, 500);
  }

  return c.json({ success: true });
});

app.post("/make-server-d14c6ebd/kv/get", async (c) => {
  const { key } = await c.req.json();
  if (!key) {
    return c.json({ error: "Key is required" }, 400);
  }

  const supabase = createSupabase(c.env);
  const { data, error } = await supabase
    .from("kv_store_d14c6ebd")
    .select("value")
    .eq("key", key)
    .maybeSingle();

  if (error) {
    return c.json({ error: error.message }, 500);
  }

  return c.json({ value: data?.value ?? null });
});

export default app;
