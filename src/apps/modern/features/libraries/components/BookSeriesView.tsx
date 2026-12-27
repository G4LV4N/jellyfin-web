import React, { type FC, useCallback, useEffect, useState } from 'react';

import { useApi } from 'hooks/useApi';
import { appRouter } from 'components/router/appRouter';
import {
    type BookExtendedMetadata,
    type BookSeriesSummary,
    fetchBookExtendedMetadata,
    fetchBookSeries,
    getBookCoverUrl
} from 'utils/bookApi';

import './BookSeriesView.scss';

function getItemStatusLabel(played: boolean, playbackPositionTicks: number): string {
    if (played) return 'Read';
    if (playbackPositionTicks > 0) return 'In Progress';
    return 'Unread';
}

const BookSeriesView: FC = () => {
    const { api } = useApi();
    const [seriesList, setSeriesList] = useState<BookSeriesSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selected, setSelected] = useState<BookSeriesSummary | null>(null);
    const [selectedMeta, setSelectedMeta] = useState<BookExtendedMetadata | null>(null);

    useEffect(() => {
        if (!api) return;
        let cancelled = false;
        setLoading(true);
        setError(null);

        fetchBookSeries(api)
            .then((data) => {
                if (!cancelled) {
                    setSeriesList(Array.isArray(data) ? data : []);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setError('Could not load book/comic series from the server.');
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [api]);

    const handleCardClick = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
        const seriesName = event.currentTarget.dataset.seriesName;
        const series = seriesList.find(s => s.seriesName === seriesName);
        if (!series) return;

        setSelected(series);
        setSelectedMeta(null);
        const firstId = series.items[0]?.id;
        if (api && firstId) {
            fetchBookExtendedMetadata(api, firstId)
                .then(setSelectedMeta)
                .catch(() => setSelectedMeta(null));
        }
    }, [api, seriesList]);

    const handleItemClick = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
        const itemId = event.currentTarget.dataset.itemId;
        if (itemId) {
            appRouter.showItem(itemId);
        }
    }, []);

    const handleCloseDrawer = useCallback(() => {
        setSelected(null);
    }, []);

    if (loading) {
        return <div className='bookSeriesStatus'>Loading series...</div>;
    }

    if (error) {
        return <div className='bookSeriesStatus'>{error}</div>;
    }

    if (seriesList.length === 0) {
        return <div className='bookSeriesStatus'>No book or comic series found yet.</div>;
    }

    return (
        <div className='bookSeriesView'>
            <div className='bookSeriesGrid'>
                {seriesList.map((series) => {
                    const coverItemId = series.items[0]?.id;
                    const coverUrl = api && coverItemId ? getBookCoverUrl(api, coverItemId) : '';
                    const hasManga = series.items.some(i => i.isManga);

                    return (
                        <button
                            key={series.seriesName}
                            type='button'
                            data-series-name={series.seriesName}
                            className='bookSeriesCard'
                            onClick={handleCardClick}
                        >
                            <div className='bookSeriesCoverWrap'>
                                {coverUrl && (
                                    <img
                                        src={coverUrl}
                                        alt={series.seriesName}
                                        className='bookSeriesCoverImg'
                                        loading='lazy'
                                    />
                                )}
                                {series.unreadCount > 0 && (
                                    <span className='bookSeriesUnreadBadge' title={`${series.unreadCount} unread`}>
                                        {series.unreadCount}
                                    </span>
                                )}
                                {hasManga && (
                                    <span className='bookSeriesMangaBadge'>MANGA</span>
                                )}
                            </div>
                            <div className='bookSeriesProgressTrack'>
                                <div
                                    className='bookSeriesProgressFill'
                                    style={{ width: `${Math.min(100, Math.max(0, series.percentComplete))}%` }}
                                />
                            </div>
                            <div className='bookSeriesCardMeta'>
                                <span className='bookSeriesCardTitle'>{series.seriesName}</span>
                                <span className='bookSeriesCardSub'>
                                    {`${series.totalCount} item${series.totalCount === 1 ? '' : 's'} · ${Math.round(series.percentComplete)}%`}
                                </span>
                            </div>
                        </button>
                    );
                })}
            </div>

            {selected && (
                <div className='bookSeriesDrawerBackdrop'>
                    <button
                        type='button'
                        className='bookSeriesDrawerDismiss'
                        aria-label='Close series details'
                        onClick={handleCloseDrawer}
                    />
                    <div
                        className='bookSeriesDrawer'
                        role='dialog'
                        aria-label={selected.seriesName}
                    >
                        <div className='bookSeriesDrawerHeader'>
                            <div>
                                <h2 className='bookSeriesDrawerTitle'>{selected.seriesName}</h2>
                                <div className='bookSeriesCardSub'>
                                    {`${selected.readCount}/${selected.totalCount} read · ${selected.unreadCount} unread (${Math.round(selected.percentComplete)}%)`}
                                </div>
                            </div>
                            <button
                                type='button'
                                className='bookSeriesCloseBtn'
                                onClick={handleCloseDrawer}
                            >
                                Close
                            </button>
                        </div>

                        {selectedMeta && (
                            <div className='bookSeriesExtendedMeta'>
                                {selectedMeta.isManga && <span className='bookSeriesMetaChip'>Manga (RTL)</span>}
                                {selectedMeta.imprint && <span className='bookSeriesMetaChip'>{selectedMeta.imprint}</span>}
                                {selectedMeta.ageRating && <span className='bookSeriesMetaChip'>{selectedMeta.ageRating}</span>}
                                {selectedMeta.storyArc && <span className='bookSeriesMetaChip'>{`Arc: ${selectedMeta.storyArc}`}</span>}
                                {selectedMeta.seriesStatus && <span className='bookSeriesMetaChip'>{selectedMeta.seriesStatus}</span>}
                                {selectedMeta.isbn && <span className='bookSeriesMetaChip'>{`ISBN ${selectedMeta.isbn}`}</span>}
                            </div>
                        )}

                        <div className='bookSeriesChapterList'>
                            {selected.items.map((item) => {
                                const labelParts: string[] = [];
                                if (item.volume != null) labelParts.push(`Vol ${item.volume}`);
                                if (item.numberText) labelParts.push(`#${item.numberText}`);
                                if (item.pageCount != null && item.pageCount > 0) labelParts.push(`${item.pageCount} pages`);
                                const statusLabel = getItemStatusLabel(item.played, item.playbackPositionTicks);

                                return (
                                    <button
                                        key={item.id}
                                        type='button'
                                        data-item-id={item.id}
                                        className='bookSeriesChapterRow'
                                        onClick={handleItemClick}
                                    >
                                        <div className='bookSeriesChapterInfo'>
                                            <span className='bookSeriesChapterTitle'>{item.name}</span>
                                            <span className='bookSeriesChapterMeta'>{labelParts.join(' · ') || 'Book / Issue'}</span>
                                        </div>
                                        <span className={`bookSeriesChapterStatus${item.played ? ' is-read' : ''}`}>
                                            {statusLabel}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default BookSeriesView;
