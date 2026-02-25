const express = require("express");
const cors = require("cors");
const { execSync, exec } = require("child_process");

const app = express();
app.use(cors());

function ytdlp(videoId) {
  return new Promise((resolve, reject) => {
    const cmd = `yt-dlp -f "bestaudio" --get-url --no-playlist "https://www.youtube.com/watch?v=${videoId}"`;
    exec(cmd, { timeout: 30000 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr || err.message));
      const url = stdout.trim();
      if (!url) return reject(new Error("No URL returned"));
      resolve(url);
    });
  });
}

function ytdlpJson(videoId) {
  return new Promise((resolve, reject) => {
    const cmd = `yt-dlp -f "bestaudio" --dump-json --no-playlist "https://www.youtube.com/watch?v=${videoId}"`;
    exec(cmd, { timeout: 30000 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr || err.message));
      try {
        const data = JSON.parse(stdout.trim());
        resolve(data);
      } catch(e) {
        reject(new Error("JSON parse failed"));
      }
    });
  });
}

app.get("/audio/:videoId", async (req, res) => {
  const { videoId } = req.params;
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return res.status(400).json({ error: "Invalid video ID" });
  }
  console.log("[Proxy] Request for:", videoId);
  try {
    const [url, info] = await Promise.all([
      ytdlp(videoId),
      ytdlpJson(videoId).catch(() => ({}))
    ]);
    console.log("[Proxy] Got URL for:", videoId);
    res.json({
      url,
      title: info.title || "",
      duration: info.duration || 0,
      mimeType: info.ext ? `audio/${info.ext}` : "audio/webm",
      bitrate: info.abr || 0,
    });
  } catch (e) {
    console.error("[Proxy] Error:", e.message);
    res.status(500).json({ error: e.message });
  }
});

app.get("/health", (req, res) => res.json({ ok: true, tool: "yt-dlp" }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`YT Proxy (yt-dlp) running on port ${PORT}`));
