import type { Api } from '@jellyfin/sdk';

export type BookReadingDirection = 'Standard' | 'RightToLeft' | number;

export interface BookExtendedMetadata {
    readingDirection?: BookReadingDirection;
    isManga?: boolean;
    numberText?: string | null;
    decimalNumber?: number | null;
    count?: number | null;
    volume?: number | null;
    imprint?: string | null;
    storyArc?: string | null;
    storyArcNumber?: string | null;
    ageRating?: string | null;
    web?: string | null;
    alternateSeries?: string | null;
    seriesStatus?: string | null;
    isbn?: string | null;
    pageCount?: number | null;
}

export interface BookArchivePageInfo {
    index: number;
    fileName: string;
    width: number;
    height: number;
    contentType: string;
    sizeBytes: number;
}

export interface BookArchivePagesResult {
    itemId: string;
    pageCount: number;
    readingDirection?: BookReadingDirection;
    isManga?: boolean;
    pages: BookArchivePageInfo[];
}

export interface BookSeriesItemInfo {
    id: string;
    name: string;
    volume?: number | null;
    numberText?: string | null;
    decimalNumber?: number | null;
    pageCount?: number | null;
    readingDirection?: BookReadingDirection;
    isManga?: boolean;
    played: boolean;
    playbackPositionTicks: number;
}

export interface BookSeriesSummary {
    seriesName: string;
    totalCount: number;
    readCount: number;
    inProgressCount: number;
    unreadCount: number;
    percentComplete: number;
    items: BookSeriesItemInfo[];
}

/**
 * Checks whether a ReadingDirection value from the backend indicates Right-to-Left (manga).
 * @param dir The reading direction value (string enum name or numeric enum index).
 * @returns True when Right-to-Left.
 */
export function isRightToLeftDirection(dir?: BookReadingDirection): boolean {
    return dir === 'RightToLeft' || dir === 1;
}

/**
 * Builds an authenticated page image URL for the backend page-by-page API.
 * @param api Jellyfin SDK Api instance.
 * @param itemId Book or comic item ID.
 * @param pageIndex Zero-based page index.
 * @param maxWidth Optional max width query parameter.
 * @returns Absolute authenticated URL string.
 */
export function getBookPageImageUrl(
    api: Api,
    itemId: string,
    pageIndex: number,
    maxWidth?: number
): string {
    const base = api.basePath.replace(/\/$/, '');
    const params = new URLSearchParams();
    if (api.accessToken) {
        params.set('ApiKey', api.accessToken);
    }
    if (maxWidth && maxWidth > 0) {
        params.set('maxWidth', String(Math.round(maxWidth)));
    }
    const qs = params.toString();
    const suffix = qs ? `?${qs}` : '';
    return `${base}/Books/${encodeURIComponent(itemId)}/Pages/${pageIndex}${suffix}`;
}

/**
 * Fetches page metadata (count, dimensions, reading direction) for a comic archive or PDF.
 * @param api Jellyfin SDK Api instance.
 * @param itemId Book or comic item ID.
 * @returns Page metadata payload.
 */
export async function fetchBookPages(api: Api, itemId: string): Promise<BookArchivePagesResult> {
    const response = await api.axiosInstance.get<BookArchivePagesResult>(
        `/Books/${encodeURIComponent(itemId)}/Pages`
    );
    return response.data;
}

/**
 * Fetches extended sidecar metadata (manga flag, decimal chapter, story arc, imprint, ISBN).
 * @param api Jellyfin SDK Api instance.
 * @param itemId Book or comic item ID.
 * @returns Extended metadata payload.
 */
export async function fetchBookExtendedMetadata(api: Api, itemId: string): Promise<BookExtendedMetadata> {
    const response = await api.axiosInstance.get<BookExtendedMetadata>(
        `/Books/${encodeURIComponent(itemId)}/ExtendedMetadata`
    );
    return response.data;
}

/**
 * Fetches all accessible books/comics grouped into naturally sorted series summaries.
 * @param api Jellyfin SDK Api instance.
 * @returns List of series summaries.
 */
export async function fetchBookSeries(api: Api): Promise<BookSeriesSummary[]> {
    const response = await api.axiosInstance.get<BookSeriesSummary[]>('/Books/Series');
    return response.data;
}

/**
 * Builds an authenticated primary cover image URL for an item.
 * @param api Jellyfin SDK Api instance.
 * @param itemId Item ID.
 * @param maxWidth Optional thumbnail width.
 * @returns Cover image URL string.
 */
export function getBookCoverUrl(api: Api, itemId: string, maxWidth = 360): string {
    const base = api.basePath.replace(/\/$/, '');
    const params = new URLSearchParams({ maxWidth: String(maxWidth) });
    if (api.accessToken) {
        params.set('ApiKey', api.accessToken);
    }
    return `${base}/Items/${encodeURIComponent(itemId)}/Images/Primary?${params.toString()}`;
}
