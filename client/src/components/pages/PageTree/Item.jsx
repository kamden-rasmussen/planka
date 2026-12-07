/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { Link } from 'react-router';
import { Draggable } from 'react-beautiful-dnd';
import { Button, Icon } from 'semantic-ui-react';
import { usePopup } from '../../../lib/popup';

import Paths from '../../../constants/Paths';
import ActionsStep from './ActionsStep';

import styles from './Item.module.scss';

const INDENT = 18;

const Item = React.memo(
  ({
    id,
    index,
    name,
    depth,
    hasChildren,
    isExpanded,
    isActive,
    isPersisted,
    canEdit,
    canDrag,
    onToggle,
    onChildCreate,
    onNavigate,
  }) => {
    const handleToggleClick = useCallback(
      (event) => {
        event.preventDefault();
        event.stopPropagation();
        onToggle(id);
      },
      [id, onToggle],
    );

    const handleChildCreate = useCallback(() => {
      onChildCreate(id);
    }, [id, onChildCreate]);

    const ActionsPopup = usePopup(ActionsStep);

    return (
      <Draggable draggableId={id} index={index} isDragDisabled={!isPersisted || !canDrag}>
        {({ innerRef, draggableProps, dragHandleProps }, { isDragging, combineTargetFor }) => (
          <div
            {...draggableProps} // eslint-disable-line react/jsx-props-no-spreading
            {...dragHandleProps} // eslint-disable-line react/jsx-props-no-spreading
            ref={innerRef}
            className={styles.wrapper}
          >
            <div
              className={classNames(
                styles.row,
                isActive && styles.rowActive,
                isDragging && styles.rowDragging,
                combineTargetFor && styles.rowCombineTarget,
              )}
              style={{ paddingLeft: depth * INDENT + 2 }}
            >
              {hasChildren ? (
                <button
                  type="button"
                  aria-label={isExpanded ? 'Collapse' : 'Expand'}
                  aria-expanded={isExpanded}
                  className={styles.toggleButton}
                  onClick={handleToggleClick}
                >
                  <Icon
                    fitted
                    name="caret right"
                    className={classNames(
                      styles.toggleIcon,
                      isExpanded && styles.toggleIconExpanded,
                    )}
                  />
                </button>
              ) : (
                <span className={styles.togglePlaceholder} />
              )}
              {isPersisted ? (
                <Link
                  to={Paths.PAGE.replace(':id', id)}
                  title={name}
                  className={styles.link}
                  onClick={onNavigate}
                >
                  <Icon fitted name="file alternate outline" className={styles.pageIcon} />
                  <span className={styles.linkName}>{name}</span>
                </Link>
              ) : (
                <span className={classNames(styles.link, styles.linkPending)}>
                  <Icon fitted name="file alternate outline" className={styles.pageIcon} />
                  <span className={styles.linkName}>{name}</span>
                </span>
              )}
              {isPersisted && canEdit && (
                <ActionsPopup pageId={id} onChildCreate={handleChildCreate}>
                  <Button className={styles.actionsButton}>
                    <Icon fitted name="ellipsis horizontal" size="small" />
                  </Button>
                </ActionsPopup>
              )}
            </div>
          </div>
        )}
      </Draggable>
    );
  },
);

Item.propTypes = {
  id: PropTypes.string.isRequired,
  index: PropTypes.number.isRequired,
  name: PropTypes.string.isRequired,
  depth: PropTypes.number.isRequired,
  hasChildren: PropTypes.bool.isRequired,
  isExpanded: PropTypes.bool.isRequired,
  isActive: PropTypes.bool.isRequired,
  isPersisted: PropTypes.bool.isRequired,
  canEdit: PropTypes.bool.isRequired,
  canDrag: PropTypes.bool.isRequired,
  onToggle: PropTypes.func.isRequired,
  onChildCreate: PropTypes.func.isRequired,
  onNavigate: PropTypes.func,
};

Item.defaultProps = {
  onNavigate: undefined,
};

export default Item;
