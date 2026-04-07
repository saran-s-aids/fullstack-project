import { useState, useMemo, useEffect, useRef, useContext } from 'react';
import { AuthContext } from '../context/AuthContext';

const FILTERS     = ['All', 'Active', 'Completed'];
const PRIORITIES  = ['low', 'medium', 'high'];
const CATEGORIES  = ['Personal', 'Work', 'Shopping', 'Health', 'Other'];
const CAT_ICONS   = { Personal: '👤', Work: '💼', Shopping: '🛒', Health: '❤️', Other: '📌' };
const PRI_LABELS  = { low: '🟢 Low', medium: '🟡 Medium', high: '🔴 High' };
const PRI_COLOR   = { low: 'var(--accent-green)', medium: 'var(--accent-yellow)', high: 'var(--accent-red)' };

const MOTIVATIONS = [
  { text: "Don't count the days, make the days count.", author: "Muhammad Ali" },
  { text: "Your limit it's only you.", author: "Unknown" },
  { text: "Focus on being productive instead of busy.", author: "Tim Ferriss" },
  { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
];

function formatRelative(ts) {
  if (!ts) return '';
  const diff = (Date.now() - new Date(ts).getTime()) / 1000;
  if (diff < 60)    return 'just now';
  if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatDue(dateStr) {
  if (!dateStr) return null;
  const d    = new Date(dateStr);
  const now  = new Date(); now.setHours(0,0,0,0);
  const diff = Math.round((d - now) / 86400000);
  if (diff < 0)   return { label: `Overdue by ${Math.abs(diff)}d`, cls: 'overdue' };
  if (diff === 0) return { label: 'Due today',  cls: 'today' };
  if (diff === 1) return { label: 'Due tomorrow', cls: 'soon' };
  return { label: `Due in ${diff}d`, cls: 'future' };
}

function TodoItem({ todo, onToggle, onDelete, onEdit, dragHandlers }) {
  const [editMode, setEditMode] = useState(false);
  const [editText, setEditText] = useState(todo.title);
  const inputRef = useRef(null);
  useEffect(() => { if (editMode) inputRef.current?.focus(); }, [editMode]);
  const saveEdit = () => {
    const t = editText.trim();
    if (t && t !== todo.title) onEdit(todo._id, t);
    setEditMode(false);
  };
  const due = formatDue(todo.dueDate);

  return (
    <li className={`todo-item ${todo.completed ? 'completed' : ''}`} draggable {...dragHandlers}>
      <span className="priority-dot" style={{ background: PRI_COLOR[todo.priority] }} title={todo.priority} />
      <div className={`custom-checkbox ${todo.completed ? 'checked' : ''}`} role="checkbox" tabIndex={0} onClick={() => onToggle(todo._id, todo.completed)}>
        {todo.completed && <span className="check-icon">✓</span>}
      </div>
      {editMode ? (
        <input ref={inputRef} className="edit-input" value={editText} onChange={e => setEditText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEditMode(false); }} onBlur={saveEdit} />
      ) : (
        <div className="todo-content" onDoubleClick={() => !todo.completed && setEditMode(true)}>
          <span className="todo-text">{todo.title}</span>
          <div className="todo-meta">
            <span className="cat-tag">{CAT_ICONS[todo.category]} {todo.category}</span>
            <span>·</span><span>{formatRelative(todo.createdAt)}</span>
            {due && <span className={`due-badge ${due.cls}`}>{due.label}</span>}
          </div>
        </div>
      )}
      {!editMode && (
        <div className="item-actions">
          <button className="icon-btn" title="Edit" onClick={() => setEditMode(true)}>✎</button>
          <button className="icon-btn" title="Delete" onClick={() => onDelete(todo._id)}>✕</button>
        </div>
      )}
    </li>
  );
}

export default function Dashboard() {
  const { user, logout, api } = useContext(AuthContext);
  
  const [todos, setTodos]       = useState([]);
  const [input, setInput]       = useState('');
  const [priority, setPriority] = useState('medium');
  const [category, setCategory] = useState('Personal');
  const [dueDate, setDueDate]   = useState('');
  
  const [filter, setFilter]     = useState('All');
  const [catFilter,setCatFilter]= useState('All');
  const [search, setSearch]     = useState('');
  const [sortBy, setSortBy]     = useState('newest');
  const [showForm, setShowForm] = useState(false);

  // Pomodoro State
  const [timeLeft, setTimeLeft] = useState(25 * 60);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const quote = useMemo(() => MOTIVATIONS[Math.floor(Math.random() * MOTIVATIONS.length)], []);

  useEffect(() => {
    let interval = null;
    if (isTimerRunning && timeLeft > 0) interval = setInterval(() => setTimeLeft(t => t - 1), 1000);
    else if (timeLeft === 0) setIsTimerRunning(false);
    return () => clearInterval(interval);
  }, [isTimerRunning, timeLeft]);

  const toggleTimer = () => setIsTimerRunning(!isTimerRunning);
  const resetTimer = () => { setIsTimerRunning(false); setTimeLeft(25 * 60); };

  // Fetch Tasks
  useEffect(() => {
    api.get('/tasks').then(res => setTodos(res.data)).catch(err => console.error('Failed fetch', err));
  }, [api]);

  const total = todos.length;
  const doneCount = todos.filter(t => t.completed).length;
  const activeCount = total - doneCount;
  const pct = total === 0 ? 0 : Math.round((doneCount / total) * 100);

  // Upcoming calculations
  const upcoming = useMemo(() => {
    const list = todos.filter(t => t.dueDate && !t.completed).map(t => ({ ...t, days: Math.round((new Date(t.dueDate) - new Date().setHours(0,0,0,0))/86400000) }));
    return list.sort((a,b) => a.days - b.days).slice(0, 3);
  }, [todos]);

  const filtered = useMemo(() => {
    let list = [...todos];
    if (search.trim()) list = list.filter(t => t.title.toLowerCase().includes(search.toLowerCase()));
    if (filter === 'Active') list = list.filter(t => !t.completed);
    if (filter === 'Completed') list = list.filter(t => t.completed);
    if (catFilter !== 'All') list = list.filter(t => t.category === catFilter);
    const pri = { high: 0, medium: 1, low: 2 };
    switch (sortBy) {
      case 'oldest': list.sort((a,b) => new Date(a.createdAt) - new Date(b.createdAt)); break;
      case 'priority': list.sort((a,b) => pri[a.priority] - pri[b.priority]); break;
      case 'due': list.sort((a,b) => (!a.dueDate ? 1 : !b.dueDate ? -1 : a.dueDate.localeCompare(b.dueDate))); break;
      default: list.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt)); break;
    }
    return list;
  }, [todos, filter, catFilter, search, sortBy]);

  const addTodo = async () => {
    if (!input.trim()) return;
    const payload = { title: input.trim(), priority, category, completed: false, ...(dueDate && {dueDate}) };
    try {
      const res = await api.post('/tasks', payload);
      setTodos(p => [res.data, ...p]);
      setInput(''); setDueDate(''); setShowForm(false);
    } catch (err) { console.error('Add failed', err); }
  };
  const toggleTodo = async (id, status) => { try { const res = await api.put(`/tasks/${id}`, { completed: !status }); setTodos(p => p.map(t => t._id === id ? res.data : t)); } catch(e){} };
  const deleteTodo = async (id) => { try { await api.delete(`/tasks/${id}`); setTodos(p => p.filter(t => t._id !== id)); } catch(e){} };
  const editTodo = async (id, title) => { try { const res = await api.put(`/tasks/${id}`, { title }); setTodos(p => p.map(t => t._id === id ? res.data : t)); } catch(e){} };

  return (
    <div className="app">
      <nav className="navbar">
        <div className="brand-badge"><span className="badge-dot"></span> TaskFlow Dashboard</div>
        <button onClick={logout} className="logout-btn">Log out</button>
      </nav>

      <header className="header">
        <h1>Welcome, {user?.name?.split(' ')[0] || 'User'}</h1>
        <p>Your beautiful, focused productivity hub.</p>
      </header>

      <div className="dashboard-grid">
        {/* LEFT COMPANION COLUMN */}
        <aside className="left-sidebar">
          {/* Productivity Insights */}
          <div className="widget-card">
            <h3 className="widget-title">📈 Productivity Insights</h3>
            <div className="insight-text"><span>Completion Rate</span><span>{pct}%</span></div>
            <div className="insight-bar"><div className="prog-bg"><div className="prog-fill" style={{width: `${pct}%`}}></div></div></div>
            <div style={{marginTop:'16px', fontSize:'0.85rem', color:'var(--text-secondary)'}}>
              <b>{doneCount}</b> tasks conquered. Keep the momentum going!
            </div>
          </div>

          {/* Pomodoro Timer */}
          <div className="widget-card pomodoro">
            <h3 className="widget-title" style={{justifyContent:'center'}}>⏱️ Focus Timer</h3>
            <div className="pom-time">
              {Math.floor(timeLeft / 60).toString().padStart(2, '0')}:
              {(timeLeft % 60).toString().padStart(2, '0')}
            </div>
            <div className="pom-controls">
              <button className={`pom-btn ${isTimerRunning?'':'primary'}`} onClick={toggleTimer}>{isTimerRunning ? 'Pause' : 'Start Focus'}</button>
              <button className="pom-btn" onClick={resetTimer}>Reset</button>
            </div>
          </div>
        </aside>

        {/* MAIN TASK COLUMN (CENTER) */}
        <main className="todo-card main-column">
          <div className="top-bar">
            <div className="search-wrap">
              <span className="search-icon">🔍</span>
              <input className="search-input" type="text" placeholder="Search tasks…" value={search} onChange={e => setSearch(e.target.value)} />
              {search && <button className="search-clear" onClick={() => setSearch('')}>✕</button>}
            </div>
            <select className="sort-select" value={sortBy} onChange={e => setSortBy(e.target.value)}>
              <option value="newest">↓ Newest</option>
              <option value="oldest">↑ Oldest</option>
              <option value="priority">⚡ Priority</option>
              <option value="due">📅 Due Date</option>
            </select>
          </div>

          <button className={`add-task-toggle ${showForm ? 'open' : ''}`} onClick={() => setShowForm(v => !v)}>
            {showForm ? 'Cancel' : '＋ Create New Task'}
          </button>

          {showForm && (
            <div className="add-form">
              <div className="input-area">
                <div className="input-wrapper">
                  <span className="input-icon">✏️</span>
                  <input className="todo-input" type="text" placeholder="What needs to be done?" value={input} autoFocus onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && addTodo()} />
                </div>
                <button className="add-btn" onClick={addTodo}>Add Task</button>
              </div>
              <div className="form-options">
                <div className="option-group"><label className="option-label">Priority</label><div className="option-pills">
                  {PRIORITIES.map(p => <button key={p} className={`priority-btn ${p} ${priority===p?'active':''}`} onClick={() => setPriority(p)}>{PRI_LABELS[p]}</button>)}
                </div></div>
                <div className="option-group"><label className="option-label">Category</label><div className="option-pills">
                  {CATEGORIES.map(c => <button key={c} className={`cat-btn ${category===c?'active':''}`} onClick={() => setCategory(c)}>{CAT_ICONS[c]} {c}</button>)}
                </div></div>
                <div className="option-group"><label className="option-label">Due Date (optional)</label>
                  <input type="date" className="date-input" value={dueDate} min={new Date().toISOString().slice(0,10)} onChange={e => setDueDate(e.target.value)} />
                </div>
              </div>
            </div>
          )}

          <div className="stats-bar">
            <div className="stat-item"><div className="stat-number">{total}</div><div className="stat-label">Total</div></div>
            <div className="stat-item"><div className="stat-number">{activeCount}</div><div className="stat-label">Active</div></div>
            <div className="stat-item"><div className="stat-number">{doneCount}</div><div className="stat-label">Done</div></div>
          </div>

          <div className="filter-tabs">
            {FILTERS.map(f => (
              <button key={f} className={`filter-tab ${filter===f?'active':''}`} onClick={() => setFilter(f)}>
                {f} <span className="tab-count">{f==='All'?total:f==='Active'?activeCount:doneCount}</span>
              </button>
            ))}
          </div>

          <div className="cat-filter-row">
            {['All', ...CATEGORIES].map(c => (
               <button key={c} className={`cat-filter-btn ${catFilter===c?'active':''}`} onClick={() => setCatFilter(c)}>{c !== 'All' ? CAT_ICONS[c] + ' ' : ''}{c}</button>
            ))}
          </div>

          <ul className="todo-list">
            {filtered.length === 0 ? (
              <li className="empty-state">
                <span className="empty-icon">{filter==='Completed'?'🎉':search?'🔍':'📋'}</span>
                <p>{search ? 'No matches' : filter==='Completed' ? 'No completed tasks' : filter==='Active' ? 'All caught up!' : 'No tasks yet'}</p>
              </li>
            ) : (
              filtered.map(todo => <TodoItem key={todo._id} todo={todo} onToggle={toggleTodo} onDelete={deleteTodo} onEdit={editTodo} />)
            )}
          </ul>
        </main>

        {/* RIGHT COMPANION COLUMN */}
        <aside className="right-sidebar">
          {/* Daily Motivation */}
          <div className="widget-card">
            <h3 className="widget-title">✨ Daily Motivation</h3>
            <p className="motivation-p">"{quote.text}"</p>
            <span className="motivation-author">— {quote.author}</span>
          </div>

          {/* Upcoming Tasks */}
          <div className="widget-card">
            <h3 className="widget-title">🔥 Upcoming Deadlines</h3>
            {upcoming.length > 0 ? (
              <div className="upcoming-list">
                {upcoming.map(t => (
                  <div key={t._id} className="upcoming-item">
                    {t.title}
                    <span className="upcoming-date">{t.days < 0 ? 'Overdue!' : t.days === 0 ? 'Today' : `In ${t.days} day(s)`}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{fontSize:'0.85rem', color:'var(--text-secondary)'}}>No approaching deadlines.</p>
            )}
          </div>
        </aside>

      </div>
    </div>
  );
}
