import React, { FC, useCallback, useEffect, useState } from 'react';
import IconButton from '@mui/material/IconButton';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import FileDownloadDoneIcon from '@mui/icons-material/FileDownloadDone';

import actionSheet from 'components/actionSheet/actionSheet';
import { useGetDownload } from 'hooks/api/libraryHooks';
import globalize from 'lib/globalize';
import {
    deleteOfflineItemOnDevice,
    isItemDownloadedOnDevice,
    openOfflineItemOnDevice,
    subscribeDeviceDownloadsChanged
} from 'scripts/deviceDownloads';
import { download } from 'scripts/fileDownloader';
import type { NullableString } from 'types/base/common/shared/types';

interface DownloadButtonProps {
    itemId: string;
    itemServerId: NullableString,
    itemName: NullableString,
    itemPath: NullableString,
}

const DownloadButton: FC<DownloadButtonProps> = ({ itemId, itemServerId, itemName, itemPath }) => {
    const { data: downloadHref } = useGetDownload({ itemId });
    const [isDownloaded, setIsDownloaded] = useState<boolean>(() => isItemDownloadedOnDevice(itemId));

    useEffect(() => {
        setIsDownloaded(isItemDownloadedOnDevice(itemId));
        return subscribeDeviceDownloadsChanged(() => {
            setIsDownloaded(isItemDownloadedOnDevice(itemId));
        });
    }, [itemId]);

    const onDownloadClick = useCallback(async () => {
        if (isDownloaded) {
            actionSheet.show({
                title: itemName || 'Downloaded',
                items: [
                    { name: 'Open Offline', id: 'open-offline', icon: 'offline_pin' },
                    { name: 'Remove from Device', id: 'remove-offline', icon: 'delete' }
                ]
            }).then((choice) => {
                if (choice === 'open-offline') {
                    openOfflineItemOnDevice(itemId);
                } else if (choice === 'remove-offline') {
                    deleteOfflineItemOnDevice(itemId);
                    setIsDownloaded(false);
                }
            }).catch(() => {});
            return;
        }

        download([
            {
                url: downloadHref,
                itemId: itemId,
                serverId: itemServerId,
                title: itemName,
                filename: itemPath?.replace(/^.*[\\/]/, '')
            }
        ]);
    }, [downloadHref, isDownloaded, itemId, itemName, itemPath, itemServerId]);

    return (
        <IconButton
            className={`button-flat btnDownload${isDownloaded ? ' myjellyfin-downloaded-btn' : ''}`}
            title={isDownloaded ? 'Downloaded on this device' : globalize.translate('Download')}
            aria-label={isDownloaded ? 'Downloaded on this device' : globalize.translate('Download')}
            onClick={onDownloadClick}
        >
            {isDownloaded ? <FileDownloadDoneIcon /> : <FileDownloadIcon />}
        </IconButton>
    );
};

export default DownloadButton;
