/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { flushSync } from 'react-dom';
import { shallowEqual, useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { DragDropContext, Droppable } from 'react-beautiful-dnd';
import { closePopup } from '../../../lib/popup';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import {
  buildPageTree,
  flattenPageTree,
  getAncestorIds,
  isValidPageParent,
  resolvePageDrop,
} from '../../../utils/page-tree';
import DroppableTypes from '../../../constants/DroppableTypes';
import Item from './Item';

import styles from './PageTree.module.scss';
import globalStyles from '../../../styles.module.scss';

const EXPANDED_KEY_PREFIX = 'planka.pages.tree.expanded.';

const readExpandedIds = (projectId) => {
  try {
    const value = JSON.parse(window.localStorage.getItem(`${EXPANDED_KEY_PREFIX}${projectId}`));
    return new Set(Array.isArray(value) ? value : []);
  } catch {
    return new Set();
  }
};

const writeExpandedIds = (projectId, expandedIds) => {
  try {
    window.localStorage.setItem(
      `${EXPANDED_KEY_PREFIX}${projectId}`,
      JSON.stringify([...expandedIds]),
    );
  } catch {
    /* empty */
  }
};

const PageTree = React.memo(({ projectId, currentPageId, onNavigate }) => {
  const selectPagesForTree = useMemo(() => selectors.makeSelectPagesForTreeByProjectId(), []);

  const selectEditablePageIds = useMemo(() => selectors.makeSelectEditablePageIdsByProjectId(), []);

  const pages = useSelector((state) => selectPagesForTree(state, projectId), shallowEqual);

  const editablePageIds = useSelector(
    (state) => selectEditablePageIds(state, projectId),
    shallowEqual,
  );

  const isManager = useSelector((state) =>
    selectors.selectIsCurrentUserManagerForProjectPages(state, projectId),
  );

  const dispatch = useDispatch();
  const [t] = useTranslation();
  const [expandedIds, setExpandedIds] = useState(() => readExpandedIds(projectId));
  const [draggingId, setDraggingId] = useState(null);

  const tree = useMemo(() => buildPageTree(pages), [pages]);
  const editablePageIdsSet = useMemo(() => new Set(editablePageIds), [editablePageIds]);

  const items = useMemo(
    () => flattenPageTree(tree, expandedIds, draggingId),
    [tree, expandedIds, draggingId],
  );

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const updateExpandedIds = useCallback(
    (updater) => {
      setExpandedIds((prevExpandedIds) => {
        const nextExpandedIds = updater(new Set(prevExpandedIds));
        writeExpandedIds(projectId, nextExpandedIds);
        return nextExpandedIds;
      });
    },
    [projectId],
  );

  useEffect(() => {
    if (!currentPageId) {
      return;
    }

    // Reveal the current page and its direct sub-pages.
    const ancestorIds = [...getAncestorIds(tree, currentPageId), currentPageId];

    if (ancestorIds.some((id) => !expandedIds.has(id))) {
      updateExpandedIds((nextExpandedIds) => {
        ancestorIds.forEach((id) => nextExpandedIds.add(id));
        return nextExpandedIds;
      });
    }
  }, [currentPageId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleToggle = useCallback(
    (id) => {
      updateExpandedIds((nextExpandedIds) => {
        if (nextExpandedIds.has(id)) {
          nextExpandedIds.delete(id);
        } else {
          nextExpandedIds.add(id);
        }

        return nextExpandedIds;
      });
    },
    [updateExpandedIds],
  );

  const handleChildCreate = useCallback(
    (parentId) => {
      updateExpandedIds((nextExpandedIds) => nextExpandedIds.add(parentId));
    },
    [updateExpandedIds],
  );

  // Hide the dragged page's subtree before rbd measures the list.
  const handleBeforeCapture = useCallback(({ draggableId }) => {
    flushSync(() => {
      setDraggingId(draggableId);
    });
  }, []);

  const handleDragStart = useCallback(() => {
    document.body.classList.add(globalStyles.dragging);
    closePopup();
  }, []);

  const canMoveTo = useCallback(
    (id, parentId) => {
      const page = tree.pageById[id];

      if (!page || !isValidPageParent(tree, id, parentId)) {
        return false;
      }

      // Making a root or nesting a root needs a project manager (or an admin).
      const isRoot = !page.parentId || !tree.pageById[page.parentId];

      if ((parentId === null || isRoot) && !isManager) {
        return false;
      }

      return parentId === null || editablePageIdsSet.has(parentId);
    },
    [tree, isManager, editablePageIdsSet],
  );

  const handleDragEnd = useCallback(
    ({ draggableId, source, destination, combine }) => {
      document.body.classList.remove(globalStyles.dragging);

      const dragItems = itemsRef.current;
      setDraggingId(null);

      if (combine) {
        const parentId = combine.draggableId;

        if (canMoveTo(draggableId, parentId)) {
          dispatch(entryActions.movePage(draggableId, parentId));
          updateExpandedIds((nextExpandedIds) => nextExpandedIds.add(parentId));
        }

        return;
      }

      if (!destination || source.index === destination.index) {
        return;
      }

      const { parentId, index } = resolvePageDrop(dragItems, source.index, destination.index);

      if (canMoveTo(draggableId, parentId)) {
        dispatch(entryActions.movePage(draggableId, parentId, index));
      }
    },
    [canMoveTo, updateExpandedIds, dispatch],
  );

  if (items.length === 0) {
    return <div className={styles.empty}>{t('common.noPagesYet')}</div>;
  }

  return (
    <DragDropContext
      onBeforeCapture={handleBeforeCapture}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <Droppable droppableId={`pages:${projectId}`} type={DroppableTypes.PAGE} isCombineEnabled>
        {({ innerRef, droppableProps, placeholder }) => (
          // eslint-disable-next-line react/jsx-props-no-spreading
          <div {...droppableProps} ref={innerRef} className={styles.items}>
            {items.map((item, index) => (
              <Item
                key={item.id}
                id={item.id}
                index={index}
                name={tree.pageById[item.id].name}
                depth={item.depth}
                hasChildren={item.hasChildren}
                isExpanded={item.isExpanded}
                isActive={item.id === currentPageId}
                isPersisted={tree.pageById[item.id].isPersisted}
                canEdit={editablePageIdsSet.has(item.id)}
                canDrag={
                  editablePageIdsSet.has(item.id) &&
                  (isManager || (!!item.parentId && editablePageIdsSet.has(item.parentId)))
                }
                onToggle={handleToggle}
                onChildCreate={handleChildCreate}
                onNavigate={onNavigate}
              />
            ))}
            {placeholder}
          </div>
        )}
      </Droppable>
    </DragDropContext>
  );
});

PageTree.propTypes = {
  projectId: PropTypes.string.isRequired,
  currentPageId: PropTypes.string,
  onNavigate: PropTypes.func,
};

PageTree.defaultProps = {
  currentPageId: undefined,
  onNavigate: undefined,
};

export default PageTree;
