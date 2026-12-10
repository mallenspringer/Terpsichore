import { useState, useMemo, useEffect, useRef } from 'react';
import {
  ALL_MODULES,
  CATEGORIES,
  CATEGORY_COLORS,
  PURPOSE_TAGS,
  CategoryType,
  ModuleEntry,
  BankConfig,
  PurposeTagId,
  filterModules,
  getPurposeTagCounts,
  saveBankConfig,
  DEFAULT_BANK_CONFIG
} from './moduleRegistry';
import './MasterCatalogModal.css';

interface MasterCatalogModalProps {
  isOpen: boolean;
  onClose: () => void;
  bankConfig: BankConfig;
  onUpdateBankConfig: (config: BankConfig) => void;
  activeLayerId: string | null;
  onAddModuleToLayer: (mod: ModuleEntry) => void;
  initialCategory?: CategoryType | 'All';
}

const PURPOSE_BY_ID = new Map(PURPOSE_TAGS.map(p => [p.id, p]));

export function MasterCatalogModal({
  isOpen,
  onClose,
  bankConfig,
  onUpdateBankConfig,
  activeLayerId,
  onAddModuleToLayer,
  initialCategory = 'All'
}: MasterCatalogModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryType | 'All'>(initialCategory);
  const [selectedPurposes, setSelectedPurposes] = useState<PurposeTagId[]>([]);
  const [tagMatchMode, setTagMatchMode] = useState<'any' | 'all'>('any');
  const [density, setDensity] = useState<'detailed' | 'compact'>('detailed');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Reset state when opened
  useEffect(() => {
    if (isOpen) {
      setSelectedCategory(initialCategory);
      setSearchQuery('');
      setSelectedPurposes([]);
      setTagMatchMode('any');
      setHighlightedIndex(0);
    }
  }, [isOpen, initialCategory]);

  // Base pool for live purpose tag counts (respects search + category)
  const basePool = useMemo(
    () => filterModules(ALL_MODULES, { query: searchQuery, category: selectedCategory }),
    [searchQuery, selectedCategory]
  );

  const purposeCounts = useMemo(() => getPurposeTagCounts(basePool), [basePool]);

  const filteredModules = useMemo(
    () =>
      filterModules(ALL_MODULES, {
        query: searchQuery,
        category: selectedCategory,
        purposeTags: selectedPurposes,
        matchMode: tagMatchMode,
      }),
    [searchQuery, selectedCategory, selectedPurposes, tagMatchMode]
  );

  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchQuery, selectedCategory, selectedPurposes, tagMatchMode]);

  // Keyboard navigation: Esc, ArrowUp/ArrowDown, Enter
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (filteredModules.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex(idx => {
          const next = (idx + 1) % filteredModules.length;
          itemRefs.current[next]?.scrollIntoView({ block: 'nearest' });
          return next;
        });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex(idx => {
          const next = (idx - 1 + filteredModules.length) % filteredModules.length;
          itemRefs.current[next]?.scrollIntoView({ block: 'nearest' });
          return next;
        });
      } else if (e.key === 'Enter' && activeLayerId) {
        const target = filteredModules[highlightedIndex];
        if (target) {
          e.preventDefault();
          onAddModuleToLayer(target);
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, filteredModules, highlightedIndex, activeLayerId, onAddModuleToLayer]);

  const pinnedIds = useMemo(() => {
    const set = new Set<string>();
    for (const cat of CATEGORIES) {
      bankConfig[cat]?.order.forEach(id => set.add(id));
    }
    return set;
  }, [bankConfig]);

  const togglePurpose = (pid: PurposeTagId) => {
    setSelectedPurposes(prev =>
      prev.includes(pid) ? prev.filter(t => t !== pid) : [...prev, pid]
    );
  };

  const togglePin = (mod: ModuleEntry) => {
    const cat = mod.category;
    const catConfig = bankConfig[cat] || { order: [], sort: 'custom' };
    const isIn = catConfig.order.includes(mod.id);

    const nextOrder = isIn
      ? catConfig.order.filter(id => id !== mod.id)
      : [...catConfig.order, mod.id];

    const nextConfig: BankConfig = {
      ...bankConfig,
      [cat]: {
        ...catConfig,
        order: nextOrder
      }
    };
    onUpdateBankConfig(nextConfig);
    saveBankConfig(nextConfig);
  };

  const handleResetDefaults = () => {
    if (window.confirm('Reset Module Bank to the default curated loadout?')) {
      const reset = JSON.parse(JSON.stringify(DEFAULT_BANK_CONFIG));
      onUpdateBankConfig(reset);
      saveBankConfig(reset);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="catalog-backdrop" onClick={onClose}>
      <div className="catalog-dialog" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="catalog-header">
          <div className="catalog-header-title">
            <span className="catalog-icon">📚</span>
            <h2>MASTER MODULE CATALOG</h2>
            <span className="catalog-count-pill">{ALL_MODULES.length} Available</span>
          </div>
          <div className="catalog-header-actions">
            <button
              type="button"
              className={`catalog-density-btn ${density === 'compact' ? 'active' : ''}`}
              onClick={() => setDensity(d => (d === 'detailed' ? 'compact' : 'detailed'))}
              title="Toggle between Detailed list and Compact grid"
            >
              {density === 'detailed' ? '⊞ Compact' : '☰ Detailed'}
            </button>
            <button className="catalog-close-btn" onClick={onClose} title="Close (Esc)">
              ✕
            </button>
          </div>
        </div>

        {/* Search, Purpose Tags & Category Toolbar */}
        <div className="catalog-toolbar">
          <div className="catalog-search-box">
            <span className="catalog-search-icon">🔍</span>
            <input
              type="text"
              autoFocus
              placeholder="Search by module name, purpose (e.g. 'analog', 'audio'), tags, or description..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button className="catalog-clear-search" onClick={() => setSearchQuery('')}>
                ✕
              </button>
            )}
          </div>

          <div className="catalog-purpose-bar">
            {PURPOSE_TAGS.map(tag => {
              const active = selectedPurposes.includes(tag.id);
              const count = purposeCounts[tag.id] ?? 0;
              return (
                <button
                  key={tag.id}
                  type="button"
                  className={`catalog-purpose-chip ${active ? 'active' : ''}`}
                  style={
                    active
                      ? { borderColor: tag.color, background: `${tag.color}22`, color: tag.color }
                      : undefined
                  }
                  onClick={() => togglePurpose(tag.id)}
                  title={tag.description}
                >
                  <span>{tag.icon}</span>
                  <span>{tag.label}</span>
                  <span className="purpose-count">{count}</span>
                </button>
              );
            })}
            {selectedPurposes.length >= 2 && (
              <button
                type="button"
                className="catalog-purpose-mode"
                onClick={() => setTagMatchMode(m => (m === 'any' ? 'all' : 'any'))}
                title="Switch between matching ANY selected tag or ALL selected tags"
              >
                Match: {tagMatchMode.toUpperCase()}
              </button>
            )}
            {selectedPurposes.length > 0 && (
              <button
                type="button"
                className="catalog-purpose-clear"
                onClick={() => setSelectedPurposes([])}
              >
                Clear tags
              </button>
            )}
          </div>

          <div className="catalog-category-tabs">
            <button
              className={`cat-tab ${selectedCategory === 'All' ? 'active' : ''}`}
              onClick={() => setSelectedCategory('All')}
            >
              All ({ALL_MODULES.length})
            </button>
            {CATEGORIES.map(cat => {
              const count = ALL_MODULES.filter(m => m.category === cat).length;
              const color = CATEGORY_COLORS[cat];
              return (
                <button
                  key={cat}
                  className={`cat-tab ${selectedCategory === cat ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat)}
                  style={{
                    borderBottomColor: selectedCategory === cat ? color : 'transparent',
                    color: selectedCategory === cat ? color : undefined
                  }}
                >
                  <span className="cat-dot" style={{ background: color }} />
                  {cat} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Module List / Compact Grid */}
        <div className={`catalog-list ${density === 'compact' ? 'compact' : ''}`}>
          {filteredModules.length === 0 ? (
            <div className="catalog-empty">
              No modules match the active filters. Try clearing a purpose tag or search query.
            </div>
          ) : (
            filteredModules.map((mod, idx) => {
              const isPinned = pinnedIds.has(mod.id);
              const catColor = CATEGORY_COLORS[mod.category];
              const isHighlighted = idx === highlightedIndex;

              if (density === 'compact') {
                return (
                  <div
                    key={mod.id}
                    ref={el => { itemRefs.current[idx] = el; }}
                    className={`catalog-grid-card ${isHighlighted ? 'highlighted' : ''}`}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                  >
                    <div className="catalog-grid-top">
                      <span className="catalog-grid-glyph">{mod.glyph === 'RGB_STRIPES' ? '🌈' : mod.glyph}</span>
                      <div className="catalog-grid-titles">
                        <span className="mod-label">{mod.label}</span>
                        <span
                          className="cat-badge"
                          style={{ background: `${catColor}20`, color: catColor, borderColor: `${catColor}50` }}
                        >
                          {mod.category}
                        </span>
                      </div>
                      <button
                        type="button"
                        className={`btn-pin compact ${isPinned ? 'pinned' : ''}`}
                        onClick={() => togglePin(mod)}
                        title={isPinned ? 'Remove from Sidebar Bank' : 'Pin to Sidebar Bank'}
                      >
                        {isPinned ? '★' : '☆'}
                      </button>
                    </div>
                    <div className="catalog-grid-desc" title={mod.tooltip}>{mod.tooltip}</div>
                    <div className="catalog-grid-footer">
                      <div className="catalog-grid-purposes">
                        {mod.purposes.slice(0, 3).map(pid => {
                          const p = PURPOSE_BY_ID.get(pid);
                          if (!p) return null;
                          return (
                            <span
                              key={pid}
                              className="purpose-pill"
                              style={{ borderColor: `${p.color}55`, color: p.color }}
                              onClick={() => togglePurpose(pid)}
                            >
                              {p.icon} {p.shortLabel}
                            </span>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        className="btn-add-layer compact"
                        disabled={!activeLayerId}
                        onClick={() => {
                          onAddModuleToLayer(mod);
                          onClose();
                        }}
                      >
                        + Add
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={mod.id}
                  ref={el => { itemRefs.current[idx] = el; }}
                  className={`catalog-row ${isHighlighted ? 'highlighted' : ''}`}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                >
                  <div className="catalog-row-icon" style={{ borderColor: `${catColor}55` }}>
                    {mod.glyph === 'RGB_STRIPES' ? (
                      <div className="rgb-stripes-icon small">
                        <div className="stripe red" />
                        <div className="stripe green" />
                        <div className="stripe blue" />
                      </div>
                    ) : (
                      <span className="glyph-char">{mod.glyph}</span>
                    )}
                  </div>

                  <div className="catalog-row-info">
                    <div className="catalog-row-title-line">
                      <span className="mod-label">{mod.label}</span>
                      <span className="mod-id-sub">({mod.id})</span>
                      <span
                        className="cat-badge"
                        style={{ background: `${catColor}20`, color: catColor, borderColor: `${catColor}50` }}
                      >
                        {mod.category}
                      </span>
                    </div>
                    <div className="mod-desc">{mod.tooltip}</div>
                    <div className="mod-tags">
                      {mod.purposes.map(pid => {
                        const p = PURPOSE_BY_ID.get(pid);
                        if (!p) return null;
                        return (
                          <span
                            key={pid}
                            className="purpose-pill"
                            style={{ borderColor: `${p.color}55`, color: p.color }}
                            onClick={() => togglePurpose(pid)}
                            title={`Filter by ${p.label}`}
                          >
                            {p.icon} {p.shortLabel}
                          </span>
                        );
                      })}
                      {mod.tags.map(tag => (
                        <span
                          key={tag}
                          className="tag-pill"
                          onClick={() => setSearchQuery(tag)}
                          title={`Search for '${tag}'`}
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="catalog-row-actions">
                    <button
                      className={`btn-pin ${isPinned ? 'pinned' : ''}`}
                      onClick={() => togglePin(mod)}
                      title={isPinned ? 'Remove from Sidebar Bank' : 'Pin to Sidebar Bank'}
                    >
                      {isPinned ? '★ In Bank' : '☆ + Bank'}
                    </button>
                    <button
                      className="btn-add-layer"
                      disabled={!activeLayerId}
                      onClick={() => {
                        onAddModuleToLayer(mod);
                        onClose();
                      }}
                      title={activeLayerId ? `Add ${mod.label} directly to active layer` : 'Select a layer to add'}
                    >
                      + Add to Layer
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="catalog-footer">
          <div className="catalog-footer-left">
            Showing {filteredModules.length} of {ALL_MODULES.length} modules · ↑↓ navigate · Enter add
            {!activeLayerId && <span className="layer-hint"> (Select a layer to enable "+ Add to Layer")</span>}
          </div>
          <button className="btn-reset-defaults" onClick={handleResetDefaults}>
            ↺ Reset Bank to Default Loadout
          </button>
        </div>
      </div>
    </div>
  );
}
