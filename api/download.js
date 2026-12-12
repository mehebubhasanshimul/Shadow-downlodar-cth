// api/download.js
export default async function handler(req, res) {
    // CORS Header সেটিংস (ফ্রন্টএন্ডের সাথে কানেক্ট করার জন্য)
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

// api/download.js
export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    const { url } = req.query;
    if (!url) {
        return res.status(400).json({ status: "error", detail: "ভিডিও লিংক দিন।" });
    }

    const lower = url.toLowerCase();

    function pickMediaUrl(obj) {
        if (!obj || typeof obj !== 'object') return "";
        const directFields = [
            obj.play, obj.hdplay, obj.wmplay,
            obj.download_link, obj.downloadUrl, obj.url, obj.link, obj.video, obj.dlink, obj.hd, obj.sd, obj.dl,
            obj.data?.play, obj.data?.hdplay, obj.data?.wmplay,
            obj.data?.download_link, obj.data?.downloadUrl, obj.data?.url, obj.data?.link, obj.data?.video, obj.data?.hd, obj.data?.sd, obj.data?.dl,
            obj.result?.url, obj.result?.link, obj.result?.video, obj.result?.hd, obj.result?.sd
        ];
        const foundDirect = directFields.find(v => typeof v === "string" && v.startsWith("http"));
        if (foundDirect) return foundDirect;

        const arrays = [
            obj.data, obj.result, obj.medias, obj.media, obj.formats,
            obj.data?.medias, obj.data?.media, obj.data?.formats,
            obj.result?.medias, obj.result?.media, obj.result?.formats
        ];
        for (const arr of arrays) {
            if (Array.isArray(arr) && arr.length > 0) {
                const item = arr.find(x => x && typeof x === "object" && (x.url || x.link || x.downloadUrl));
                if (item) return item.url || item.link || item.downloadUrl;
            }
        }
        return "";
    }

    async function tryList(endpoints, fallbackTitle, platform) {
        const errors = [];
        for (const ep of endpoints) {
            try {
                const resp = await fetch(ep, {
                    method: "GET",
                    headers: { "User-Agent": "Mozilla/5.0", "Accept": "application/json, text/plain, */*" },
                    signal: AbortSignal.timeout(12000)
                });
                if (!resp.ok) {
                    errors.push(`${new URL(ep).hostname} -> HTTP ${resp.status}`);
                    continue;
                }
                const data = await resp.json();
                const link = pickMediaUrl(data);
                const title = data?.title || data?.data?.title || data?.result?.title || fallbackTitle;
                if (link) {
                    return {
                        status: "success",
                        platform,
                        title,
                        download_link: link,
                        provider: new URL(ep).hostname
                    };
                }
                errors.push(`${new URL(ep).hostname} -> No media url`);
            } catch (e) {
                errors.push(`${new URL(ep).hostname} -> ${e.message}`);
            }
        }
        return { status: "error", detail: "সব এপিআই থেকে লিংক পাওয়া যায়নি।", debug: errors };
    }

    // 1. TikTok (আপনার আগের RapidAPI + পাবলিক ফলব্যাক)
    if (lower.includes("tiktok.com") || lower.includes("vm.tiktok.com") || lower.includes("vt.tiktok.com")) {
        try {
            const targetApiUrl = `https://tiktok-video-no-watermark2.p.rapidapi.com/?url=${encodeURIComponent(url)}&hd=1`;
            const response = await fetch(targetApiUrl, {
                method: 'GET',
                headers: {
                    'x-rapidapi-key': 'b3ad11e41cmshb18121f061df58ep1b5c61jsnd7a63dda9d56',
                    'x-rapidapi-host': 'tiktok-video-no-watermark2.p.rapidapi.com',
                    'Content-Type': 'application/json'
                },
                signal: AbortSignal.timeout(12000)
            });

            if (response.ok) {
                const result = await response.json();
                const directLink = result?.data?.play || result?.data?.hdplay || result?.data?.wmplay || "";
                const title = result?.data?.title || "TikTok Video By Shadow Joker";
                if (directLink) {
                    return res.status(200).json({
                        status: "success",
                        title,
                        platform: "TikTok",
                        download_link: directLink
                    });
                }
            }
        } catch (_) {}

        const ttFallback = await tryList([
            `https://www.tikwm.com/api/?url=${encodeURIComponent(url)}&hd=1`,
            `https://api.siputzx.my.id/api/d/tiktok?url=${encodeURIComponent(url)}`,
            `https://api.ryzendesu.vip/api/downloader/tiktok?url=${encodeURIComponent(url)}`
        ], "TikTok Video By Shadow Joker", "TikTok");

        return res.status(ttFallback.status === "success" ? 200 : 422).json(ttFallback);
    }

    // 2. Facebook
    if (lower.includes("facebook.com") || lower.includes("fb.watch") || lower.includes("fb.com")) {
        const fbRes = await tryList([
            `https://api.ryzendesu.vip/api/downloader/fbdl?url=${encodeURIComponent(url)}`,
            `https://api.siputzx.my.id/api/d/fbdl?url=${encodeURIComponent(url)}`,
            `https://api.botcahx.eu.org/api/download/fbdown?url=${encodeURIComponent(url)}`,
            `https://api.agatz.xyz/api/facebook?url=${encodeURIComponent(url)}`
        ], "Facebook Video", "Facebook");
        return res.status(fbRes.status === "success" ? 200 : 422).json(fbRes);
    }

    // 3. Instagram
    if (lower.includes("instagram.com") || lower.includes("instagr.am")) {
        const igRes = await tryList([
            `https://api.ryzendesu.vip/api/downloader/igdl?url=${encodeURIComponent(url)}`,
            `https://api.siputzx.my.id/api/d/igdl?url=${encodeURIComponent(url)}`,
            `https://api.botcahx.eu.org/api/download/igdl?url=${encodeURIComponent(url)}`,
            `https://api.agatz.xyz/api/instagram?url=${encodeURIComponent(url)}`
        ], "Instagram Video", "Instagram");
        return res.status(igRes.status === "success" ? 200 : 422).json(igRes);
    }

    // 4. YouTube
    if (lower.includes("youtube.com") || lower.includes("youtu.be")) {
        const ytRes = await tryList([
            `https://api.ryzendesu.vip/api/downloader/ytmp4?url=${encodeURIComponent(url)}`,
            `https://api.siputzx.my.id/api/d/ytmp4?url=${encodeURIComponent(url)}`,
            `https://api.botcahx.eu.org/api/download/ytmp4?url=${encodeURIComponent(url)}`,
            `https://api.agatz.xyz/api/ytmp4?url=${encodeURIComponent(url)}`
        ], "YouTube Video", "YouTube");
        return res.status(ytRes.status === "success" ? 200 : 422).json(ytRes);
    }

    return res.status(400).json({ status: "error", detail: "অসমর্থিত লিংক।" });
}
