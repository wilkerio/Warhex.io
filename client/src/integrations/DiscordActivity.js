import { DiscordSDK, patchUrlMappings } from "@discord/embedded-app-sdk";

// Runs the game as a Discord Activity (the 🚀 button of a voice channel). Everything here is inert
// outside Discord: the page is only an activity when Discord adds `frame_id` to the URL.
//
// Inside the activity the game may only talk to hosts that are mapped in the Discord Developer
// Portal (Activities > URL Mappings). patchUrlMappings rewrites normal requests to those hosts so
// the rest of the game code does not change. Keep the prefixes below in sync with the portal.

const APPLICATION_ID = "1476294015438553168";

export function isDiscordActivity () {
    try {
        return new URLSearchParams(window.location.search).has("frame_id");
    } catch (error) {
        return false;
    }
}

function hostOf (url) {
    try {
        return new URL(url).host;
    } catch (error) {
        return "";
    }
}

// loadBalancerUrl: the real load balancer address; gameHosts: real hosts of the game servers
// (the load balancer answers with one of them), from window.WARHEX_CONFIG.activityGameHosts.
export async function initDiscordActivity (loadBalancerUrl) {
    if (!isDiscordActivity()) return null;

    const sdk = new DiscordSDK(window.WARHEX_CONFIG?.discordActivityClientId || APPLICATION_ID);

    const mappings = [];
    const add = (prefix, target) => {
        if (target && !mappings.some((m) => m.target === target)) mappings.push({ prefix, target });
    };
    add("/lb", hostOf(loadBalancerUrl));
    add("/supabase", "sbwotyhotmthlmtysltl.supabase.co");
    (window.WARHEX_CONFIG?.activityGameHosts || []).forEach((host, i) => add(`/game${i}`, host));

    patchUrlMappings(mappings, { patchFetch: true, patchWebSocket: true, patchXhr: true, patchSrcAttributes: true });

    // Single-host setup (the tunnel proxy serves the client and the game websocket at /ws): point the
    // game connection at the activity's own proxy path. Skipped when separate game hosts are mapped.
    if (!(window.WARHEX_CONFIG?.activityGameHosts || []).length) {
        window.__WARHEX_WS_URL__ = `wss://${window.location.host}/.proxy/ws`;
    }

    await sdk.ready();
    window.__WARHEX_DISCORD_ACTIVITY__ = { sdk, channelId: sdk.channelId, guildId: sdk.guildId, instanceId: sdk.instanceId };
    return window.__WARHEX_DISCORD_ACTIVITY__;
}
