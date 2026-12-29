import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api';

import confirm from '../components/confirm/confirm';
import toast from '../components/toast/toast';
import { getDownloadedIdSet, hasDeviceOfflineBridge } from './deviceDownloads';
import shell from './shell';

const DOWNLOAD_FIELDS = 'CanDownload,Path,SeriesName,ParentId,Overview,Genres';
const DESKTOP_WARN_THRESHOLD = 5;
const DESKTOP_DOWNLOAD_DELAY_MS = 350;

export const DOWNLOAD_CONTAINER_TYPES = [
    BaseItemKind.BoxSet,
    BaseItemKind.Playlist,
    BaseItemKind.MusicAlbum,
    BaseItemKind.Season,
    BaseItemKind.Series,
    BaseItemKind.Folder
];

function isContainer(item) {
    return DOWNLOAD_CONTAINER_TYPES.includes(item?.Type);
}

function buildDownloadEntry(api, serverId, item) {
    const url = getLibraryApi(api).getDownloadUrl({ itemId: item.Id });
    const rawPath = item.Path || item.Name || item.Id;
    return {
        url,
        item,
        itemId: item.Id,
        serverId,
        title: item.Name,
        filename: rawPath.replace(/^.*[\\/]/, '')
    };
}

async function fetchContainerChildren(apiClient, userId, container) {
    switch (container.Type) {
        case BaseItemKind.Season: {
            const res = await apiClient.getEpisodes(container.SeriesId, {
                seasonId: container.Id,
                userId,
                Fields: DOWNLOAD_FIELDS
            });
            return res?.Items || [];
        }
        case BaseItemKind.Series: {
            const seasonsRes = await apiClient.getSeasons(container.Id, {
                userId,
                Fields: 'ItemCounts'
            });
            const seasons = seasonsRes?.Items || [];
            if (seasons.length > 0) {
                const seasonData = await Promise.all(
                    seasons.map(seasonItem => apiClient.getEpisodes(seasonItem.SeriesId || container.Id, {
                        seasonId: seasonItem.Id,
                        userId,
                        Fields: DOWNLOAD_FIELDS
                    }))
                );
                return seasonData.flatMap(s => s?.Items || []);
            }
            // Fallback for comic/manga/non-TV series that store items directly under the Series parent.
            const directRes = await apiClient.getItems(userId, {
                ParentId: container.Id,
                Recursive: true,
                Fields: DOWNLOAD_FIELDS
            });
            return directRes?.Items || [];
        }
        case BaseItemKind.BoxSet:
        case BaseItemKind.Playlist:
        case BaseItemKind.MusicAlbum:
        case BaseItemKind.Folder:
        default: {
            const res = await apiClient.getItems(userId, {
                ParentId: container.Id,
                Recursive: true,
                Fields: DOWNLOAD_FIELDS
            });
            return res?.Items || [];
        }
    }
}

export async function expandItemsForDownload(apiClient, api, user, items) {
    const serverId = apiClient.serverId();
    const userId = user?.Id || apiClient.getCurrentUserId();
    const canDownloadPolicy = Boolean(user?.Policy?.EnableContentDownloading);

    if (!canDownloadPolicy || !Array.isArray(items) || items.length === 0) {
        return { downloads: [], skippedCount: Array.isArray(items) ? items.length : 0 };
    }

    const seenIds = new Set();
    const downloads = [];
    let skippedCount = 0;

    const addLeaf = (item) => {
        if (!item?.Id || seenIds.has(item.Id)) {
            return;
        }
        if (item.IsFolder && isContainer(item)) {
            return;
        }
        if (!item.CanDownload) {
            skippedCount += 1;
            return;
        }
        seenIds.add(item.Id);
        downloads.push(buildDownloadEntry(api, serverId, item));
    };

    for (const item of items) {
        if (!item?.Id) {
            continue;
        }

        if (isContainer(item)) {
            const children = await fetchContainerChildren(apiClient, userId, item);
            if (children.length === 0) {
                skippedCount += 1;
                continue;
            }
            for (const child of children) {
                if (child.IsFolder && isContainer(child)) {
                    const nested = await fetchContainerChildren(apiClient, userId, child);
                    nested.forEach(addLeaf);
                } else {
                    addLeaf(child);
                }
            }
        } else {
            addLeaf(item);
        }
    }

    return { downloads, skippedCount };
}

function triggerSequentialBrowserDownloads(downloads) {
    downloads.forEach((entry, index) => {
        setTimeout(() => {
            const link = document.createElement('a');
            link.href = entry.url;
            link.setAttribute('download', entry.filename || '');
            link.rel = 'noopener';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }, index * DESKTOP_DOWNLOAD_DELAY_MS);
    });
}

export async function queueQuickDownloads(apiClient, api, user, items) {
    const { downloads, skippedCount } = await expandItemsForDownload(apiClient, api, user, items);

    const hasBridge = hasDeviceOfflineBridge();
    const localIds = hasBridge ? getDownloadedIdSet() : new Set();
    let alreadyOnDevice = 0;
    const filteredDownloads = hasBridge
        ? downloads.filter(entry => {
            const norm = String(entry.itemId || '').replace(/-/g, '').toLowerCase();
            if (norm && localIds.has(norm)) {
                alreadyOnDevice += 1;
                return false;
            }
            return true;
        })
        : downloads;

    if (filteredDownloads.length === 0) {
        toast(alreadyOnDevice > 0
            ? `${alreadyOnDevice} item(s) already on this device.`
            : 'No downloadable items found.');
        return { queuedCount: 0, skippedCount, alreadyOnDevice };
    }

    // Native app bridge (MyJellyfin Android routes straight into DownloadManager/DownloadQueue).
    if (shell.downloadFiles(filteredDownloads)) {
        const parts = [`Queued ${filteredDownloads.length} item(s) for download`];
        if (alreadyOnDevice > 0) parts.push(`${alreadyOnDevice} already on this device`);
        if (skippedCount > 0) parts.push(`${skippedCount} skipped`);
        toast(`${parts.join(' • ')}.`);
        return { queuedCount: filteredDownloads.length, skippedCount, alreadyOnDevice };
    }

    // Desktop browser fallback: warn gently if many files are selected so pop-up blockers do not break it.
    if (filteredDownloads.length > DESKTOP_WARN_THRESHOLD) {
        try {
            await confirm({
                title: 'Download Multiple Files',
                text: `This will start ${filteredDownloads.length} sequential file downloads in your browser. If your browser blocks multiple downloads, allow them for this site and try again.`,
                confirmText: 'Download All'
            });
        } catch {
            return { queuedCount: 0, skippedCount, alreadyOnDevice: 0 };
        }
    }

    triggerSequentialBrowserDownloads(filteredDownloads);
    const msg = skippedCount > 0
        ? `Started ${filteredDownloads.length} download(s) (${skippedCount} skipped).`
        : `Started ${filteredDownloads.length} download(s).`;
    toast(msg);
    return { queuedCount: filteredDownloads.length, skippedCount, alreadyOnDevice: 0 };
}

export async function queueQuickDownloadsByIds(apiClient, api, user, itemIds) {
    const userId = user?.Id || apiClient.getCurrentUserId();
    const uniqueIds = [...new Set((itemIds || []).filter(Boolean))];
    if (uniqueIds.length === 0) {
        return { queuedCount: 0, skippedCount: 0 };
    }

    const res = await apiClient.getItems(userId, {
        Ids: uniqueIds.join(','),
        Fields: DOWNLOAD_FIELDS
    });
    return queueQuickDownloads(apiClient, api, user, res?.Items || []);
}
