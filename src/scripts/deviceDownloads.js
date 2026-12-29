/**
 * Device-local offline download state helper.
 * Queries MyJellyfin Android's read-only NativeShell bridge so red Download highlights
 * ONLY appear on the specific Android device that actually holds the downloaded file.
 * On desktop browsers without NativeShell, always reports unsupported / not downloaded.
 */

const DOWNLOADS_CHANGED_EVENT = 'myjellyfin-downloads-changed';

function normalizeId(id) {
    if (!id) return '';
    return String(id).replace(/-/g, '').toLowerCase();
}

export function hasDeviceOfflineBridge() {
    return typeof window !== 'undefined'
        && Boolean(window.NativeShell)
        && typeof window.NativeShell.getDownloadedItemIds === 'function';
}

export function getDownloadedIdSet() {
    if (!hasDeviceOfflineBridge()) {
        return new Set();
    }
    try {
        const list = window.NativeShell.getDownloadedItemIds() || [];
        return new Set(list.map(normalizeId).filter(Boolean));
    } catch {
        return new Set();
    }
}

export function isItemDownloadedOnDevice(itemId) {
    if (!itemId || !hasDeviceOfflineBridge()) {
        return false;
    }
    return getDownloadedIdSet().has(normalizeId(itemId));
}

export function getContainerDownloadStatus(childIds) {
    const ids = (childIds || []).map(normalizeId).filter(Boolean);
    const total = ids.length;
    if (total === 0 || !hasDeviceOfflineBridge()) {
        return { downloaded: 0, total, allDownloaded: false, partiallyDownloaded: false };
    }
    const set = getDownloadedIdSet();
    let downloaded = 0;
    for (const id of ids) {
        if (set.has(id)) downloaded += 1;
    }
    return {
        downloaded,
        total,
        allDownloaded: downloaded === total,
        partiallyDownloaded: downloaded > 0 && downloaded < total
    };
}

export function openOfflineItemOnDevice(itemId) {
    if (!itemId || !window.NativeShell || typeof window.NativeShell.openOfflineItem !== 'function') {
        return false;
    }
    return Boolean(window.NativeShell.openOfflineItem(itemId));
}

export function deleteOfflineItemOnDevice(itemId) {
    if (!itemId || !window.NativeShell || typeof window.NativeShell.deleteOfflineItem !== 'function') {
        return false;
    }
    return Boolean(window.NativeShell.deleteOfflineItem(itemId));
}

export function subscribeDeviceDownloadsChanged(listener) {
    if (typeof window === 'undefined' || typeof listener !== 'function') {
        return () => {};
    }
    window.addEventListener(DOWNLOADS_CHANGED_EVENT, listener);
    return () => window.removeEventListener(DOWNLOADS_CHANGED_EVENT, listener);
}
