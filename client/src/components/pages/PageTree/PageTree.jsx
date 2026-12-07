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
import { Icon } from 'semantic-ui-react';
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
import { EMPTY_PAGE_PERMISSIONS } from '../../../utils/page-permissions';
import { groupRootIdsByBoard, resolveRootDropIndex } from '../../../utils/page-board-groups';
import DroppableTypes from '../../../constants/DroppableTypes';
import { makeSelectBoardIdByRootPageId, makeSelectBoardNameById } from '../selectors';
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

  const selectPermissionsByPageId = useMemo(
    () => selectors.makeSelectCurrentUserPermissionsByPageIdForProject(),
    [],
  );

  const selectGrantedPageIds = useMemo(
    () => selectors.makeSelectCurrentUserGrantedPageIdsByProjectId(),
    [],
  );

  const selectBoardIdByRootPageId = useMemo(() => makeSelectBoardIdByRootPageId(), []);
  const selectBoardNameById = useMemo(() => makeSelectBoardNameById(), []);

  const pages = useSelector((state) => selectPagesForTree(state, projectId), shallowEqual);

  const boardIdByPageId = useSelector(
    (state) => selectBoardIdByRootPageId(state, projectId),
    shallowEqual,
  );

  const boardNameById = useSelector(
    (state) => selectBoardNameById(state, projectId),
    shallowEqual,
  );

  const grantedPageIds = useSelector(
    (state) => selectGrantedPageIds(state, projectId),
    shallowEqual,
  );

  const permissionsByPageId = useSelector(
    (state) => selectPermissionsByPageId(state, projectId),
    shallowEqual,
  );

  const canCreateRoot = useSelector((state) =>
    selectors.selectCanCurrentUserCreateRootPage(state, projectId),
  );

  const dispatch = useDispatch();
  const [t] = useTranslation();
  const [expandedIds, setExpandedIds] = useState(() => readExpandedIds(projectId));
  const [draggingId, setDraggingId] = useState(null);

  const positionTree = useMemo(() => buildPageTree(pages), [pages]);

  // Root pages are listed under their board (General when there is none)
  const groups = useMemo(
    () => groupRootIdsByBoard(positionTree.rootIds, boardIdByPageId, boardNameById),
    [positionTree, boardIdByPageId, boardNameById],
  );

  const tree = useMemo(
    () => ({
      ...positionTree,
      rootIds: groups.flatMap((group) => group.rootIds),
    }),
    [positionTree, groups],
  );

  const groupNameByFirstRootId = useMemo(
    () => Object.fromEntries(groups.map((group) => [group.rootIds[0], group.name])),
    [groups],
  );

  const groupKeyByRootId = useMemo(() => {
    const result = {};

    groups.forEach((group) => {
      group.rootIds.forEach((id) => {
        result[id] = group.key;
      });
    });

    return result;
  }, [groups]);

  const grantedPageIdsSet = useMemo(() => new Set(grantedPageIds), [grantedPageIds]);

  const getPermissions = useCallback(
    (id) => permissionsByPageId[id] || EMPTY_PAGE_PERMISSIONS,
    [permissionsByPageId],
  );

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

      const permissions = getPermissions(id);

      if (!permissions.canWrite) {
        return false;
      }

      if (parentId === null) {
        // Making a page root needs managing it and creating root pages.
        return (!page.parentId || permissions.canManage) && canCreateRoot;
      }

      if (!getPermissions(parentId).canWrite) {
        return false;
      }

      // Moving a page to another tree changes its inherited permissions: needs managing it.
      const getRootId = (pageId) => getAncestorIds(tree, pageId)[0] || pageId;

      return getRootId(id) === getRootId(parentId) || permissions.canManage;
    },
    [tree, canCreateRoot, getPermissions],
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

      const resolved = resolvePageDrop(dragItems, source.index, destination.index);
      const { parentId } = resolved;
      let { index } = resolved;

      if (parentId === null) {
        // The displayed order of root pages is grouped by board: translate the drop into the
        // position order, and keep root pages inside their group (the board is not changed here).
        const movedPage = positionTree.pageById[draggableId];
        const isMovedRoot = !movedPage.parentId || !positionTree.pageById[movedPage.parentId];

        const rootIndex = resolveRootDropIndex({
          displayRootIds: tree.rootIds.filter((id) => id !== draggableId),
          displayIndex: index,
          positionRootIds: positionTree.rootIds.filter((id) => id !== draggableId),
          groupKeyById: groupKeyByRootId,
          movedGroupKey: isMovedRoot ? groupKeyByRootId[draggableId] : null,
        });

        if (rootIndex === null) {
          return;
        }

        index = rootIndex;
      }

      if (canMoveTo(draggableId, parentId)) {
        dispatch(entryActions.movePage(draggableId, parentId, index));
      }
    },
    [canMoveTo, updateExpandedIds, positionTree, tree, groupKeyByRootId, dispatch],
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
              <React.Fragment key={item.id}>
                {groupNameByFirstRootId[item.id] !== undefined && (
                  <div className={styles.groupHeader}>
                    <Icon fitted name="columns" className={styles.groupIcon} />
                    <span className={styles.groupName}>
                      {groupNameByFirstRootId[item.id] || t('common.general')}
                    </span>
                  </div>
                )}
                <Item
                  id={item.id}
                  index={index}
                  name={tree.pageById[item.id].name}
                  depth={item.depth}
                  hasChildren={item.hasChildren}
                  isExpanded={item.isExpanded}
                  isActive={item.id === currentPageId}
                  isPersisted={tree.pageById[item.id].isPersisted}
                  canEdit={
                    getPermissions(item.id).canWrite ||
                    getPermissions(item.id).canDelete ||
                    grantedPageIdsSet.has(item.id)
                  }
                  canDrag={getPermissions(item.id).canWrite}
                  onToggle={handleToggle}
                  onChildCreate={handleChildCreate}
                  onNavigate={onNavigate}
                />
              </React.Fragment>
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
