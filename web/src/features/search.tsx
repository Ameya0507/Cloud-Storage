import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Search } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal, NodeIcon } from '../components/ui';
import { api } from '../lib/service';

export function SearchDialog({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('');
  const [debounced, setDebounced] = useState('');
  const [index, setIndex] = useState(-1);
  const listId = useId();
  const navigate = useNavigate();
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(text.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [text]);
  const suggestions = useQuery({
    queryKey: ['search', 'suggestions', debounced], enabled: Boolean(debounced) && text.trim() === debounced,
    queryFn: ({ signal }) => api.search(debounced, undefined, undefined, 8, signal),
  });
  const items = text.trim() === debounced ? suggestions.data?.items ?? [] : [];
  const option = items[index];
  function showResults(event?: FormEvent) {
    event?.preventDefault();
    if (!text.trim()) return;
    navigate(`/search?${new URLSearchParams({ q: text.trim() })}`);
    onClose();
  }
  return <Modal title="Find a file" className="search-dialog" onClose={onClose}>
    <form onSubmit={showResults}>
      <div className="search-field"><Search size={22} aria-hidden="true" /><input placeholder="Search filenames and extensions" autoFocus
        aria-label="Search filenames and extensions" value={text} role="combobox" aria-autocomplete="list" aria-expanded={Boolean(items.length)}
        aria-controls={items.length ? listId : undefined} aria-activedescendant={option ? `${listId}-${option.id}` : undefined}
        onChange={event => { setText(event.target.value); setIndex(-1); }}
        onKeyDown={event => {
          if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && items.length) {
            event.preventDefault();
            setIndex(event.key === 'ArrowDown' ? (index + 1) % items.length : index <= 0 ? items.length - 1 : index - 1);
          } else if (event.key === 'Enter' && option?.kind === 'FOLDER') {
            event.preventDefault();
            navigate(`/drive/${option.id}`);
            onClose();
          } else if (event.key === 'Enter' && option) {
            event.preventDefault();
            navigate(`/search?${new URLSearchParams({ q: option.name })}`);
            onClose();
          }
        }} /></div>
      {items.length ? <ul className="suggestions" id={listId} role="listbox" aria-label="Matching filenames">
        {items.map((item, position) => <li key={item.id} id={`${listId}-${item.id}`} role="option" aria-selected={position === index}
          onMouseDown={event => event.preventDefault()} onMouseMove={() => setIndex(position)} onClick={() => {
            navigate(item.kind === 'FOLDER' ? `/drive/${item.id}` : `/search?${new URLSearchParams({ q: item.name })}`);
            onClose();
          }}><NodeIcon item={item} size={20} /><span>{item.name}</span><ArrowRight size={16} aria-hidden="true" /></li>)}
      </ul> : <div className="search-empty muted" role="status">{!text.trim() ? 'Matches names and extensions in Files.' :
        suggestions.isError ? 'Suggestions unavailable. Try the full results.' : suggestions.isFetching || text.trim() !== debounced ? 'Searching…' : 'No matching files or folders.'}</div>}
      <div className="dialog-actions"><button type="submit" className="button primary" disabled={!text.trim()}>View all results <ArrowRight size={16} /></button></div>
    </form>
  </Modal>;
}
