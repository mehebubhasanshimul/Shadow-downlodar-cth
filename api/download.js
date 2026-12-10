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

    const { url } = req.query;

    if (!url) {
        return res.status(400).json({
            status: "error",
            detail: "অনুগ্রহ করে একটি বৈধ ভিডিও লিংক পেস্ট করুন।"
        });
    }

    function detectPlatform(videoUrl) {
        const lower = videoUrl.toLowerCase();
        if (lower.includes('tiktok.com') || lower.includes('vm.tiktok.com') || lower.includes('vt.tiktok.com')) {
            return 'TikTok';
        }
        if (lower.includes('instagram.com') || lower.includes('instagr.am')) {
            return 'Instagram';
        }
        if (lower.includes('facebook.com') || lower.includes('fb.watch') || lower.includes('fb.com')) {
            return 'Facebook';
        }
        if (lower.includes('youtube.com') || lower.includes('youtu.be')) {
            return 'YouTube';
        }
        return 'Unknown';
    }

    // যেকোনো সম্ভাব্য JSON স্ট্রাকচার থেকে ডাউনলোড লিংক ও টাইটেল বের করার হেল্পার
    function extractMediaFromJson(payload, fallbackTitle) {
        if (!payload || typeof payload !== 'object') return null;

        const candidates = [
            payload.download_link,
            payload.downloadUrl,
            payload.url,
            payload.link,
            payload.video,
            payload.dlink,
            payload.data?.download_link,
            payload.data?.downloadUrl,
            payload.data?.url,
            payload.data?.link,
            payload.data?.video,
            payload.data?.hd,
            payload.data?.sd,
            payload.data?.dl,
            payload.result?.download_link,
            payload.result?.downloadUrl,
            payload.result?.url,
            payload.result?.link,
            payload.result?.video,
            payload.result?.hd,
            payload.result?.sd
        ];

        const arraysToCheck = [
            payload.data,
            payload.result,
            payload.medias,
            payload.media,
            payload.formats,
            payload.data?.medias,
            payload.data?.media,
            payload.data?.formats,
            payload.result?.medias,
            payload.result?.media,
            payload.result?.formats
        ];

        for (const arr of arraysToCheck) {
            if (Array.isArray(arr) && arr.length > 0) {
                // MP4 বা ভিডিও লিংককে অগ্রাধিকার দেওয়া
                const videoItem = arr.find(item =>
                    item &&
                    typeof item === 'object' &&
                    (item.url || item.link || item.downloadUrl) &&
                    (!item.ext || String(item.ext).toLowerCase() === 'mp4') &&
                    (!item.type || String(item.type).toLowerCase().includes('video'))
                ) || arr.find(item => item && typeof item === 'object' && (item.url || item.link || item.downloadUrl));

                if (videoItem) {
                    candidates.unshift(videoItem.url || videoItem.link || videoItem.downloadUrl);
                }
            }
        }

        const directLink = candidates.find(v => typeof v === 'string' && v.startsWith('http')) || "";
        const title =
            payload.title ||
            payload.data?.title ||
            payload.result?.title ||
            fallbackTitle;

        if (!directLink) return null;
        return { directLink, title };
    }

    // একাধিক এন্ডপয়েন্ট ঘুরে সফল রেসপন্স নেওয়ার ফাংশন
    async function tryEndpoints(endpointConfigs, platformName) {
        const errors = [];

        for (const cfg of endpointConfigs) {
            const endpointUrl = typeof cfg === 'string' ? cfg : cfg.url;
            const method = (typeof cfg === 'object' && cfg.method) || 'GET';
            const headers = (typeof cfg === 'object' && cfg.headers) || {
                'Accept': 'application/json, text/plain, */*',
                'User-Agent': 'Mozilla/5.0'
            };
            const body = (typeof cfg === 'object' && cfg.body) || undefined;

            try {
                const resp = await fetch(endpointUrl, {
                    method,
                    headers,
                    body,
                    signal: AbortSignal.timeout(12000)
                });

                if (!resp.ok) {
                    errors.push(`${new URL(endpointUrl).hostname} -> HTTP ${resp.status}`);
                    continue;
                }

                const contentType = resp.headers.get('content-type') || '';
                if (!contentType.includes('application/json') && !contentType.includes('text/')) {
                    errors.push(`${new URL(endpointUrl).hostname} -> Non-JSON response`);
                    continue;
                }

                const jsonData = await resp.json();
                const extracted = extractMediaFromJson(jsonData, `${platformName} Video`);

                if (extracted && extracted.directLink) {
                    return {
                        ok: true,
                        title: extracted.title,
                        download_link: extracted.directLink,
                        provider: new URL(endpointUrl).hostname
                    };
                }

                errors.push(`${new URL(endpointUrl).hostname} -> No direct link in response`);
            } catch (err) {
                errors.push(`${new URL(endpointUrl).hostname} -> ${err.name === 'TimeoutError' ? 'Timeout' : err.message}`);
            }
        }

        return { ok: false, errors };
    }

    const platform = detectPlatform(url);

    if (platform === 'Unknown') {
        return res.status(400).json({
            status: "error",
            detail: "শুধুমাত্র TikTok, Instagram, Facebook এবং YouTube লিংক সাপোর্টেড।"
        });
    }

    try {
        // 1️⃣ টিকটক (আপনার আগের এপিআই ও লজিক অপরিবর্তিত)
        if (platform === 'TikTok') {
            const targetApiUrl = `https://tiktok-video-no-watermark2.p.rapidapi.com/?url=${encodeURIComponent(url)}&hd=1`;

            const response = await fetch(targetApiUrl, {
                method: 'GET',
                headers: {
                    'x-rapidapi-key': 'b3ad11e41cmshb18121f061df58ep1b5c61jsnd7a63dda9d56',
                    'x-rapidapi-host': 'tiktok-video-no-watermark2.p.rapidapi.com',
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                throw new Error(`RapidAPI Error Status: ${response.status}`);
            }

            const result = await response.json();

            if (result && result.data) {
                const directLink = result.data.play || result.data.hdplay || result.data.wmplay || "";
                const title = result.data.title || "TikTok Video By Shadow Joker";

                if (directLink) {
                    return res.status(200).json({
                        status: "success",
                        title: title,
                        platform: "TikTok",
                        download_link: directLink
                    });
                }
            }

            return res.status(422).json({
                status: "error",
                detail: "এপিআই কোনো সরাসরি ডাউনলোড লিংক জেনারেট করতে পারেনি।"
            });
        }

        // 2️⃣ Instagram এপিআই চেইন
        if (platform === 'Instagram') {
            const igEndpoints = [
                `https://api.ryzendesu.vip/api/downloader/igdl?url=${encodeURIComponent(url)}`,
                `https://api.siputzx.my.id/api/d/igdl?url=${encodeURIComponent(url)}`,
                `https://api.botcahx.eu.org/api/download/igdl?url=${encodeURIComponent(url)}`,
                `https://api.agatz.xyz/api/instagram?url=${encodeURIComponent(url)}`,
                `https://api.fgmods.xyz/api/downloader/igdl?url=${encodeURIComponent(url)}`
            ];

            const resIg = await tryEndpoints(igEndpoints, 'Instagram');
            if (resIg.ok) {
                return res.status(200).json({
                    status: "success",
                    title: resIg.title,
                    platform: "Instagram",
                    provider: resIg.provider,
                    download_link: resIg.download_link
                });
            }

            return res.status(422).json({
                status: "error",
                detail: "Instagram ভিডিওর ডাউনলোড লিংক পাওয়া যায়নি।",
                debug: resIg.errors
            });
        }

        // 3️⃣ Facebook এপিআই চেইন
        if (platform === 'Facebook') {
            const fbEndpoints = [
                `https://api.ryzendesu.vip/api/downloader/fbdl?url=${encodeURIComponent(url)}`,
                `https://api.siputzx.my.id/api/d/fbdl?url=${encodeURIComponent(url)}`,
                `https://api.botcahx.eu.org/api/download/fbdown?url=${encodeURIComponent(url)}`,
                `https://api.agatz.xyz/api/facebook?url=${encodeURIComponent(url)}`,
                `https://api.fgmods.xyz/api/downloader/fbdl?url=${encodeURIComponent(url)}`
            ];

            const resFb = await tryEndpoints(fbEndpoints, 'Facebook');
            if (resFb.ok) {
                return res.status(200).json({
                    status: "success",
                    title: resFb.title,
                    platform: "Facebook",
                    provider: resFb.provider,
                    download_link: resFb.download_link
                });
            }

            return res.status(422).json({
                status: "error",
                detail: "Facebook ভিডিওর ডাউনলোড লিংক পাওয়া যায়নি।",
                debug: resFb.errors
            });
        }

        // 4️⃣ YouTube এপিআই চেইন
        if (platform === 'YouTube') {
            const ytEndpoints = [
                `https://api.ryzendesu.vip/api/downloader/ytmp4?url=${encodeURIComponent(url)}`,
                `https://api.siputzx.my.id/api/d/ytmp4?url=${encodeURIComponent(url)}`,
                `https://api.botcahx.eu.org/api/download/ytmp4?url=${encodeURIComponent(url)}`,
                `https://api.agatz.xyz/api/ytmp4?url=${encodeURIComponent(url)}`,
                `https://api.fgmods.xyz/api/downloader/ytmp4?url=${encodeURIComponent(url)}`
            ];

            const resYt = await tryEndpoints(ytEndpoints, 'YouTube');
            if (resYt.ok) {
                return res.status(200).json({
                    status: "success",
                    title: resYt.title,
                    platform: "YouTube",
                    provider: resYt.provider,
                    download_link: resYt.download_link
                });
            }

            return res.status(422).json({
                status: "error",
                detail: "YouTube ভিডিওর ডাউনলোড লিংক তৈরি করা যায়নি।",
                debug: resYt.errors
            });
        }

    } catch (error) {
        return res.status(500).json({
            status: "error",
            detail: error.message
        });
    }
}
