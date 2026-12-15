import { Hono } from 'npm:hono';
import { cors } from 'npm:hono/cors';
import { logger } from 'npm:hono/logger';
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as kv from './kv_store.tsx';
import { parseGeniePlaylist } from '../../../lib/parseGeniePlaylist.ts';

const app = new Hono();

app.use('*', cors());
app.use('*', logger(console.log));

// Parse Genie Music playlist
app.post('/make-server-d14c6ebd/parse-genie', async (c) => {
  try {
    const { url } = await c.req.json();
    
    if (!url || !url.includes('genie.co.kr')) {
      return c.json({ error: 'Invalid Genie Music URL' }, 400);
    }

    // Fetch the Genie Music page
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      }
    });

    if (!response.ok) {
      return c.json({ error: 'Failed to fetch playlist from Genie Music' }, 400);
    }

    const html = await response.text();
    
    // Parse HTML to extract songs
    const songs = parseGeniePlaylist(html);
    
    if (songs.length === 0) {
      return c.json({ error: 'No songs found in the playlist' }, 400);
    }

    return c.json({ songs, totalCount: songs.length });
  } catch (error) {
    console.log(`Error parsing Genie playlist: ${error}`);
    return c.json({ error: `Failed to parse playlist: ${error}` }, 500);
  }
});

// Search for a song on YouTube (public - no auth required)
app.post('/make-server-d14c6ebd/search-youtube-public', async (c) => {
  try {
    const { query } = await c.req.json();
    
    if (!query) {
      return c.json({ error: 'No search query provided' }, 400);
    }

    // Check for API key in header first (from frontend), then environment
    const apiKey = c.req.header('X-YouTube-API-Key') || Deno.env.get('YOUTUBE_API_KEY');
    
    if (!apiKey) {
      // Fallback: return YouTube search URL instead
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
      return c.json({ 
        searchUrl,
        message: 'API key not configured, returning search URL instead'
      });
    }

    // Search YouTube for the song
    const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&q=${encodeURIComponent(query)}&maxResults=1&key=${apiKey}`;
    
    const response = await fetch(searchUrl);

    if (!response.ok) {
      const errorText = await response.text();
      console.log(`YouTube search API error: ${errorText}`);
      return c.json({ error: 'YouTube search failed', details: errorText }, response.status);
    }

    const data = await response.json();
    
    if (!data.items || data.items.length === 0) {
      return c.json({ error: 'No YouTube video found for this song' }, 404);
    }

    return c.json({ 
      videoId: data.items[0].id.videoId,
      title: data.items[0].snippet.title 
    });
  } catch (error) {
    console.log(`Error searching YouTube: ${error}`);
    return c.json({ error: `YouTube search error: ${error}` }, 500);
  }
});

// Search for a song on YouTube (with OAuth)
app.post('/make-server-d14c6ebd/search-youtube', async (c) => {
  try {
    const { query, accessToken } = await c.req.json();
    
    if (!accessToken) {
      return c.json({ error: 'No access token provided' }, 401);
    }

    // Search YouTube for the song
    const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&q=${encodeURIComponent(query)}&maxResults=1`;
    
    const response = await fetch(searchUrl, {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
      }
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.log(`YouTube search API error: ${errorText}`);
      return c.json({ error: 'YouTube search failed', details: errorText }, response.status);
    }

    const data = await response.json();
    
    if (!data.items || data.items.length === 0) {
      return c.json({ error: 'No YouTube video found for this song' }, 404);
    }

    return c.json({ 
      videoId: data.items[0].id.videoId,
      title: data.items[0].snippet.title 
    });
  } catch (error) {
    console.log(`Error searching YouTube: ${error}`);
    return c.json({ error: `YouTube search error: ${error}` }, 500);
  }
});

// Create YouTube playlist
app.post('/make-server-d14c6ebd/create-youtube-playlist', async (c) => {
  try {
    const { title, description, accessToken } = await c.req.json();
    
    if (!accessToken) {
      return c.json({ error: 'No access token provided' }, 401);
    }

    const response = await fetch('https://www.googleapis.com/youtube/v3/playlists?part=snippet,status', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        snippet: {
          title: title || 'Converted from Genie Music',
          description: description || 'Playlist converted by Genie2YT',
        },
        status: {
          privacyStatus: 'private',
        }
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.log(`YouTube playlist creation error: ${errorText}`);
      return c.json({ error: 'Failed to create YouTube playlist', details: errorText }, response.status);
    }

    const data = await response.json();
    
    return c.json({ 
      playlistId: data.id,
      title: data.snippet.title 
    });
  } catch (error) {
    console.log(`Error creating YouTube playlist: ${error}`);
    return c.json({ error: `Playlist creation error: ${error}` }, 500);
  }
});

// Add video to YouTube playlist
app.post('/make-server-d14c6ebd/add-to-youtube', async (c) => {
  try {
    const { playlistId, videoId, accessToken } = await c.req.json();
    
    if (!accessToken) {
      return c.json({ error: 'No access token provided' }, 401);
    }

    const response = await fetch('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        snippet: {
          playlistId: playlistId,
          resourceId: {
            kind: 'youtube#video',
            videoId: videoId,
          }
        }
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.log(`YouTube add to playlist error: ${errorText}`);
      return c.json({ error: 'Failed to add video to playlist', details: errorText }, response.status);
    }

    const data = await response.json();
    
    return c.json({ success: true, itemId: data.id });
  } catch (error) {
    console.log(`Error adding video to YouTube playlist: ${error}`);
    return c.json({ error: `Add to playlist error: ${error}` }, 500);
  }
});

Deno.serve(app.fetch);
