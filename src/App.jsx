import { useEffect, useState, useRef } from 'react';

const STORAGE_KEY = 'bookshelf_books_v3';
const SHELVES = 6;

function App() {
  const [user, setUser] = useState(null);
  const [books, setBooks] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return [
      { id: 1, title: 'Мастер и Маргарита', author: 'Булгаков', pages: 480, color: '#8B4513', shelf: 0, face: 'spine' },
      { id: 2, title: '1984', author: 'Оруэлл', pages: 328, color: '#2F4F4F', shelf: 0, face: 'spine' },
      { id: 3, title: 'Преступление и наказание', author: 'Достоевский', pages: 672, color: '#800000', shelf: 1, face: 'cover' },
    ];
  });
  const [editMode, setEditMode] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', author: '', pages: 300, color: '#4a6fa5', shelf: 0 });
  const [dragId, setDragId] = useState(null);
  const [dragPos, setDragPos] = useState({ x: 0, y: 0 });
  const dragStartPos = useRef({ x: 0, y: 0 });
  const dragOffset = useRef({ x: 0, y: 0 });
  const longPressTimer = useRef(null);
  const didDragRef = useRef(false);
  const pointerIdRef = useRef(null);

  // --- Камера (тест) ---
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraStatus, setCameraStatus] = useState('idle');
  const [cameraError, setCameraError] = useState('');

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (tg) {
      tg.ready();
      tg.expand();
      setUser(tg.initDataUnsafe?.user || null);
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
  }, [books]);

  // ВАЖНО: синхронный вызов getUserMedia первым в обработчике клика
  const startCameraTest = () => {
    setCameraStatus('starting');
    setCameraError('');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraStatus('error');
      setCameraError('getUserMedia не поддерживается в этом WebView');
      return;
    }

    const constraints = {
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    };

    // Вызов делаем синхронно, без await
    const promise = navigator.mediaDevices.getUserMedia(constraints);

    promise
      .then((stream) => {
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          const playPromise = videoRef.current.play();
          if (playPromise && playPromise.catch) {
            playPromise.catch(() => {});
          }
        }
        setCameraStatus('running');
      })
      .catch((err) => {
        setCameraStatus('error');
        setCameraError(err?.name ? `${err.name}: ${err.message}` : String(err));
      });
  };

  const stopCameraTest = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraStatus('idle');
  };

  const addBook = () => {
    if (!form.title.trim()) return;
    const newBook = {
      id: Date.now(),
      title: form.title.trim(),
      author: form.author.trim() || 'Неизвестный автор',
      pages: Number(form.pages) || 300,
      color: form.color || '#4a6fa5',
      shelf: Number(form.shelf) || 0,
      face: 'spine',
    };
    setBooks([...books, newBook]);
    setForm({ title: '', author: '', pages: 300, color: '#4a6fa5', shelf: 0 });
    setShowForm(false);
  };

  const removeBook = (id) => {
    setBooks(books.filter(b => b.id !== id));
  };

  const toggleFace = (book) => {
    if (editMode) return;
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    setBooks(prev => prev.map(b => b.id === book.id ? { ...b, face: b.face === 'spine' ? 'cover' : 'spine' } : b));
  };

  const handlePointerDown = (e, book) => {
    if (editMode) return;
    didDragRef.current = false;
    pointerIdRef.current = e.pointerId;
    dragStartPos.current = { x: e.clientX, y: e.clientY };

    const rect = e.currentTarget.getBoundingClientRect();
    dragOffset.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };

    longPressTimer.current = setTimeout(() => {
      setDragPos({ x: dragStartPos.current.x, y: dragStartPos.current.y });
      setDragId(book.id);
    }, 350);
  };

  const handlePointerMove = (e) => {
    if (pointerIdRef.current !== e.pointerId) return;

    if (!dragId) {
      const dx = Math.abs(e.clientX - dragStartPos.current.x);
      const dy = Math.abs(e.clientY - dragStartPos.current.y);
      if (dx > 10 || dy > 10) {
        if (longPressTimer.current) {
          clearTimeout(longPressTimer.current);
          longPressTimer.current = null;
        }
      }
      return;
    }

    didDragRef.current = true;
    setDragPos({ x: e.clientX, y: e.clientY });
  };

  const handlePointerUp = (e) => {
    if (pointerIdRef.current !== e.pointerId) return;
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }

    if (dragId) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const shelfEl = el?.closest('[data-shelf]');
      if (shelfEl) {
        const shelfIndex = Number(shelfEl.getAttribute('data-shelf'));
        setBooks(prev => prev.map(b => b.id === dragId ? { ...b, shelf: shelfIndex } : b));
      }
    }

    setDragId(null);
    pointerIdRef.current = null;
  };

  useEffect(() => {
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  });

  const shelfBooks = (index) => books.filter(b => (b.shelf ?? 0) === index);
  const draggedBook = books.find(b => b.id === dragId);

  return (
    <div style={{ padding: 16, fontFamily: 'sans-serif', background: '#f4f1ea', minHeight: '100vh', userSelect: 'none', touchAction: 'none' }}>
      <header style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Книжная полка</h1>
          {user && <p style={{ margin: '2px 0 0', color: '#666', fontSize: 13 }}>Привет, {user.first_name}!</p>}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => setEditMode(!editMode)} style={{ padding: '8px 12px', background: editMode ? '#c62828' : '#555', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 13 }}>
            {editMode ? 'Готово' : 'Редактировать'}
          </button>
          <button onClick={() => setShowForm(true)} style={{ padding: '8px 12px', background: '#2e7d32', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>
            + Книга
          </button>
        </div>
      </header>

      <div style={{ background: '#8b5e34', padding: 12, borderRadius: 8, boxShadow: 'inset 0 0 20px rgba(0,0,0,0.3)' }}>
        {Array.from({ length: SHELVES }).map((_, shelfIndex) => (
          <div
            key={shelfIndex}
            data-shelf={shelfIndex}
            style={{
              background: '#d9cbb5',
              borderBottom: '10px solid #6b4423',
              borderRadius: '4px 4px 0 0',
              minHeight: 200,
              padding: '10px 10px 0',
              display: 'flex',
              alignItems: 'flex-end',
              gap: 6,
              overflowX: 'auto',
              marginBottom: 8,
            }}
          >
            {shelfBooks(shelfIndex).map(book => {
              if (dragId === book.id) return null;
              return (
                <div
                  key={book.id}
                  onPointerDown={(e) => handlePointerDown(e, book)}
                  onPointerUp={handlePointerUp}
                  onClick={() => toggleFace(book)}
                  title={`${book.title} — ${book.author}`}
                  style={{
                    position: 'relative',
                    width: book.face === 'spine' ? Math.max(26, Math.min(64, book.pages / 10)) : 110,
                    height: book.face === 'spine' ? 170 : 165,
                    background: book.color,
                    color: '#fff',
                    borderRadius: '4px 4px 0 0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    writingMode: book.face === 'spine' ? 'vertical-rl' : 'horizontal-tb',
                    textOrientation: 'mixed',
                    fontSize: book.face === 'spine' ? 12 : 13,
                    fontWeight: 600,
                    padding: book.face === 'spine' ? '8px 2px' : 8,
                    boxSizing: 'border-box',
                    overflow: 'hidden',
                    cursor: 'grab',
                    flexShrink: 0,
                    transition: 'width 0.2s ease, height 0.2s ease',
                    boxShadow: '2px 2px 4px rgba(0,0,0,0.25)',
                    touchAction: 'none',
                  }}
                >
                  {book.title}
                  {editMode && (
                    <button
                      onClick={(e) => { e.stopPropagation(); removeBook(book.id); }}
                      style={{ position: 'absolute', top: 2, right: 2, background: '#c62828', color: '#fff', border: 'none', borderRadius: '50%', width: 22, height: 22, cursor: 'pointer', fontSize: 14, lineHeight: '22px', padding: 0 }}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {draggedBook && (
        <div
          style={{
            position: 'fixed',
            left: dragPos.x - dragOffset.current.x,
            top: dragPos.y - dragOffset.current.y,
            width: draggedBook.face === 'spine' ? Math.max(26, Math.min(64, draggedBook.pages / 10)) : 110,
            height: draggedBook.face === 'spine' ? 170 : 165,
            background: draggedBook.color,
            color: '#fff',
            borderRadius: '4px 4px 0 0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            writingMode: draggedBook.face === 'spine' ? 'vertical-rl' : 'horizontal-tb',
            textOrientation: 'mixed',
            fontSize: draggedBook.face === 'spine' ? 12 : 13,
            fontWeight: 600,
            padding: draggedBook.face === 'spine' ? '8px 2px' : 8,
            boxSizing: 'border-box',
            overflow: 'hidden',
            pointerEvents: 'none',
            zIndex: 1000,
            opacity: 0.9,
            boxShadow: '0 8px 20px rgba(0,0,0,0.4)',
            transform: 'scale(1.03)',
          }}
        >
          {draggedBook.title}
        </div>
      )}

      {/* --- Тест камеры --- */}
      <div style={{ marginTop: 24, padding: 12, background: '#fff', borderRadius: 8 }}>
        <h3 style={{ marginTop: 0 }}>Тест камеры</h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={startCameraTest} style={{ padding: '10px 16px', background: '#1976d2', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}>
            Включить камеру
          </button>
          {cameraStatus === 'running' && (
            <button onClick={stopCameraTest} style={{ padding: '10px 16px', background: '#777', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}>
              Выключить
            </button>
          )}
        </div>
        <p style={{ fontSize: 13, color: '#555' }}>Статус: {cameraStatus}</p>
        {cameraError && <p style={{ color: '#c62828', fontSize: 13 }}>Ошибка: {cameraError}</p>}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{ width: '100%', maxHeight: 300, background: '#000', borderRadius: 8, marginTop: 8, display: cameraStatus === 'running' ? 'block' : 'none' }}
        />
      </div>

      {showForm && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ background: '#fff', borderRadius: 10, padding: 20, width: '100%', maxWidth: 360 }}>
            <h2 style={{ marginTop: 0, fontSize: 18 }}>Добавить книгу</h2>
            <input placeholder="Название" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} style={{ width: '100%', padding: 8, marginBottom: 8, boxSizing: 'border-box' }} />
            <input placeholder="Автор" value={form.author} onChange={e => setForm({ ...form, author: e.target.value })} style={{ width: '100%', padding: 8, marginBottom: 8, boxSizing: 'border-box' }} />
            <input type="number" placeholder="Страниц" value={form.pages} onChange={e => setForm({ ...form, pages: e.target.value })} style={{ width: '100%', padding: 8, marginBottom: 8, boxSizing: 'border-box' }} />
            <input type="color" value={form.color} onChange={e => setForm({ ...form, color: e.target.value })} style={{ width: '100%', height: 40, marginBottom: 8, cursor: 'pointer' }} />
            <select value={form.shelf} onChange={e => setForm({ ...form, shelf: e.target.value })} style={{ width: '100%', padding: 8, marginBottom: 12, boxSizing: 'border-box' }}>
              {Array.from({ length: SHELVES }).map((_, i) => (
                <option key={i} value={i}>Полка {i + 1}</option>
              ))}
            </select>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={addBook} style={{ flex: 1, padding: 10, background: '#2e7d32', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}>Добавить</button>
              <button onClick={() => setShowForm(false)} style={{ flex: 1, padding: 10, background: '#eee', color: '#333', border: 'none', borderRadius: 6, cursor: 'pointer' }}>Отмена</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;