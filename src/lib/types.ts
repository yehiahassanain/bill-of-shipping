export interface Category {
  id: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface Note {
  id: string;
  pdfId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface Photo {
  id: string;
  pdfId: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  blobUrl?: string;
  createdAt: string;
}

export interface PDF {
  id: string;
  filename: string;
  originalName: string;
  size: number;
  categoryId: string | null;
  blobUrl?: string;
  notes: Note[];
  photos: Photo[];
  createdAt: string;
  updatedAt: string;
}

export interface Database {
  categories: Category[];
  pdfs: PDF[];
}
