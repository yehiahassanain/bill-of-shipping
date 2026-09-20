'use client';

import './NotesPanel.css';
import { useState } from 'react';
import type { Note } from '@/lib/types';

interface NotesPanelProps {
  pdfId: string;
  initialNotes: Note[];
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    month: '2-digit', day: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export default function NotesPanel({ pdfId, initialNotes }: NotesPanelProps) {
  const [notes, setNotes] = useState<Note[]>(initialNotes);
  const [newContent, setNewContent] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [addLoading, setAddLoading] = useState(false);

  async function handleAdd() {
    if (!newContent.trim()) return;
    setAddLoading(true);
    try {
      const res = await fetch(`/api/pdfs/${pdfId}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: newContent }),
      });
      if (res.ok) {
        const note: Note = await res.json();
        setNotes((prev) => [...prev, note]);
        setNewContent('');
      }
    } finally { setAddLoading(false); }
  }

  async function handleSave(noteId: string) {
    const res = await fetch(`/api/pdfs/${pdfId}/notes`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ noteId, content: editContent }),
    });
    if (res.ok) {
      const updated: Note = await res.json();
      setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
      setEditingId(null);
    }
  }

  async function handleDelete(noteId: string) {
    const res = await fetch(`/api/pdfs/${pdfId}/notes?noteId=${noteId}`, { method: 'DELETE' });
    if (res.ok) setNotes((prev) => prev.filter((n) => n.id !== noteId));
  }

  return (
    <div className="np-panel">
      {/* Add note */}
      <div className="np-add">
        <label className="np-label">NEW ENTRY</label>
        <textarea
          className="np-textarea"
          placeholder="Type a note…"
          value={newContent}
          onChange={(e) => setNewContent(e.target.value)}
          rows={3}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleAdd(); }}
        />
        <div className="np-add-row">
          <span className="np-hint">Ctrl+Enter to save</span>
          <button
            id="btn-add-note"
            className="np-btn-add"
            onClick={handleAdd}
            disabled={addLoading || !newContent.trim()}
          >
            {addLoading ? '…' : 'ADD ENTRY'}
          </button>
        </div>
      </div>

      {/* Notes list */}
      {notes.length === 0 ? (
        <div className="np-empty">
          <p className="np-empty__label">NO ENTRIES ON FILE</p>
          <p className="np-empty__sub">Add your first note above</p>
        </div>
      ) : (
        <div className="np-list">
          {notes.map((note) => (
            <div key={note.id} className="np-entry">
              <div className="np-entry__date" suppressHydrationWarning>{formatDate(note.createdAt)}</div>
              {editingId === note.id ? (
                <>
                  <textarea
                    className="np-textarea np-textarea--sm"
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    rows={3}
                    autoFocus
                  />
                  <div className="np-entry__actions">
                    <button className="np-action np-action--cancel" onClick={() => setEditingId(null)}>CANCEL</button>
                    <button className="np-action np-action--save" onClick={() => handleSave(note.id)}>SAVE</button>
                  </div>
                </>
              ) : (
                <>
                  <p className="np-entry__content">{note.content}</p>
                  <div className="np-entry__actions">
                    <button className="np-action np-action--edit" onClick={() => { setEditingId(note.id); setEditContent(note.content); }}>EDIT</button>
                    <button className="np-action np-action--remove" onClick={() => handleDelete(note.id)}>REMOVE</button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
