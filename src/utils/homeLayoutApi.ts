import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import type { AxiosRequestConfig } from 'axios';

export type HomeCarouselKind =
    | 'MyMedia'
    | 'ContinueWatching'
    | 'NextUp'
    | 'LatestAdded'
    | 'RecentlyReleasedMovies'
    | 'RecentlyReleasedTv'
    | 'Genre'
    | 'Favorites'
    | 'Collections'
    | 'Playlists'
    | 'ContinueReading'
    | 'ContinueListening';

export interface HomeMyMediaItemDto {
    Id: string;
    Name: string;
    CollectionType?: string | null;
    Visible: boolean;
    Order: number;
}

export interface HomeSectionConfigDto {
    Id: string;
    Kind: HomeCarouselKind;
    Title: string;
    Visible: boolean;
    Order: number;
    Limit: number;
    LibraryId?: string | null;
    Genre?: string | null;
    MediaFilter?: string | null;
    SortBy?: string | null;
    TvMode?: string | null;
}

export interface HomeLayoutDto {
    Version: number;
    HasCustomLayout: boolean;
    MyMedia: HomeMyMediaItemDto[];
    Sections: HomeSectionConfigDto[];
}

export interface HomeSectionItemsResponse {
    Items?: BaseItemDto[];
    TotalRecordCount?: number;
}

export const CAROUSEL_KIND_LABELS: Record<HomeCarouselKind, string> = {
    MyMedia: 'My Media',
    ContinueWatching: 'Continue Watching',
    NextUp: 'Next Up',
    LatestAdded: 'Latest Added',
    RecentlyReleasedMovies: 'Recently Released Movies',
    RecentlyReleasedTv: 'Recently Released TV',
    Genre: 'Custom Genre',
    Favorites: 'Favorites',
    Collections: 'Collections',
    Playlists: 'Playlists',
    ContinueReading: 'Continue Reading',
    ContinueListening: 'Continue Listening'
};

export const ADDABLE_CAROUSEL_KINDS: HomeCarouselKind[] = [
    'RecentlyReleasedMovies',
    'RecentlyReleasedTv',
    'Genre',
    'Favorites',
    'Collections',
    'Playlists',
    'ContinueReading',
    'LatestAdded',
    'ContinueWatching',
    'NextUp',
    'MyMedia'
];

function buildRequestConfig(api: Api, params?: object): AxiosRequestConfig {
    const headers: Record<string, string> = {
        Authorization: api.authorizationHeader
    };
    if (api.acceptLanguageHeader) {
        headers['Accept-Language'] = api.acceptLanguageHeader;
    }

    return {
        baseURL: api.basePath,
        params,
        headers
    };
}

export async function fetchHomeLayout(api: Api): Promise<HomeLayoutDto> {
    const response = await api.axiosInstance.get<HomeLayoutDto>('/HomeLayout', buildRequestConfig(api));
    return response.data;
}

export async function saveHomeLayout(api: Api, layout: HomeLayoutDto): Promise<HomeLayoutDto> {
    const response = await api.axiosInstance.put<HomeLayoutDto>('/HomeLayout', layout, buildRequestConfig(api));
    return response.data;
}

export async function resetHomeLayout(api: Api): Promise<HomeLayoutDto> {
    const response = await api.axiosInstance.post<HomeLayoutDto>('/HomeLayout/Reset', undefined, buildRequestConfig(api));
    return response.data;
}

export async function fetchAvailableGenres(api: Api): Promise<string[]> {
    const response = await api.axiosInstance.get<string[]>('/HomeLayout/Genres', buildRequestConfig(api));
    return response.data;
}

export async function fetchHomeSectionItems(
    api: Api,
    sectionId: string,
    limit?: number
): Promise<BaseItemDto[]> {
    const params = limit ? { limit } : undefined;
    const response = await api.axiosInstance.get<HomeSectionItemsResponse>(
        `/HomeLayout/Sections/${encodeURIComponent(sectionId)}/Items`,
        buildRequestConfig(api, params)
    );
    return response.data.Items ?? [];
}

export interface DirectSectionQueryParams {
    kind: HomeCarouselKind;
    limit?: number;
    genre?: string;
    mediaFilter?: string;
    sortBy?: string;
    tvMode?: string;
    libraryId?: string;
}

export async function queryHomeSection(
    api: Api,
    params: DirectSectionQueryParams
): Promise<HomeSectionItemsResponse> {
    const response = await api.axiosInstance.get<HomeSectionItemsResponse>(
        '/HomeLayout/Query',
        buildRequestConfig(api, params)
    );
    return response.data;
}
