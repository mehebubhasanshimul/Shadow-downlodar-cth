// api/download.js

export default async function handler(req, res) {
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader(
        "Access-Control-Allow-Headers",
        "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
    );

    if (req.method === "OPTIONS") {
        return res.status(200).end();
    }

    const rawUrl = (req.query?.url || req.body?.url || "").toString().trim();
    if (!rawUrl) {
        return res.status(400).json({
            status: "error",
            detail: "ভিডিও লিংক (?url=...) দিন।"
        });
    }

    let parsedUrl;
    try {
        parsedUrl = new URL(rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`);
    } catch (_) {
        return res.status(400).json({
            status: "error",
            detail: "সঠিক ও বৈধ URL দিন।"
        });
    }

    const targetUrl = parsedUrl.toString();
    const host = parsedUrl.hostname.toLowerCase();

    function extractMediaLink(payload) {
        if (!payload || typeof payload !== "object") return "";

        const candidates = [
            payload.download_link,
            payload.downloadUrl,
            payload.play,
            payload.hdplay,
            payload.wmplay,
            payload.url,
            payload.link,
            payload.video,
            payload.dlink,
            payload.dl,
            payload.hd,
            payload.sd,
            payload.data?.download_link,
            payload.data?.downloadUrl,
            payload.data?.play,
            payload.data?.hdplay,
            payload.data?.wmplay,
            payload.data?.url,
            payload.data?.link,
            payload.data?.video,
            payload.data?.hd,
            payload.data?.sd,
            payload.data?.dl,
            payload.result?.url,
            payload.result?.link,
            payload.result?.video,
            payload.result?.hd,
            payload.result?.sd,
            payload.result?.dl
        ];

        const direct = candidates.find((v) => typeof v === "string" && /^https?:\/\//i.test(v));
        if (direct) return direct;

        const listKeys = [
            payload.data,
            payload.result,
            payload.medias,
            payload.media,
            payload.formats,
            payload.picker,
            payload.data?.medias,
            payload.data?.media,
            payload.data?.formats,
            payload.result?.medias,
            payload.result?.media,
            payload.result?.formats
        ];

        for (const list of listKeys) {
            if (Array.isArray(list) && list.length > 0) {
                const match = list.find(
                    (entry) =>
                        entry &&
                        typeof entry === "object" &&
                        (entry.url || entry.link || entry.downloadUrl)
                );
                if (match) {
                    return match.url || match.link || match.downloadUrl;
                }
            }
        }

        return "";
    }

    async function fetchFromEndpoints(endpoints, defaultTitle, platform) {
        const errors = [];

        for (const endpoint of endpoints) {
            try {
                const response = await fetch(endpoint, {
                    method: "GET",
                    headers: {
                        "User-Agent":
                            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
                        Accept: "application/json, text/plain, */*"
                    },
                    signal: AbortSignal.timeout(12000)
                });

                if (!response.ok) {
                    errors.push(`${new URL(endpoint).hostname} -> HTTP ${response.status}`);
                    continue;
                }

                const json = await response.json();
                const link = extractMediaLink(json);
                const title =
                    json?.title ||
                    json?.data?.title ||
                    json?.result?.title ||
                    defaultTitle;

                if (link) {
                    return {
                        status: "success",
                        platform,
                        title,
                        download_link: link,
                        source: new URL(endpoint).hostname
                    };
                }

                errors.push(`${new URL(endpoint).hostname} -> No download link in response`);
            } catch (err) {
                errors.push(`${new URL(endpoint).hostname} -> ${err.message}`);
            }
        }

        return {
            status: "error",
            platform,
            detail: "কোনো এপিআই থেকে ডাউনলোড লিংক পাওয়া যায়নি।",
            errors
        };
    }

    // TikTok
    if (host.includes("tiktok.com")) {
        try {
            const rapidEndpoint = `https://tiktok-video-no-watermark2.p.rapidapi.com/?url=${encodeURIComponent(
                targetUrl
            )}&hd=1`;
            const rapidResp = await fetch(rapidEndpoint, {
                method: "GET",
                headers: {
                    "x-rapidapi-key":
                        process.env.RAPIDAPI_KEY ||
                        "b3ad11e41cmshb18121f061df58ep1b5c61jsnd7a63dda9d56",
                    "x-rapidapi-host": "tiktok-video-no-watermark2.p.rapidapi.com",
                    "Content-Type": "application/json"
                },
                signal: AbortSignal.timeout(12000)
            });

            if (rapidResp.ok) {
                const rapidJson = await rapidResp.json();
                const rapidLink = extractMediaLink(rapidJson);
                if (rapidLink) {
                    return res.status(200).json({
                        status: "success",
                        platform: "TikTok",
                        title: rapidJson?.data?.title || "TikTok Video By SHADOW JOKER",
                        download_link: rapidLink,
                        source: "rapidapi"
                    });
                }
            }
        } catch (_) {}

        const ttResult = await fetchFromEndpoints(
            [
                `https://www.tikwm.com/api/?url=${encodeURIComponent(targetUrl)}&hd=1`,
                `https://api.siputzx.my.id/api/d/tiktok?url=${encodeURIComponent(targetUrl)}`,
                `https://api.ryzendesu.vip/api/downloader/tiktok?url=${encodeURIComponent(targetUrl)}`
            ],
            "TikTok Video By SHADOW JOKER",
            "TikTok"
        );

        return res.status(ttResult.status === "success" ? 200 : 422).json(ttResult);
    }

    // Facebook
    if (host.includes("facebook.com") || host.includes("fb.watch") || host.includes("fb.com")) {
        const fbResult = await fetchFromEndpoints(
            [
                `https://api.ryzendesu.vip/api/downloader/fbdl?url=${encodeURIComponent(targetUrl)}`,
                `https://api.siputzx.my.id/api/d/fbdl?url=${encodeURIComponent(targetUrl)}`,
                `https://api.botcahx.eu.org/api/download/fbdown?url=${encodeURIComponent(targetUrl)}`,
                `https://api.agatz.xyz/api/facebook?url=${encodeURIComponent(targetUrl)}`
            ],
            "Facebook Video By SHADOW JOKER",
            "Facebook"
        );
        return res.status(fbResult.status === "success" ? 200 : 422).json(fbResult);
    }

    // Instagram
    if (host.includes("instagram.com") || host.includes("instagr.am")) {
        const igResult = await fetchFromEndpoints(
            [
                `https://api.ryzendesu.vip/api/downloader/igdl?url=${encodeURIComponent(targetUrl)}`,
                `https://api.siputzx.my.id/api/d/igdl?url=${encodeURIComponent(targetUrl)}`,
                `https://api.botcahx.eu.org/api/download/igdl?url=${encodeURIComponent(targetUrl)}`,
                `https://api.agatz.xyz/api/instagram?url=${encodeURIComponent(targetUrl)}`
            ],
            "Instagram Video By SHADOW JOKER",
            "Instagram"
        );
        return res.status(igResult.status === "success" ? 200 : 422).json(igResult);
    }

    // YouTube
    if (host.includes("youtube.com") || host.includes("youtu.be")) {
        const ytResult = await fetchFromEndpoints(
            [
                `https://api.ryzendesu.vip/api/downloader/ytmp4?url=${encodeURIComponent(targetUrl)}`,
                `https://api.siputzx.my.id/api/d/ytmp4?url=${encodeURIComponent(targetUrl)}`,
                `https://api.botcahx.eu.org/api/download/ytmp4?url=${encodeURIComponent(targetUrl)}`,
                `https://api.agatz.xyz/api/ytmp4?url=${encodeURIComponent(targetUrl)}`
            ],
            "YouTube Video By SHADOW JOKER",
            "YouTube"
        );
        return res.status(ytResult.status === "success" ? 200 : 422).json(ytResult);
    }

    return res.status(400).json({
        status: "error",
        detail: "এই প্ল্যাটফর্মের লিংক বর্তমানে সমর্থিত নয়।"
    });
}
