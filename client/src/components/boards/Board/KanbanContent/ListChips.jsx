/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useEffect, useMemo, useRef } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useSelector } from 'react-redux';

import selectors from '../../../../selectors';

import styles from './ListChips.module.scss';

const Chip = React.memo(({ id, isActive, onClick }) => {
  const selectListById = useMemo(() => selectors.makeSelectListById(), []);
  const selectFilteredCardIdsByListId = useMemo(
    () => selectors.makeSelectFilteredCardIdsByListId(),
    [],
  );

  const list = useSelector((state) => selectListById(state, id));
  const total = useSelector((state) => selectFilteredCardIdsByListId(state, id).length);

  const ref = useRef(null);

  useEffect(() => {
    const { current } = ref;
    const { parentNode } = current;

    if (isActive && parentNode.clientWidth) {
      parentNode.scrollTo({
        left: current.offsetLeft - (parentNode.clientWidth - current.offsetWidth) / 2,
        behavior: 'smooth',
      });
    }
  }, [isActive]);

  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={isActive}
      className={classNames(styles.chip, isActive && styles.chipActive)}
      onClick={onClick}
    >
      {list.name}
      <span className={styles.total}>{total}</span>
    </button>
  );
});

Chip.propTypes = {
  id: PropTypes.string.isRequired,
  isActive: PropTypes.bool.isRequired,
  onClick: PropTypes.func.isRequired,
};

const ListChips = React.memo(({ listIds, activeIndex, onSelect }) => (
  <div className={styles.wrapper}>
    {listIds.map((listId, index) => (
      <Chip
        key={listId}
        id={listId}
        isActive={index === activeIndex}
        onClick={() => onSelect(index)}
      />
    ))}
  </div>
));

ListChips.propTypes = {
  listIds: PropTypes.array.isRequired, // eslint-disable-line react/forbid-prop-types
  activeIndex: PropTypes.number.isRequired,
  onSelect: PropTypes.func.isRequired,
};

export default ListChips;
