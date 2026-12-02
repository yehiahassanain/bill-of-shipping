'use client';

import './dashboard.css';
import { useState, useEffect, useRef, DragEvent, ChangeEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PDF, Category } from '@/lib/types';

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min${mins !== 1 ? 's' : ''} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours !== 1 ? 's' : ''} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days !== 1 ? 's' : ''} ago`;
}

export default function DashboardPage() {
  const router = useRouter();
  const [pdfs, setPdfs] = useState<PDF[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    async function loadData() {
      try {
        const [pr, cr] = await Promise.all([fetch('/api/pdfs'), fetch('/api/categories')]);
        const [pdfData, catData] = await Promise.all([
          pr.json().catch(() => null),
          cr.json().catch(() => null),
        ]);
        if (!active) return;

        if (!pr.ok || !Array.isArray(pdfData)) {
          setLoadError(pdfData?.error || `Failed to load documents (${pr.status})`);
          return;
        }
        if (!cr.ok || !Array.isArray(catData)) {
          setLoadError(catData?.error || `Failed to load categories (${cr.status})`);
          return;
        }

        setLoadError(null);
        setPdfs(pdfData);
        setCategories(catData);
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load archive data');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadData();
    return () => { active = false; };
  }, []);

  async function handleLogout() {
    await fetch('/api/auth', { method: 'DELETE' });
    router.push('/login');
    router.refresh();
  }

  async function uploadFiles(files: File[], categoryId?: string) {
    const pdfs = files.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
    );
    if (pdfs.length === 0) return;
    setUploadingCount((n) => n + pdfs.length);
    await Promise.all(
      pdfs.map(async (file) => {
        try {
          const formData = new FormData();
          formData.append('file', file);
          if (categoryId && categoryId !== 'all') formData.append('categoryId', categoryId);
          const res = await fetch('/api/pdfs', { method: 'POST', body: formData });
          if (res.ok) {
            const pdf: PDF = await res.json();
            setPdfs((prev) => [pdf, ...prev]);
          } else {
            const data = await res.json().catch(() => null);
            alert(data?.error || `Failed to upload ${file.name} (${res.status})`);
          }
        } finally {
          setUploadingCount((n) => n - 1);
        }
      }),
    );
  }

  function onFileInput(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length) uploadFiles(files, activeCategory);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) uploadFiles(files, activeCategory);
  }

  async function handleDelete(id: string) {
    if (!confirm('Remove this sheet from the archive?')) return;
    const res = await fetch(`/api/pdfs/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setPdfs((prev) => prev.filter((p) => p.id !== id));
    } else {
      const data = await res.json().catch(() => null);
      alert(data?.error || `Failed to remove PDF (${res.status})`);
    }
  }

  const filteredPdfs = pdfs.filter(
    (p) => activeCategory === 'all' || p.categoryId === activeCategory,
  );

  const countFor = (catId: string) =>
    catId === 'all' ? pdfs.length : pdfs.filter((p) => p.categoryId === catId).length;

  const getCat = (id: string | null) => categories.find((c) => c.id === id);

  return (
    <div className="dash-page">
      <span className="dash-corner dash-corner--tl">+</span>
      <span className="dash-corner dash-corner--tr">+</span>
      <span className="dash-corner dash-corner--bl">+</span>
      <span className="dash-corner dash-corner--br">+</span>

      {/* ── TOP NAVBAR ── */}
      <header className="dash-nav">
        <div className="dash-nav__left">
          <span className="dash-nav__logo">ARCHIVE // SYS</span>
          <span className="dash-nav__count">
            {loading ? '—' : `${pdfs.length.toString().padStart(2, '0')} SHEETS ON FILE`}
          </span>
        </div>
        <div className="dash-nav__right">
          <span className="dash-nav__operator">OPERATOR: ADMIN</span>
          <button className="dash-nav__logout" onClick={handleLogout} id="btn-logout">
            LOG OUT
          </button>
        </div>
      </header>

      {/* ── CATEGORY TABS ── */}
      <div className="dash-tabs">
        <div className="dash-tabs__inner">
          <button
            className={`dash-tab ${activeCategory === 'all' ? 'dash-tab--active' : ''}`}
            onClick={() => setActiveCategory('all')}
            id="tab-all"
          >
            ALL <span className="dash-tab__count">{countFor('all')}</span>
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              className={`dash-tab ${activeCategory === cat.id ? 'dash-tab--active' : ''}`}
              onClick={() => setActiveCategory(cat.id)}
              id={`tab-${cat.name.toLowerCase()}`}
            >
              {cat.name.toUpperCase()}
              <span className="dash-tab__count">{countFor(cat.id)}</span>
            </button>
          ))}
        </div>
        <span className="dash-tabs__arrow">⌄</span>
      </div>

      {/* ── CONTENT ── */}
      <main className="dash-main">
        {loadError && (
          <div
            role="alert"
            style={{
              marginBottom: '1rem',
              padding: '0.85rem 1rem',
              border: '1px solid #ef4444',
              background: 'rgba(239, 68, 68, 0.1)',
              color: '#b91c1c',
              borderRadius: '6px',
              fontSize: '0.9rem',
            }}
          >
            <strong>Archive error:</strong> {loadError}
          </div>
        )}
        <div className="dash-section-header">
          <h1 className="dash-section-title">
            {activeCategory === 'all'
              ? 'All documents'
              : (getCat(activeCategory)?.name ?? 'Category') + ' documents'}
          </h1>
          <span className="dash-section-count">
            {loading ? '—' : `${filteredPdfs.length} sheet${filteredPdfs.length !== 1 ? 's' : ''}`}
          </span>
        </div>

        {/* Grid */}
        <div className="dash-grid">

          {/* ADD SHEET card — only visible inside a specific category, not "All" */}
          {activeCategory !== 'all' && (
            <div
              className={`dash-add-card ${dragging ? 'dash-add-card--dragging' : ''}`}
              onClick={() => !uploadingCount && fileInputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              id="btn-add-sheet"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                multiple
                className="dash-file-input"
                onChange={onFileInput}
              />
              {uploadingCount > 0 ? (
                <>
                  <div className="dash-add-card__spinner" />
                  <p className="dash-add-card__sub" style={{ marginTop: '0.5rem' }}>
                    UPLOADING {uploadingCount}…
                  </p>
                </>
              ) : (
                <>
                  <div className="dash-add-card__icon">
                    <svg width="28" height="28" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                      <path d="M12 5v14M5 12h14" strokeLinecap="round"/>
                    </svg>
                  </div>
                  <p className="dash-add-card__label">ADD SHEETS</p>
                  <p className="dash-add-card__sub">Drop PDFs or click to select multiple</p>
                </>
              )}
            </div>
          )}

          {/* ── DOCUMENT CARDS ── */}
          {filteredPdfs.map((pdf) => {
            const cat = getCat(pdf.categoryId);
            const lastNote = pdf.notes.length > 0 ? pdf.notes[pdf.notes.length - 1] : null;

            return (
              <div key={pdf.id} className="doc-card">

                {/* Row 1: Badge + Date */}
                <div className="doc-card__header">
                  <div className="doc-card__badge">
                    {/* PDF file icon */}
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6z"/>
                      <polyline points="14 2 14 8 20 8"/>
                    </svg>
                    PDF DOCUMENT
                  </div>
                  <div className="doc-card__date" suppressHydrationWarning>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="4" width="18" height="18" rx="2"/>
                      <line x1="16" y1="2" x2="16" y2="6"/>
                      <line x1="8" y1="2" x2="8" y2="6"/>
                      <line x1="3" y1="10" x2="21" y2="10"/>
                    </svg>
                    {formatDate(pdf.createdAt)}
                  </div>
                </div>

                {/* Row 2: Title + Meta */}
                <div className="doc-card__info">
                  <h3 className="doc-card__title">{pdf.originalName}</h3>
                  <p className="doc-card__meta">
                    {formatSize(pdf.size)}
                    {cat && (
                      <span className="doc-card__cat-chip" style={{ borderColor: cat.color, color: cat.color }}>
                        {cat.name}
                      </span>
                    )}
                    <span className="doc-card__sep">·</span>
                    <span suppressHydrationWarning>Updated {timeAgo(pdf.updatedAt)}</span>
                  </p>
                </div>

                {/* Row 3: Latest note preview */}
                {lastNote ? (
                  <div className="doc-card__note">
                    <span className="doc-card__note-label">NOTE</span>
                    <p className="doc-card__note-text">
                      {lastNote.content.length > 120
                        ? lastNote.content.slice(0, 120) + '…'
                        : lastNote.content}
                    </p>
                  </div>
                ) : (
                  <div className="doc-card__note doc-card__note--empty">
                    <span className="doc-card__note-label">NOTE</span>
                    <p className="doc-card__note-empty">No notes yet</p>
                  </div>
                )}

                {/* Row 4: Photo thumbnails (if any) */}
                {pdf.photos.length > 0 && (
                  <div className="doc-card__photos">
                    <span className="doc-card__photos-label">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <rect x="3" y="3" width="18" height="18" rx="2"/>
                        <circle cx="8.5" cy="8.5" r="1.5"/>
                        <polyline points="21 15 16 10 5 21"/>
                      </svg>
                      {pdf.photos.length} photo{pdf.photos.length !== 1 ? 's' : ''}
                    </span>
                    <div className="doc-card__photo-row">
                      {pdf.photos.slice(0, 4).map((ph) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={ph.id}
                          src={`/api/photos/${ph.filename}`}
                          alt={ph.originalName}
                          className="doc-card__photo-thumb"
                        />
                      ))}
                      {pdf.photos.length > 4 && (
                        <span className="doc-card__photo-more">+{pdf.photos.length - 4}</span>
                      )}
                    </div>
                  </div>
                )}

                {/* Row 5: Actions */}
                <div className="doc-card__actions">
                  <Link
                    href={`/pdf/${pdf.id}`}
                    className="doc-card__btn doc-card__btn--primary"
                    id={`btn-view-${pdf.id}`}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <circle cx="12" cy="12" r="3"/>
                      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/>
                    </svg>
                    View PDF
                  </Link>
                  <a
                    href={`/api/pdfs/${pdf.id}/download`}
                    download={pdf.originalName}
                    className="doc-card__btn doc-card__btn--secondary"
                    id={`btn-download-${pdf.id}`}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                      <polyline points="7 10 12 15 17 10"/>
                      <line x1="12" y1="15" x2="12" y2="3"/>
                    </svg>
                    Download
                  </a>
                </div>

                {/* Remove */}
                <button
                  className="doc-card__remove"
                  onClick={() => handleDelete(pdf.id)}
                  id={`btn-remove-${pdf.id}`}
                  title="Remove from archive"
                >
                  ✕ Remove
                </button>

              </div>
            );
          })}
        </div>

        {!loading && filteredPdfs.length === 0 && (
          <div className="dash-empty">
            <p className="dash-empty__label">NO SHEETS ON FILE</p>
            <p className="dash-empty__sub">Drop a PDF onto the ADD SHEET card to begin</p>
          </div>
        )}
      </main>
    </div>
  );
}
