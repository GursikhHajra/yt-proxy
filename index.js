const express = require("express");
const cors = require("cors");
const { exec } = require("child_process");
const { spawn } = require("child_process");

const app = express();
app.use(cors());

function getAudioInfo(videoId) {
  return new Promise((resolve, reject) => {
    const cmd = `yt-dlp -f "bestaudio" --dump-json --no-playlist "https://www.youtube.com/watch?v=${videoId}"`;
    exec(cmd, { timeout: 30000 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr || err.message));
      try {
        resolve(JSON.parse(stdout.trim()));
      } catch(e) {
        reject(new Error("JSON parse failed"));
      }
    });
  });
}

// Stream audio directly through the proxy to avoid IP/expiry issues
app.get("/stream/:videoId", async (req, res) => {
  const { videoId } = req.params;
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return res.status(400).json({ error: "Invalid video ID" });
  }
  console.log("[Proxy] Streaming:", videoId);

  try {
    // Use yt-dlp to pipe audio directly to response
    const ytdlp = spawn("yt-dlp", [
      "-f", "bestaudio",
      "--no-playlist",
      "-o", "-",  // output to stdout
      `https://www.youtube.com/watch?v=${videoId}`
    ]);

    res.setHeader("Content-Type", "audio/webm");
    res.setHeader("Transfer-Encoding", "chunked");
    res.setHeader("Cache-Control", "no-cache");

    ytdlp.stdout.pipe(res);

    ytdlp.stderr.on("data", (data) => {
      console.log("[yt-dlp stderr]", data.toString().slice(0, 100));
    });

    ytdlp.on("error", (err) => {
      console.error("[Proxy] spawn error:", err.message);
      if (!res.headersSent) res.status(500).json({ error: err.message });
    });

    req.on("close", () => {
      ytdlp.kill();
    });

  } catch (e) {
    console.error("[Proxy] Error:", e.message);
    if (!res.headersSent) res.status(500).json({ error: e.message });
  }
});

// Also keep /audio endpoint for metadata
app.get("/audio/:videoId", async (req, res) => {
  const { videoId } = req.params;
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return res.status(400).json({ error: "Invalid video ID" });
  }
  console.log("[Proxy] Audio info for:", videoId);
  try {
    const info = await getAudioInfo(videoId);
    // Return stream URL pointing to our own proxy
    const host = req.get("host");
    const protocol = req.headers["x-forwarded-proto"] || "https";
    res.json({
      url: `${protocol}://${host}/stream/${videoId}`,
      title: info.title || "",
      duration: info.duration || 0,
      mimeType: "audio/webm",
      bitrate: info.abr || 0,
    });
  } catch (e) {
    console.error("[Proxy] Error:", e.message);
    res.status(500).json({ error: e.message });
  }
});

app.get("/health", (req, res) => res.json({ ok: true, tool: "yt-dlp", mode: "streaming" }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`YT Proxy streaming on port ${PORT}`));
