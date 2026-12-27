import type { HistorySettings } from '../utils/db';

export interface HistoryItem {
    id: string;
    imageUrl: string;
    settings: HistorySettings;
}
