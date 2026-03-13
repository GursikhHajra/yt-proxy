const express = require("express");
const { exec } = require("child_process");

const app = express();
const PORT = process.env.PORT || 3000;

app.get("/health", (req, res) => {
  res.json({ ok: true, tool: "yt-dlp", mode: "direct" });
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
    const url = await getAudioUrl(req.params.videoId);
    res.json({ videoId: req.params.videoId, directUrl: url });
  } catch (err) {
    console.error("[audio] error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => console.log(`yt-proxy on port ${PORT}`));
