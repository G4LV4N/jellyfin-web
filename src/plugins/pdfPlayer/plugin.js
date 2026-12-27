import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api';

import { PluginType } from 'constants/pluginType';

import loading from '../../components/loading/loading';
import keyboardnavigation from '../../scripts/keyboardNavigation';
import dialogHelper from '../../components/dialogHelper/dialogHelper';
import TouchHelper from '../../scripts/touchHelper';
import { appRouter } from '../../components/router/appRouter';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import screenSaverManager from 'scripts/screensavermanager';
import Events from '../../utils/events.ts';
import BookOsd from '../bookPlayer/BookOsd/BookOsd';
import { mountComponent } from '../../utils/reactUtils';

import 'material-design-icons-iconfont';
import './style.scss';

export class PdfPlayer {
    constructor() {
        this.name = 'PDF Player';
        this.type = PluginType.MediaPlayer;
        this.id = 'pdfplayer';
        this.priority = 1;

        this.previous = this.previous.bind(this);
        this.next = this.next.bind(this);

        this.onDialogClosed = this.onDialogClosed.bind(this);
        this.onWindowKeyDown = this.onWindowKeyDown.bind(this);
        this.toggleFullscreen = this.toggleFullscreen.bind(this);
    }

    play(options) {
        this.isStopping = false;
        this.progress = 0;
        this.loaded = false;
        this.cancellationToken = false;
        this.pages = {};

        screenSaverManager.block();
        loading.show();

        const elem = this.createMediaElement(options);
        return this.setCurrentSrc(elem, options);
    }

    stop() {
        if (this.isStopping) return;
        this.isStopping = true;

        try {
            this.unbindEvents();
            window.removeEventListener('popstate', this.onDialogClosed);
            this.bookOsdController?.unmount();
            this.bookOsdController = null;
            screenSaverManager.unblock();

            const stopInfo = {
                src: this.item
            };

            Events.trigger(this, 'stopped', [stopInfo]);

            const elem = this.mediaElement;
            this.mediaElement = null;
            if (elem) {
                elem.removeEventListener('close', this.onDialogClosed);
                dialogHelper.close(elem);
            }

            // hide loading animation
            loading.hide();

            // cancel page render
            this.cancellationToken = true;
        } finally {
            this.isStopping = false;
        }
    }

    destroy() {
        // Nothing to do here
    }

    currentItem() {
        return this.item;
    }

    currentTime() {
        return this.progress;
    }

    duration() {
        return this.book ? this.book.numPages : 0;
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

    onWindowKeyDown(e) {
        if (!this.loaded) return;

        // Skip modified keys
        if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;

        const key = keyboardnavigation.getKeyName(e);

        switch (key) {
            case 'KeyL':
            case 'ArrowRight':
            case 'Right':
                e.preventDefault();
                this.next();
                break;
            case 'KeyJ':
            case 'ArrowLeft':
            case 'Left':
                e.preventDefault();
                this.previous();
                break;
            case 'Escape':
                e.preventDefault();
                this.stop();
                break;
        }
    }

    addSwipeGestures(element) {
        this.touchHelper = new TouchHelper(element);
        Events.on(this.touchHelper, 'swiperight', () => this.previous());
        Events.on(this.touchHelper, 'swipeleft', () => this.next());
    }

    onDialogClosed() {
        this.stop();
    }

    bindEvents() {
        this.addSwipeGestures(document.querySelector('#container'));
        this.mediaElement?.addEventListener('close', this.onDialogClosed, { once: true });
        document.addEventListener('keydown', this.onWindowKeyDown);
    }

    unbindEvents() {
        this.touchHelper?.destroy();
        this.mediaElement?.removeEventListener('close', this.onDialogClosed);
        document.removeEventListener('keydown', this.onWindowKeyDown);
    }

    toggleFullscreen() {
        setTimeout(() => this.loadPage(this.progress + 1), 200);
    }

    createMediaElement(options) {
        if (this.mediaElement && this.mediaElement.isConnected && this.mediaElement.classList.contains('opened')) {
            this.item = options.items[0];
            this.mountBookOsd();
            return this.mediaElement;
        }

        const stale = document.getElementById('pdfPlayer');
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

        elem.id = 'pdfPlayer';
        elem.innerHTML = '<div id="bookOsdMount"></div><div id="container"><canvas id="canvas"></canvas></div>';
        elem.addEventListener('close', this.onDialogClosed);
        window.addEventListener('popstate', this.onDialogClosed);

        dialogHelper.open(elem);

        this.mediaElement = elem;
        this.item = options.items[0];
        this.mountBookOsd();

        return elem;
    }

    mountBookOsd() {
        if (!this.mediaElement || !this.item) return;
        const mountNode = this.mediaElement.querySelector('#bookOsdMount');
        if (!mountNode) return;

        const props = {
            item: this.item,
            onExit: this.onDialogClosed,
            onPrevious: this.previous,
            onNext: this.next,
            onToggleFullscreen: this.toggleFullscreen,
            currentPage: this.progress,
            totalPages: this.book ? this.duration() : 0,
            onSeekPage: (pageIdx) => {
                const clamped = Math.max(0, Math.min(this.duration() - 1, Number(pageIdx)));
                this.progress = clamped;
                this.loadPage(clamped + 1);
                this.mountBookOsd();
                Events.trigger(this, 'pause');
            }
        };

        if (this.bookOsdController) {
            this.bookOsdController.update(props);
        } else {
            this.bookOsdController = mountComponent(BookOsd, props, mountNode);
        }
    }

    setCurrentSrc(elem, options) {
        const item = options.items[0];

        this.item = item;
        this.streamInfo = {
            started: true,
            ended: false,
            item: this.item,
            mediaSource: {
                Id: item.Id
            }
        };

        return import('pdfjs-dist').then(({ GlobalWorkerOptions, getDocument }) => {
            const api = ServerConnections.getApi(item.ServerId);
            if (!api) {
                console.error('[PdfPlayer] no Api instance available for server', item.ServerId);
                return;
            }

            const downloadHref = getLibraryApi(api).getDownloadUrl({ itemId: item.Id });

            this.bindEvents();
            GlobalWorkerOptions.workerSrc = appRouter.baseUrl() + '/libraries/pdf.worker.js';

            const downloadTask = getDocument({
                url: downloadHref,
                // Disable for PDF.js XSS vulnerability
                // https://github.com/mozilla/pdf.js/security/advisories/GHSA-wgrm-67xf-hhpq
                isEvalSupported: false
            });
            return downloadTask.promise.then(book => {
                if (this.cancellationToken) return;
                this.currentSrc = () => downloadHref;
                this.book = book;
                this.loaded = true;

                const percentageTicks = options.startPositionTicks / 10000;
                if (percentageTicks !== 0) {
                    this.loadPage(percentageTicks + 1);
                    this.progress = percentageTicks;
                } else {
                    this.loadPage(1);
                }
                this.mountBookOsd();
            });
        });
    }

    next() {
        if (this.progress === this.duration() - 1) return;
        this.loadPage(this.progress + 2);
        this.progress = this.progress + 1;
        this.mountBookOsd();

        Events.trigger(this, 'pause');
    }

    previous() {
        if (this.progress === 0) return;
        this.loadPage(this.progress);
        this.progress = this.progress - 1;
        this.mountBookOsd();

        Events.trigger(this, 'pause');
    }

    loadPage(number) {
        const prefix = 'page';
        const pad = 2;
        const canvas = document.querySelector('#canvas');

        // generate list of cached pages by padding the requested page on both sides
        const pages = [prefix + number];
        for (let i = 1; i <= pad; i++) {
            if (number - i > 0) pages.push(prefix + (number - i));
            if (number + i <= this.duration()) pages.push(prefix + (number + i));
        }

        // load any missing pages in the cache
        for (const page of pages) {
            if (!this.pages[page] || this.cacheWidth !== window.innerWidth || this.cacheHeight !== window.innerHeight) {
                this.pages[page] = document.createElement('canvas');
                this.renderPage(this.pages[page], parseInt(page.slice(4), 10));

                this.pages[page].id = 'canvas';
            }
        }

        // show the requested page
        canvas?.parentNode.replaceChild(this.pages[prefix + number], canvas);

        // track size so we can render all pages again when the screen has changed
        this.cacheWidth = window.innerWidth;
        this.cacheHeight = window.innerHeight;

        // delete all pages outside the cache area
        for (const page in this.pages) {
            if (!pages.includes(page)) {
                delete this.pages[page];
            }
        }
    }

    renderPage(canvas, number) {
        const devicePixelRatio = window.devicePixelRatio || 1;
        this.book.getPage(number).then(page => {
            const original = page.getViewport({ scale: 1 });
            const scale = Math.min((window.innerHeight / original.height), (window.innerWidth / original.width));
            const viewport = page.getViewport({ scale: scale * devicePixelRatio });

            canvas.width = viewport.width;
            canvas.height = viewport.height;

            canvas.style.width = `${original.width * scale}px`;
            canvas.style.height = `${original.height * scale}px`;

            const context = canvas.getContext('2d');

            const renderContext = {
                canvasContext: context,
                viewport: viewport
            };

            const renderTask = page.render(renderContext);
            renderTask.promise.then(() => {
                loading.hide();
            });
        });
    }

    canPlayMediaType(mediaType) {
        return (mediaType || '').toLowerCase() === 'book';
    }

    canPlayItem(item) {
        return item.Path ? item.Path.toLowerCase().endsWith('pdf') : false;
    }
}

export default PdfPlayer;
