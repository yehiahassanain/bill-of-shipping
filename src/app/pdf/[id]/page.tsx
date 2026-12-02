import './pdf-detail.css';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCategories, getPdfById } from '@/lib/db';
import NotesPanel from '@/components/pdf/NotesPanel/NotesPanel';
import PhotosPanel from '@/components/pdf/PhotosPanel/PhotosPanel';
import PdfDetailTabs from './PdfDetailTabs';
import type { Metadata } from 'next';

export const dynamic = 'force-dynamic';

interface Props { params: Promise<{ id: string }>; }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const pdf = await getPdfById(id);
  return { title: pdf ? `${pdf.originalName} — ARCHIVE // SYS` : 'ARCHIVE // SYS' };
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}
function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

export default async function PdfDetailPage({ params }: Props) {
  const { id } = await params;
  const [pdf, categories] = await Promise.all([getPdfById(id), getCategories()]);
  if (!pdf) notFound();

  const category = categories.find((c) => c.id === pdf.categoryId);

  return (
    <div className="pdd-page">
      {/* ── HEADER ── */}
      <header className="pdd-nav">
        <div className="pdd-nav__left">
          <span className="pdd-nav__logo">ARCHIVE // SYS</span>
          <Link href="/dashboard" className="pdd-back" id="btn-back">
            ← BACK TO ARCHIVE
          </Link>
        </div>
        <div className="pdd-nav__right">
          <span className="pdd-nav__operator">OPERATOR: ADMIN</span>
        </div>
      </header>

      {/* ── SHEET HEADER ── */}
      <div className="pdd-sheet-header">
        <div className="pdd-sheet-header__left">
          {category && (
            <span
              className="pdd-badge"
              style={{ background: category.color }}
            >
              {category.name.toUpperCase()}
            </span>
          )}
          <div>
            <h1 className="pdd-filename">{pdf.originalName}</h1>
            <div className="pdd-meta">
              {category && <span>{category.name.toUpperCase()}</span>}
              <span className="pdd-sep">·</span>
              <span>{formatSize(pdf.size)}</span>
              <span className="pdd-sep">·</span>
              <span>{formatDate(pdf.createdAt)}</span>
            </div>
          </div>
        </div>
        <a
          href={`/api/pdfs/${pdf.id}/download`}
          download={pdf.originalName}
          className="pdd-download"
          id="btn-download"
        >
          DOWNLOAD
        </a>
      </div>

      {/* ── BODY ── */}
      <div className="pdd-body">
        {/* PDF Viewer */}
        <div className="pdd-viewer-wrap">
          <iframe
            src={`/api/pdfs/${pdf.id}/view`}
            className="pdd-viewer"
            title={pdf.originalName}
          />
        </div>

        {/* Side panel */}
        <div className="pdd-side">
          <PdfDetailTabs
            notesPanel={<NotesPanel pdfId={pdf.id} initialNotes={pdf.notes} />}
            photosPanel={<PhotosPanel pdfId={pdf.id} initialPhotos={pdf.photos} />}
            notesCount={pdf.notes.length}
            photosCount={pdf.photos.length}
          />
        </div>
      </div>
    </div>
  );
}
