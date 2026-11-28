export type Status = 'to-read' | 'reading' | 'finished';

export interface Doc {
	id: string;
	title: string;
	url: string;
	collection_id: string | null;
	tags: string[];
	status: Status;
	favorite: boolean;
	page_count: number | null;
	thumbnail: string | null;
	has_text: number | null;
	created_at: number;
	last_opened_at: number | null;
	page: number;
	percent: number;
	updated_at: number | null;
	drive_file_id: string | null;
	/** original URL before the file was copied to Google Drive */
	source_url: string | null;
}

export interface Collection {
	id: string;
	name: string;
	color: string;
}

export interface Bookmark {
	id: string;
	page: number;
	label: string;
	created_at: number;
}

export type AnnotationType = 'highlight' | 'underline' | 'strike' | 'pen' | 'marker' | 'rect' | 'note';

/** Coordinates are PDF page units (scale 1, rotation 0). */
export interface AnnotationData {
	points?: [number, number][];
	rects?: [number, number, number, number][];
	x?: number;
	y?: number;
}

export interface Annotation {
	id: string;
	page: number;
	type: AnnotationType;
	color: string;
	width: number;
	data: AnnotationData;
	text: string;
	created_at: number;
	updated_at: number;
}

/** OCR word: [x0, y0, x1, y1, text] in PDF page units. */
export type OcrWord = [number, number, number, number, string];

export interface OcrPage {
	page: number;
	text: string;
	words: OcrWord[];
}

export type ViewMode = 'continuous' | 'single' | 'spread';
export type PageTheme = 'normal' | 'sepia' | 'night';
export type Tool =
	| 'select'
	| 'hand'
	| 'highlight'
	| 'underline'
	| 'strike'
	| 'pen'
	| 'marker'
	| 'rect'
	| 'note'
	| 'eraser';
