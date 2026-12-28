/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useSelector, useStore } from 'react-redux';
import { useTranslation } from 'react-i18next';

import api from '../../../api';
import selectors from '../../../selectors';
import Paths from '../../../constants/Paths';
import PageChromeContext from '../PageChromeContext';
import { getAuthHeaders } from '../../../embed/credential';

import styles from './ReferencePicker.module.scss';

const SEARCH_DELAY = 250;
const WIDTH = 320;
const HEIGHT = 320;

// Search box at the cursor to choose the card or board a "/card" or "/board" refers to
const ReferencePicker = React.memo(({ type, projectId, rect, isDocked, onSelect, onClose }) => {
  const boards = useSelector(selectors.selectReferenceBoards);
  const store = useStore();
  const [t] = useTranslation();
  const { popupNode } = useContext(PageChromeContext);

  const [search, setSearch] = useState('');
  const [cards, setCards] = useState(null); // null while searching
  const [activeIndex, setActiveIndex] = useState(0);

  const wrapperRef = useRef(null);
  const listRef = useRef(null);

  const cleanSearch = search.trim();
  const isCard = type === 'card';

  useEffect(() => {
    if (!isCard) {
      return undefined;
    }

    let isStale = false;
    setCards(null);

    const timeout = setTimeout(async () => {
      let items = [];

      try {
        ({ items } = await api.searchCardReferences(
          {
            projectId,
            ...(cleanSearch && { search: cleanSearch }),
          },
          getAuthHeaders(selectors.selectAccessToken(store.getState())),
        ));
      } catch {
        /* empty: nothing to choose */
      }

      if (!isStale) {
        setCards(items);
      }
    }, SEARCH_DELAY);

    return () => {
      isStale = true;
      clearTimeout(timeout);
    };
  }, [isCard, cleanSearch, projectId, store]);

  const items = useMemo(() => {
    if (isCard) {
      return (cards || []).map((card) => ({
        id: card.id,
        name: card.name,
        context: [card.boardName, card.listName].filter(Boolean).join(' / '),
        path: Paths.CARDS.replace(':id', card.id),
      }));
    }

    const query = cleanSearch.toLowerCase();

    return boards
      .filter((board) => `${board.projectName} ${board.name}`.toLowerCase().includes(query))
      .sort((a, b) => (b.projectId === projectId) - (a.projectId === projectId))
      .map((board) => ({
        id: board.id,
        name: board.name,
        context: board.projectName,
        path: Paths.BOARDS.replace(':id', board.id),
      }));
  }, [isCard, cards, boards, cleanSearch, projectId]);

  useEffect(() => {
    setActiveIndex(0);
  }, [cleanSearch, cards]);

  useEffect(() => {
    const element = listRef.current && listRef.current.children[activeIndex];

    if (element) {
      element.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  useEffect(() => {
    const handleMouseDown = (event) => {
      if (!wrapperRef.current.contains(event.target)) {
        onClose(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [onClose]);

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
    } else if (event.key === 'Enter') {
      event.preventDefault();

      if (items[activeIndex]) {
        onSelect(items[activeIndex]);
      }
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();

      if (items.length > 0) {
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setActiveIndex((index) => (index + step + items.length) % items.length);
      }
    }
  };

  // Under the cursor, or above it when there is no room below
  const isAbove = rect.bottom + HEIGHT > window.innerHeight && rect.top > HEIGHT;

  const node = (
    <div
      ref={wrapperRef}
      className={classNames(styles.wrapper, isDocked && styles.docked)}
      data-testid="page-reference-picker"
      // Docked (the embedded page): the styles keep it in the area above the keyboard
      style={
        isDocked
          ? undefined
          : {
              left: Math.max(8, Math.min(rect.left, window.innerWidth - WIDTH - 8)),
              ...(isAbove
                ? { bottom: window.innerHeight - rect.top + 4 }
                : { top: rect.bottom + 4 }),
            }
      }
    >
      <input
        autoFocus // eslint-disable-line jsx-a11y/no-autofocus
        className={styles.input}
        value={search}
        maxLength={128}
        placeholder={t(isCard ? 'common.searchCards' : 'common.searchBoards')}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      <div ref={listRef} className={styles.items}>
        {items.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={classNames(styles.item, index === activeIndex && styles.itemActive)}
            onMouseMove={() => setActiveIndex(index)}
            onClick={() => onSelect(item)}
          >
            <span className={styles.name}>{item.name}</span>
            <span className={styles.context}>{item.context}</span>
          </button>
        ))}
      </div>
      {items.length === 0 && (!isCard || cards) && (
        <div className={styles.empty}>{t(isCard ? 'common.noCardsFound' : 'common.noBoards')}</div>
      )}
    </div>
  );

  // Not inside the scrolling editor area: iOS clips what is in there, fixed or not
  return isDocked && popupNode ? createPortal(node, popupNode) : node;
});

ReferencePicker.propTypes = {
  type: PropTypes.oneOf(['card', 'board']).isRequired,
  projectId: PropTypes.string,
  rect: PropTypes.shape({
    top: PropTypes.number.isRequired,
    bottom: PropTypes.number.isRequired,
    left: PropTypes.number.isRequired,
  }).isRequired,
  isDocked: PropTypes.bool,
  onSelect: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

ReferencePicker.defaultProps = {
  projectId: undefined,
  isDocked: false,
};

export default ReferencePicker;
