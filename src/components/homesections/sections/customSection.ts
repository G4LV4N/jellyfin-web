import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import type { ApiClient } from 'jellyfin-apiclient';

import cardBuilder from 'components/cardbuilder/cardBuilder';
import { type CardShape, getBackdropShape, getPortraitShape, getSquareShape } from 'components/cardbuilder/utils/shape';
import { HomeSectionType } from 'constants/homeSectionType';
import ServerConnections from 'lib/jellyfin-apiclient/ServerConnections';
import type { UserSettings } from 'scripts/settings/userSettings';
import { type DirectSectionQueryParams, queryHomeSection } from 'utils/homeLayoutApi';

import type { SectionContainerElement, SectionOptions } from './section';

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

interface ResolvedCustomSectionConfig {
    title: string;
    shape: CardShape;
    preferThumb: boolean;
    showYear: boolean;
    showParentTitle: boolean;
    showChildCountIndicator?: boolean;
    monitor?: string;
    query: DirectSectionQueryParams;
}

const MEDIA_LABELS: Record<string, string> = {
    movies: 'Movies',
    shows: 'Shows',
    episodes: 'Episodes',
    books: 'Books & Comics',
    music: 'Music'
};

export function isCustomHomeSection(section: string): boolean {
    switch (section) {
        case HomeSectionType.RecentlyReleasedMovies:
        case HomeSectionType.RecentlyReleasedTv:
        case HomeSectionType.RecentlyReleasedShows:
        case HomeSectionType.Favorites:
        case HomeSectionType.FavoritesMovies:
        case HomeSectionType.FavoritesShows:
        case HomeSectionType.FavoritesBooks:
        case HomeSectionType.FavoritesMusic:
        case HomeSectionType.Collections:
        case HomeSectionType.Playlists:
        case HomeSectionType.Genre:
            return true;
        default:
            return false;
    }
}

function resolveSectionConfig(
    section: string,
    index: number,
    userSettings: UserSettings,
    options: SectionOptions
): ResolvedCustomSectionConfig | null {
    const limit = options.enableOverflow ? 16 : 8;

    switch (section) {
        case HomeSectionType.RecentlyReleasedMovies:
            return {
                title: 'Recently Released Movies',
                shape: getPortraitShape(options.enableOverflow),
                preferThumb: false,
                showYear: true,
                showParentTitle: false,
                query: { kind: 'RecentlyReleasedMovies', limit }
            };
        case HomeSectionType.RecentlyReleasedTv:
            return {
                title: 'Recently Released TV',
                shape: getBackdropShape(options.enableOverflow),
                preferThumb: true,
                showYear: true,
                showParentTitle: true,
                query: { kind: 'RecentlyReleasedTv', tvMode: 'episodes', limit }
            };
        case HomeSectionType.RecentlyReleasedShows:
            return {
                title: 'Recently Released Shows',
                shape: getPortraitShape(options.enableOverflow),
                preferThumb: false,
                showYear: true,
                showParentTitle: false,
                query: { kind: 'RecentlyReleasedTv', tvMode: 'shows', limit }
            };
        case HomeSectionType.Favorites:
            return {
                title: 'Favorites',
                shape: getPortraitShape(options.enableOverflow),
                preferThumb: false,
                showYear: true,
                showParentTitle: false,
                monitor: 'markfavorite,markplayed',
                query: { kind: 'Favorites', mediaFilter: 'all', limit }
            };
        case HomeSectionType.FavoritesMovies:
            return {
                title: 'Favorite Movies',
                shape: getPortraitShape(options.enableOverflow),
                preferThumb: false,
                showYear: true,
                showParentTitle: false,
                monitor: 'markfavorite,markplayed',
                query: { kind: 'Favorites', mediaFilter: 'movies', limit }
            };
        case HomeSectionType.FavoritesShows:
            return {
                title: 'Favorite Shows',
                shape: getPortraitShape(options.enableOverflow),
                preferThumb: false,
                showYear: true,
                showParentTitle: false,
                monitor: 'markfavorite,markplayed',
                query: { kind: 'Favorites', mediaFilter: 'shows', limit }
            };
        case HomeSectionType.FavoritesBooks:
            return {
                title: 'Favorite Books & Comics',
                shape: getPortraitShape(options.enableOverflow),
                preferThumb: false,
                showYear: false,
                showParentTitle: false,
                monitor: 'markfavorite,markplayed',
                query: { kind: 'Favorites', mediaFilter: 'books', limit }
            };
        case HomeSectionType.FavoritesMusic:
            return {
                title: 'Favorite Music',
                shape: getSquareShape(options.enableOverflow),
                preferThumb: false,
                showYear: true,
                showParentTitle: true,
                monitor: 'markfavorite,markplayed',
                query: { kind: 'Favorites', mediaFilter: 'music', limit }
            };
        case HomeSectionType.Collections:
            return {
                title: 'Collections',
                shape: getPortraitShape(options.enableOverflow),
                preferThumb: false,
                showYear: false,
                showParentTitle: false,
                showChildCountIndicator: true,
                query: { kind: 'Collections', limit }
            };
        case HomeSectionType.Playlists:
            return {
                title: 'Playlists',
                shape: getSquareShape(options.enableOverflow),
                preferThumb: false,
                showYear: false,
                showParentTitle: false,
                showChildCountIndicator: true,
                query: { kind: 'Playlists', limit }
            };
        case HomeSectionType.Genre: {
            const genre = (userSettings.get(`homesection${index}-genre`) || '').trim();
            const mediaFilter = (userSettings.get(`homesection${index}-media`) || 'all').trim();
            const sortBy = (userSettings.get(`homesection${index}-sort`) || 'premiereDate').trim();
            const customTitle = (userSettings.get(`homesection${index}-title`) || '').trim();
            const mediaLabel = MEDIA_LABELS[mediaFilter] || '';
            let defaultTitle = 'Genre';
            if (genre) {
                defaultTitle = mediaLabel ? `${genre} ${mediaLabel}` : genre;
            }

            return {
                title: customTitle || defaultTitle,
                shape: mediaFilter === 'music' ? getSquareShape(options.enableOverflow) : getPortraitShape(options.enableOverflow),
                preferThumb: false,
                showYear: true,
                showParentTitle: mediaFilter === 'episodes' || mediaFilter === 'music',
                query: {
                    kind: 'Genre',
                    genre,
                    mediaFilter,
                    sortBy,
                    limit
                }
            };
        }
        default:
            return null;
    }
}

export function loadCustomSection(
    elem: HTMLElement,
    apiClient: ApiClient,
    userSettings: UserSettings,
    section: string,
    index: number,
    options: SectionOptions
): void {
    const config = resolveSectionConfig(section, index, userSettings, options);
    if (!config || (config.query.kind === 'Genre' && !config.query.genre)) {
        elem.innerHTML = '';
        elem.classList.add('hide');
        return;
    }

    const monitor = config.monitor || 'markplayed';
    let html = `<h2 class="sectionTitle sectionTitle-cards padded-left">${escapeHtml(config.title)}</h2>`;
    if (options.enableOverflow) {
        html += '<div is="emby-scroller" class="padded-top-focusscale padded-bottom-focusscale" data-centerfocus="true">';
        html += `<div is="emby-itemscontainer" class="itemsContainer scrollSlider focuscontainer-x" data-monitor="${monitor}">`;
        html += '</div></div>';
    } else {
        html += `<div is="emby-itemscontainer" class="itemsContainer padded-left padded-right vertical-wrap focuscontainer-x" data-monitor="${monitor}"></div>`;
    }

    elem.classList.add('hide');
    elem.innerHTML = html;

    const itemsContainer: SectionContainerElement | null = elem.querySelector('.itemsContainer');
    if (!itemsContainer) return;

    itemsContainer.fetchData = () => {
        const api = ServerConnections.getApi(apiClient.serverId());
        if (!api) {
            return Promise.resolve({ Items: [] });
        }
        return queryHomeSection(api, config.query).catch(err => {
            console.error('[customSection] Failed to load home section:', section, err);
            return { Items: [] };
        });
    };
    itemsContainer.getItemsHtml = (items: BaseItemDto[]) => cardBuilder.getCardsHtml({
        items,
        shape: config.shape,
        preferThumb: config.preferThumb,
        overlayText: false,
        showTitle: true,
        showParentTitle: config.showParentTitle,
        showYear: config.showYear,
        showChildCountIndicator: config.showChildCountIndicator ?? false,
        lazy: true,
        showDetailsMenu: true,
        overlayPlayButton: config.query.kind !== 'Collections',
        context: 'home',
        centerText: true,
        allowBottomPadding: false,
        lines: 2
    });
    itemsContainer.parentContainer = elem;
}
