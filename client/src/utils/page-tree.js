/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const compareIds = (a, b) => {
  if (a.length !== b.length) {
    return a.length - b.length;
  }

  if (a === b) {
    return 0;
  }

  return a < b ? -1 : 1;
};

export const comparePages = (a, b) => a.position - b.position || compareIds(a.id, b.id);

/*
 * Builds a tree index from a flat list of pages ({ id, parentId, position }).
 * Pages whose parent is not in the list are treated as roots, so a partial
 * list (e.g. only some sub-pages are accessible) still renders.
 */
export const buildPageTree = (pages) => {
  const pageById = {};

  pages.forEach((page) => {
    pageById[page.id] = page;
  });

  const childrenByParentId = {};
  const roots = [];

  pages.forEach((page) => {
    if (page.parentId && pageById[page.parentId] && page.parentId !== page.id) {
      if (!childrenByParentId[page.parentId]) {
        childrenByParentId[page.parentId] = [];
      }

      childrenByParentId[page.parentId].push(page);
    } else {
      roots.push(page);
    }
  });

  roots.sort(comparePages);

  Object.values(childrenByParentId).forEach((children) => {
    children.sort(comparePages);
  });

  return {
    pageById,
    rootIds: roots.map((page) => page.id),
    childIdsByParentId: Object.fromEntries(
      Object.entries(childrenByParentId).map(([parentId, children]) => [
        parentId,
        children.map((page) => page.id),
      ]),
    ),
  };
};

export const getDescendantIds = (tree, id) => {
  const result = new Set();
  const stack = [...(tree.childIdsByParentId[id] || [])];

  while (stack.length > 0) {
    const childId = stack.pop();

    if (!result.has(childId)) {
      result.add(childId);
      stack.push(...(tree.childIdsByParentId[childId] || []));
    }
  }

  return result;
};

export const getAncestorIds = (tree, id) => {
  const result = [];
  const visitedIds = new Set([id]);

  let page = tree.pageById[id];

  while (page && page.parentId && tree.pageById[page.parentId]) {
    if (visitedIds.has(page.parentId)) {
      break;
    }

    visitedIds.add(page.parentId);
    result.unshift(page.parentId);
    page = tree.pageById[page.parentId];
  }

  return result;
};

/*
 * Turns the tree into the list of visible rows. A page's children are only
 * listed when the page is in `expandedIds`. `collapsedId` hides the subtree
 * of one page (used for the page being dragged).
 */
export const flattenPageTree = (tree, expandedIds, collapsedId) => {
  const items = [];

  const visit = (ids, depth, parentId) => {
    ids.forEach((id) => {
      const childIds = tree.childIdsByParentId[id] || [];
      const isExpanded = expandedIds.has(id) && id !== collapsedId;

      items.push({
        id,
        depth,
        parentId,
        hasChildren: childIds.length > 0,
        isExpanded,
      });

      if (isExpanded) {
        visit(childIds, depth + 1, id);
      }
    });
  };

  visit(tree.rootIds, 0, null);

  return items;
};

/*
 * Resolves a drop in the flat list into a new parent and an index among the
 * new siblings (the moved page excluded). The dropped page takes the parent
 * of the row that ends up right below it, so dropping just under an expanded
 * page makes it that page's first child. At the very end of the list it
 * becomes the next sibling of the row above. Nesting under a leaf (or as the
 * last child) is done by dropping onto a row instead (see combine).
 */
export const resolvePageDrop = (items, sourceIndex, destinationIndex) => {
  const movedItem = items[sourceIndex];
  const rest = items.filter((_, index) => index !== sourceIndex);

  const above = rest[destinationIndex - 1];
  const below = rest[destinationIndex];

  let parentId;
  let anchorId;
  let isAfterAnchor;

  if (below) {
    parentId = below.parentId;
    anchorId = below.id;
    isAfterAnchor = false;
  } else if (above) {
    parentId = above.parentId;
    anchorId = above.id;
    isAfterAnchor = true;
  } else {
    return {
      id: movedItem.id,
      parentId: null,
      index: 0,
    };
  }

  const siblingIds = rest.filter((item) => item.parentId === parentId).map((item) => item.id);
  const anchorIndex = siblingIds.indexOf(anchorId);

  return {
    id: movedItem.id,
    parentId,
    index: anchorIndex + (isAfterAnchor ? 1 : 0),
  };
};

export const isValidPageParent = (tree, id, parentId) => {
  if (parentId === null) {
    return true;
  }

  if (parentId === id) {
    return false;
  }

  return !getDescendantIds(tree, id).has(parentId);
};
