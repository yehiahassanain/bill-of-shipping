'use client';

import './PhotosPanel.css';
import { useState, useRef, ChangeEvent } from 'react';
import type { Photo } from '@/lib/types';

interface PhotosPanelProps {
  pdfId: string;
  initialPhotos: Photo[];
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default function PhotosPanel({ pdfId, initialPhotos }: PhotosPanelProps) {
  const [photos, setPhotos] = useState<Photo[]>(initialPhotos);
  const [uploading, setUploading] = useState(false);
  const [lightbox, setLightbox] = useState<Photo | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('photo', file);
      const res = await fetch(`/api/pdfs/${pdfId}/photos`, { method: 'POST', body: formData });
      if (res.ok) {
        const photo: Photo = await res.json();
        setPhotos((prev) => [...prev, photo]);
      } else {
        const data = await res.json().catch(() => null);
        alert(data?.error || `Failed to upload photo (${res.status})`);
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleDelete(photoId: string) {
    const res = await fetch(`/api/pdfs/${pdfId}/photos?photoId=${photoId}`, { method: 'DELETE' });
    if (res.ok) {
      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
      if (lightbox?.id === photoId) setLightbox(null);
    } else {
      const data = await res.json().catch(() => null);
      alert(data?.error || `Failed to remove photo (${res.status})`);
    }
  }

  return (
    <div className="pp-panel">
      <input ref={fileInputRef} type="file" accept="image/*" className="pp-file-input" onChange={handleUpload} />

      {/* Header */}
      <div className="pp-header">
        <span className="pp-count">{photos.length} PHOTO{photos.length !== 1 ? 'S' : ''} ON FILE</span>
        <button
          className="pp-upload-btn"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          id="btn-upload-photo"
        >
          {uploading ? 'UPLOADING…' : '+ ADD PHOTO'}
        </button>
      </div>

      {/* Grid */}
      {photos.length === 0 ? (
        <div className="pp-empty">
          <p className="pp-empty__label">NO PHOTOS ON FILE</p>
          <p className="pp-empty__sub">Upload photos related to this document</p>
        </div>
      ) : (
        <div className="pp-grid">
          {photos.map((photo) => (
            <div key={photo.id} className="pp-item">
              <button className="pp-item__thumb" onClick={() => setLightbox(photo)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/photos/${photo.filename}`} alt={photo.originalName} className="pp-item__img" loading="lazy" />
                <div className="pp-item__overlay">VIEW</div>
              </button>
              <div className="pp-item__footer">
                <span className="pp-item__name" title={photo.originalName}>{photo.originalName}</span>
                <button className="pp-item__remove" onClick={() => handleDelete(photo.id)} aria-label="Remove">✕</button>
              </div>
              <span className="pp-item__size">{formatSize(photo.size)}</span>
            </div>
          ))}
        </div>
      )}

      {/* Lightbox */}
      {lightbox && (
        <div className="pp-lightbox" onClick={(e) => { if (e.target === e.currentTarget) setLightbox(null); }}>
          <div className="pp-lightbox__card">
            <button className="pp-lightbox__close" onClick={() => setLightbox(null)}>✕</button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/photos/${lightbox.filename}`} alt={lightbox.originalName} className="pp-lightbox__img" />
            <div className="pp-lightbox__info">
              <span>{lightbox.originalName}</span>
              <span>{formatSize(lightbox.size)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
