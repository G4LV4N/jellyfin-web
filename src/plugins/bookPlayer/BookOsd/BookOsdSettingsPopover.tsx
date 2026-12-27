import React, { type FC, useCallback } from 'react';

export type ComicReadingMode = 'ltr' | 'rtl' | 'webtoon';
export type ComicScaleMode = 'fit-screen' | 'fit-width' | 'fit-height' | 'original';
export type EpubFlowMode = 'paginated' | 'scrolled-doc';
export type EpubThemeName = 'light' | 'sepia' | 'dark';

export interface EpubReaderSettings {
    flow: EpubFlowMode;
    theme: EpubThemeName;
    fontSize: number;
    lineHeight: number;
    margin: number;
    columns: 1 | 2;
}

interface BookOsdSettingsPopoverProps {
    hasAdvancedComicSettings: boolean;
    readingMode: ComicReadingMode;
    pagesPerView: 1 | 2;
    coverOffset: boolean;
    scaleMode: ComicScaleMode;
    onReadingMode: (mode: ComicReadingMode) => void;
    onPagesPerView: (pages: 1 | 2) => void;
    onCoverOffset: (enabled: boolean) => void;
    onScaleMode: (mode: ComicScaleMode) => void;
    epubSettings?: EpubReaderSettings;
    onEpubUpdate?: (patch: Partial<EpubReaderSettings>) => void;
}

const READING_MODES: { value: ComicReadingMode; label: string }[] = [
    { value: 'ltr', label: 'LTR' },
    { value: 'rtl', label: 'RTL' },
    { value: 'webtoon', label: 'Webtoon' }
];

const SCALE_MODES: { value: ComicScaleMode; label: string }[] = [
    { value: 'fit-screen', label: 'Screen' },
    { value: 'fit-width', label: 'Width' },
    { value: 'fit-height', label: 'Height' },
    { value: 'original', label: 'Original' }
];

const EPUB_FLOWS: { value: EpubFlowMode; label: string }[] = [
    { value: 'paginated', label: 'Paginated' },
    { value: 'scrolled-doc', label: 'Scroll' }
];

const EPUB_THEMES: { value: EpubThemeName; label: string }[] = [
    { value: 'light', label: 'Light' },
    { value: 'sepia', label: 'Sepia' },
    { value: 'dark', label: 'Dark' }
];

const BookOsdSettingsPopover: FC<BookOsdSettingsPopoverProps> = ({
    hasAdvancedComicSettings,
    readingMode,
    pagesPerView,
    coverOffset,
    scaleMode,
    onReadingMode,
    onPagesPerView,
    onCoverOffset,
    onScaleMode,
    epubSettings,
    onEpubUpdate
}) => {
    const handleReadingModeClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const value = e.currentTarget.dataset.mode as ComicReadingMode | undefined;
        if (value) onReadingMode(value);
    }, [onReadingMode]);

    const handlePagesClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const value = Number(e.currentTarget.dataset.pages);
        if (value === 1 || value === 2) onPagesPerView(value);
    }, [onPagesPerView]);

    const handleCoverOffsetChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        onCoverOffset(e.target.checked);
    }, [onCoverOffset]);

    const handleScaleModeClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const value = e.currentTarget.dataset.scale as ComicScaleMode | undefined;
        if (value) onScaleMode(value);
    }, [onScaleMode]);

    const handleEpubFlowClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const value = e.currentTarget.dataset.flow as EpubFlowMode | undefined;
        if (value) onEpubUpdate?.({ flow: value });
    }, [onEpubUpdate]);

    const handleEpubThemeClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const value = e.currentTarget.dataset.theme as EpubThemeName | undefined;
        if (value) onEpubUpdate?.({ theme: value });
    }, [onEpubUpdate]);

    const handleFontSizeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        onEpubUpdate?.({ fontSize: Number(e.target.value) });
    }, [onEpubUpdate]);

    const handleLineHeightChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        onEpubUpdate?.({ lineHeight: Number(e.target.value) });
    }, [onEpubUpdate]);

    const handleMarginChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        onEpubUpdate?.({ margin: Number(e.target.value) });
    }, [onEpubUpdate]);

    const handleColumnsClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const value = Number(e.currentTarget.dataset.columns);
        if (value === 1 || value === 2) onEpubUpdate?.({ columns: value });
    }, [onEpubUpdate]);

    return (
        <div className='bookOsdSettingsPopover' role='dialog' aria-label='Reader Settings'>
            {hasAdvancedComicSettings && (
                <>
                    <div className='bookOsdSettingGroup'>
                        <span className='bookOsdSettingLabel'>Reading Mode</span>
                        <div className='bookOsdChipRow'>
                            {READING_MODES.map(opt => (
                                <button
                                    key={opt.value}
                                    type='button'
                                    data-mode={opt.value}
                                    className={`bookOsdChip${readingMode === opt.value ? ' is-active' : ''}`}
                                    onClick={handleReadingModeClick}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {readingMode !== 'webtoon' && (
                        <div className='bookOsdSettingGroup'>
                            <span className='bookOsdSettingLabel'>Page Layout</span>
                            <div className='bookOsdChipRow'>
                                <button type='button' data-pages={1} className={`bookOsdChip${pagesPerView === 1 ? ' is-active' : ''}`} onClick={handlePagesClick}>Single</button>
                                <button type='button' data-pages={2} className={`bookOsdChip${pagesPerView === 2 ? ' is-active' : ''}`} onClick={handlePagesClick}>Double</button>
                            </div>
                            {pagesPerView === 2 && (
                                <label className='bookOsdCheckboxRow'>
                                    <input
                                        type='checkbox'
                                        checked={coverOffset}
                                        onChange={handleCoverOffsetChange}
                                    />
                                    <span>Offset cover page</span>
                                </label>
                            )}
                        </div>
                    )}

                    <div className='bookOsdSettingGroup'>
                        <span className='bookOsdSettingLabel'>Scaling</span>
                        <div className='bookOsdChipRow'>
                            {SCALE_MODES.map(opt => (
                                <button
                                    key={opt.value}
                                    type='button'
                                    data-scale={opt.value}
                                    className={`bookOsdChip${scaleMode === opt.value ? ' is-active' : ''}`}
                                    onClick={handleScaleModeClick}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </>
            )}

            {epubSettings && onEpubUpdate && (
                <>
                    <div className='bookOsdSettingGroup'>
                        <span className='bookOsdSettingLabel'>Flow</span>
                        <div className='bookOsdChipRow'>
                            {EPUB_FLOWS.map(opt => (
                                <button
                                    key={opt.value}
                                    type='button'
                                    data-flow={opt.value}
                                    className={`bookOsdChip${epubSettings.flow === opt.value ? ' is-active' : ''}`}
                                    onClick={handleEpubFlowClick}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className='bookOsdSettingGroup'>
                        <span className='bookOsdSettingLabel'>Theme</span>
                        <div className='bookOsdChipRow'>
                            {EPUB_THEMES.map(opt => (
                                <button
                                    key={opt.value}
                                    type='button'
                                    data-theme={opt.value}
                                    className={`bookOsdChip${epubSettings.theme === opt.value ? ' is-active' : ''}`}
                                    onClick={handleEpubThemeClick}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className='bookOsdSettingGroup'>
                        <span className='bookOsdSettingLabel'>{`Font Size (${epubSettings.fontSize}%)`}</span>
                        <input
                            type='range'
                            min={75}
                            max={180}
                            step={5}
                            value={epubSettings.fontSize}
                            className='bookOsdSlider'
                            onChange={handleFontSizeChange}
                        />
                    </div>

                    <div className='bookOsdSettingGroup'>
                        <span className='bookOsdSettingLabel'>{`Line Height (${epubSettings.lineHeight.toFixed(1)})`}</span>
                        <input
                            type='range'
                            min={1.2}
                            max={2.2}
                            step={0.1}
                            value={epubSettings.lineHeight}
                            className='bookOsdSlider'
                            onChange={handleLineHeightChange}
                        />
                    </div>

                    <div className='bookOsdSettingGroup'>
                        <span className='bookOsdSettingLabel'>{`Margins (${epubSettings.margin}px)`}</span>
                        <input
                            type='range'
                            min={8}
                            max={96}
                            step={8}
                            value={epubSettings.margin}
                            className='bookOsdSlider'
                            onChange={handleMarginChange}
                        />
                    </div>

                    {epubSettings.flow === 'paginated' && (
                        <div className='bookOsdSettingGroup'>
                            <span className='bookOsdSettingLabel'>Columns</span>
                            <div className='bookOsdChipRow'>
                                <button type='button' data-columns={1} className={`bookOsdChip${epubSettings.columns === 1 ? ' is-active' : ''}`} onClick={handleColumnsClick}>Single</button>
                                <button type='button' data-columns={2} className={`bookOsdChip${epubSettings.columns === 2 ? ' is-active' : ''}`} onClick={handleColumnsClick}>Two</button>
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
};

export default BookOsdSettingsPopover;
