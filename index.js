const express = require("express");
const cors = require("cors");
const ytdl = require("ytdl-core");

const app = express();
app.use(cors());

app.get("/audio/:videoId", async (req, res) => {
  const { videoId } = req.params;
  console.log("[Proxy] Request for:", videoId);

  if (!ytdl.validateID(videoId)) {
    return res.status(400).json({ error: "Invalid video ID" });
  }

  try {
    const info = await ytdl.getInfo(videoId);
    const formats = ytdl.filterFormats(info.formats, "audioonly");
    const best = formats.sort((a, b) => (b.audioBitrate || 0) - (a.audioBitrate || 0))[0];

    if (!best?.url) {
      return res.status(404).json({ error: "No audio stream found" });
    }

    console.log("[Proxy] Found audio:", best.mimeType, best.audioBitrate + "kbps");
    res.json({
      url: best.url,
      mimeType: best.mimeType,
      bitrate: best.audioBitrate,
      title: info.videoDetails.title,
      duration: info.videoDetails.lengthSeconds,
    });
  } catch (err) {
    console.error("[Proxy] Error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

app.get("/health", (req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`YT Proxy running on port ${PORT}`));
