import React, { type FC, useCallback, useEffect, useRef, useState } from 'react';
import Screenfull from 'screenfull';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';

import globalize from 'lib/globalize';
import IconButton from '../../../elements/emby-button/IconButton';
import * as userSettings from '../../../scripts/settings/userSettings';
import BookOsdSettingsPopover, {
    type ComicReadingMode,
    type ComicScaleMode,
    type EpubReaderSettings
} from './BookOsdSettingsPopover';

import './BookOsd.scss';

export type { ComicReadingMode, ComicScaleMode, EpubReaderSettings } from './BookOsdSettingsPopover';

interface BookOsdProps {
    item: BaseItemDto;
    onExit: () => void;
    onPrevious: () => void;
    onNext: () => void;
    onOpenTableOfContents?: () => void;
    onRotateTheme?: () => void;
    onDecreaseFontSize?: () => void;
    onIncreaseFontSize?: () => void;
    onToggleDirection?: () => void;
    onToggleLayout?: () => void;
    onToggleFullscreen: () => void;
    currentPage?: number;
    totalPages?: number;
    onSeekPage?: (pageIndex: number) => void;
    readingMode?: ComicReadingMode;
    onReadingModeChange?: (mode: ComicReadingMode) => void;
    pagesPerView?: 1 | 2;
    onPagesPerViewChange?: (pages: 1 | 2) => void;
    coverOffset?: boolean;
    onCoverOffsetChange?: (enabled: boolean) => void;
    scaleMode?: ComicScaleMode;
    onScaleModeChange?: (mode: ComicScaleMode) => void;
    isManga?: boolean;
    epubSettings?: EpubReaderSettings;
    onEpubSettingsChange?: (next: EpubReaderSettings) => void;
}

interface LegacyComicsSettings {
    langDir?: string;
    pagesPerView?: number;
}

const BookOsd: FC<BookOsdProps> = ({
    item,
    onExit,
    onPrevious,
    onNext,
    onOpenTableOfContents,
    onRotateTheme,
    onDecreaseFontSize,
    onIncreaseFontSize,
    onToggleDirection,
    onToggleLayout,
    onToggleFullscreen,
    currentPage,
    totalPages,
    onSeekPage,
    readingMode: controlledReadingMode,
    onReadingModeChange,
    pagesPerView: controlledPagesPerView,
    onPagesPerViewChange,
    coverOffset: controlledCoverOffset,
    onCoverOffsetChange,
    scaleMode: controlledScaleMode,
    onScaleModeChange,
    isManga,
    epubSettings: controlledEpubSettings,
    onEpubSettingsChange
}) => {
    const saved = userSettings.getComicsPlayerSettings(item.Id!) as LegacyComicsSettings;
    const timeout = useRef<ReturnType<typeof setTimeout>>();

    const [direction, setDirection] = useState(saved.langDir === 'rtl');
    const [layout, setLayout] = useState(saved.pagesPerView === 2);
    const [fullscreen, setFullscreen] = useState(false);
    const [visible, setVisible] = useState(true);
    const [settingsOpen, setSettingsOpen] = useState(false);

    const [readingMode, setReadingMode] = useState<ComicReadingMode>(controlledReadingMode ?? (saved.langDir === 'rtl' ? 'rtl' : 'ltr'));
    const [pagesPerView, setPagesPerView] = useState<1 | 2>(controlledPagesPerView ?? (saved.pagesPerView === 2 ? 2 : 1));
    const [coverOffset, setCoverOffset] = useState<boolean>(controlledCoverOffset ?? true);
    const [scaleMode, setScaleMode] = useState<ComicScaleMode>(controlledScaleMode ?? 'fit-screen');
    const [epubSettings, setEpubSettings] = useState<EpubReaderSettings | undefined>(controlledEpubSettings);

    useEffect(() => {
        if (controlledReadingMode) setReadingMode(controlledReadingMode);
    }, [controlledReadingMode]);
    useEffect(() => {
        if (controlledPagesPerView) setPagesPerView(controlledPagesPerView);
    }, [controlledPagesPerView]);
    useEffect(() => {
        if (typeof controlledCoverOffset === 'boolean') setCoverOffset(controlledCoverOffset);
    }, [controlledCoverOffset]);
    useEffect(() => {
        if (controlledScaleMode) setScaleMode(controlledScaleMode);
    }, [controlledScaleMode]);
    useEffect(() => {
        if (controlledEpubSettings) setEpubSettings(controlledEpubSettings);
    }, [controlledEpubSettings]);

    const scheduleHide = useCallback(() => {
        clearTimeout(timeout.current);
        if (settingsOpen) return;
        timeout.current = setTimeout(() => setVisible(false), 2600);
    }, [settingsOpen]);

    const updateFullscreen = useCallback((state: boolean) => {
        if (Screenfull.isEnabled && Screenfull.isFullscreen !== state) {
            void Screenfull.toggle();
        } else if (window.NativeShell) {
            state ? window.NativeShell.enableFullscreen() : window.NativeShell.disableFullscreen();
        }
    }, []);

    const onClickDirection = useCallback(() => {
        onToggleDirection?.();
        setDirection(state => !state);
    }, [onToggleDirection]);

    const onClickLayout = useCallback(() => {
        onToggleLayout?.();
        setLayout(state => !state);
    }, [onToggleLayout]);

    const onClickFullscreen = useCallback(() => {
        updateFullscreen(!fullscreen);
        onToggleFullscreen?.();
        setFullscreen(state => !state);
    }, [onToggleFullscreen, updateFullscreen, fullscreen]);

    const handleToggleSettings = useCallback(() => {
        setSettingsOpen(prev => {
            const next = !prev;
            if (next) {
                clearTimeout(timeout.current);
                setVisible(true);
            }
            return next;
        });
    }, []);

    const handleReadingMode = useCallback((mode: ComicReadingMode) => {
        setReadingMode(mode);
        onReadingModeChange?.(mode);
    }, [onReadingModeChange]);

    const handlePagesPerView = useCallback((pages: 1 | 2) => {
        setPagesPerView(pages);
        onPagesPerViewChange?.(pages);
    }, [onPagesPerViewChange]);

    const handleCoverOffset = useCallback((enabled: boolean) => {
        setCoverOffset(enabled);
        onCoverOffsetChange?.(enabled);
    }, [onCoverOffsetChange]);

    const handleScaleMode = useCallback((mode: ComicScaleMode) => {
        setScaleMode(mode);
        onScaleModeChange?.(mode);
    }, [onScaleModeChange]);

    const updateEpub = useCallback((patch: Partial<EpubReaderSettings>) => {
        setEpubSettings(prev => {
            if (!prev) return prev;
            const next = { ...prev, ...patch };
            onEpubSettingsChange?.(next);
            return next;
        });
    }, [onEpubSettingsChange]);

    const handleScrubberChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        const value = Number(event.target.value);
        if (!Number.isNaN(value)) onSeekPage?.(value);
    }, [onSeekPage]);

    useEffect(() => {
        return () => {
            updateFullscreen(false);
        };
    }, [updateFullscreen]);

    useEffect(() => {
        const onPointerMove = (event: PointerEvent) => {
            if (event.pointerType !== 'mouse') return;
            const viewportH = window.innerHeight || document.documentElement.clientHeight || 0;
            const inEdgeZone = viewportH > 0 && (event.clientY <= viewportH * 0.2 || event.clientY >= viewportH * 0.8);
            if (inEdgeZone) {
                scheduleHide();
                setVisible(true);
            }
        };

        const onClick = (event: MouseEvent) => {
            const target = event.target as Element | null;
            if (target?.closest?.('.bookOsdRow') || target?.closest?.('.bookOsdSettingsPopover')) {
                scheduleHide();
                return;
            }

            // Ignore clicks on range sliders/inputs inside the reader chrome
            if (target?.closest?.('input, button, a')) {
                scheduleHide();
                return;
            }

            const viewportH = window.innerHeight || document.documentElement.clientHeight || 0;
            const inEdgeZone = viewportH > 0 && (event.clientY <= viewportH * 0.2 || event.clientY >= viewportH * 0.8);

            if (inEdgeZone) {
                setVisible(true);
                scheduleHide();
                return;
            }

            // Clicking the main viewing area hides the top and bottom button panels
            if (settingsOpen) {
                setSettingsOpen(false);
            }
            clearTimeout(timeout.current);
            setVisible(false);
        };

        const onShowEvent = () => {
            setVisible(true);
            scheduleHide();
        };

        const onHideEvent = () => {
            setSettingsOpen(false);
            clearTimeout(timeout.current);
            setVisible(false);
        };

        scheduleHide();
        document.addEventListener('pointermove', onPointerMove);
        document.addEventListener('click', onClick);
        document.addEventListener('bookosd:show', onShowEvent);
        document.addEventListener('bookosd:hide', onHideEvent);

        return () => {
            clearTimeout(timeout.current);
            document.removeEventListener('pointermove', onPointerMove);
            document.removeEventListener('click', onClick);
            document.removeEventListener('bookosd:show', onShowEvent);
            document.removeEventListener('bookosd:hide', onHideEvent);
        };
    }, [scheduleHide, settingsOpen]);

    const hasAdvancedComicSettings = Boolean(onReadingModeChange || onPagesPerViewChange || onScaleModeChange);
    const hasEpubSettings = Boolean(epubSettings && onEpubSettingsChange);
    const hasSettingsPopover = hasAdvancedComicSettings || hasEpubSettings;
    const showScrubber = typeof currentPage === 'number' && typeof totalPages === 'number' && totalPages > 0;
    const displayCurrent = showScrubber ? Math.min(totalPages, currentPage + 1) : 0;
    const hideStyle = visible ? undefined : { opacity: 0, pointerEvents: 'none' as const };

    return (
        <div className='bookOsd'>
            <div className='bookOsdRow' style={{ paddingTop: 'env(safe-area-inset-top)', ...hideStyle }}>
                <IconButton onClick={onExit} icon='arrow_back' title={globalize.translate('ButtonBack')} />
                <span className='bookOsdTitle'>{item.Name}</span>
                {isManga && <span className='bookOsdBadge'>Manga RTL</span>}
                <div className='bookOsdSpacer' />
                {showScrubber && <span className='bookOsdPageCounter'>{`${displayCurrent} / ${totalPages}`}</span>}
            </div>

            {hasSettingsPopover && settingsOpen && visible && (
                <BookOsdSettingsPopover
                    hasAdvancedComicSettings={hasAdvancedComicSettings}
                    readingMode={readingMode}
                    pagesPerView={pagesPerView}
                    coverOffset={coverOffset}
                    scaleMode={scaleMode}
                    onReadingMode={handleReadingMode}
                    onPagesPerView={handlePagesPerView}
                    onCoverOffset={handleCoverOffset}
                    onScaleMode={handleScaleMode}
                    epubSettings={epubSettings}
                    onEpubUpdate={hasEpubSettings ? updateEpub : undefined}
                />
            )}

            <div className='bookOsdBottomWrap' style={{ paddingBottom: 'env(safe-area-inset-bottom)', ...hideStyle }}>
                {showScrubber && onSeekPage && (
                    <div className='bookOsdRow bookOsdScrubberRow'>
                        <span className='bookOsdPageLabel'>{displayCurrent}</span>
                        <input
                            type='range'
                            min={0}
                            max={Math.max(0, totalPages - 1)}
                            value={Math.min(Math.max(0, currentPage), Math.max(0, totalPages - 1))}
                            onChange={handleScrubberChange}
                            className='bookOsdSlider bookOsdPageSlider'
                            aria-label='Page scrubber'
                        />
                        <span className='bookOsdPageLabel'>{totalPages}</span>
                    </div>
                )}

                <div className='bookOsdRow'>
                    <IconButton onClick={onPrevious} icon='navigate_before' title={globalize.translate('Previous')} />
                    <IconButton onClick={onNext} icon='navigate_next' title={globalize.translate('Next')} />
                    <div className='bookOsdSpacer' />

                    {onOpenTableOfContents && (
                        <IconButton onClick={onOpenTableOfContents} icon='toc' title={globalize.translate('TableOfContents')} />
                    )}
                    {onRotateTheme && (
                        <IconButton onClick={onRotateTheme} icon='remove_red_eye' title={globalize.translate('LabelTheme')} />
                    )}
                    {onDecreaseFontSize && (
                        <IconButton onClick={onDecreaseFontSize} icon='text_decrease' title={globalize.translate('Smaller')} />
                    )}
                    {onIncreaseFontSize && (
                        <IconButton onClick={onIncreaseFontSize} icon='text_increase' title={globalize.translate('Larger')} />
                    )}
                    {!hasAdvancedComicSettings && onToggleDirection && (
                        <IconButton
                            onClick={onClickDirection}
                            icon={direction ? 'arrow_circle_left' : 'arrow_circle_right'}
                            title={globalize.translate(direction ? 'ViewRightToLeft' : 'ViewLeftToRight')}
                        />
                    )}
                    {!hasAdvancedComicSettings && onToggleLayout && (
                        <IconButton
                            onClick={onClickLayout}
                            icon={layout ? 'import_contacts' : 'devices_fold'}
                            title={globalize.translate(layout ? 'ViewDoublePage' : 'ViewSinglePage')}
                        />
                    )}
                    {hasSettingsPopover && (
                        <IconButton onClick={handleToggleSettings} icon='tune' title='Reader Settings' />
                    )}
                    {(Screenfull.isEnabled || window.NativeShell) && (
                        <IconButton
                            onClick={onClickFullscreen}
                            icon={fullscreen ? 'fullscreen_exit' : 'fullscreen'}
                            title={globalize.translate(fullscreen ? 'ExitFullscreen' : 'Fullscreen')}
                        />
                    )}
                </div>
            </div>
        </div>
    );
};

export default BookOsd;
