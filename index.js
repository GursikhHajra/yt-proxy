const express = require("express");
const { exec } = require("child_process");

const app = express();
const PORT = process.env.PORT || 3000;

app.get("/health", (req, res) => {
  res.json({ ok: true });
});

function runYtDlp(args) {
  return new Promise((resolve, reject) => {
    const cmd = "yt-dlp " + args;
    console.log("[yt-dlp]", cmd);
    exec(cmd, { timeout: 30000 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr || err.message));
      resolve(stdout.trim());
    });
  });
}

app.get("/audio/:videoId", async (req, res) => {
  const { videoId } = req.params;
  const url = `https://www.youtube.com/watch?v=${videoId}`;

  // Try formats in order from most to least specific
  const formatAttempts = [
    "-f bestaudio/best",
    "-f worstaudio/worst",
    "-f 140",
    "-f 251",
    "-f 250",
    "-f 249",
    "",
  ];

  for (const fmt of formatAttempts) {
    try {
      const result = await runYtDlp(
        `--no-playlist ${fmt} --get-url --no-warnings --extractor-args "youtube:player_client=web,mweb" "${url}"`
      );
      const directUrl = result.split("\n")[0];
      if (directUrl && directUrl.startsWith("http")) {
        console.log("[audio] success with format:", fmt || "default");
        return res.json({ videoId, directUrl });
      }
    } catch (e) {
      console.warn("[audio] format failed:", fmt, e.message.slice(0, 100));
    }
  }

  res.status(500).json({ error: "All format attempts failed for " + videoId });
});

// Fallback stream endpoint
app.get("/stream/:videoId", async (req, res) => {
  const { videoId } = req.params;
  const url = `https://www.youtube.com/watch?v=${videoId}`;

  res.setHeader("Content-Type", "audio/mp4");
  res.setHeader("Transfer-Encoding", "chunked");

  const proc = exec(
    `yt-dlp --no-playlist -f bestaudio/best --no-warnings -o - "${url}"`,
    { maxBuffer: 100 * 1024 * 1024 }
  );
  proc.stdout.pipe(res);
  proc.stderr.on("data", (d) => console.error("[stream]", d.toString().slice(0, 100)));
  proc.on("error", () => res.end());
  req.on("close", () => proc.kill());
});

app.listen(PORT, () => console.log("yt-proxy on port", PORT));
