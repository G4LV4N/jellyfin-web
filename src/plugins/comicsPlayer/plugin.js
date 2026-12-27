import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api';
import { Archive } from 'libarchive.js';

import { PluginType } from 'constants/pluginType';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import screenSaverManager from 'scripts/screensavermanager';
import {
    fetchBookExtendedMetadata,
    fetchBookPages,
    getBookPageImageUrl,
    isRightToLeftDirection
} from 'utils/bookApi';

import loading from '../../components/loading/loading';
import dialogHelper from '../../components/dialogHelper/dialogHelper';
import keyboardnavigation from '../../scripts/keyboardNavigation';
import { appRouter } from '../../components/router/appRouter';
import * as userSettings from '../../scripts/settings/userSettings';
import BookOsd from '../bookPlayer/BookOsd/BookOsd';
import Events from '../../utils/events.ts';
import { mountComponent } from '../../utils/reactUtils';

import 'material-design-icons-iconfont';
import './style.scss';

const FILE_EXTENSIONS = ['.cbr', '.cbt', '.cbz', '.cb7'];
const IMAGE_FORMATS = ['jpg', 'jpeg', 'jpe', 'jif', 'jfif', 'jfi', 'png', 'avif', 'gif', 'bmp', 'dib', 'tiff', 'tif', 'webp'];

export class ComicsPlayer {
    constructor() {
        this.name = 'Comics Player';
        this.type = PluginType.MediaPlayer;
        this.id = 'comicsplayer';
        this.priority = 1;
        this.pageUrls = [];
        this.currentPage = 0;
        this.pageCount = 0;
        this.isManga = false;
        this.preloadedUrls = new Set();

        this.previous = this.previous.bind(this);
        this.next = this.next.bind(this);
        this.seekPage = this.seekPage.bind(this);
        this.setReadingMode = this.setReadingMode.bind(this);
        this.setPagesPerView = this.setPagesPerView.bind(this);
        this.setCoverOffset = this.setCoverOffset.bind(this);
        this.setScaleMode = this.setScaleMode.bind(this);
        this.onDialogClosed = this.onDialogClosed.bind(this);
        this.onWindowKeyDown = this.onWindowKeyDown.bind(this);
        this.toggleFullscreen = this.toggleFullscreen.bind(this);
        this.onWebtoonScroll = this.onWebtoonScroll.bind(this);
        this.onPointerDown = this.onPointerDown.bind(this);
        this.onPointerUp = this.onPointerUp.bind(this);
        this.onViewportClick = this.onViewportClick.bind(this);
        this.onDragStart = this.onDragStart.bind(this);
    }

    play(options) {
        this.isStopping = false;
        this.currentPage = 0;
        this.pageCount = 0;
        this.pageUrls = [];
        this.isManga = false;
        this.preloadedUrls.clear();

        const itemId = options.items[0].Id;
        const stored = userSettings.getComicsPlayerSettings(itemId) || {};
        this.comicsPlayerSettings = {
            langDir: stored.langDir || 'ltr',
            readingMode: stored.readingMode || (stored.langDir === 'rtl' ? 'rtl' : 'ltr'),
            pagesPerView: stored.pagesPerView === 2 ? 2 : 1,
            coverOffset: typeof stored.coverOffset === 'boolean' ? stored.coverOffset : true,
            scaleMode: stored.scaleMode || 'fit-screen',
            hasExplicitMode: Boolean(stored.readingMode || stored.hasExplicitMode)
        };

        screenSaverManager.block();
        const elem = this.createMediaElement(options);
        return this.setCurrentSrc(elem, options);
    }

    stop() {
        if (this.isStopping) return;
        this.isStopping = true;

        try {
            this.unbindEvents();
            this.bookOsdController?.unmount();
            this.bookOsdController = null;
            screenSaverManager.unblock();

            if (this.item) {
                Events.trigger(this, 'stopped', [{ src: this.item }]);
                userSettings.setComicsPlayerSettings(this.comicsPlayerSettings, this.item.Id);
            }

            this.archiveSource?.release();
            this.archiveSource = null;

            const elem = this.mediaElement;
            this.mediaElement = null;
            if (elem) {
                elem.removeEventListener('close', this.onDialogClosed);
                dialogHelper.close(elem);
            }

            loading.hide();
        } finally {
            this.isStopping = false;
        }
    }

    destroy() {
        // Nothing to do here
    }

    currentTime() {
        return this.currentPage;
    }

    duration() {
        return this.pageCount;
    }

    currentItem() {
        return this.item;
    }

    volume() {
        return 100;
    }

    isMuted() {
        return false;
    }

    paused() {
        return false;
    }

    seekable() {
        return true;
    }

    onDialogClosed() {
        this.stop();
    }

    toggleFullscreen() {
        // Re-render current viewport scaling cleanly after fullscreen transition
        setTimeout(() => this.renderViewer(), 150);
    }

    bindEvents() {
        window.addEventListener('keydown', this.onWindowKeyDown);
        window.addEventListener('popstate', this.onDialogClosed);
        const container = this.mediaElement?.querySelector('.comicsReaderViewport');
        if (container) {
            container.addEventListener('scroll', this.onWebtoonScroll, { passive: true });
            container.addEventListener('pointerdown', this.onPointerDown, { passive: true });
            container.addEventListener('pointerup', this.onPointerUp, { passive: true });
            container.addEventListener('click', this.onViewportClick);
            container.addEventListener('dragstart', this.onDragStart);
        }
    }

    unbindEvents() {
        window.removeEventListener('keydown', this.onWindowKeyDown);
        window.removeEventListener('popstate', this.onDialogClosed);
        const container = this.mediaElement?.querySelector('.comicsReaderViewport');
        if (container) {
            container.removeEventListener('scroll', this.onWebtoonScroll);
            container.removeEventListener('pointerdown', this.onPointerDown);
            container.removeEventListener('pointerup', this.onPointerUp);
            container.removeEventListener('click', this.onViewportClick);
            container.removeEventListener('dragstart', this.onDragStart);
        }
    }

    onDragStart(event) {
        event.preventDefault();
    }

    onPointerDown(event) {
        if (event.button && event.button !== 0) return;
        this.pointerStartX = event.clientX;
        this.pointerStartY = event.clientY;
        this.dragTurnedPage = false;
    }

    onPointerUp(event) {
        if (this.comicsPlayerSettings.readingMode === 'webtoon') return;
        if (typeof this.pointerStartX !== 'number') return;

        const dx = event.clientX - this.pointerStartX;
        const dy = event.clientY - this.pointerStartY;
        this.pointerStartX = null;
        this.pointerStartY = null;

        if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;

        this.dragTurnedPage = true;
        const isRtl = this.comicsPlayerSettings.readingMode === 'rtl';
        if (dx < 0) {
            isRtl ? this.previous() : this.next();
        } else {
            isRtl ? this.next() : this.previous();
        }
    }

    onViewportClick(event) {
        if (this.dragTurnedPage) {
            this.dragTurnedPage = false;
            event.stopPropagation();
            return;
        }

        if (this.comicsPlayerSettings.readingMode === 'webtoon') return;

        const viewportH = window.innerHeight || document.documentElement.clientHeight || 0;
        const viewportW = window.innerWidth || document.documentElement.clientWidth || 0;
        if (viewportH <= 0 || viewportW <= 0) return;

        // Top 20% and bottom 20% are reserved for showing/interacting with the BookOsd toolbars
        const inEdgeZone = event.clientY <= viewportH * 0.2 || event.clientY >= viewportH * 0.8;
        if (inEdgeZone) return;

        const ratioX = event.clientX / viewportW;
        const isRtl = this.comicsPlayerSettings.readingMode === 'rtl';

        if (ratioX <= 0.3) {
            event.stopPropagation();
            isRtl ? this.next() : this.previous();
        } else if (ratioX >= 0.7) {
            event.stopPropagation();
            isRtl ? this.previous() : this.next();
        }
        // Middle 40% bubbles to BookOsd so clicking the main viewing area hides the toolbars
    }

    onWindowKeyDown(e) {
        if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
        const key = keyboardnavigation.getKeyName(e);
        const isRtl = this.comicsPlayerSettings.readingMode === 'rtl';

        switch (key) {
            case 'ArrowRight':
            case 'Right':
            case 'KeyL':
                e.preventDefault();
                isRtl ? this.previous() : this.next();
                break;
            case 'ArrowLeft':
            case 'Left':
            case 'KeyJ':
                e.preventDefault();
                isRtl ? this.next() : this.previous();
                break;
            case 'Home':
                e.preventDefault();
                this.seekPage(0);
                break;
            case 'End':
                e.preventDefault();
                this.seekPage(Math.max(0, this.pageCount - 1));
                break;
            case 'Escape':
                this.stop();
                break;
            default:
                break;
        }
    }

    setReadingMode(mode) {
        this.comicsPlayerSettings.readingMode = mode;
        this.comicsPlayerSettings.langDir = mode === 'rtl' ? 'rtl' : 'ltr';
        this.comicsPlayerSettings.hasExplicitMode = true;
        userSettings.setComicsPlayerSettings(this.comicsPlayerSettings, this.item.Id);
        this.renderViewer();
        this.mountBookOsd();
    }

    setPagesPerView(pages) {
        this.comicsPlayerSettings.pagesPerView = pages;
        userSettings.setComicsPlayerSettings(this.comicsPlayerSettings, this.item.Id);
        this.renderViewer();
        this.mountBookOsd();
    }

    setCoverOffset(enabled) {
        this.comicsPlayerSettings.coverOffset = enabled;
        userSettings.setComicsPlayerSettings(this.comicsPlayerSettings, this.item.Id);
        this.renderViewer();
        this.mountBookOsd();
    }

    setScaleMode(mode) {
        this.comicsPlayerSettings.scaleMode = mode;
        userSettings.setComicsPlayerSettings(this.comicsPlayerSettings, this.item.Id);
        this.renderViewer();
        this.mountBookOsd();
    }

    getVisibleIndices() {
        if (this.pageCount === 0) return [];
        const { readingMode, pagesPerView, coverOffset } = this.comicsPlayerSettings;
        if (readingMode === 'webtoon' || pagesPerView === 1) {
            return [this.currentPage];
        }

        // Offset cover page so page 0 renders alone and pages (1,2), (3,4)... pair naturally
        if (coverOffset && this.currentPage === 0) {
            return [0];
        }

        const start = coverOffset && this.currentPage % 2 === 0 ?
            Math.max(1, this.currentPage - 1) :
            this.currentPage;

        if (start + 1 < this.pageCount) {
            return readingMode === 'rtl' ? [start + 1, start] : [start, start + 1];
        }

        return [start];
    }

    stepSpread(delta) {
        if (this.pageCount === 0) return;
        const { pagesPerView, coverOffset } = this.comicsPlayerSettings;
        let nextPage = this.currentPage;

        if (pagesPerView === 1) {
            nextPage = this.currentPage + delta;
        } else if (delta > 0) {
            if (coverOffset && this.currentPage === 0) {
                nextPage = 1;
            } else {
                const start = coverOffset && this.currentPage % 2 === 0 ? this.currentPage - 1 : this.currentPage;
                nextPage = start + 2;
            }
        } else if (delta < 0) {
            if (coverOffset && this.currentPage <= 2) {
                nextPage = 0;
            } else {
                const start = coverOffset && this.currentPage % 2 === 0 ? this.currentPage - 1 : this.currentPage;
                nextPage = Math.max(0, start - 2);
            }
        }

        this.seekPage(nextPage);
    }

    next() {
        this.stepSpread(1);
    }

    previous() {
        this.stepSpread(-1);
    }

    seekPage(pageIndex) {
        if (this.pageCount <= 0) return;
        const clamped = Math.max(0, Math.min(this.pageCount - 1, Number(pageIndex)));
        this.currentPage = clamped;

        if (this.comicsPlayerSettings.readingMode === 'webtoon') {
            const target = this.mediaElement?.querySelector(`[data-page-index="${clamped}"]`);
            target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
            this.renderViewer();
        }

        this.preloadNeighbors(clamped);
        this.mountBookOsd();
        Events.trigger(this, 'pause');
    }

    preloadNeighbors(pageIndex) {
        for (let offset = -1; offset <= 3; offset++) {
            const idx = pageIndex + offset;
            if (idx < 0 || idx >= this.pageUrls.length) continue;
            const url = this.pageUrls[idx];
            if (!url || this.preloadedUrls.has(url)) continue;
            this.preloadedUrls.add(url);
            const img = new Image();
            img.src = url;
        }
    }

    onWebtoonScroll() {
        if (this.comicsPlayerSettings.readingMode !== 'webtoon') return;
        const viewport = this.mediaElement?.querySelector('.comicsReaderViewport');
        if (!viewport) return;

        const imgs = viewport.querySelectorAll('[data-page-index]');
        const centerY = viewport.getBoundingClientRect().top + viewport.clientHeight * 0.35;
        let closestIndex = this.currentPage;

        for (const el of imgs) {
            const rect = el.getBoundingClientRect();
            if (rect.top <= centerY && rect.bottom >= centerY) {
                closestIndex = Number(el.getAttribute('data-page-index'));
                break;
            }
        }

        if (closestIndex !== this.currentPage) {
            this.currentPage = closestIndex;
            this.preloadNeighbors(closestIndex);
            this.mountBookOsd();
            Events.trigger(this, 'pause');
        }
    }

    renderViewer() {
        const viewport = this.mediaElement?.querySelector('.comicsReaderViewport');
        if (!viewport) return;

        const { readingMode, scaleMode, pagesPerView } = this.comicsPlayerSettings;
        viewport.className = `comicsReaderViewport mode-${readingMode} scale-${scaleMode} pages-${pagesPerView}`;

        if (readingMode === 'webtoon') {
            viewport.innerHTML = this.pageUrls.map((url, idx) =>
                `<img src="${url}" data-page-index="${idx}" draggable="false" loading="${Math.abs(idx - this.currentPage) <= 3 ? 'eager' : 'lazy'}" class="comicsPageImg" alt="Page ${idx + 1}" />`
            ).join('');
            const target = viewport.querySelector(`[data-page-index="${this.currentPage}"]`);
            target?.scrollIntoView({ block: 'start' });
            return;
        }

        const visible = this.getVisibleIndices();
        const spreadHtml = visible.map((idx) =>
            `<img src="${this.pageUrls[idx]}" data-page-index="${idx}" draggable="false" class="comicsPageImg" alt="Page ${idx + 1}" />`
        ).join('');

        viewport.innerHTML = `<div class="comicsSpread">${spreadHtml}</div>`;
    }

    mountBookOsd() {
        if (!this.mediaElement || !this.item) return;
        const mountNode = this.mediaElement.querySelector('#bookOsdMount');
        if (!mountNode) return;

        const props = {
            item: this.item,
            onExit: this.onDialogClosed,
            onPrevious: this.comicsPlayerSettings.readingMode === 'rtl' ? this.next : this.previous,
            onNext: this.comicsPlayerSettings.readingMode === 'rtl' ? this.previous : this.next,
            onToggleFullscreen: this.toggleFullscreen,
            currentPage: this.currentPage,
            totalPages: this.pageCount,
            onSeekPage: this.seekPage,
            readingMode: this.comicsPlayerSettings.readingMode,
            onReadingModeChange: this.setReadingMode,
            pagesPerView: this.comicsPlayerSettings.pagesPerView,
            onPagesPerViewChange: this.setPagesPerView,
            coverOffset: this.comicsPlayerSettings.coverOffset,
            onCoverOffsetChange: this.setCoverOffset,
            scaleMode: this.comicsPlayerSettings.scaleMode,
            onScaleModeChange: this.setScaleMode,
            isManga: this.isManga
        };

        if (this.bookOsdController) {
            this.bookOsdController.update(props);
        } else {
            this.bookOsdController = mountComponent(BookOsd, props, mountNode);
        }
    }

    createMediaElement(options) {
        if (this.mediaElement && this.mediaElement.isConnected && this.mediaElement.classList.contains('opened')) {
            this.item = options.items[0];
            this.mountBookOsd();
            return this.mediaElement;
        }

        // Clean up any stale or closing dialog left behind after browser Back navigation
        const stale = document.getElementById('comicsPlayer');
        if (stale) {
            stale.removeEventListener('close', this.onDialogClosed);
            stale.remove();
        }
        this.bookOsdController?.unmount();
        this.bookOsdController = null;

        const elem = dialogHelper.createDialog({
            exitAnimationDuration: 250,
            size: 'fullscreen',
            autoFocus: false,
            scrollY: false,
            exitAnimation: 'fadeout',
            removeOnClose: true
        });

        elem.id = 'comicsPlayer';
        elem.innerHTML = '<div id="bookOsdMount"></div><div class="comicsReaderViewport"></div>';
        elem.addEventListener('close', this.onDialogClosed);

        dialogHelper.open(elem);

        this.mediaElement = elem;
        this.item = options.items[0];
        this.mountBookOsd();
        return elem;
    }

    async setCurrentSrc(elem, options) {
        const item = options.items[0];
        this.item = item;
        this.streamInfo = {
            started: true,
            ended: false,
            item: this.item,
            mediaSource: { Id: item.Id }
        };

        loading.show();
        const api = ServerConnections.getApi(item.ServerId);
        if (!api) {
            loading.hide();
            console.error('[ComicsPlayer] no Api instance available for server', item.ServerId);
            return;
        }

        this.currentPage = Math.max(0, Math.floor((options.startPositionTicks || 0) / 10000));

        // Prefer the backend page-by-page streaming API (no full archive download required)
        try {
            const [pagesResult, extMeta] = await Promise.all([
                fetchBookPages(api, item.Id),
                fetchBookExtendedMetadata(api, item.Id).catch(() => null)
            ]);

            if (pagesResult && pagesResult.pageCount > 0) {
                this.pageCount = pagesResult.pageCount;
                this.isManga = Boolean(extMeta?.isManga || pagesResult.isManga || isRightToLeftDirection(pagesResult.readingDirection));

                if (!this.comicsPlayerSettings.hasExplicitMode && this.isManga) {
                    this.comicsPlayerSettings.readingMode = 'rtl';
                    this.comicsPlayerSettings.langDir = 'rtl';
                }

                this.pageUrls = Array.from(
                    { length: pagesResult.pageCount },
                    (_, i) => getBookPageImageUrl(api, item.Id, i)
                );
                this.currentSrc = () => this.pageUrls[this.currentPage] || '';
                this.currentPage = Math.min(this.currentPage, Math.max(0, this.pageCount - 1));

                loading.hide();
                this.bindEvents();
                this.renderViewer();
                this.preloadNeighbors(this.currentPage);
                this.mountBookOsd();
                return;
            }
        } catch (err) {
            console.warn('[ComicsPlayer] Page API unavailable, falling back to archive download', err);
        }

        // Automatic fallback to client-side libarchive.js if backend /Pages returned 404/unsupported
        try {
            Archive.init({
                workerUrl: appRouter.baseUrl() + '/libraries/worker-bundle.js'
            });
            const downloadUrl = getLibraryApi(api).getDownloadUrl({ itemId: item.Id });
            this.archiveSource = new ArchiveSource(downloadUrl);
            await this.archiveSource.load();

            this.pageUrls = this.archiveSource.urls;
            this.pageCount = this.pageUrls.length;
            this.currentSrc = () => downloadUrl;
            this.currentPage = Math.min(this.currentPage, Math.max(0, this.pageCount - 1));

            loading.hide();
            this.bindEvents();
            this.renderViewer();
            this.mountBookOsd();
        } catch (fallbackErr) {
            loading.hide();
            console.error('[ComicsPlayer] Failed to load comic archive', fallbackErr);
        }
    }

    canPlayMediaType(mediaType) {
        return (mediaType || '').toLowerCase() === 'book';
    }

    canPlayItem(item) {
        const lower = (item.Path || '').toLowerCase();
        return Boolean(lower) && FILE_EXTENSIONS.some(ext => lower.endsWith(ext));
    }
}

class ArchiveSource {
    constructor(url) {
        this.url = url;
        this.files = [];
        this.urls = [];
    }

    async load() {
        const res = await fetch(this.url);
        if (!res.ok) return;

        const blob = await res.blob();
        this.archive = await Archive.open(blob);
        await this.archive.extractFiles();
        this.files = await this.archive.getFilesArray();

        this.files = this.files.filter((file) => {
            const name = file.file.name || '';
            const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
            return IMAGE_FORMATS.includes(ext) && !name.includes('__MACOSX') && !name.startsWith('.');
        });

        this.files.sort((a, b) => a.file.name.localeCompare(b.file.name, undefined, { numeric: true, sensitivity: 'base' }));
        this.urls = this.files.map((item) => URL.createObjectURL(item.file));
    }

    release() {
        for (const url of this.urls) {
            URL.revokeObjectURL(url);
        }
        this.urls = [];
        this.files = [];
    }
}

export default ComicsPlayer;
