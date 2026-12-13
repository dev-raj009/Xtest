export interface BatchSummary {
  ref: string;
  title: string;
  shortDescription?: string | null;
  banner?: string | null;
  bannerSquare?: string | null;
  isLive?: boolean;
  isRecorded?: boolean;
  validity?: string | null;
  mainCategory?: string | null;
  categoryName?: string | null;
  facultyName?: string | null;
}

export interface PdfResource {
  name: string;
  url: string;
  topic?: string;
}

export interface VideoRecording {
  quality: string;
  url: string;
}

export interface LectureItem {
  key: string;
  id: string;
  title: string;
  teacher: string;
  date?: string;
  topicName: string;
  classLink: string;
  thumbnail?: string;
  recordings: VideoRecording[];
  pdfs: PdfResource[];
}

export interface TopicGroup {
  topicId: string;
  topicName: string;
  lectureCount: number;
  pdfCount: number;
}

export interface BatchDetail {
  ref: string;
  title: string;
  shortDescription?: string;
  banner?: string;
  bannerSquare?: string;
  highlights: string[];
  facultyName?: string;
  facultyImage?: string;
  mainCategory?: string;
  categoryName?: string;
  validity?: string;
  isLive?: boolean;
  isRecorded?: boolean;
  liveClassesCount?: number;
  recordedClassesCount?: number;
  topics: TopicGroup[];
  lectures: LectureItem[];
  allPdfs: PdfResource[];
}

export interface PlaySession {
  key: string;
  title: string;
  topic: string;
  teacher?: string;
  date?: string;
  batchRef: string;
  batchTitle: string;
  classLink: string;
  recordings: VideoRecording[];
  pdfs: PdfResource[];
  selectedQuality: string;
  useProxy: boolean;
}

export interface PdfSession {
  url: string;
  title: string;
}

export interface UserProgressState {
  done: Record<string, 1>;
  pos: Record<string, number>;
  star: Record<string, 1>;
  enrolled: Record<string, 1>;
  speed: number;
  theme: 'dark' | 'light';
  userName: string;
  last: {
    key: string;
    title: string;
    topic: string;
    batchRef: string;
    batchTitle: string;
  } | null;
}
