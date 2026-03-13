const express = require("express");
const { exec } = require("child_process");
const { createProxyMiddleware } = require("http-proxy-middleware");

const app = express();
const PORT = process.env.PORT || 3000;

app.get("/health", (req, res) => {
  res.json({ ok: true, tool: "yt-dlp", mode: "streaming" });
});

function getAudioUrl(videoId) {
  return new Promise((resolve, reject) => {
    const cmd = [
      "yt-dlp",
      "--no-playlist",
      "--format", "bestaudio[ext=webm]/bestaudio/best",
      "--get-url",
      "--no-warnings",
      "--extractor-args", "youtube:player_client=web,mweb",
      `https://www.youtube.com/watch?v=${videoId}`
    ].join(" ");

    exec(cmd, { timeout: 30000 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr || err.message));
      const url = stdout.trim().split("\n")[0];
      if (!url) return reject(new Error("No URL returned"));
      resolve(url);
    });
  });
}

app.get("/audio/:videoId", async (req, res) => {
  try {
    const { videoId } = req.params;
    const url = await getAudioUrl(videoId);
    res.json({
      videoId,
      streamUrl: `https://${req.get("host")}/stream/${videoId}`,
      directUrl: url,
    });
  } catch (err) {
    console.error("[audio] error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

app.get("/stream/:videoId", async (req, res) => {
  try {
    const { videoId } = req.params;
    const cmd = [
      "yt-dlp",
      "--no-playlist",
      "--format", "bestaudio[ext=webm]/bestaudio/best",
      "--no-warnings",
      "--extractor-args", "youtube:player_client=web,mweb",
      "-o", "-",
      `https://www.youtube.com/watch?v=${videoId}`
    ].join(" ");

    res.setHeader("Content-Type", "audio/webm");
    res.setHeader("Transfer-Encoding", "chunked");

    const proc = exec(cmd, { maxBuffer: 100 * 1024 * 1024 });
    proc.stdout.pipe(res);
    proc.stderr.on("data", (d) => console.error("[stream]", d.toString()));
    proc.on("error", (err) => { console.error("[stream] proc error:", err.message); res.end(); });
    req.on("close", () => proc.kill());
  } catch (err) {
    console.error("[stream] error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => console.log(`yt-proxy running on port ${PORT}`));
