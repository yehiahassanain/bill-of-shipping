'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import './PdfDetailTabs.css';

interface PdfDetailTabsProps {
  notesPanel: ReactNode;
  photosPanel: ReactNode;
  notesCount: number;
  photosCount: number;
}

export default function PdfDetailTabs({ notesPanel, photosPanel, notesCount, photosCount }: PdfDetailTabsProps) {
  const [active, setActive] = useState<'notes' | 'photos'>('notes');

  return (
    <div className="pdt-wrap">
      <div className="pdt-header" role="tablist">
        <button
          role="tab"
          aria-selected={active === 'notes'}
          className={`pdt-tab ${active === 'notes' ? 'pdt-tab--active' : ''}`}
          onClick={() => setActive('notes')}
          id="tab-notes"
        >
          NOTES <span className="pdt-count">{notesCount}</span>
        </button>
        <button
          role="tab"
          aria-selected={active === 'photos'}
          className={`pdt-tab ${active === 'photos' ? 'pdt-tab--active' : ''}`}
          onClick={() => setActive('photos')}
          id="tab-photos"
        >
          PHOTOS <span className="pdt-count">{photosCount}</span>
        </button>
      </div>
      <div className="pdt-body">
        {active === 'notes' ? notesPanel : photosPanel}
      </div>
    </div>
  );
}
